import assert from 'node:assert/strict';
import test from 'node:test';
import { daysBetween, findOverlaps, formatTimeRange, parseTime, sortChronologically } from '../src/time.js';
import { validFavorites, validLyon, validMontreuil, validPersonalSteps } from '../src/itinerary-storage.js';
import { normalizeSalonFields, salonDays, validPins, validSalons } from '../src/carnet.js';
import { dayText } from '../src/itinerary-text.js';
import { onReminderChange, recordBackup, recordChange, reminderDue, snoozeReminder } from '../src/backup-reminder.js';

const id = n => `00000000-0000-4000-8000-00000000000${n}`;
const step = (n, fields = {}) => ({ id: id(n), date: '2027-04-02', name: `Étape ${n}`, time: null, ...fields });

test('parses times, sorts timed steps first and flags only known overlaps', () => {
  assert.equal(parseTime('14:30'), 870);
  assert.equal(parseTime('14H30'), 870);
  assert.equal(parseTime('25:00'), null);
  const steps = [step(1), step(2, { time: '14:30', duration: 30 }), step(3, { time: '14:00', duration: 60 }), step(4, { time: '16:00' })];
  assert.deepEqual(sortChronologically(steps).map(item => item.id), [id(3), id(2), id(4), id(1)]);
  const overlaps = findOverlaps(steps, item => item.id);
  assert.deepEqual([...overlaps.keys()].sort(), [id(2), id(3)]);
  assert.equal(findOverlaps([step(1, { time: '10:00', duration: 30 }), step(2, { time: '10:30', duration: 30 })], item => item.id).size, 0);
  assert.equal(formatTimeRange(steps[1]), '14 h 30 – 15 h 00');
});

test('lists the days of a salon and keeps orphan step dates reachable', () => {
  assert.deepEqual(daysBetween('2027-03-30', '2027-04-02'), ['2027-03-30', '2027-03-31', '2027-04-01', '2027-04-02']);
  const salon = { startDate: '2027-04-02', endDate: '2027-04-03' };
  const days = salonDays(salon, [step(1, { date: '2027-05-01' })]);
  assert.deepEqual(days, [
    { value: '2027-04-02', outside: false }, { value: '2027-04-03', outside: false }, { value: '2027-05-01', outside: true }
  ]);
  assert.deepEqual(salonDays({ startDate: null, endDate: null }, []), []);
});

test('validates extended steps while staying compatible with older ones', () => {
  const extended = step(1, { time: '10:00', duration: 30, note: 'n', ref: 'palais:atrium', kind: 'event', place: 'Salle', sourceUrl: 'https://example.test/', verifiedOn: '2027-03-01' });
  assert.ok(validLyon([extended]) && validPersonalSteps([extended]));
  assert.ok(validLyon([step(1, { time: '10:00' })]));
  for (const bad of [{ duration: 0 }, { duration: undefined }, { sourceUrl: 'javascript:alert(1)' }, { verifiedOn: '2027-02-30' }, { unknown: 1 }, { note: '' }]) {
    assert.equal(validLyon([step(1, bad)]), false, JSON.stringify(bad));
  }
  assert.equal(validLyon([step(1, { date: '2027-05-01' })]), false);
  assert.ok(validPersonalSteps([step(1, { date: '2027-05-01' })]));
  const stand = { key: 'k', date: '2026-11-28', name: 'Espace', floor: 0, standId: 'A', time: null };
  assert.ok(validMontreuil([stand, { key: 'free', date: '2026-11-28', name: 'Libre', time: '10:00', duration: 20 }]));
  assert.equal(validMontreuil([{ ...stand, standId: undefined }]), false);
  assert.equal(validMontreuil([{ ...stand, floor: undefined }]), false);
});

test('validates salons, favorites and pins', () => {
  const salon = { id: id(1), name: 'Salon', place: '', startDate: '2027-03-19', endDate: null, url: '' };
  assert.ok(validSalons([salon]));
  assert.equal(validSalons([{ ...salon, endDate: '2027-03-18' }]), false);
  assert.equal(validSalons([{ ...salon, startDate: null, endDate: '2027-03-18' }]), false);
  assert.equal(validSalons([{ ...salon, endDate: '2027-05-30' }]), false);
  assert.equal(validSalons([salon, salon]), false);
  assert.throws(() => normalizeSalonFields({ name: '  ', place: '' }), /nom/);
  assert.throws(() => normalizeSalonFields({ name: 'A', startDate: '2027-03-19', endDate: '2027-03-10' }), /fin/);
  assert.throws(() => normalizeSalonFields({ name: 'A', url: 'ftp://x' }), /http/);
  assert.deepEqual(normalizeSalonFields({ name: ' A ', place: ' B ', startDate: '', url: '' }), { name: 'A', place: 'B', startDate: null, endDate: null, url: '' });
  assert.ok(validFavorites([{ id: id(1), name: 'A', ref: 'x' }, { id: id(2), name: 'B', note: 'n' }]));
  assert.equal(validFavorites([{ id: id(1), name: 'A', ref: 'x' }, { id: id(2), name: 'B', ref: 'x' }]), false);
  assert.ok(validPins([{ id: id(1), label: 'Scène', page: 1, x: 0, y: 1 }]));
  assert.equal(validPins([{ id: id(1), label: 'Scène', page: 1, x: 1.2, y: 0.5 }]), false);
});

test('builds a shareable day text without notes by default and without inventing missing data', () => {
  const steps = [step(1, { time: '14:00', duration: 30, note: 'privée', kind: 'event' }), step(2)];
  const text = dayText({ salonName: 'Salon', date: '2027-04-02', steps, reference: item => item.id === id(2) ? 'Niveau 1' : null });
  assert.match(text, /^Salon — vendredi 2 avril 2027/);
  assert.match(text, /1\. 14 h 00 – 14 h 30 · Étape 1/);
  assert.match(text, /Événement saisi par toi, à vérifier/);
  assert.match(text, /2\. Heure non précisée · Étape 2\n {3}Niveau 1/);
  assert.doesNotMatch(text, /privée/);
  assert.match(dayText({ salonName: 'Salon', date: '2027-04-02', steps, includeNotes: true }), /Note : privée/);
});

test('reminds to back up only after enough changes or time, and can be snoozed', () => {
  const values = new Map();
  const store = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const day = 24 * 60 * 60 * 1000, start = Date.UTC(2027, 0, 1);
  let notifications = 0;
  const stop = onReminderChange(() => { notifications++; });
  assert.equal(reminderDue(store, start), false);
  for (let i = 0; i < 4; i++) recordChange(store, start);
  assert.equal(reminderDue(store, start), false);
  assert.equal(reminderDue(store, start + 15 * day), true);
  recordChange(store, start);
  assert.equal(reminderDue(store, start), false);
  for (let i = 0; i < 5; i++) recordChange(store, start);
  assert.equal(reminderDue(store, start), true);
  snoozeReminder(store, start);
  assert.equal(reminderDue(store, start + day), false);
  assert.equal(reminderDue(store, start + 8 * day), true);
  recordBackup(store, start);
  assert.equal(reminderDue(store, start + 30 * day), false);
  assert.ok(notifications > 0);
  stop();
});
