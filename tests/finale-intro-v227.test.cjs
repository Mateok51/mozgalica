const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

function makeGame(opts = {}) {
  const box = vm.createContext({ setTimeout, clearTimeout });
  vm.runInContext(
    require('./engine-source.cjs') + '\nthis.game=createGame(' + JSON.stringify(Object.assign({ code: 'FINB', noTv: true }, opts)) + ');',
    box
  );
  return box.game;
}

test('v227 version strings stay synchronized across sw.js, app.js, and diagnostics.js', () => {
  const sw = read('sw.js').match(/const CACHE = 'mozgalica-v(\d+)';/);
  const app = read('app.js').match(/home-ver">v(\d+)</);
  const diag = read('diagnostics.js').match(/webVersion:\s*'(\d+)'/);
  assert.ok(sw && app && diag, 'version strings must exist');
  assert.equal(sw[1], '227');
  assert.equal(app[1], '227');
  assert.equal(diag[1], '227');
});

test('v227: both Pyramid and Throne modes show a 2.8s finale intro before finale starts', () => {
  for (const [end, title] of [['pyr', 'Veliko finale'], ['throne', 'Krčmarovo prijestolje']]) {
    const g = makeGame({ len: 'std', end });
    try {
      g.addPlayer('a', 'Ana', 0, false);
      g.addPlayer('b', 'Boris', 1, false);
      g.start();
      const pl = g._plan();
      const fi = pl.findIndex((it) => it.t === 'finale');
      assert.ok(fi >= 1, `${end} plan must contain finale`);
      const prev = pl[fi - 1];
      assert.equal(prev.t, 'intro');
      assert.equal(prev.fin, 1);
      assert.equal(prev.title, title);
      // Enter that intro item directly via endPhase walk
      g._G.pi = fi - 2;
      g._endPhase();
      assert.equal(g._G.ph, 'intro');
      assert.equal(g._G.intro.t, title);
      assert.equal(g._G.dur, 2800);
    } finally {
      g.stop();
    }
  }
});
