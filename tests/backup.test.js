import assert from 'node:assert/strict';
import test from 'node:test';
import 'fake-indexeddb/auto';
import { currentSummary, exportBackup, inspectBackup, restoreBackup, summarize, maxBackupSize } from '../src/backup.js';
import { openDraftDatabase, montreuilKey, lyonKey, montreuilSalonId } from '../src/itinerary-storage.js';
import { favoritesKey, pinsKey, planFileKey, salonsKey, stepsKey } from '../src/carnet.js';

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
const salonId = '4fe9a4a3-5b3c-4f48-9d2c-f9c9f4f5a1a1';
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

test('exports and restores itineraries, favorites, personal salons, pins and plan files', async () => {
  await reset();
  const plan = new File([new Uint8Array([0, 1, 255])], 'plan.png', { type: 'image/png' });
  const salon = { id: salonId, name: 'Salon du livre', place: 'Paris', startDate: '2027-03-19', endDate: '2027-03-20', url: '' };
  const step = { id: '11111111-1111-4111-8111-111111111111', date: '2027-03-19', name: 'Conférence', time: '14:00', duration: 45, note: 'À vérifier', kind: 'event' };
  const favorite = { id: '22222222-2222-4222-8222-222222222222', name: 'Librairie', note: 'Demander le programme', ref: 'pin:abc' };
  const pin = { id: '33333333-3333-4333-8333-333333333333', label: 'Scène', page: 1, x: 0.25, y: 0.5 };
  await write([
    [montreuilKey, record(mont)], [lyonKey, record(lyon)], [favoritesKey(montreuilSalonId), record([{ ...favorite, ref: '0:A' }])],
    [salonsKey, record([salon])], [stepsKey(salonId), record([step])], [favoritesKey(salonId), record([favorite])],
    [pinsKey(salonId), record([pin])], [planFileKey(salonId), { file: plan }]
  ]);
  const backup = await exportBackup();
  const preview = await inspectBackup(new Blob([backup]));
  assert.equal(preview.salons[0].steps.length, 1);
  assert.equal(preview.salons[0].plan.type, 'image/png');
  assert.deepEqual(summarize(preview), await currentSummary());
  assert.match(summarize(preview).join('\n'), /Salon « Salon du livre » : 1 étape, 1 favori, 1 repère, avec plan\./);
  await reset();
  await restoreBackup(new Blob([backup]));
  assert.deepEqual((await read(montreuilKey)).value, mont);
  assert.deepEqual((await read(lyonKey)).value, lyon);
  assert.deepEqual((await read(salonsKey)).value, [salon]);
  assert.deepEqual((await read(stepsKey(salonId))).value, [step]);
  assert.deepEqual((await read(favoritesKey(salonId))).value, [favorite]);
  assert.deepEqual((await read(pinsKey(salonId))).value, [pin]);
  assert.equal((await read(favoritesKey(montreuilSalonId))).value[0].ref, '0:A');
  assert.deepEqual([...new Uint8Array(await (await read(planFileKey(salonId))).file.arrayBuffer())], [0, 1, 255]);
});

test('migrates the legacy preparation into a personal salon, once, including its file', async () => {
  await reset();
  const photo = new File([new Uint8Array([9, 8, 7])], 'plan.pdf', { type: 'application/pdf' });
  await write([
    [montreuilKey, record(mont)], [lyonKey, record(lyon)],
    ['preparation', { place: 'Lyon', startDate: '2027-04-02', year: 2027, url: 'https://example.test/', photo }],
    ['preparation-sync', { revision: 'r', serverVersion: null, dirty: true }]
  ]);
  const backup = JSON.parse(await exportBackup());
  assert.equal(backup.version, 2);
  assert.equal(backup.salons.length, 1);
  assert.equal(backup.salons[0].name, 'Lyon');
  assert.equal(backup.salons[0].startDate, '2027-04-02');
  assert.equal(backup.salons[0].plan.type, 'application/pdf');
  assert.equal(await read('preparation'), undefined);
  assert.equal(await read('preparation-sync'), undefined);
  assert.equal(JSON.parse(await exportBackup()).salons[0].id, backup.salons[0].id);
});

test('restores a version 1 backup by turning its preparation into a salon, and migrates legacy itineraries', async () => {
  await reset();
  localStorage.setItem(montreuilKey, JSON.stringify(mont));
  const v1 = { format: 'anais-salons', version: 1, montreuil: mont, lyon, preparation: {
    place: 'Lyon', startDate: '2027-04-02', url: 'https://example.test/',
    photo: { name: 'plan.png', type: 'image/png', data: 'AAH/' }
  } };
  await write([['preparation', { place: 'ancienne préparation' }]]);
  await restoreBackup(new Blob([JSON.stringify(v1)]));
  assert.equal(await read('preparation'), undefined);
  const [salon] = (await read(salonsKey)).value;
  assert.equal(salon.name, 'Lyon');
  assert.deepEqual([...new Uint8Array(await (await read(planFileKey(salon.id))).file.arrayBuffer())], [0, 1, 255]);
  await restoreBackup(new Blob([JSON.stringify({ ...v1, preparation: null })]));
  assert.deepEqual((await read(salonsKey)).value, []);
  assert.equal(await read(planFileKey(salon.id)), undefined);
});

test('rejects invalid and oversized backups without changing existing data', async () => {
  await reset();
  await write([[montreuilKey, record(mont)], [lyonKey, record(lyon)], [salonsKey, record([])]]);
  const invalid = { format: 'anais-salons', version: 1, montreuil: [], lyon: [], preparation: {
    place: 'Lyon', url: 'https://example.test/', photo: { name: 'plan.png', type: 'image/png', data: '%%%%' }
  } };
  const badSalon = { format: 'anais-salons', version: 2, montreuil: [], lyon: [], favorites: { 'montreuil-2026': [], 'lyon-2027': [] },
    salons: [{ id: 'pas-un-uuid', name: 'X', place: '', startDate: null, endDate: null, url: '', steps: [], favorites: [], pins: [], plan: null }] };
  await assert.rejects(inspectBackup(new Blob([JSON.stringify(invalid)])), /invalide/);
  await assert.rejects(restoreBackup(new Blob([JSON.stringify(invalid)])), /invalide/);
  await assert.rejects(restoreBackup(new Blob([JSON.stringify(badSalon)])), /invalide/);
  await assert.rejects(restoreBackup(new Blob(['x'.repeat(maxBackupSize + 1)])), /25 Mo/);
  assert.deepEqual((await read(montreuilKey)).value, mont);
  assert.deepEqual((await read(lyonKey)).value, lyon);
});

test('supports a plan file at the 10 MiB limit', async () => {
  await reset();
  await write([
    [montreuilKey, record([])], [lyonKey, record([])],
    ['preparation', { place: 'Lyon', url: 'https://example.test/', photo: new Blob([new Uint8Array(10 * 1024 * 1024)], { type: 'application/pdf' }) }]
  ]);
  const backup = await exportBackup();
  await restoreBackup(new Blob([backup]));
  const [salon] = (await read(salonsKey)).value;
  assert.equal((await read(planFileKey(salon.id))).file.size, 10 * 1024 * 1024);
});
