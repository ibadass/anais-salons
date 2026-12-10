import assert from 'node:assert/strict';
import test from 'node:test';
import { createSynchronizer, syncOne } from '../src/sync.js';

test('does not acknowledge an older upload after a new local edit', async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  let release;
  globalThis.fetch = async () => {
    await new Promise(resolve => { release = resolve; });
    return new Response(JSON.stringify({ version: 'server-1' }), { headers: { 'content-type': 'application/json' } });
  };
  let revision = 'local-1';
  const adapter = {
    async read() { return { value: [], dirty: true, revision, serverVersion: null }; },
    async ack(sentRevision) { return sentRevision === revision; }
  };
  const pending = syncOne('itinerary', adapter);
  while (!release) await new Promise(resolve => setImmediate(resolve));
  revision = 'local-2';
  release();
  assert.equal(await pending, false);
});

test('does not apply a remote response if local data changed while reading', async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  let release;
  globalThis.fetch = async () => {
    await new Promise(resolve => { release = resolve; });
    return new Response(JSON.stringify({ version: 'server-2', value: [] }), { headers: { 'content-type': 'application/json' } });
  };
  let revision = 'local-1';
  const adapter = {
    async read() { return { value: [], dirty: false, revision, serverVersion: 'server-1' }; },
    async apply(readRevision) { return readRevision === revision; }
  };
  const pending = syncOne('itinerary', adapter);
  while (!release) await new Promise(resolve => setImmediate(resolve));
  revision = 'local-2';
  release();
  assert.equal(await pending, false);
});

test('never starts synchronization on a non-local origin', async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'location');
  t.after(() => previous ? Object.defineProperty(globalThis, 'location', previous) : delete globalThis.location);
  Object.defineProperty(globalThis, 'location', {
    configurable: true, value: { protocol: 'https:', hostname: 'example.test', port: '' }
  });
  let status = '', calls = 0;
  const sync = createSynchronizer({ itinerary: { read() { calls++; } } }, message => { status = message; });
  sync.start();
  await sync.schedule();
  assert.equal(calls, 0);
  assert.match(status, /désactivée/);
});
