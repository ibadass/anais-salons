import { isIsoDate } from './time.js';
import { recordChange } from './backup-reminder.js';

export const montreuilKey = 'anais-montreuil-2026-itinerary-v1';
export const lyonKey = 'anais-lyon-2027-itinerary-v1';

export const montreuilSalonId = 'montreuil-2026';
export const lyonSalonId = 'lyon-2027';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = value => typeof value === 'string' && uuidPattern.test(value);
export const isHttpUrl = value => {
  if (typeof value !== 'string' || value.length > 2000) return false;
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
};

// Champs facultatifs communs à toutes les étapes ; une étape ne porte que les champs renseignés.
const optionalStepChecks = {
  duration: value => Number.isInteger(value) && value >= 1 && value <= 1440,
  note: value => typeof value === 'string' && value.length > 0 && value.length <= 500,
  ref: value => typeof value === 'string' && value.length > 0 && value.length <= 100,
  kind: value => value === 'event',
  place: value => typeof value === 'string' && value.length > 0 && value.length <= 200,
  sourceUrl: isHttpUrl,
  verifiedOn: isIsoDate
};
const validOptionalFields = item => Object.entries(optionalStepChecks)
  .every(([field, check]) => !Object.hasOwn(item, field) || check(item[field]));
const strictTime = value => value === null || (typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value));

export const validMontreuil = value => Array.isArray(value) && value.length <= 2000 && value.every(item =>
  item && typeof item.key === 'string' && typeof item.date === 'string' &&
  typeof item.name === 'string' && item.name.length <= 200 &&
  (item.time === null || typeof item.time === 'string') &&
  (Number.isInteger(item.floor) === (typeof item.standId === 'string')) &&
  !(Object.hasOwn(item, 'floor') && !Number.isInteger(item.floor)) &&
  !(Object.hasOwn(item, 'standId') && typeof item.standId !== 'string') &&
  validOptionalFields(item));

function stepValidator(dateCheck, extraKeys = []) {
  const allowed = new Set(['id', 'date', 'name', 'time', ...Object.keys(optionalStepChecks), ...extraKeys]);
  return value => Array.isArray(value) && value.length <= 2000 && value.every(item =>
    item && typeof item === 'object' && isUuid(item.id) && dateCheck(item.date) &&
    typeof item.name === 'string' && item.name.length <= 200 &&
    item.name.trim() === item.name && item.name.length > 0 &&
    strictTime(item.time) && Object.keys(item).every(field => allowed.has(field)) && validOptionalFields(item));
}

const lyonDays = new Set(['2027-04-02', '2027-04-03', '2027-04-04']);
export const validLyon = stepValidator(date => lyonDays.has(date));
export const validPersonalSteps = stepValidator(isIsoDate);

export const maxFavorites = 500;
export const validFavorites = value => Array.isArray(value) && value.length <= maxFavorites && value.every(item =>
  item && typeof item === 'object' && isUuid(item.id) &&
  typeof item.name === 'string' && item.name.length > 0 && item.name.length <= 200 && item.name.trim() === item.name &&
  Object.keys(item).every(field => ['id', 'name', 'note', 'ref'].includes(field)) &&
  (!Object.hasOwn(item, 'note') || (typeof item.note === 'string' && item.note.length > 0 && item.note.length <= 200)) &&
  (!Object.hasOwn(item, 'ref') || (typeof item.ref === 'string' && item.ref.length > 0 && item.ref.length <= 100))) &&
  new Set(value.filter(item => item.ref).map(item => item.ref)).size === value.filter(item => item.ref).length;

export function openDraftDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('anais-salons', 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Stockage bloqué par un autre onglet.'));
    };
  });
}

export function createItineraryStorage(key, valid, allowLegacyArray = false) {
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('anais-salons-itineraries');
  const listeners = new Set();
  channel?.addEventListener('message', event => {
    if (event.data === key) listeners.forEach(listener => listener());
  });

  function validate(record) {
    if (!record || !valid(record.value) || typeof record.dirty !== 'boolean' ||
        (record.revision !== null && typeof record.revision !== 'string') ||
        (record.serverVersion !== null && typeof record.serverVersion !== 'string')) {
      throw new Error('Données d’itinéraire invalides.');
    }
    return record;
  }

  function legacyRecord() {
    const saved = localStorage.getItem(key);
    if (saved === null) return { value: [], revision: null, serverVersion: null, dirty: false };
    const parsed = JSON.parse(saved);
    if (allowLegacyArray && valid(parsed)) {
      return { value: parsed, revision: 'legacy', serverVersion: null, dirty: true };
    }
    return validate(parsed);
  }

  async function transaction(change) {
    const db = await openDraftDatabase();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('drafts', 'readwrite'), store = tx.objectStore('drafts');
        const request = store.get(key);
        let result, failure;
        request.onsuccess = () => {
          try {
            const existing = request.result;
            const record = existing === undefined ? legacyRecord() : validate(existing);
            if (change) {
              const next = change(record.value);
              if (!valid(next.value)) throw new Error('Étape invalide ou limite atteinte.');
              store.put({ ...record, value: next.value, revision: crypto.randomUUID(), dirty: true }, key);
              result = next.result;
            } else {
              if (existing === undefined) store.put(record, key);
              result = record.value;
            }
          } catch (error) {
            failure = error;
            tx.abort();
          }
        };
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(failure || tx.error || new Error('Transaction annulée.'));
      });
    } finally {
      db.close();
    }
  }

  return {
    read: () => transaction(),
    async update(change) {
      const result = await transaction(change);
      channel?.postMessage(key);
      recordChange();
      return result;
    },
    removeLegacyCopy() { localStorage.removeItem(key); },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    close() { channel?.close(); }
  };
}
