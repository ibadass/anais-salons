import assert from 'node:assert/strict';
import test from 'node:test';
import 'fake-indexeddb/auto';
import { createSalonsStorage, maxSalons, validSalons } from '../src/carnet.js';
import { mergeSalonSelection, salonSelection, SelectionLimitError } from '../src/salon-selection.js';

const local = new Map();
globalThis.localStorage = {
  getItem: key => local.get(key) ?? null,
  setItem: (key, value) => local.set(key, value),
  removeItem: key => local.delete(key)
};
globalThis.BroadcastChannel = class {
  addEventListener() {}
  postMessage() {}
  close() {}
};

const personalSalon = index => ({
  id: crypto.randomUUID(), name: `Salon personnel ${index}`, place: 'Paris',
  startDate: '2027-01-01', endDate: null, url: ''
});

test('ajoute les salons valides sans écraser les données et reconnaît les doublons', async () => {
  assert.ok(validSalons(salonSelection));
  const existing = personalSalon(1);
  const manualDuplicate = { ...salonSelection[1], id: crypto.randomUUID(), name: 'Salon du livre d’Etampes' };
  const editedImport = { ...salonSelection[2], name: 'Mon festival préféré' };
  const before = [existing, manualDuplicate, editedImport];
  const storage = createSalonsStorage();
  try {
    await storage.update(() => ({ value: before }));
    assert.equal(await storage.update(mergeSalonSelection), salonSelection.length - 2);
    const saved = await storage.read();
    assert.deepEqual(saved.slice(0, before.length), before);
    assert.equal(saved.length, before.length + salonSelection.length - 2);
    assert.equal(mergeSalonSelection(saved).result, 0);
  } finally { storage.close(); }
});

test('ne modifie rien si la sélection dépasse la limite', async () => {
  const existing = Array.from({ length: maxSalons - salonSelection.length + 1 }, (_, index) => personalSalon(index));
  const storage = createSalonsStorage();
  try {
    await storage.update(() => ({ value: existing }));
    await assert.rejects(storage.update(mergeSalonSelection), SelectionLimitError);
    assert.deepEqual(await storage.read(), existing);
    assert.equal(mergeSalonSelection(existing.slice(1)).value.length, maxSalons);
  } finally { storage.close(); }
});
