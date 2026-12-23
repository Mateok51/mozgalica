'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const engineSrc = require('./engine-source.cjs');

const root = path.resolve(__dirname, '..');

function makeClockGame(opts = {}) {
  let t = 1000;
  const timers = new Map();
  let nextId = 1;
  const origNow = Date.now;
  const origSet = global.setTimeout;
  const origClr = global.clearTimeout;
  Date.now = () => t;
  global.setTimeout = (fn, ms) => { const id = nextId++; timers.set(id, { fn, at: t + Math.max(0, ms || 0) }); return id; };
  global.clearTimeout = (id) => timers.delete(id);
  const createGame = vm.runInNewContext(engineSrc + '\n;createGame;', { Date, Math, Object, Array, String, Number, Set, Map, RegExp, JSON, console, setTimeout: global.setTimeout, clearTimeout: global.clearTimeout, performance: { now: () => t } });
  const g = createGame({ noTv: true, onChange() {}, ...opts });
  const advance = (ms) => {
    const end = t + ms;
    while (true) {
      let best = null, bid = null;
      for (const [id, x] of timers) if (x.at <= end && (!best || x.at < best.at)) { best = x; bid = id; }
      if (!best) break;
      timers.delete(bid);
      t = best.at;
      best.fn();
    }
    t = end;
  };
  const cleanup = () => { g.stop(); Date.now = origNow; global.setTimeout = origSet; global.clearTimeout = origClr; };
  return { g, advance, cleanup };
}

test('v216: link mini-game rejects duplicate right-side indices', () => {
  const { g, cleanup } = makeClockGame({ opt: { mg: ['link'] } });
  try {
    g.addPlayer('a', 'Ana', 0, false, false);
    g.addPlayer('b', 'Ivo', 1, false, false);
    g.start();
    const G = g._G;
    G.ph = 'link';
    G.li = { t: 'Spoji', L: ['A', 'B', 'C'], R: ['1', '2', '3'], key: [0, 1, 2] };
    G.s = 99;
    g._p('a').done = false;
    assert.equal(g.setInput('a', { s: 99, r: [0, 0, 1] }), false);
    assert.equal(g.setInput('a', { s: 99, r: [0, -1, 0] }), false);
    assert.equal(g.setInput('a', { s: 99, r: [0, -1, 2], p: 1 }), true);
    assert.equal(g.setInput('a', { s: 99, r: [0, 1, 2] }), true);
  } finally { cleanup(); }
});

test('v216: syncPeers does not permanently cache rejected input payloads', () => {
  const { g, cleanup } = makeClockGame();
  try {
    g.addPlayer('a', 'Ana', 0, false, false);
    g.addPlayer('b', 'Ivo', 1, false, false);
    g.start();
    const G = g._G;
    G.ph = 'reveal'; G.s = 50;
    const pa = g._p('a'), pb = g._p('b');
    pa.done = false; pb.done = false;
    pa.lastIn = '';
    // Open leader challenge forces krCanGo(a) to false
    G.lc = { st: 'o', a: 'a', b: 'b', id: 1, sa: 150, sb: 300 };
    const snap = [{ pid: 'a', name: 'Ana', av: 0, in: { s: 50, ok: 1 } }, { pid: 'b', name: 'Ivo', av: 1 }];
    g.syncPeers(snap);
    assert.equal(pa.done, false);
    // Decline challenge and resend the exact same snapshot
    assert.equal(g.pactAction('a', { k: 'krCh', id: 1, yes: false }), true);
    g.syncPeers(snap);
    assert.equal(pa.done, true);
  } finally { cleanup(); }
});

test('v216: mutual copy in 5-player game cannot deadlock both players', () => {
  const { g, cleanup } = makeClockGame();
  try {
    ['a', 'b', 'c', 'd', 'e'].forEach((id, i) => g.addPlayer(id, 'P' + i, i, false, false));
    g.start();
    const G = g._G;
    G.ph = 'power'; G.inFinale = false; G.s = 10;
    const pa = g._p('a'), pb = g._p('b');
    pa.offers = ['copy', 'dupli']; pb.offers = ['copy', 'dupli'];
    pa.pw = { k: 'copy', t: 'b' };
    pb.pw = { k: 'copy', t: 'a' };
    g._endPhase();
    assert.equal(pa.cp && pb.cp, 0, 'both players must never end up copying each other');
  } finally { cleanup(); }
});

test('v216: Throne finale keeps higher-scoring disconnected leader ahead of tiebreaker winner', () => {
  const { g, cleanup } = makeClockGame({ opt: { end: 'throne' } });
  try {
    g.addPlayer('a', 'Leader', 0, false, false);
    g.addPlayer('b', 'Two', 1, false, false);
    g.addPlayer('c', 'Three', 2, false, false);
    g.start();
    const G = g._G;
    G.inFinale = true; G.throne = true; G.tq = 5; G.ph = 'reveal'; G.tieWin = 'b';
    g._p('a').score = 5000; g._p('a').on = false;
    g._p('b').score = 4000; g._p('b').on = true;
    g._p('c').score = 4000; g._p('c').on = true;
    // Call finish() directly via throneEnd path with tieWin already set
    g._endPhase();
    const v = g.view();
    assert.equal(v.ph, 'final');
    assert.equal(v.win, 'a');
    assert.equal(G.finalRank[0], 'a');
  } finally { cleanup(); }
});

test('v216: daily msToNext handles EU DST spring-forward (23h) and fall-back (25h) days', () => {
  const dailySrc = fs.readFileSync(path.join(root, 'daily.js'), 'utf8');
  const win = { addEventListener() {}, location: { hash: '' } };
  const doc = { getElementById() { return null; }, addEventListener() {} };
  const sandbox = { window: win, document: doc, localStorage: { getItem() { return null; }, setItem() {} }, Date, Math, Object, Array, String, Number, RegExp, JSON, console, setTimeout, clearTimeout, setInterval, clearInterval };
  vm.runInNewContext(dailySrc, sandbox);
  const { msToNext } = win.MZ_DAILY._test;
  // 2026-03-29 00:00 CET = 2026-03-28 23:00 UTC (23h day in Europe/Zagreb)
  assert.equal(msToNext(Date.UTC(2026, 2, 28, 23, 0, 0)), 23 * 3600e3);
  // 2026-10-25 00:00 CEST = 2026-10-24 22:00 UTC (25h day in Europe/Zagreb)
  assert.equal(msToNext(Date.UTC(2026, 9, 24, 22, 0, 0)), 25 * 3600e3);
  // Regular winter day (24h)
  assert.equal(msToNext(Date.UTC(2026, 0, 10, 23, 0, 0)), 24 * 3600e3);
});
