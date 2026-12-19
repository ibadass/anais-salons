import {
  createItineraryStorage, openDraftDatabase, isUuid, isHttpUrl, validFavorites, validPersonalSteps
} from './itinerary-storage.js';
import { isIsoDate, daysBetween } from './time.js';
import { recordChange } from './backup-reminder.js';

export const salonsKey = 'personal-salons-v1';
export const stepsKey = id => `personal-steps-${id}`;
export const favoritesKey = id => `favorites-${id}`;
export const pinsKey = id => `personal-pins-${id}`;
export const planFileKey = id => `personal-plan-${id}`;
export const personalPrefixes = ['personal-steps-', 'favorites-', 'personal-pins-', 'personal-plan-'];
export const maxSalons = 30;
export const maxPlanSize = 10 * 1024 * 1024;
const maxDays = 31;

export const isPlanFile = file => file instanceof Blob && file.size <= maxPlanSize &&
  (file.type.startsWith('image/') || file.type === 'application/pdf' ||
    (!file.type && /\.pdf$/i.test(file.name ?? '')));

export const validSalons = value => Array.isArray(value) && value.length <= maxSalons && value.every(item =>
  item && typeof item === 'object' && isUuid(item.id) &&
  Object.keys(item).every(field => ['id', 'name', 'place', 'startDate', 'endDate', 'url'].includes(field)) &&
  typeof item.name === 'string' && item.name.length > 0 && item.name.length <= 120 && item.name.trim() === item.name &&
  typeof item.place === 'string' && item.place.length <= 120 &&
  (item.startDate === null || isIsoDate(item.startDate)) && (item.endDate === null || isIsoDate(item.endDate)) &&
  (item.endDate === null || (item.startDate !== null && item.endDate >= item.startDate &&
    daysBetween(item.startDate, item.endDate, maxDays + 1).length <= maxDays)) &&
  (item.url === '' || isHttpUrl(item.url))) &&
  new Set(value.map(item => item.id)).size === value.length;

export const validPins = value => Array.isArray(value) && value.length <= 200 && value.every(item =>
  item && typeof item === 'object' && isUuid(item.id) &&
  Object.keys(item).every(field => ['id', 'label', 'page', 'x', 'y'].includes(field)) &&
  typeof item.label === 'string' && item.label.length > 0 && item.label.length <= 100 && item.label.trim() === item.label &&
  Number.isInteger(item.page) && item.page >= 1 && item.page <= 500 &&
  Number.isFinite(item.x) && item.x >= 0 && item.x <= 1 && Number.isFinite(item.y) && item.y >= 0 && item.y <= 1);

export const createSalonsStorage = () => createItineraryStorage(salonsKey, validSalons);
export const createStepsStorage = id => createItineraryStorage(stepsKey(id), validPersonalSteps);
export const createFavoritesStorage = id => createItineraryStorage(favoritesKey(id), validFavorites);
export const createPinsStorage = id => createItineraryStorage(pinsKey(id), validPins);

export function normalizeSalonFields(fields) {
  const name = String(fields.name ?? '').trim(), place = String(fields.place ?? '').trim();
  if (!name) throw new Error('Indique le nom du salon.');
  if (name.length > 120 || place.length > 120) throw new Error('Le nom et le lieu sont limités à 120 caractères.');
  const startDate = fields.startDate || null, endDate = fields.endDate || null;
  if (startDate !== null && !isIsoDate(startDate)) throw new Error('La date de début est invalide.');
  if (endDate !== null) {
    if (startDate === null) throw new Error('Indique la date de début avant la date de fin.');
    if (!isIsoDate(endDate) || endDate < startDate) throw new Error('La date de fin doit suivre la date de début.');
    if (daysBetween(startDate, endDate, maxDays + 1).length > maxDays) throw new Error(`Un salon dure ${maxDays} jours au plus.`);
  }
  let url = String(fields.url ?? '').trim();
  if (url) {
    if (!isHttpUrl(url)) throw new Error('Le site officiel doit être une adresse http ou https valide.');
    url = new URL(url).href;
  }
  return { name, place, startDate, endDate, url };
}

export function salonFromPreparation(draft) {
  const place = typeof draft?.place === 'string' ? draft.place.trim().slice(0, 120) : '';
  const photo = draft?.photo instanceof Blob && isPlanFile(draft.photo) ? draft.photo : null;
  const salon = {
    id: crypto.randomUUID(), name: place || 'Salon enregistré', place,
    startDate: isIsoDate(draft?.startDate) ? draft.startDate : null, endDate: null,
    url: isHttpUrl(draft?.url) ? new URL(draft.url).href : ''
  };
  return { salon, photo };
}

// Jours proposés : ceux du salon, puis les dates d’étapes existantes hors de cet intervalle.
export function salonDays(salon, steps) {
  const planned = salon.startDate ? daysBetween(salon.startDate, salon.endDate, maxDays) : [];
  const orphans = [...new Set(steps.map(step => step.date))].filter(date => !planned.includes(date)).sort();
  return [...planned.map(value => ({ value, outside: false })), ...orphans.map(value => ({ value, outside: true }))];
}

export async function transact(mode, work) {
  const db = await openDraftDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('drafts', mode), store = tx.objectStore('drafts');
      let result, failure;
      const fail = error => {
        failure = error;
        try { tx.abort(); } catch { /* transaction déjà terminée */ }
      };
      const guard = handler => (...args) => { try { handler(...args); } catch (error) { fail(error); } };
      try { work(store, value => { result = value; }, guard); } catch (error) { fail(error); }
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure || tx.error || new Error('Transaction annulée.'));
    });
  } finally { db.close(); }
}

// Reprend l’ancienne « préparation » (un seul salon) comme premier salon personnel, une seule fois.
export function ensureMigrated() {
  return transact('readwrite', (store, done, guard) => {
    const existing = store.get(salonsKey);
    existing.onsuccess = guard(() => {
      if (existing.result !== undefined) return;
      const preparation = store.get('preparation');
      preparation.onsuccess = guard(() => {
        if (!preparation.result) return;
        const { salon, photo } = salonFromPreparation(preparation.result);
        store.put({ value: [salon], revision: crypto.randomUUID(), serverVersion: null, dirty: true }, salonsKey);
        if (photo) store.put({ file: photo }, planFileKey(salon.id));
        store.delete('preparation');
        store.delete('preparation-sync');
        done(salon.id);
      });
    });
  });
}

export function readPlan(id) {
  return transact('readonly', (store, done, guard) => {
    const request = store.get(planFileKey(id));
    request.onsuccess = guard(() => {
      const file = request.result?.file;
      done(isPlanFile(file) ? file : null);
    });
  });
}

export async function writePlan(id, file) {
  if (file !== null && !isPlanFile(file)) throw new Error('Choisis une image ou un PDF de 10 Mo maximum.');
  await transact('readwrite', store => {
    if (file === null) store.delete(planFileKey(id));
    else store.put({ file }, planFileKey(id));
  });
  recordChange();
}

export async function deleteSalonData(id) {
  await transact('readwrite', store => {
    store.delete(stepsKey(id));
    store.delete(favoritesKey(id));
    store.delete(pinsKey(id));
    store.delete(planFileKey(id));
  });
}
