import assert from 'node:assert/strict';
import test from 'node:test';
import { initPalaisMap } from '../src/palais-map.js';

class Element {
  constructor() {
    this.dataset = {};
    this.children = [];
    this.listeners = {};
    this.attributes = {};
    this.classList = { toggle() {} };
  }
  addEventListener(type, handler) { this.listeners[type] = handler; }
  setAttribute(name, value) { this.attributes[name] = value; }
  replaceChildren() { this.children = []; }
  append(child) { this.children.push(child); }
  querySelectorAll() { return this.children; }
  click() { this.listeners.click?.(); }
  scrollIntoView() {}
}

test('les salles restent sélectionnables et ajoutables par étage sans WebGL', async () => {
  const ids = ['palais-rooms', 'palais-map', 'palais-detail-title', 'palais-detail-text', 'palais-add',
    'palais-floor-label', 'palais-map-error', 'palais-reset', 'palais-zoom', 'lyon-itinerary-title'];
  const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
  const floors = [0, 1].map(floor => {
    const element = new Element();
    element.dataset.palaisFloor = String(floor);
    return element;
  });
  const originalDocument = globalThis.document, originalWindow = globalThis.window, originalError = console.error;
  const errors = [], added = [];
  globalThis.document = {
    getElementById: id => elements[id],
    querySelectorAll: () => floors,
    createElement: () => new Element()
  };
  globalThis.window = { devicePixelRatio: 1 };
  console.error = (...args) => errors.push(args);
  try {
    await initPalaisMap(name => added.push(name));
    assert.equal(elements['palais-map-error'].hidden, false);
    assert.equal(errors.length, 1);
    assert.equal(elements['palais-add'].disabled, true);
    const corbeille = elements['palais-rooms'].children.find(button => button.textContent === 'Salle de la Corbeille');
    corbeille.click();
    assert.match(elements['palais-detail-text'].textContent, /2026/);
    assert.equal(corbeille.attributes['aria-pressed'], 'true');
    elements['palais-add'].click();
    assert.deepEqual(added, ['Palais de la Bourse — Salle de la Corbeille']);
    floors[1].click();
    assert.equal(elements['palais-add'].disabled, true);
    assert.equal(floors[1].attributes['aria-pressed'], 'true');
    assert(!elements['palais-rooms'].children.some(button => button.textContent === 'Salle de la Corbeille'));
    elements['palais-rooms'].children.find(button => button.textContent === 'Salle Lumière').click();
    elements['palais-add'].click();
    assert.equal(added[1], 'Palais de la Bourse — Salle Lumière');
  } finally {
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
    console.error = originalError;
  }
});
