// Krčmarovo prijestolje: tajni ulozi uz poznatu temu (bez napada u finalu) i moć Copy.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const context = vm.createContext({ setTimeout, clearTimeout, console });
vm.runInContext(require('./engine-source.cjs') + '\nthis.createGame = createGame; this.CFG = CFG; this.DATA = DATA;', context);
const mk = (ids, noTv = true) => { const g = context.createGame({ code: 'TEST', noTv }); ids.forEach((id, i) => { g.addPlayer(id, id, i, false); g._p(id).koGot = {}; }); return g; };
const toPhase = (g, ph, max = 30) => { for (let i = 0; i < max && g._G.ph !== ph; i++) g._endPhase(); assert.equal(g._G.ph, ph); };

test('throne: the theme is shown before the stake and the question stays hidden until it starts', () => {
  const g = mk(['a', 'b', 'c']);
  try {
    g._p('a').score = 10000; g._p('b').score = 8000; g._p('c').score = 4000;
    g._throneStart();
    assert.equal(g._G.ph, 'tstart');
    g._endPhase();
    assert.equal(g._G.ph, 'tbet');
    const v = g.view();
    assert.equal(typeof v.th.cat, 'string');
    assert.equal(v.q, undefined, 'No question text or options during the stake phase');
    assert.deepEqual(Array.from(v.th.stk), [0, 0.1, 0.25, 0.5]);
    assert.equal(v.th.cap, 0.25, 'First questions allow at most 25 %');
    assert.equal(g.setInput('a', { s: g._G.s, r: 3 }), false, '50 % is not allowed on question 1');
    assert.equal(g.setInput('a', { s: g._G.s, r: 7 }), false);
    assert.equal(g.setInput('a', { s: g._G.s, r: 2 }), true);
    assert.equal(g.setInput('b', { s: g._G.s, r: 2 }), true);
    assert.ok(g.view().P.every((p) => p.ts === undefined), 'Stakes are hidden');
    g._endPhase();
    assert.equal(g._G.ph, 'question');
    assert.equal(g._p('a').tst, 2500); assert.equal(g._p('b').tst, 2000); assert.equal(g._p('c').tst, 0, 'No choice = no stake');
    assert.equal(g.priv('a').tst, 2500);
  } finally { g.stop(); }
});

test('throne: a correct answer wins the stake 1:1, a wrong one loses it, and every question is worth the same', () => {
  const g = mk(['a', 'b', 'c']);
  try {
    g._p('a').score = 10000; g._p('b').score = 8000; g._p('c').score = 4000;
    g._throneStart(); toPhase(g, 'tbet');
    g.setInput('a', { s: g._G.s, r: 2 }); g.setInput('b', { s: g._G.s, r: 2 });
    g._endPhase();
    const right = g._G.q.a, wrong = (right + 1) % 4;
    Object.assign(g._p('a'), { ans: right, ansMs: 0 }); Object.assign(g._p('b'), { ans: wrong, ansMs: 0 }); Object.assign(g._p('c'), { ans: right, ansMs: 0 });
    g._endPhase();
    assert.equal(g._G.ph, 'reveal');
    assert.equal(g._p('a').score, 10000 + 1500 + 2500);
    assert.equal(g._p('b').score, 8000 - 2000);
    assert.equal(g._p('c').score, 4000 + 1500);
    const v = g.view();
    assert.equal(v.P.find((p) => p.id === 'a').br, 2500);
    assert.equal(v.P.find((p) => p.id === 'b').ts, 2000, 'Stakes are public once the answer is revealed');
  } finally { g.stop(); }
});

test('throne: later questions allow up to 50 %, the last one is not worth double, and there are no powers', () => {
  const g = mk(['a', 'b', 'c']);
  try {
    g._throneStart(); toPhase(g, 'tbet');
    const seen = [];
    for (let q = 1; q <= 5; q++) {
      if (q > 1) toPhase(g, 'tbet');
      assert.equal(g.view().th.q, q);
      seen.push(g.view().th.cap);
      for (const id of ['a', 'b', 'c']) { g._p(id).score = 4000; assert.equal(g.setInput(id, { s: g._G.s, r: 3 }), q >= 3, 'q' + q); }
      toPhase(g, 'question');
      for (const id of ['a', 'b', 'c']) Object.assign(g._p(id), { ans: g._G.q.a, ansMs: 0 });
      g._endPhase();
      assert.equal(g._p('a').gained, 1500, 'every throne question is worth at most ' + 1500);
      if (q === 5) break;
    }
    assert.deepEqual(seen, [0.25, 0.25, 0.5, 0.5, 0.5]);
    assert.equal(context.CFG.thLast, undefined);
  } finally { g.stop(); }
});

test('copy: the copier does not answer, secretly takes another player\'s answer and only learns whose it was at the reveal', () => {
  for (let run = 0; run < 12; run++) {
    const g = mk(['a', 'b', 'c', 'd']);
    try {
      Object.assign(g._G, { ph: 'vote', s: 10, bdone: 1, cats: Object.keys(context.DATA.cats).slice(0, 4), cw: 0, endsAt: Date.now() + 10000 });
      g._startPower();
      assert.equal(g._G.ph, 'power');
      g._p('a').offers = ['copy', 'dupli', 'stit'];
      assert.equal(g.setInput('a', { s: g._G.s, p: 'copy' }), true);
      for (const id of ['b', 'c', 'd']) g.setInput(id, { s: g._G.s, p: '' });
      toPhase(g, 'question');
      assert.equal(g._p('a').done, true, 'The copier is finished at once');
      assert.equal(g.setInput('a', { s: g._G.s, c: 0, t: 100 }), false);
      assert.equal(g.view().P.find((p) => p.id === 'a').cp, 1);
      const picks = { b: 0, c: 1, d: 2 };
      for (const id of ['b', 'c', 'd']) { g._p(id).ans = picks[id]; g._p(id).ansMs = 1000; g._p(id).done = true; }
      g._endPhase();
      assert.equal(g._G.ph, 'reveal');
      const t = g._p('a').cpT;
      assert.ok(['b', 'c', 'd'].includes(t), 'Copies one of the other players');
      assert.equal(g._p('a').ans, picks[t]);
      assert.equal(g._p('a').ansMs, 1000, 'The copy is worth exactly as much as the original');
      assert.equal(g.priv('a').cpt, t, 'The copier is told whose answer it was');
      assert.equal((g.priv('b') || {}).cpt, undefined, 'Nobody else is told');
      assert.ok(!JSON.stringify(g.view()).includes('cpT') && !JSON.stringify(g.view()).includes('cpt'), 'The public view never names the source');
    } finally { g.stop(); }
  }
});

test('copy: only one copier among four players, and never with fewer than three players', () => {
  const g = mk(['a', 'b', 'c', 'd']);
  try {
    Object.assign(g._G, { ph: 'vote', s: 10, bdone: 1, cats: Object.keys(context.DATA.cats).slice(0, 4), cw: 0, endsAt: Date.now() + 10000 });
    g._startPower();
    for (const id of ['a', 'b', 'c']) { g._p(id).offers = ['copy']; assert.equal(g.setInput(id, { s: g._G.s, p: 'copy' }), true); }
    g.setInput('d', { s: g._G.s, p: '' });
    toPhase(g, 'question');
    assert.equal(['a', 'b', 'c'].filter((id) => g._p(id).cp).length, 1, 'The others are told it is taken');
  } finally { g.stop(); }
  for (let i = 0; i < 40; i++) {
    const two = mk(['a', 'b']);
    try {
      Object.assign(two._G, { ph: 'vote', s: 10, bdone: 1, endsAt: Date.now() + 10000 });
      two._startPower();
      for (const id of ['a', 'b']) assert.ok(!two._p(id).offers.includes('copy'));
    } finally { two.stop(); }
  }
});

test('throne: a player with no points stakes nothing but still earns points for a correct answer', () => {
  const g = mk(['a', 'b', 'c']);
  try {
    g._p('a').score = 5000; g._p('b').score = 3000; g._p('c').score = 0;
    g._throneStart(); toPhase(g, 'tbet');
    g.setInput('c', { s: g._G.s, r: 2 });
    toPhase(g, 'question');
    assert.equal(g._p('c').tst, 0);
    for (const id of ['a', 'b', 'c']) Object.assign(g._p(id), { ans: g._G.q.a, ansMs: 0 });
    g._endPhase();
    assert.equal(g._p('c').score, 1500);
  } finally { g.stop(); }
});
