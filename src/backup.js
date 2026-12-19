import {
  createItineraryStorage, montreuilKey, lyonKey, montreuilSalonId, lyonSalonId, validMontreuil, validLyon,
  validFavorites, validPersonalSteps
} from './itinerary-storage.js';
import {
  ensureMigrated, favoritesKey, isPlanFile, maxPlanSize, personalPrefixes, pinsKey, planFileKey, salonFromPreparation,
  salonsKey, stepsKey, transact, validPins, validSalons
} from './carnet.js';
import { recordBackup } from './backup-reminder.js';

export const maxBackupSize = 25 * 1024 * 1024;
export const backupVersion = 2;

function invalid() {
  throw new Error('Fichier de sauvegarde invalide ou incompatible.');
}

function validateDraft(draft) {
  if (draft === null) return;
  if (!draft || typeof draft !== 'object' || typeof draft.place !== 'string' ||
      typeof draft.url !== 'string' || (draft.startDate !== undefined && typeof draft.startDate !== 'string') ||
      (draft.year !== undefined && (!Number.isInteger(draft.year) || draft.year < 1900 || draft.year > 2100))) invalid();
  let url;
  try { url = new URL(draft.url); } catch { invalid(); }
  if (!['http:', 'https:'].includes(url.protocol)) invalid();
}

function decodePlan(plan) {
  if (plan === null) return null;
  if (!plan || typeof plan.name !== 'string' || plan.name.length > 255 ||
      typeof plan.type !== 'string' || plan.type.length > 255 ||
      !(plan.type.startsWith('image/') || plan.type === 'application/pdf' || (!plan.type && /\.pdf$/i.test(plan.name))) ||
      typeof plan.data !== 'string' || plan.data.length > Math.ceil(maxPlanSize / 3) * 4 ||
      plan.data.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(plan.data)) invalid();
  let binary;
  try { binary = atob(plan.data); } catch { invalid(); }
  if (binary.length > maxPlanSize) invalid();
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return new File([bytes], plan.name, { type: plan.type });
}

async function encodePlan(plan) {
  if (plan === null) return null;
  if (!isPlanFile(plan)) invalid();
  const bytes = new Uint8Array(await plan.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return { name: plan.name || '', type: plan.type, data: btoa(binary) };
}

function parseSalons(entries) {
  if (!Array.isArray(entries)) invalid();
  const metadata = entries.map(entry => {
    if (!entry || typeof entry !== 'object') invalid();
    const { steps, favorites, pins, plan, ...salon } = entry;
    return salon;
  });
  if (!validSalons(metadata)) invalid();
  return entries.map((entry, index) => {
    if (!validPersonalSteps(entry.steps) || !validFavorites(entry.favorites) || !validPins(entry.pins)) invalid();
    return { salon: metadata[index], steps: entry.steps, favorites: entry.favorites, pins: entry.pins, plan: decodePlan(entry.plan ?? null) };
  });
}

function parseBackup(text) {
  let backup;
  try { backup = JSON.parse(text); } catch { invalid(); }
  if (!backup || backup.format !== 'anais-salons' || !validMontreuil(backup.montreuil) || !validLyon(backup.lyon)) invalid();
  if (backup.version === 1) {
    if (!Object.hasOwn(backup, 'preparation')) invalid();
    validateDraft(backup.preparation);
    const salons = [];
    if (backup.preparation !== null) {
      const { salon, photo } = salonFromPreparation({ ...backup.preparation, photo: decodePlan(backup.preparation.photo ?? null) });
      salons.push({ salon, steps: [], favorites: [], pins: [], plan: photo });
    }
    return { montreuil: backup.montreuil, lyon: backup.lyon, favorites: { montreuil: [], lyon: [] }, salons };
  }
  if (backup.version !== backupVersion || !backup.favorites || typeof backup.favorites !== 'object' ||
      !validFavorites(backup.favorites[montreuilSalonId]) || !validFavorites(backup.favorites[lyonSalonId])) invalid();
  return {
    montreuil: backup.montreuil, lyon: backup.lyon,
    favorites: { montreuil: backup.favorites[montreuilSalonId], lyon: backup.favorites[lyonSalonId] },
    salons: parseSalons(backup.salons)
  };
}

const isBackupKey = key => typeof key === 'string' &&
  (key === montreuilKey || key === lyonKey || key === salonsKey || personalPrefixes.some(prefix => key.startsWith(prefix)));

async function readCurrent() {
  await ensureMigrated();
  const storages = [
    createItineraryStorage(montreuilKey, validMontreuil, true),
    createItineraryStorage(lyonKey, validLyon)
  ];
  try { await Promise.all(storages.map(storage => storage.read())); }
  finally { storages.forEach(storage => storage.close()); }
  const records = await transact('readonly', (store, done, guard) => {
    const found = new Map(), keys = store.getAllKeys();
    keys.onsuccess = guard(() => {
      const wanted = keys.result.filter(isBackupKey);
      let pending = wanted.length;
      if (!pending) { done(found); return; }
      for (const key of wanted) {
        const request = store.get(key);
        request.onsuccess = guard(() => {
          found.set(key, request.result);
          if (!--pending) done(found);
        });
      }
    });
  });
  const value = key => records.get(key)?.value ?? [];
  return {
    montreuil: value(montreuilKey), lyon: value(lyonKey),
    favorites: { montreuil: value(favoritesKey(montreuilSalonId)), lyon: value(favoritesKey(lyonSalonId)) },
    salons: value(salonsKey).map(salon => ({
      salon, steps: value(stepsKey(salon.id)), favorites: value(favoritesKey(salon.id)), pins: value(pinsKey(salon.id)),
      plan: records.get(planFileKey(salon.id))?.file ?? null
    }))
  };
}

export async function exportBackup() {
  const data = await readCurrent();
  const salons = await Promise.all(data.salons.map(async ({ salon, steps, favorites, pins, plan }) =>
    ({ ...salon, steps, favorites, pins, plan: await encodePlan(plan) })));
  const text = JSON.stringify({
    format: 'anais-salons', version: backupVersion, montreuil: data.montreuil, lyon: data.lyon,
    favorites: { [montreuilSalonId]: data.favorites.montreuil, [lyonSalonId]: data.favorites.lyon }, salons
  });
  if (new Blob([text]).size > maxBackupSize) throw new Error('La sauvegarde dépasse 25 Mo : retire un plan volumineux avant de la télécharger.');
  parseBackup(text);
  return text;
}

export function markBackupDownloaded() { recordBackup(); }

export async function inspectBackup(file) {
  if (file.size > maxBackupSize) throw new Error('La sauvegarde dépasse 25 Mo.');
  return parseBackup(await file.text());
}

export async function currentSummary() { return summarize(await readCurrent()); }

export const readCurrentData = readCurrent;

export const isEmptyData = data => !data.montreuil.length && !data.lyon.length &&
  !data.favorites.montreuil.length && !data.favorites.lyon.length && !data.salons.length;

const count = (value, singular, plural = `${singular}s`) => `${value} ${value > 1 ? plural : singular}`;

// Description lisible, ligne par ligne, du contenu d’une sauvegarde ou des données actuelles.
export function summarize(data) {
  const lines = [
    `Montreuil 2026 : ${count(data.montreuil.length, 'étape')}, ${count(data.favorites.montreuil.length, 'favori')}.`,
    `Quais du Polar 2027 : ${count(data.lyon.length, 'étape')}, ${count(data.favorites.lyon.length, 'favori')}.`
  ];
  if (!data.salons.length) lines.push('Aucun salon personnel.');
  for (const { salon, steps, favorites, pins, plan } of data.salons) {
    lines.push(`Salon « ${salon.name} » : ${count(steps.length, 'étape')}, ${count(favorites.length, 'favori')}, ${count(pins.length, 'repère')}, ${plan ? 'avec plan' : 'sans plan'}.`);
  }
  return lines;
}

export async function restoreBackup(file, { fromSync = false } = {}) {
  const backup = await inspectBackup(file);
  const record = value => ({ value, revision: crypto.randomUUID(), serverVersion: null, dirty: true });
  await transact('readwrite', (store, done, guard) => {
    const keys = store.getAllKeys();
    keys.onsuccess = guard(() => {
      for (const key of keys.result) {
        if (isBackupKey(key) || key === 'preparation' || key === 'preparation-sync') store.delete(key);
      }
      store.put(record(backup.montreuil), montreuilKey);
      store.put(record(backup.lyon), lyonKey);
      store.put(record(backup.favorites.montreuil), favoritesKey(montreuilSalonId));
      store.put(record(backup.favorites.lyon), favoritesKey(lyonSalonId));
      store.put(record(backup.salons.map(entry => entry.salon)), salonsKey);
      for (const { salon, steps, favorites, pins, plan } of backup.salons) {
        store.put(record(steps), stepsKey(salon.id));
        store.put(record(favorites), favoritesKey(salon.id));
        store.put(record(pins), pinsKey(salon.id));
        if (plan) store.put({ file: plan }, planFileKey(salon.id));
      }
    });
  });
  if (!fromSync) recordBackup();
  return backup;
}

// Efface toutes les données de cet appareil (déconnexion), y compris les anciennes copies localStorage.
export async function clearLocalData() {
  await transact('readwrite', (store, done, guard) => {
    const keys = store.getAllKeys();
    keys.onsuccess = guard(() => {
      for (const key of keys.result) {
        if (isBackupKey(key) || key === 'preparation' || key === 'preparation-sync') store.delete(key);
      }
    });
  });
  for (const key of [montreuilKey, lyonKey]) {
    try { localStorage.removeItem(key); } catch { /* stockage indisponible */ }
  }
}
