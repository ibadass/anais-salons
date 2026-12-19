import assert from 'node:assert/strict';
import test from 'node:test';
import 'fake-indexeddb/auto';
import { exportBackup, restoreBackup, maxBackupSize } from '../src/backup.js';
import { openDraftDatabase, montreuilKey, lyonKey } from '../src/itinerary-storage.js';

const legacy = new Map();
globalThis.localStorage = {
  getItem: key => legacy.get(key) ?? null,
  setItem: (key, value) => legacy.set(key, value),
  removeItem: key => legacy.delete(key)
};
globalThis.BroadcastChannel = class {
  addEventListener() {}
  postMessage() {}
  close() {}
};

const mont = [{ key: 'a', date: '2026-11-28', name: 'Espace', floor: 0, standId: 'A', time: null }];
const lyon = [{ id: '90dbd152-bef1-487a-bff2-6af458ea55dc', date: '2027-04-02', name: 'Palais', time: '10:00' }];
const record = value => ({ value, revision: null, serverVersion: null, dirty: false });

async function reset() {
  legacy.clear();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('anais-salons');
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
  });
}

async function read(key) {
  const db = await openDraftDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('drafts', 'readonly'), request = tx.objectStore('drafts').get(key);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

async function write(entries) {
  const db = await openDraftDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction('drafts', 'readwrite'), store = tx.objectStore('drafts');
      entries.forEach(([key, value]) => store.put(value, key));
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

test('exports and restores both itineraries and the preparation file', async () => {
  await reset();
  const photo = new File([new Uint8Array([0, 1, 255])], 'plan.png', { type: 'image/png' });
  await write([
    [montreuilKey, record(mont)], [lyonKey, record(lyon)],
    ['preparation', { place: 'Lyon', startDate: '2027-04-02', year: 2027, url: 'https://example.test/', photo }]
  ]);
  const backup = await exportBackup();
  await reset();
  await restoreBackup(new Blob([backup]));
  assert.deepEqual((await read(montreuilKey)).value, mont);
  assert.deepEqual((await read(lyonKey)).value, lyon);
  const draft = await read('preparation');
  assert.equal(draft.place, 'Lyon');
  assert.equal(draft.photo.type, 'image/png');
  assert.deepEqual([...new Uint8Array(await draft.photo.arrayBuffer())], [0, 1, 255]);
  assert.equal((await read('preparation-sync')).dirty, true);
});

test('migrates legacy itineraries for export and clears absent preparation on restore', async () => {
  await reset();
  localStorage.setItem(montreuilKey, JSON.stringify(mont));
  const backup = await exportBackup();
  await write([['preparation', { place: 'ancienne préparation' }]]);
  await restoreBackup(new Blob([backup]));
  assert.deepEqual((await read(montreuilKey)).value, mont);
  assert.deepEqual((await read(lyonKey)).value, []);
  assert.equal(await read('preparation'), undefined);
});

test('rejects invalid and oversized backups without changing existing data', async () => {
  await reset();
  await write([[montreuilKey, record(mont)], [lyonKey, record(lyon)], ['preparation', { place: 'intacte' }]]);
  const invalid = { format: 'anais-salons', version: 1, montreuil: [], lyon: [], preparation: {
    place: 'Lyon', url: 'https://example.test/', photo: { name: 'plan.png', type: 'image/png', data: '%%%%' }
  } };
  await assert.rejects(restoreBackup(new Blob([JSON.stringify(invalid)])), /invalide/);
  await assert.rejects(restoreBackup(new Blob(['x'.repeat(maxBackupSize + 1)])), /25 Mo/);
  assert.deepEqual((await read(montreuilKey)).value, mont);
  assert.deepEqual((await read(lyonKey)).value, lyon);
  assert.equal((await read('preparation')).place, 'intacte');
});

test('supports a preparation file at the 10 MiB limit', async () => {
  await reset();
  await write([
    [montreuilKey, record([])], [lyonKey, record([])],
    ['preparation', { place: 'Lyon', url: 'https://example.test/', photo: new Blob([new Uint8Array(10 * 1024 * 1024)], { type: 'application/pdf' }) }]
  ]);
  const backup = await exportBackup();
  await restoreBackup(new Blob([backup]));
  assert.equal((await read('preparation')).photo.size, 10 * 1024 * 1024);
});
