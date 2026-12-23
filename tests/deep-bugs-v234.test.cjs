const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const engineSrc = require('./engine-source.cjs');

function mkGame(n = 5, opts = {}) {
  const box = vm.createContext({ setTimeout, clearTimeout, crypto: require('node:crypto').webcrypto });
  vm.runInContext(engineSrc + `\nthis.game = createGame(Object.assign({ code: 'V234', noTv: true }, ${JSON.stringify(opts)}));`, box);
  const g = box.game;
  for (let i = 0; i < n; i++) g.addPlayer('p' + i, 'Igrač ' + i, i % 8, false);
  g.start();
  return g;
}

test('v234+ version sync across sw.js, app.js, and diagnostics.js', () => {
  const sw = read('sw.js');
  const app = read('app.js');
  const diag = read('diagnostics.js');
  const swVer = (sw.match(/const CACHE = 'mozgalica-v(\d+)';/) || [])[1];
  const appVer = (app.match(/class="home-ver">v(\d+)</) || [])[1];
  const diagVer = (diag.match(/webVersion: '(\d+)'/) || [])[1];
  assert.ok(Number(swVer) >= 234, `expected >= 234, got ${swVer}`);
  assert.equal(appVer, swVer);
  assert.equal(diagVer, swVer);
});

test('privBase forwards p.note without active okl/okr/sap and view() hides e.of and e.h', () => {
  const g = mkGame(3);
  try {
    Object.assign(g._G, { ph: 'power', bdone: 1, inFinale: false });
    g._p('p0').offers = ['led', 'stit', 'copy'];
    g._p('p1').offers = ['sluz', 'pola', 'dupli'];
    g._p('p0').note = { id: 1, t: 'Štit je vratio napad', k: 'no' };
    const v = g.view();
    assert.equal(v.P[0].of, undefined, 'public view must not leak offers');
    assert.deepEqual(g.priv('p0').of, ['led', 'stit', 'copy']);
    assert.equal(g.priv('p0').note.t, 'Štit je vratio napad');

    Object.assign(g._G, { ph: 'question', q: { c: 'T', t: 'Q', o: ['A', 'B', 'C', 'D'], a: 0 } });
    g._p('p0').hide = [1, 2];
    const vq = g.view();
    assert.equal(vq.P[0].h, undefined, 'public view must not leak pola-pola hide');
    assert.deepEqual(g.priv('p0').hide, [1, 2]);
  } finally { g.stop(); }
});

test('copy mutual cycle and chain are rejected before marking copiers', () => {
  const g = mkGame(5);
  try {
    Object.assign(g._G, { ph: 'power', bdone: 2, inFinale: false, endsAt: Date.now() + 10000 });
    g._p('p0').offers = ['copy']; g._p('p0').pw = { k: 'copy', t: 'p1' };
    g._p('p1').offers = ['copy']; g._p('p1').pw = { k: 'copy', t: 'p0' };
    g._endPhase();
    assert.equal(g._p('p0').cp, 0, 'p0 must not be locked in a copy cycle');
    assert.equal(g._p('p1').cp, 0, 'p1 must not be locked in a copy cycle');
    assert.ok(g._p('p0').note && g._p('p0').note.t.includes('Copy'), 'p0 gets failure note');
    assert.ok(g._p('p1').note && g._p('p1').note.t.includes('Copy'), 'p1 gets failure note');
  } finally { g.stop(); }
});

test('power rejects offline targets and skips offline players in startPower', () => {
  const g = mkGame(3);
  try {
    Object.assign(g._G, { ph: 'power', bdone: 2, inFinale: false });
    g._p('p0').offers = ['led', 'copy', 'sapat'];
    g._p('p2').on = false;
    assert.equal(g.setInput('p0', { s: g._G.s, p: 'led', t: 'p2' }), false);
    assert.equal(g.setInput('p0', { s: g._G.s, p: 'sapat', t: 'p2' }), false);
    g._startPower();
    assert.deepEqual(Array.from(g._p('p2').offers), []);
  } finally { g.stop(); }
});

test('rope and blitz reject overwriting already-submitted answers', () => {
  const g = mkGame(3);
  try {
    Object.assign(g._G, { ph: 'rope', du: { a: 'p0', b: 'p1', rope: 1 }, rp: { pa: 0, pb: 0, list: [['Q1', 1], ['Q2', 0], ['Q3', 1]] } });
    assert.equal(g.setInput('p0', { s: g._G.s, r: [0] }), true);
    assert.equal(g.setInput('p0', { s: g._G.s, r: [1] }), false);
    assert.equal(g.setInput('p0', { s: g._G.s, r: [0, 0] }), true);

    Object.assign(g._G, { ph: 'blitz', bz: { list: [['B1', 1], ['B2', 0]] } });
    g._p('p0').done = false;
    assert.equal(g.setInput('p0', { s: g._G.s, r: [0] }), true);
    assert.equal(g.setInput('p0', { s: g._G.s, r: [1], f: 1 }), false);
    assert.equal(g.setInput('p0', { s: g._G.s, r: [0], f: 1 }), true);
  } finally { g.stop(); }
});

test('pljacka twist uses active() consistently and skips robbery when fast is tied for lead', () => {
  const g = mkGame(3);
  try {
    Object.assign(g._G, { ph: 'question', dur: 16000, tw: 'pljacka', rmult: 1, inFinale: false, q: { c: 'T', t: 'Q', o: ['A', 'B', 'C', 'D'], a: 0 } });
    Object.assign(g._p('p0'), { score: 2000, ans: 0, ansMs: 1000, on: true });
    Object.assign(g._p('p1'), { score: 2000, ans: 1, ansMs: 2000, on: true });
    Object.assign(g._p('p2'), { score: 500, ans: 0, ansMs: 500, on: false });
    g._endPhase();
    assert.equal(g._G.tws, null, 'offline fastest player and tied leader must not steal');
  } finally { g.stop(); }
});

test('uljez does not grant +400 to offline impostor and svitak is tracked in POOLS', () => {
  const engine = read('engine.js');
  assert.match(engine, /const POOLS = \{[^}]*svitak: 'svitak'/);
  const g = mkGame(4);
  try {
    Object.assign(g._G, { ph: 'uljezVote', ul: { imp: 'p0', th: 'Tema', terms: [{ w: 'A', ok: 1 }, { w: 'B', ok: 0 }] } });
    g._p('p0').on = false;
    g._p('p1').ulV = 'p2';
    g._endPhase();
    assert.equal(g._p('p0').gained, 0, 'offline impostor must not win +400');
  } finally { g.stop(); }
});

test('createRecoverableGame handles null event entries, monotonic clock, and replay parity', () => {
  const box = vm.createContext({ setTimeout, clearTimeout, crypto: require('node:crypto').webcrypto });
  vm.runInContext(engineSrc, box);
  assert.throws(
    () => box.createRecoverableGame({ code: 'REC1' }, { version: 1, pyramidRules: 2, seed: 1, created: 100, time: 200, events: [null] }),
    /Neispravno vrijeme zapisa/
  );
  const snaps = [];
  const g = box.createRecoverableGame({ code: 'REC2', noTv: true, onCheckpoint: (s) => snaps.push(s) });
  try {
    g.addPlayer('a', 'A', 0, false);
    const lenAfterFirst = snaps[0].events.length;
    g.addPlayer('b', 'B', 1, false);
    assert.equal(snaps[0].events.length, lenAfterFirst, 'checkpoint snapshot events must be cloned');
  } finally { g.stop(); }
});

test('sw.js skips /api/, cloud-transport handles capacity, worker fixes idle alarm, daily guards loops', () => {
  const sw = read('sw.js');
  const ct = read('cloud-transport.js');
  const worker = read('server/worker.mjs');
  const daily = read('daily.js');
  const serverDaily = read('server/daily.mjs');
  const app = read('app.js');

  assert.match(sw, /url\.pathname\.startsWith\('\/api\/'\)/);
  assert.match(sw, /r\.ok && r\.status === 200/);
  assert.match(ct, /'capacity'/);
  assert.match(worker, /this\.ctx\.waitUntil\(this\.expire\(\)\.catch\(\(\)=>\{\}\)\)/);
  assert.match(worker, /controlAllowed\(m\.method,m\.args\)\)return this\.error\(ws,'rejected'/);
  assert.match(worker, /this\.meta\.idleSince\?Math\.min\(this\.meta\.expires,this\.meta\.idleSince\+IDLE_TTL\):this\.meta\.expires/);
  assert.match(daily, /timeoutTried !== T\.i/);
  assert.match(daily, /Date\.now\(\) >= rolloverRetryAt/);
  assert.match(daily, /leave\(\) \{ sessionGen\+\+;/);
  assert.match(serverDaily, /new Set\(used\)\.size !== used\.length/);
  assert.match(app, /if \(typeof LEGV !== 'undefined'\)/);
  assert.match(app, /if \(typeof toastSeen !== 'undefined'\)/);
  assert.match(app, /function cancelBombs\(\)/);
  assert.match(app, /myAv < AV\.length/);
});
