import assert from 'node:assert/strict';
import test from 'node:test';
import { initPalaisMap } from '../src/palais-map.js';
import { eventsByDay, formatSlot, palais2026Days, palais2026Rooms } from '../src/palais-2026.js';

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
  const ids = ['palais-rooms', 'palais-map', 'palais-detail', 'palais-detail-title', 'palais-detail-text', 'palais-practical', 'palais-add',
    'palais-floor-label', 'palais-map-error', 'palais-reset', 'palais-zoom', 'lyon-itinerary-title', 'palais-2026'];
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
    assert.equal(elements['palais-practical'].hidden, true);
    assert.equal(elements['palais-2026'].hidden, true);
    const corbeille = elements['palais-rooms'].children.find(button => button.textContent === 'Salle de la Corbeille');
    corbeille.click();
    assert.equal(elements['palais-practical'].hidden, false);
    assert.match(elements['palais-detail-text'].textContent, /2026/);
    assert.equal(corbeille.attributes['aria-pressed'], 'true');
    assert.equal(elements['palais-2026'].hidden, false);
    assert.match(elements['palais-2026'].children[0].textContent, /Librairie et dédicaces/);
    assert(elements['palais-2026'].children.some(child => /Les 132 auteurs et autrices/.test(child.children?.[0]?.textContent)));
    elements['palais-add'].click();
    assert.deepEqual(added, ['Palais de la Bourse — Salle de la Corbeille']);
    floors[1].click();
    assert.equal(elements['palais-add'].disabled, true);
    assert.equal(elements['palais-practical'].hidden, true);
    assert.equal(floors[1].attributes['aria-pressed'], 'true');
    assert(!elements['palais-rooms'].children.some(button => button.textContent === 'Salle de la Corbeille'));
    elements['palais-rooms'].children.find(button => button.textContent === 'Salle Ampère').click();
    assert.equal(elements['palais-practical'].hidden, false);
    const programme = elements['palais-2026'].children.at(-1);
    assert.match(programme.children[0].textContent, /10 rendez-vous/);
    elements['palais-rooms'].children.find(button => button.textContent === 'Salle Lumière').click();
    assert.match(elements['palais-2026'].children[0].textContent, /Espace jeunesse/);
    elements['palais-add'].click();
    assert.equal(added[1], 'Palais de la Bourse — Salle Lumière');
  } finally {
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
    console.error = originalError;
  }
});

test('le programme 2026 du Palais est trié par jour, sans chevauchement dans une même salle', () => {
  const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  assert.deepEqual(eventsByDay('ampere').map(day => day.label), ['Vendredi 3 avril', 'Samedi 4 avril', 'Dimanche 5 avril']);
  for (const roomId of Object.keys(palais2026Rooms)) {
    for (const { day, events } of eventsByDay(roomId)) {
      assert(Object.hasOwn(palais2026Days, day), `${roomId} : jour hors festival ${day}`);
      events.slice(1).forEach((event, index) => {
        const previous = events[index];
        assert(minutes(event.start) >= minutes(previous.end ?? previous.start), `${roomId} : ${previous.title} chevauche ${event.title}`);
      });
    }
  }
  assert.deepEqual(eventsByDay('atrium'), []);
  assert.equal(formatSlot({ start: '09:30', end: '11:00' }), '9 h 30 – 11 h');
  assert.equal(formatSlot({ start: '19:00' }), '19 h');
});
