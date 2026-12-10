import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

async function worker() {
  const source = await readFile('dist/sw.js', 'utf8');
  const handlers = {};
  const stored = new Map();
  const deleted = [];
  let added;
  const cache = {
    async addAll(assets) {
      added = assets;
      for (const asset of assets) stored.set(new URL(asset, 'https://example.test/salons/').href, asset);
    },
    async match(key) { return stored.get(key); }
  };
  const context = {
    URL,
    self: {
      registration: { scope: 'https://example.test/salons/' },
      location: { origin: 'https://example.test' },
      addEventListener(name, handler) { handlers[name] = handler; }
    },
    caches: {
      async open() { return cache; },
      async keys() { return ['anais-salons-old', 'other-app']; },
      async delete(key) { deleted.push(key); }
    },
    fetch() { throw new Error('Unexpected network request'); }
  };
  vm.runInNewContext(source, context);
  return { handlers, deleted, assets: () => added };
}

test('precache includes the app and lazy 3D and PDF assets, and cleans only its own old caches', async () => {
  const { handlers, deleted, assets } = await worker();
  let pending;
  handlers.install({ waitUntil(promise) { pending = promise; } });
  await pending;
  assert(assets().includes('./index.html'));
  assert(assets().includes('./manifest.webmanifest'));
  assert(assets().some(path => /three\..*\.js$/.test(path)));
  assert(assets().some(path => /pdf\.worker.*\.mjs$/.test(path)));
  assert(assets().every(path => path.startsWith('./')));
  handlers.activate({ waitUntil(promise) { pending = promise; } });
  await pending;
  assert.deepEqual(deleted, ['anais-salons-old']);
});

test('serves the scoped home offline, including query parameters, without intercepting other requests', async () => {
  const { handlers } = await worker();
  let pending;
  handlers.install({ waitUntil(promise) { pending = promise; } });
  await pending;
  function request(url, method = 'GET') {
    let response;
    handlers.fetch({ request: { url, method }, respondWith(value) { response = value; } });
    return response;
  }
  assert.equal(await request('https://example.test/salons/?season=spring'), './index.html');
  assert.equal(request('https://example.test/other/'), undefined);
  assert.equal(request('https://third-party.test/salons/'), undefined);
  assert.equal(request('https://example.test/salons/', 'POST'), undefined);
});
