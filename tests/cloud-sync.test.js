import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../server/app.js';
import { createAuth, hashPassword } from '../server/auth.js';
import { createMemorySnapshotStore } from '../server/snapshot-store.js';
import { createCloudSync } from '../src/cloud-sync.js';

async function setup(t) {
  const credentials = { admin: await hashPassword('pw-admin'), 'anaïs': await hashPassword('pw-anais') };
  const auth = createAuth({ async findOne({ _id }) { return credentials[_id] && { _id, ...credentials[_id] }; } });
  let app;
  const server = http.createServer((req, res) => app(req, res)).listen(0, '127.0.0.1');
  await once(server, 'listening');
  app = createApp(createMemorySnapshotStore(), { ping: async () => ({}), auth, publicPort: server.address().port });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  // Un appareil : sa propre base locale, son état de synchronisation et sa session.
  async function device(username, password, options = {}) {
    const login = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-local-sync': '1' }, body: JSON.stringify({ username, password })
    });
    let cookie = login.headers.get('set-cookie').split(';')[0];
    const local = { doc: { format: 'anais-salons', version: 2, salons: [] }, applied: 0, statuses: [], authRequired: 0, offline: false };
    const store = new Map();
    const sync = createCloudSync({
      baseUrl, delay: 60000, interval: 60000, locks: null,
      storage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
      fetchImpl: (url, init) => {
        if (local.offline) return Promise.reject(new TypeError('fetch failed'));
        return fetch(url, { ...init, headers: { ...init.headers, cookie } });
      },
      data: {
        exportText: async () => JSON.stringify(local.doc),
        restoreText: async text => { local.doc = JSON.parse(text); },
        readData: async () => local.doc,
        isEmpty: doc => doc.salons.length === 0
      },
      chooseWinner: async details => { local.asked = details; return local.choice ?? null; },
      onApplied: async () => { local.applied++; },
      onStatus: status => local.statuses.push(status.state),
      onAuthRequired: () => { local.authRequired++; },
      ...options
    });
    t.after(() => sync.stop());
    return { local, sync, logout: () => { cookie = 'anais_session=invalide'; } };
  }
  return { device };
}

const edit = (device, name) => {
  device.local.doc = { ...device.local.doc, salons: [...device.local.doc.salons, { name }] };
  device.sync.markChanged();
};

test('pushes local data to an empty server and lets another account and device pull it', async t => {
  const { device } = await setup(t);
  const a = await device('admin', 'pw-admin'), b = await device('anaïs', 'pw-anais');
  await a.sync.start();
  assert.equal(a.local.statuses.at(-1), 'synced');
  a.local.doc.salons.push({ name: 'Salon A' });
  a.sync.markChanged();
  assert.equal(a.sync.isDirty(), true);
  await a.sync.sync();
  assert.equal(a.sync.isDirty(), false);
  await b.sync.start();
  assert.deepEqual(b.local.doc.salons, [{ name: 'Salon A' }]);
  assert.equal(b.local.applied, 1);
  await b.sync.sync();
  assert.equal(b.local.applied, 1);
});

test('propagates edits both ways between two non-conflicting devices', async t => {
  const { device } = await setup(t);
  const a = await device('admin', 'pw-admin'), b = await device('anaïs', 'pw-anais');
  edit(a, 'un');
  await a.sync.start();
  await b.sync.start();
  edit(b, 'deux');
  await b.sync.sync();
  await a.sync.sync();
  assert.deepEqual(a.local.doc.salons.map(salon => salon.name), ['un', 'deux']);
});

test('asks which side to keep when both changed, and only asks again on request', async t => {
  const { device } = await setup(t);
  const a = await device('admin', 'pw-admin'), b = await device('anaïs', 'pw-anais');
  await a.sync.start();
  await b.sync.start();
  edit(a, 'A');
  await a.sync.sync();
  await b.sync.sync();
  edit(a, 'A2');
  await a.sync.sync();
  edit(b, 'B');
  b.local.choice = null;
  await b.sync.sync();
  assert.equal(b.local.asked.hadLocalChanges, true);
  assert.equal(b.sync.isDirty(), true);
  assert.deepEqual(b.local.doc.salons.map(salon => salon.name), ['A', 'B']);
  const asked = b.local.asked;
  await b.sync.sync();
  assert.equal(b.local.asked, asked);
  b.local.choice = 'local';
  await b.sync.retry();
  await a.sync.sync();
  assert.deepEqual(a.local.doc.salons.map(salon => salon.name), ['A', 'B']);
  edit(a, 'A3');
  edit(b, 'B2');
  await a.sync.sync();
  b.local.choice = 'remote';
  await b.sync.sync();
  assert.deepEqual(b.local.doc.salons.map(salon => salon.name), ['A', 'B', 'A3']);
  assert.equal(b.sync.isDirty(), false);
});

test('asks before replacing existing local data on a device that was never synchronized', async t => {
  const { device } = await setup(t);
  const a = await device('admin', 'pw-admin'), b = await device('anaïs', 'pw-anais');
  edit(a, 'serveur');
  await a.sync.start();
  b.local.doc.salons.push({ name: 'local ancien' });
  b.local.choice = 'remote';
  await b.sync.start();
  assert.equal(b.local.asked.hadLocalChanges, false);
  assert.deepEqual(b.local.doc.salons, [{ name: 'serveur' }]);
});

test('keeps changes while offline and sends them once the server is reachable again', async t => {
  const { device } = await setup(t);
  const a = await device('admin', 'pw-admin');
  await a.sync.start();
  a.local.offline = true;
  edit(a, 'hors ligne');
  await a.sync.sync();
  assert.equal(a.local.statuses.at(-1), 'offline');
  assert.equal(a.sync.isDirty(), true);
  a.local.offline = false;
  await a.sync.sync();
  assert.equal(a.sync.isDirty(), false);
  assert.equal(a.local.statuses.at(-1), 'synced');
});

test('reports an expired session without touching local data', async t => {
  const { device } = await setup(t);
  const a = await device('admin', 'pw-admin');
  edit(a, 'local');
  a.logout();
  await a.sync.start();
  assert.equal(a.local.authRequired, 1);
  assert.equal(a.sync.isDirty(), true);
  assert.deepEqual(a.local.doc.salons, [{ name: 'local' }]);
});
