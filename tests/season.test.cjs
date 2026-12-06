const { test } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../season.js');
const d = (y, m, day) => new Date(y, m - 1, day, 12);

test('Svaki dan u godini ima temu (nikad prazno), za više godina', () => {
  for (const y of [2025, 2026, 2027, 2028]) {
    for (let t = d(y, 1, 1); t.getFullYear() === y; t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 12)) {
      assert.ok(S.SEASONS[S.auto(t)], String(t));
    }
  }
});
test('Blagdani po datumu', () => {
  const cases = [
    [d(2026, 12, 31), 'novagodina'], [d(2027, 1, 1), 'novagodina'], [d(2027, 1, 2), 'novagodina'],
    [d(2026, 12, 1), 'bozic'], [d(2026, 12, 25), 'bozic'], [d(2026, 12, 30), 'bozic'], [d(2027, 1, 3), 'bozic'], [d(2027, 1, 6), 'bozic'],
    [d(2026, 2, 10), 'valentinovo'], [d(2026, 2, 14), 'valentinovo'],
    [d(2026, 2, 15), 'fasnik'], [d(2026, 2, 17), 'fasnik'],
    [d(2026, 3, 29), 'uskrs'], [d(2026, 4, 6), 'uskrs'],
    [d(2026, 5, 28), 'drzavnost'], [d(2026, 5, 30), 'drzavnost'],
    [d(2026, 10, 24), 'vjestice'], [d(2026, 11, 1), 'vjestice']
  ];
  for (const [date, want] of cases) assert.equal(S.auto(date), want, String(date));
});
test('Granice blagdana: dan prije i poslije nisu blagdan', () => {
  assert.notEqual(S.auto(d(2026, 2, 9)), 'valentinovo');
  assert.notEqual(S.auto(d(2026, 2, 18)), 'fasnik');
  assert.notEqual(S.auto(d(2026, 3, 28)), 'uskrs');
  assert.notEqual(S.auto(d(2026, 4, 7)), 'uskrs');
  assert.notEqual(S.auto(d(2026, 5, 27)), 'drzavnost');
  assert.notEqual(S.auto(d(2026, 5, 31)), 'drzavnost');
  assert.notEqual(S.auto(d(2026, 10, 23)), 'vjestice');
  assert.notEqual(S.auto(d(2026, 11, 2)), 'vjestice');
  assert.notEqual(S.auto(d(2027, 1, 7)), 'bozic');
});
test('Godišnja doba kad nema blagdana', () => {
  assert.equal(S.auto(d(2026, 1, 20)), 'zima');
  assert.equal(S.auto(d(2026, 3, 19)), 'zima');
  assert.equal(S.auto(d(2026, 3, 20)), 'proljece');
  assert.equal(S.auto(d(2026, 6, 20)), 'proljece');
  assert.equal(S.auto(d(2026, 6, 21)), 'ljeto');
  assert.equal(S.auto(d(2026, 8, 15)), 'ljeto');
  assert.equal(S.auto(d(2026, 9, 22)), 'ljeto');
  assert.equal(S.auto(d(2026, 9, 23)), 'jesen');
  assert.equal(S.auto(d(2026, 11, 20)), 'jesen');
});
test('Uskrs se računa točno (poznati datumi)', () => {
  assert.equal(S.easter(2025).toDateString(), d(2025, 4, 20).toDateString());
  assert.equal(S.easter(2026).toDateString(), d(2026, 4, 5).toDateString());
  assert.equal(S.easter(2027).toDateString(), d(2027, 3, 28).toDateString());
});
test('Ručni izbor nadjačava datum; off gasi; nepoznato se zanemaruje', () => {
  assert.equal(S.choose(d(2026, 7, 1), 'bozic'), 'bozic');
  assert.equal(S.choose(d(2026, 12, 25), 'off'), null);
  assert.equal(S.choose(d(2026, 12, 25), 'nesto'), 'bozic');
  assert.equal(S.choose(d(2026, 7, 1), 'auto'), 'ljeto');
});
test('Popis tema za izbornik: blagdani i godišnja doba, sve s oznakom i ikonom', () => {
  const list = S.list();
  assert.equal(list.length, 11);
  assert.equal(list.filter((x) => x.kind === 'holiday').length, 7);
  assert.equal(list.filter((x) => x.kind === 'season').length, 4);
  for (const x of list) { assert.ok(x.key && x.label && x.icon); assert.ok(S.SEASONS[x.key].flakes.length >= 3); }
});
test('Postavka se pamti i vraća na automatiku', () => {
  const mem = {};
  const doc = { documentElement: { dataset: {} }, body: { appendChild() {} }, getElementById: () => null, querySelector: () => null, createElement: () => ({ style: { setProperty() {} }, appendChild() {}, dataset: {}, setAttribute() {} }), addEventListener() {} };
  const win = { document: doc, localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } }, location: { search: '' }, navigator: {}, innerWidth: 390, matchMedia: () => ({ matches: true }) };
  S.start(win);
  assert.equal(S.pref(), 'auto');
  S.set('ljeto'); assert.equal(mem.mz_season, 'ljeto'); assert.equal(S.pref(), 'ljeto'); assert.equal(doc.documentElement.dataset.season, 'summer');
  S.set('off'); assert.equal(mem.mz_season, 'off'); assert.equal(doc.documentElement.dataset.season, undefined);
  S.set('auto'); assert.equal('mz_season' in mem, false); assert.equal(S.pref(), 'auto');
  S.set('nepoznato'); assert.equal('mz_season' in mem, false);
});
