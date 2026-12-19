import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../server/app.js';
import { canonicalUsername, createAuth, hashPassword } from '../server/auth.js';
import { createMemorySnapshotStore } from '../server/snapshot-store.js';

const backup = extra => JSON.stringify({ format: 'anais-salons', version: 2, montreuil: [], lyon: [], favorites: {}, salons: [], ...extra });

async function setup(t) {
  const store = createMemorySnapshotStore();
  const credentials = { admin: await hashPassword('mot-de-passe-admin'), 'anaïs': await hashPassword('mot-de-passe-anais') };
  const auth = createAuth({ async findOne({ _id }) { return credentials[_id] && { _id, ...credentials[_id] }; } });
  let app;
  const server = http.createServer((req, res) => app(req, res)).listen(0, '127.0.0.1');
  await once(server, 'listening');
  app = createApp(store, { ping: async () => ({ ok: 1 }), auth, publicPort: server.address().port });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const request = (path, options = {}) => fetch(url + path, { ...options, headers: { 'x-local-sync': '1', ...options.headers } });
  const login = async (username, password) => {
    const response = await request('/api/auth/login', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password })
    });
    const cookie = response.headers.get('set-cookie')?.split(';')[0];
    return { response, as: (path, options = {}) => request(path, { ...options, headers: { cookie, ...options.headers } }) };
  };
  return { request, login, store, port: server.address().port };
}

const put = (as, text, baseRevision) => as('/api/snapshot', {
  method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, baseRevision })
});

test('only the two accounts can sign in, whatever the accents or case of the name', async t => {
  const { login, request } = await setup(t);
  assert.equal(canonicalUsername(' Anais '), 'anaïs');
  assert.equal(canonicalUsername('ANAÏS'), 'anaïs');
  assert.equal(canonicalUsername('autre'), null);
  const admin = await login('admin', 'mot-de-passe-admin');
  assert.equal(admin.response.status, 200);
  assert.equal((await admin.response.json()).user, 'admin');
  const anais = await login('Anais', 'mot-de-passe-anais');
  assert.equal(anais.response.status, 200);
  assert.equal((await (await anais.as('/api/auth/session')).json()).user, 'anaïs');
  assert.equal((await login('admin', 'mot-de-passe-anais')).response.status, 401);
  assert.equal((await login('intrus', 'mot-de-passe-admin')).response.status, 401);
  assert.equal((await request('/api/snapshot')).status, 401);
});

test('requires a valid session and invalidates it on logout', async t => {
  const { login, request } = await setup(t);
  const { as } = await login('admin', 'mot-de-passe-admin');
  assert.equal((await as('/api/snapshot')).status, 200);
  assert.equal((await as('/api/auth/logout', { method: 'POST' })).status, 200);
  assert.equal((await as('/api/snapshot')).status, 401);
  assert.equal((await request('/api/auth/session')).status, 200);
});

test('blocks repeated failed logins per account without locking the other one', async t => {
  const { login } = await setup(t);
  for (let i = 0; i < 5; i++) assert.equal((await login('admin', 'faux')).response.status, 401);
  assert.equal((await login('admin', 'mot-de-passe-admin')).response.status, 429);
  assert.equal((await login('anaïs', 'mot-de-passe-anais')).response.status, 200);
});

test('validates local requests and rejects cross-origin access', async t => {
  const { login, port } = await setup(t);
  const { as } = await login('admin', 'mot-de-passe-admin');
  assert.equal((await as('/api/snapshot', { headers: { origin: 'https://other.example' } })).status, 403);
  const badHost = await new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: '/api/snapshot', headers: { host: 'other.example:4177' } },
      res => { res.resume(); resolve(res.statusCode); }).on('error', reject);
  });
  assert.equal(badHost, 403);
  assert.equal((await as('/api/snapshot', { headers: { 'x-local-sync': '' } })).status, 403);
  assert.equal((await put(as, 'pas du json', null)).status, 400);
  assert.equal((await put(as, JSON.stringify({ format: 'autre' }), null)).status, 400);
});

test('shares one snapshot between both accounts with optimistic concurrency', async t => {
  const { login } = await setup(t);
  const admin = (await login('admin', 'mot-de-passe-admin')).as, anais = (await login('anaïs', 'mot-de-passe-anais')).as;
  assert.deepEqual(await (await admin('/api/snapshot')).json(), { revision: null, text: null });
  const first = await put(admin, backup(), null);
  assert.equal(first.status, 200);
  const { revision } = await first.json();
  const read = await anais('/api/snapshot');
  assert.equal(read.headers.get('cache-control'), 'no-store');
  const shared = await read.json();
  assert.equal(shared.revision, revision);
  assert.equal(shared.updatedBy, 'admin');
  assert.equal((await anais('/api/snapshot', { headers: { 'if-none-match': `"${revision}"` } })).status, 304);

  const second = await put(anais, backup({ montreuil: [] , lyon: [] }), revision);
  assert.equal(second.status, 200);
  const stale = await put(admin, backup(), revision);
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).current.updatedBy, 'anaïs');
  assert.equal((await put(admin, backup(), null)).status, 409);
});
