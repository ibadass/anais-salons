import assert from 'node:assert/strict';
import test from 'node:test';
import 'fake-indexeddb/auto';
import { createItineraryStorage, openDraftDatabase } from '../src/itinerary-storage.js';

const values = new Map();
globalThis.localStorage = {
  getItem: key => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
  removeItem: key => values.delete(key)
};
globalThis.BroadcastChannel = class {
  addEventListener() {}
  postMessage() {}
};

const valid = value => Array.isArray(value) && value.every(item => typeof item === 'string');
const key = 'legacy-itinerary';

async function reset() {
  values.clear();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('anais-salons');
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
  });
}

async function record(key, value) {
  const db = await openDraftDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('drafts', value === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('drafts');
      const request = value === undefined ? store.get(key) : store.put(value, key);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

test('migrates existing itineraries once without changing the draft or deleting legacy data', async () => {
  await reset();
  const legacy = { value: ['Palais'], revision: 'r1', serverVersion: 's1', dirty: true };
  localStorage.setItem(key, JSON.stringify(legacy));
  await record('preparation', { place: 'Lyon' });
  const storage = createItineraryStorage(key, valid);
  assert.deepEqual(await storage.read(), ['Palais']);
  assert.deepEqual(await record(key), legacy);
  assert.deepEqual(await record('preparation'), { place: 'Lyon' });
  localStorage.setItem(key, JSON.stringify({ ...legacy, value: ['ancienne copie'] }));
  assert.deepEqual(await storage.read(), ['Palais']);
  assert.ok(localStorage.getItem(key));
});

test('rejects invalid legacy data without overwriting it, and can retry', async () => {
  await reset();
  localStorage.setItem(key, '{"value":');
  const storage = createItineraryStorage(key, valid);
  await assert.rejects(storage.read());
  assert.equal(await record(key), undefined);
  assert.equal(localStorage.getItem(key), '{"value":');
  localStorage.setItem(key, JSON.stringify(['ancienne étape']));
  assert.deepEqual(await createItineraryStorage(key, valid, true).read(), ['ancienne étape']);
});

test('serializes concurrent changes and never reimports an explicitly cleared itinerary', async () => {
  await reset();
  localStorage.setItem(key, JSON.stringify(['ancienne étape']));
  const first = createItineraryStorage(key, valid, true);
  const second = createItineraryStorage(key, valid, true);
  await Promise.all([
    first.update(current => ({ value: [...current, 'A'] })),
    second.update(current => ({ value: [...current, 'B'] }))
  ]);
  assert.deepEqual((await first.read()).sort(), ['A', 'B', 'ancienne étape'].sort());
  await assert.rejects(first.update(() => ({ value: [null] })));
  assert.deepEqual((await first.read()).sort(), ['A', 'B', 'ancienne étape'].sort());
  await first.update(() => ({ value: [] }));
  assert.deepEqual(await second.read(), []);
  first.removeLegacyCopy();
  assert.equal(localStorage.getItem(key), null);
});
