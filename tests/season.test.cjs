const { test } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../season.js');
const d = (y, m, day) => new Date(y, m - 1, day, 12);
test('Božić: od 1. prosinca do Sveta tri kralja', () => {
  for (const x of [d(2026, 12, 1), d(2026, 12, 25), d(2026, 12, 31), d(2027, 1, 1), d(2027, 1, 6)]) assert.equal(S.auto(x), 'bozic', String(x));
  for (const x of [d(2026, 11, 30), d(2027, 1, 7), d(2026, 7, 15)]) assert.notEqual(S.auto(x), 'bozic', String(x));
});
test('Uskrs se računa točno (poznati datumi)', () => {
  assert.equal(S.easter(2025).toDateString(), d(2025, 4, 20).toDateString());
  assert.equal(S.easter(2026).toDateString(), d(2026, 4, 5).toDateString());
  assert.equal(S.easter(2027).toDateString(), d(2027, 3, 28).toDateString());
});
test('Uskrs: tjedan prije do ponedjeljka, inače ništa', () => {
  assert.equal(S.auto(d(2026, 3, 29)), 'uskrs');
  assert.equal(S.auto(d(2026, 4, 6)), 'uskrs');
  assert.equal(S.auto(d(2026, 3, 28)), null);
  assert.equal(S.auto(d(2026, 4, 7)), null);
});
test('Noć vještica: 24. 10. do 1. 11.', () => {
  assert.equal(S.auto(d(2026, 10, 24)), 'vjestice');
  assert.equal(S.auto(d(2026, 11, 1)), 'vjestice');
  assert.equal(S.auto(d(2026, 10, 23)), null);
  assert.equal(S.auto(d(2026, 11, 2)), null);
});
test('Ručni izbor nadjačava datum; off gasi; nepoznato se zanemaruje', () => {
  assert.equal(S.choose(d(2026, 7, 1), 'bozic'), 'bozic');
  assert.equal(S.choose(d(2026, 12, 25), 'off'), null);
  assert.equal(S.choose(d(2026, 12, 25), 'nesto'), 'bozic');
});
