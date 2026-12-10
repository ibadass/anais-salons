import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile('src/season.js', 'utf8');

function runSeason(date, search = '') {
  let now = date, timer, listener;
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now.getTime()])); }
  }
  const document = {
    title: 'Salons', documentElement: { dataset: {} }, hidden: false,
    addEventListener(name, callback) { if (name === 'visibilitychange') listener = callback; }
  };
  vm.runInNewContext(source, {
    URLSearchParams, Object, Date: Clock, document, location: { search },
    setTimeout(callback, delay) { timer = { callback, delay }; return 1; },
    clearTimeout() {}
  });
  return { document, get timer() { return timer; }, resume(date) { now = date; listener(); } };
}

test('uses local meteorological seasons and refreshes on visibility', () => {
  const months = ['winter','winter','spring','spring','spring','summer','summer','summer','autumn','autumn','autumn','winter'];
  months.forEach((season, month) => {
    const result = runSeason(new Date(2027, month, 1, 12));
    assert.equal(result.document.documentElement.dataset.season, season);
    assert.equal(result.timer.delay, 12 * 60 * 60 * 1000 + 100);
  });
  const result = runSeason(new Date(2027, 1, 28, 23, 59));
  result.resume(new Date(2027, 2, 1, 0, 1));
  assert.equal(result.document.documentElement.dataset.season, 'spring');
});

test('season preview overrides the date without scheduling changes', () => {
  const result = runSeason(new Date(2027, 0, 1), '?season=summer');
  assert.equal(result.document.documentElement.dataset.season, 'summer');
  assert.equal(result.document.title, 'Été · Salons');
  assert.equal(result.timer, undefined);
});
