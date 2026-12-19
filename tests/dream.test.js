import assert from 'node:assert/strict';
import test from 'node:test';
import { countdownText, greeting, nextSalon } from '../src/dream.js';

test('l’accueil passe de bonjour à bonsoir à 18 h et revient à 5 h', () => {
  assert.equal(greeting(new Date(2026, 11, 19, 4, 59)), 'Bonsoir Anaïs');
  assert.equal(greeting(new Date(2026, 11, 19, 5, 0)), 'Bonjour Anaïs');
  assert.equal(greeting(new Date(2026, 11, 19, 17, 59)), 'Bonjour Anaïs');
  assert.equal(greeting(new Date(2026, 11, 19, 18, 0)), 'Bonsoir Anaïs');
});

test('le compte à rebours vise le salon en cours ou le plus proche, en jours calendaires', () => {
  const salons = [
    { name: 'Passé', startDate: '2026-11-25', endDate: '2026-11-30' },
    { name: 'Sans date', startDate: null },
    { name: 'Quais du Polar', startDate: '2027-04-02', endDate: '2027-04-04' },
    { name: 'Salon d’hiver', startDate: '2027-01-10' }
  ];
  const lateEvening = new Date(2026, 11, 19, 23, 30);
  assert.deepEqual(nextSalon(salons, lateEvening), { name: 'Salon d’hiver', days: 22, ongoing: false });
  assert.equal(countdownText(nextSalon(salons, new Date(2027, 0, 9, 8))), 'Plus qu’une nuit avant Salon d’hiver.');
  assert.equal(countdownText(nextSalon(salons, new Date(2027, 3, 4, 17))), 'C’est le moment : Quais du Polar t’attend !');
  assert.equal(nextSalon(salons, new Date(2027, 3, 5)), null);
  assert.equal(countdownText(null), 'Quel sera ton prochain salon ?');
});
