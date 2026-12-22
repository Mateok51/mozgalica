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
    require('./engine-source.cjs') + '\nthis.game=createGame(' + JSON.stringify(Object.assign({ code: 'TWRU', noTv: true }, opts)) + ');',
    box
  );
  return box.game;
}

test('v226 version strings stay synchronized across sw.js, app.js, and diagnostics.js', () => {
  const sw = read('sw.js').match(/const CACHE = 'mozgalica-v(\d+)';/);
  const app = read('app.js').match(/home-ver">v(\d+)</);
  const diag = read('diagnostics.js').match(/webVersion:\s*'(\d+)'/);
  assert.ok(sw && app && diag, 'version strings must exist');
  assert.equal(sw[1], '226');
  assert.equal(app[1], '226');
  assert.equal(diag[1], '226');
});

test('v226: twists and rush default ON, toggle cleanly in lobby, and expose UI controls', () => {
  const g = makeGame();
  try {
    g.addPlayer('a', 'Ana', 0, false);
    g.addPlayer('b', 'Boris', 1, false);
    assert.equal(g.view().opt.twists, 1);
    assert.equal(g.view().opt.rush, 1);
    g.setOpt('twists', false);
    g.setOpt('rush', false);
    assert.equal(g.view().opt.twists, 0);
    assert.equal(g.view().opt.rush, 0);
    g.start();
    assert.equal(g._G.twAt.size, 0, 'no twists scheduled when disabled');
  } finally {
    g.stop();
  }
  const app = read('app.js');
  assert.ok(app.includes('data-twistsopt') && app.includes('twistsToggle(d)'));
  assert.ok(app.includes('data-rushopt') && app.includes('rushToggle(d)'));
  const pol = read('server/policy.mjs');
  assert.ok(pol.includes("'twists','rush'"));
});

test('v226: twists schedule only in Round 2+ and munja/pljacka/cisto behave properly', () => {
  const g = makeGame({ len: 'std' });
  try {
    g.addPlayer('a', 'Ana', 0, false);
    g.addPlayer('b', 'Boris', 1, false);
    g.start();
    assert.ok(g._G.twAt.size >= 1 && g._G.twAt.size <= 2, 'std schedules twists in R2 and R3');

    // cisto skips power phase
    g._G.tw = 'cisto';
    g._G.bdone = 3;
    g._G.rnd = 2;
    g._G.cats = ['Znanost', 'Film', 'Sport', 'Povijest'];
    g._G.cw = 0;
    g._startPower();
    assert.equal(g._G.ph, 'question', 'cisto should skip power phase');

    // munja uses 10s timer and 2x points
    g._G.tw = 'munja';
    g._G.rmult = 1;
    g._G.q = { c: 'Test', t: 'Q', o: ['A', 'B', 'C', 'D'], a: 0 };
    g._G.ph = 'question';
    g._G.dur = 10000;
    const pa = g._p('a'), pb = g._p('b');
    pa.score = 0; pa.streak = 0; pa.ans = 0; pa.ansMs = 10000; pa.dbl = false;
    pb.score = 1000; pb.streak = 0; pb.ans = 1; pb.ansMs = 5000; pb.dbl = false;
    g._endPhase();
    assert.equal(pa.gained, 1000, 'munja doubles base 500 to 1000');

    // pljacka steals 250 from leader when another player answers fastest
    g._G.tw = 'pljacka';
    g._G.q = { c: 'Test', t: 'Q', o: ['A', 'B', 'C', 'D'], a: 0 };
    g._G.ph = 'question';
    g._G.dur = 16000;
    pa.score = 100; pa.ans = 0; pa.ansMs = 1000; pa.dbl = false; pa.streak = 0;
    pb.score = 2000; pb.ans = 1; pb.ansMs = 1000; pb.dbl = false; pb.streak = 0;
    g._endPhase();
    assert.deepEqual(JSON.parse(JSON.stringify(g.view().tws)), { f: 'b', t: 'a', a: 250 });
    assert.equal(pb.score, 1750);
  } finally {
    g.stop();
  }
});
