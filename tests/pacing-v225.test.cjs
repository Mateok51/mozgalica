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
    require('./engine-source.cjs') + '\nthis.game=createGame(' + JSON.stringify(Object.assign({ code: 'PACE', noTv: true }, opts)) + ');',
    box
  );
  return box.game;
}

test('v225 version strings stay synchronized across sw.js, app.js, and diagnostics.js', () => {
  const sw = read('sw.js').match(/const CACHE = 'mozgalica-v(\d+)';/);
  const app = read('app.js').match(/home-ver">v(\d+)</);
  const diag = read('diagnostics.js').match(/webVersion:\s*'(\d+)'/);
  assert.ok(sw && app && diag, 'version strings must exist');
  assert.equal(sw[1], '225');
  assert.equal(app[1], '225');
  assert.equal(diag[1], '225');
});

test('v225: PLAN and makePlan carry clear round names and escalating multipliers', () => {
  const eng = read('engine.js');
  assert.ok(eng.includes("title: 'Runda 1 · Zagrijavanje'"));
  assert.ok(eng.includes("title: 'Runda 2 · Zaplet'"));
  assert.ok(eng.includes("title: 'Runda 3 · Završni zalet'"));
  assert.ok(eng.includes('mults: [1, 1.5]'));
  assert.ok(eng.includes('mults: [1, 1.25, 1.5]'));
  assert.ok(eng.includes('mults: [1, 1.25, 1.5, 1.75]'));
  assert.ok(eng.includes('moveChal: 0'));
  assert.ok(eng.includes('thMaxByQ: [1000, 1250, 1500, 1500, 2000]'));
  assert.ok(eng.includes('thCap: [0.25, 0.25, 0.5, 0.5, 0.75]'));
});

test('v225: round 1 offers only basic powers, round multiplier and streak bonus apply', () => {
  const g = makeGame({ len: 'std' });
  try {
    g.addPlayer('a', 'Ana', 0, false);
    g.addPlayer('b', 'Boris', 1, false);
    g.start();
    assert.equal(g._G.rnd, 1);
    assert.equal(g._G.rmult, 1);

    // Trigger power offer in round 1 (after first question)
    g._G.bdone = 1;
    g._startPower();
    const basic = new Set(['led', 'sluz', 'pola', 'stit', 'utjeha']);
    for (const p of [g._p('a'), g._p('b')]) {
      for (const k of p.offers || []) {
        assert.ok(basic.has(k), `round 1 offered non-basic power: ${k}`);
      }
    }

    // Verify streak bonus (+150 on 3rd consecutive correct, +250 on 4th+)
    const pa = g._p('a');
    pa.streak = 2;
    pa.score = 0;
    g._G.rmult = 1.5;
    g._G.q = { c: 'Test', t: 'Q', o: ['A', 'B', 'C', 'D'], a: 0 };
    g._G.ph = 'question';
    g._G.dur = 20000;
    pa.ans = 0;
    pa.ansMs = 20000; // ratio = 0 => base 500 * 1.5 = 750
    pa.dbl = false;
    g._endPhase();
    assert.equal(pa.streak, 3);
    assert.equal(pa.stBonus, 150);
    assert.equal(pa.gained, 750 + 150);
    assert.equal(pa.score, 900);
  } finally {
    g.stop();
  }
});

test('v225: challenges are ordered from calm to intense and never moved mid-round', () => {
  const g = makeGame({ len: 'std' });
  try {
    g.addPlayer('a', 'Ana', 0, false);
    g.addPlayer('b', 'Boris', 1, false);
    g.start();
    const pl = g._plan();
    // Challenges must always sit immediately before the next round intro or finale
    for (let i = 0; i < pl.length; i++) {
      if (pl[i].t === 'challenge') {
        assert.ok(pl[i + 1] && (pl[i + 1].t === 'intro' || pl[i + 1].t === 'finale'), 'challenge must close its round');
      }
    }
    const tier = { sort: 1, link: 1, order: 1, hilo: 2, maj: 2, blitz: 3 };
    const ch = g._G.chal;
    for (let i = 1; i < ch.length; i++) {
      assert.ok((tier[ch[i]] || 2) >= (tier[ch[i - 1]] || 2), `challenge order should escalate: ${ch.join(',')}`);
    }
  } finally {
    g.stop();
  }
});
