'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const engineSrc = require('./engine-source.cjs');

const root = path.resolve(__dirname, '..');

function makeGame() {
  let t = 1000;
  const origNow = Date.now;
  Date.now = () => t;
  const createGame = vm.runInNewContext(engineSrc + '\n;createGame;', {
    Date, Math, Object, Array, String, Number, Set, Map, RegExp, JSON, console,
    setTimeout: () => 1, clearTimeout: () => {}, performance: { now: () => t },
  });
  const g = createGame({ noTv: true, onChange() {} });
  return { g, cleanup: () => { g.stop(); Date.now = origNow; } };
}

test('v218: view() attaches Tavern Director moment (v.mo) on all mini-game reveal phases', () => {
  const { g, cleanup } = makeGame();
  try {
    g.addPlayer('a', 'Ana', 0, false, false);
    g.addPlayer('b', 'Ivo', 1, false, false);
    g.start();
    const G = g._G;
    G.pend = { mo: { t: 'Test', s: 'Opis', a: ['a'], pose: ['happy'], id: 1 } };
    const phases = ['reveal', 'sortReveal', 'linkReveal', 'orderReveal', 'hiloReveal', 'blitzReveal', 'majReveal', 'uljezReveal', 'numReveal', 'svitakReveal', 'fr'];
    // Populate minimal objects so view() can serialize each phase
    G.q = { c: 'Općenito', t: 'Q?', o: ['a', 'b', 'c', 'd'], a: 0 };
    G.so = { a: 'A', b: 'B', items: ['x'], key: [0] };
    G.li = { t: 'T', L: ['l'], R: ['r'], key: [0] };
    G.or = { t: 'T', items: ['a', 'b', 'c', 'd'], key: [0, 1, 2, 3], v: null };
    G.hl = { t: 'T', list: [{ w: 0, a: ['a', 'b'] }] };
    G.bz = { list: [{ t: 'T', a: 1 }] };
    G.mj = { qs: [{ q: 'Q?', o: ['a', 'b', 'c'] }], i: 0, cnt: [1, 1, 0], win: [0, 1] };
    G.ul = { imp: 'a', cat: 'C', terms: [{ w: 'x', ok: 1 }], vt: {}, caught: 0 };
    G.nm = { k: 'est', n: 'Procjena', list: [{ t: 'Q?', u: 'm', a: 100 }] };
    G.sv = { t: 'A [B [C] D]?', l: [{ o: ['1', '2', '3', '4'], a: 0, r: 'c' }, { o: ['1', '2', '3', '4'], a: 0, r: 'b' }, { o: ['1', '2', '3', '4'], a: 0 }] };
    for (const ph of phases) {
      G.ph = ph;
      const v = g.view();
      assert.equal(v.mo && v.mo.t, 'Test', 'expected v.mo to be attached on phase ' + ph);
    }
  } finally { cleanup(); }
});

test('v218: Croatian declension and copy fixes stay intact', () => {
  const eng = fs.readFileSync(path.join(root, 'engine.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const daily = fs.readFileSync(path.join(root, 'daily.js'), 'utf8');
  assert.ok(eng.includes("dupli: 'Duple bodove'"));
  assert.ok(!eng.includes("dupli: 'Dupli bodove'"));
  assert.ok(!eng.includes('Između \' + a + \' i \' + b + \' iskri'));
  assert.ok(!eng.includes('opet prvi reagira'));
  assert.ok(!app.includes("+ ' aktivirani'"));
  assert.ok(app.includes("'5 točnih odgovora zaredom'"));
  assert.ok(!app.includes("Razlika je 9 %, dakle unutar 10 %: +200."));
  assert.ok(!app.includes("Točno +200, do 2 godine +150"));
  assert.ok(daily.includes('u Trivia Tavernu'));
  assert.ok(!daily.includes('u Trivia Taverni'));
});

test('v218: version matches across app.js, sw.js, and diagnostics.js', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const diag = fs.readFileSync(path.join(root, 'diagnostics.js'), 'utf8');
  const a = app.match(/home-ver">v(\d+)<\/span>/);
  const s = sw.match(/const CACHE = 'mozgalica-v(\d+)';/);
  const d = diag.match(/webVersion: '(\d+)'/);
  assert.ok(a && s && d, 'version markers should exist');
  assert.equal(a[1], s[1], 'app.js version matches sw.js');
  assert.equal(d[1], s[1], 'diagnostics.js version matches sw.js');
});
