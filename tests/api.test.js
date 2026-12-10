import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../server/app.js';
import { createAuth, hashPassword } from '../server/auth.js';

async function setup(t) {
  const states = new Map();
  const collection = {
    async findOne({ _id }) { return states.get(_id); },
    async replaceOne({ _id }, state) { states.set(_id, state); }
  };
  const credentials = await hashPassword('test-password');
  const auth = createAuth({ async findOne() { return { _id: 'anaïs', ...credentials }; } });
  let app;
  const server = http.createServer((req, res) => app(req, res)).listen(0, '127.0.0.1');
  await once(server, 'listening');
  app = createApp(collection, { ping: async () => ({ ok: 1 }), auth, publicPort: server.address().port });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const request = (path, options = {}) => fetch(url + path, {
    ...options,
    headers: { 'x-local-sync': '1', ...options.headers }
  });
  const login = await request('/api/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'anaïs', password: 'test-password' })
  });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const authenticatedRequest = (path, options = {}) => request(path, {
    ...options, headers: { cookie, ...options.headers }
  });
  return { request: authenticatedRequest, anonymousRequest: request, states, port: server.address().port };
}

test('requires a valid session and invalidates it on logout', async t => {
  const { request, anonymousRequest } = await setup(t);
  assert.equal((await anonymousRequest('/api/state/itinerary')).status, 401);
  const wrong = await anonymousRequest('/api/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'anaïs', password: 'wrong' })
  });
  assert.equal(wrong.status, 401);
  assert.equal((await request('/api/state/itinerary')).status, 200);
  assert.equal((await request('/api/auth/logout', { method: 'POST' })).status, 200);
  assert.equal((await request('/api/state/itinerary')).status, 401);
});

test('blocks repeated failed logins', async t => {
  const { anonymousRequest } = await setup(t);
  const attempt = () => anonymousRequest('/api/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'anaïs', password: 'wrong' })
  });
  for (let i = 0; i < 5; i++) assert.equal((await attempt()).status, 401);
  assert.equal((await attempt()).status, 429);
});

test('validates local requests and rejects cross-origin access', async t => {
  const { request, port } = await setup(t);
  assert.equal((await request('/api/state/itinerary', { headers: { origin: 'https://other.example' } })).status, 403);
  const badHost = await new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: '/api/state/itinerary', headers: { host: 'other.example:4177' } },
      res => { res.resume(); resolve(res.statusCode); }).on('error', reject);
  });
  assert.equal(badHost, 403);
  assert.equal((await request('/api/state/itinerary', { headers: { 'x-local-sync': '' } })).status, 403);
  const invalid = await request('/api/state/draft', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ value: { place: 'Test', startDate: '2027-01-15', year: 2027, url: 'javascript:alert(1)', photo: null } })
  });
  assert.equal(invalid.status, 400);
});

test('persists and reads itinerary and a binary draft without caching personal data', async t => {
  const { request, states } = await setup(t);
  const item = { key: 'a', date: '2026-11-28', floor: 0, standId: 'K4', name: 'K4', time: null };
  const put = (kind, value) => request(`/api/state/${kind}`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ value })
  });
  const first = await put('itinerary', [item]);
  assert.equal(first.status, 200);
  const { version } = await first.json();
  const cached = await request('/api/state/itinerary', { headers: { 'if-none-match': `"${version}"` } });
  assert.equal(cached.status, 304);
  const response = await request('/api/state/itinerary');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await response.json()).value, [item]);

  const draft = { place: 'Paris', startDate: '2027-01-15', year: 2027, url: 'https://example.test/', photo: {
    name: 'plan.pdf', type: 'application/pdf', lastModified: 1, data: Buffer.from('local file').toString('base64')
  } };
  assert.equal((await put('draft', draft)).status, 200);
  assert(Buffer.isBuffer(states.get('draft').value.photo.data));
  assert.deepEqual((await (await request('/api/state/draft')).json()).value, draft);
  assert.equal((await put('draft', null)).status, 200);
  assert.equal((await (await request('/api/state/draft')).json()).value, null);
});

test('stores Lyon steps separately and rejects invalid dates and times', async t => {
  const { request } = await setup(t);
  const put = (kind, value) => request(`/api/state/${kind}`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ value })
  });
  const montreuil = [{ key: 'a', date: '2026-11-28', floor: 0, standId: 'K4', name: 'K4', time: null }];
  const lyon = [{ id: '36a60641-e89c-48af-a3da-4a2f4268526b', date: '2027-04-03', name: 'Palais de la Bourse', time: null }];
  assert.deepEqual((await (await request('/api/state/lyon-itinerary')).json()).value, []);
  assert.equal((await put('itinerary', montreuil)).status, 200);
  assert.equal((await put('lyon-itinerary', lyon)).status, 200);
  assert.equal((await put('lyon-itinerary', [{ ...lyon[0], date: '2027-04-05' }])).status, 400);
  assert.equal((await put('lyon-itinerary', [{ ...lyon[0], time: '25:00' }])).status, 400);
  assert.deepEqual((await (await request('/api/state/lyon-itinerary')).json()).value, lyon);
  assert.deepEqual((await (await request('/api/state/itinerary')).json()).value, montreuil);
});
