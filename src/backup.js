import { createItineraryStorage, openDraftDatabase, montreuilKey, lyonKey, validMontreuil, validLyon } from './itinerary-storage.js';

export const maxBackupSize = 25 * 1024 * 1024;
const maxPhotoSize = 10 * 1024 * 1024;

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

function decodePhoto(photo) {
  if (photo === null) return null;
  if (!photo || typeof photo.name !== 'string' || photo.name.length > 255 ||
      typeof photo.type !== 'string' || photo.type.length > 255 ||
      !(photo.type.startsWith('image/') || photo.type === 'application/pdf' || (!photo.type && /\.pdf$/i.test(photo.name))) ||
      typeof photo.data !== 'string' || photo.data.length > Math.ceil(maxPhotoSize / 3) * 4 ||
      photo.data.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(photo.data)) invalid();
  let binary;
  try { binary = atob(photo.data); } catch { invalid(); }
  if (binary.length > maxPhotoSize) invalid();
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return new File([bytes], photo.name, { type: photo.type });
}

function parseBackup(text) {
  let backup;
  try { backup = JSON.parse(text); } catch { invalid(); }
  if (!backup || backup.format !== 'anais-salons' || backup.version !== 1 ||
      !validMontreuil(backup.montreuil) || !validLyon(backup.lyon) ||
      !Object.hasOwn(backup, 'preparation')) invalid();
  validateDraft(backup.preparation);
  const preparation = backup.preparation === null ? null : {
    ...backup.preparation, photo: decodePhoto(backup.preparation.photo)
  };
  return { montreuil: backup.montreuil, lyon: backup.lyon, preparation };
}

async function encodePhoto(photo) {
  if (photo === null) return null;
  if (!(photo instanceof Blob) || photo.size > maxPhotoSize) invalid();
  const bytes = new Uint8Array(await photo.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return { name: photo.name || '', type: photo.type, data: btoa(binary) };
}

async function readSnapshot() {
  const db = await openDraftDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('drafts', 'readonly'), store = tx.objectStore('drafts');
      const montreuil = store.get(montreuilKey), lyon = store.get(lyonKey), preparation = store.get('preparation');
      tx.oncomplete = () => resolve({
        montreuil: montreuil.result?.value, lyon: lyon.result?.value, preparation: preparation.result ?? null
      });
      tx.onabort = () => reject(tx.error || new Error('Lecture de la sauvegarde annulée.'));
    });
  } finally { db.close(); }
}

export async function exportBackup() {
  const storages = [
    createItineraryStorage(montreuilKey, validMontreuil, true),
    createItineraryStorage(lyonKey, validLyon)
  ];
  try { await Promise.all(storages.map(storage => storage.read())); }
  finally { storages.forEach(storage => storage.close()); }
  const snapshot = await readSnapshot();
  const preparation = snapshot.preparation === null ? null : {
    ...snapshot.preparation, photo: await encodePhoto(snapshot.preparation.photo ?? null)
  };
  const text = JSON.stringify({ format: 'anais-salons', version: 1, ...snapshot, preparation });
  if (new Blob([text]).size > maxBackupSize) throw new Error('La sauvegarde dépasse 25 Mo.');
  parseBackup(text);
  return text;
}

export async function restoreBackup(file) {
  if (file.size > maxBackupSize) throw new Error('La sauvegarde dépasse 25 Mo.');
  const backup = parseBackup(await file.text());
  const record = value => ({ value, revision: crypto.randomUUID(), serverVersion: null, dirty: true });
  const montreuil = record(backup.montreuil), lyon = record(backup.lyon);
  const meta = { revision: crypto.randomUUID(), serverVersion: null, dirty: true };
  const db = await openDraftDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction('drafts', 'readwrite'), store = tx.objectStore('drafts');
      try {
        store.put(montreuil, montreuilKey);
        store.put(lyon, lyonKey);
        if (backup.preparation === null) store.delete('preparation');
        else store.put(backup.preparation, 'preparation');
        store.put(meta, 'preparation-sync');
      } catch (error) {
        tx.abort();
        reject(error);
      }
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || new Error('Restauration annulée.'));
    });
  } finally { db.close(); }
  return backup;
}
