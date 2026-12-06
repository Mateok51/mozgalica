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

test('copy: the copier picks the target, does not answer, and only the copier learns whose answer it was', () => {
  for (const [pickT, answers, expectAns] of [['c', { b: 0, c: 1, d: 2 }, 1], ['d', { b: 0, c: 1, d: 3 }, 3], ['b', { b: 2, c: 1, d: 0 }, 2]]) {
    const g = mk(['a', 'b', 'c', 'd']);
    try {
      Object.assign(g._G, { ph: 'vote', s: 10, bdone: 1, cats: Object.keys(context.DATA.cats).slice(0, 4), cw: 0, endsAt: Date.now() + 10000 });
      g._startPower();
      assert.equal(g._G.ph, 'power');
      g._p('a').offers = ['copy', 'dupli', 'stit'];
      assert.equal(g.setInput('a', { s: g._G.s, p: 'copy' }), false, 'A target is required');
      assert.equal(g.setInput('a', { s: g._G.s, p: 'copy', t: 'a' }), false, 'Cannot copy yourself');
      assert.equal(g.setInput('a', { s: g._G.s, p: 'copy', t: pickT }), true);
      for (const id of ['b', 'c', 'd']) g.setInput(id, { s: g._G.s, p: '' });
      toPhase(g, 'question');
      assert.equal(g._p('a').done, true, 'The copier is finished at once');
      assert.equal(g.setInput('a', { s: g._G.s, c: 0, t: 100 }), false);
      assert.equal(g.view().P.find((p) => p.id === 'a').cp, 1);
      assert.equal(g.priv('a').cps, pickT, 'The copier sees their own choice');
      assert.equal((g.priv('b') || {}).cps, undefined, 'Nobody else does');
      assert.ok(g.view().ev.every((e) => e.t === undefined), 'The cast does not name the target');
      for (const id of ['b', 'c', 'd']) { g._p(id).ans = answers[id]; g._p(id).ansMs = 1000; g._p(id).done = true; }
      g._endPhase();
      assert.equal(g._G.ph, 'reveal');
      assert.equal(g._p('a').cpT, pickT);
      assert.equal(g._p('a').ans, expectAns);
      assert.equal(g._p('a').ansMs, 1000, 'The copy is worth exactly as much as the original');
      assert.equal(g.priv('a').cpt, pickT);
      assert.ok(!JSON.stringify(g.view()).includes('cpT') && !JSON.stringify(g.view()).includes('cpt') && !JSON.stringify(g.view()).includes('cps'), 'The public view never names the source');
    } finally { g.stop(); }
  }
});

test('copy: if the target did not answer, the copier gets nothing', () => {
  const g = mk(['a', 'b', 'c', 'd']);
  try {
    Object.assign(g._G, { ph: 'vote', s: 10, bdone: 1, cats: Object.keys(context.DATA.cats).slice(0, 4), cw: 0, endsAt: Date.now() + 10000 });
    g._startPower();
    g._p('a').offers = ['copy']; g.setInput('a', { s: g._G.s, p: 'copy', t: 'b' });
    for (const id of ['b', 'c', 'd']) g.setInput(id, { s: g._G.s, p: '' });
    toPhase(g, 'question');
    g._p('c').ans = 1; g._p('c').ansMs = 500; g._p('d').ans = 2; g._p('d').ansMs = 500;
    g._endPhase();
    assert.equal(g._p('a').ans, -1);
    assert.equal(g._p('a').gained, 0);
    assert.equal(g.priv('a').cpt, '');
  } finally { g.stop(); }
});

test('copy: one copier among four players, never with fewer than three players', () => {
  const g = mk(['a', 'b', 'c', 'd']);
  try {
    Object.assign(g._G, { ph: 'vote', s: 10, bdone: 1, cats: Object.keys(context.DATA.cats).slice(0, 4), cw: 0, endsAt: Date.now() + 10000 });
    g._startPower();
    for (const id of ['a', 'b', 'c']) { g._p(id).offers = ['copy']; assert.equal(g.setInput(id, { s: g._G.s, p: 'copy', t: 'd' }), true); }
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

test('copy: offered to everyone whose category vote lost, but limited per player', () => {
  const mkVote = (bdone = 5) => {
    const g = mk(['a', 'b', 'c', 'd']);
    ['a', 'b', 'c', 'd'].forEach((id, k) => { g._p(id).score = [9000, 6000, 4000, 2000][k]; });
    Object.assign(g._G, { ph: 'vote', s: 10, bdone, cats: Object.keys(context.DATA.cats).slice(0, 4), cw: 0, endsAt: Date.now() + 10000 });
    g._p('a').vote = 1; g._p('b').vote = 1; g._p('c').vote = 0; g._p('d').vote = -1;
    return g;
  };
  const seen = { a: 0, b: 0, c: 0, d: 0 };
  for (let i = 0; i < 600; i++) { const g = mkVote(); try { g._startPower(); for (const id of Object.keys(seen)) if (g._p(id).offers.includes('copy')) seen[id]++; } finally { g.stop(); } }
  assert.ok(seen.a > 0 && seen.a < 300, 'even the leader gets it when their category lost: ' + seen.a);
  assert.ok(seen.b > 0 && seen.b < 300, 'a loser of the vote sometimes (not usually) gets it: ' + seen.b);
  assert.equal(seen.c, 0, 'the winner of the vote never gets it');
  assert.equal(seen.d, 0, 'someone who did not vote never gets it');
  // isti igrač: najviše dvaput po igri i nikad u dva pitanja zaredom
  const g = mkVote(1);
  try {
    const at = [];
    for (let q = 1; q <= 60; q++) { g._G.bdone = q; g._startPower(); if (g._p('b').offers.includes('copy')) at.push(q); }
    assert.ok(at.length <= 2, 'at most two offers per player: ' + at);
    assert.ok(at.every((q, i) => i === 0 || q - at[i - 1] >= 2), 'never in consecutive questions: ' + at);
  } finally { g.stop(); }
  let many = 0;
  for (let i = 0; i < 300; i++) { const h = mkVote(1); try { for (let q = 1; q <= 9; q++) { h._G.bdone = q; h._startPower(); } if ((h._p('b').cpOffers || 0) === 2) many++; } finally { h.stop(); } }
  assert.ok(many > 0, 'a player can be offered it more than once in a game');
});

test('throne: a finished secret task is not shown again on every throne question', () => {
  const g = mk(['a', 'b', 'c']);
  try {
    g._p('a').score = 9000; g._p('b').score = 8000; g._p('c').score = 4000;
    g._p('a').kb = -200;   // ostatak propalog zadatka s običnog pitanja
    g._p('a').kt = { kind: 'st3', n: 1, line: 'x', win: 300, loss: 200, from: 0 };
    g._G.inFinale = false;
    g._throneStart();
    assert.equal(g._p('a').kb, 0);
    toPhase(g, 'reveal');
    assert.ok(g.view().P.every((p) => !p.kb), 'No task chip in the throne reveal');
  } finally { g.stop(); }
});

test('throne: leftover bonus chips from the last normal question are not shown in throne reveals', () => {
  const g = mk(['a', 'b', 'c']);
  try {
    g._p('a').score = 9000; g._p('b').score = 8000; g._p('c').score = 4000;
    // ostaci s običnog pitanja: tajni bonus, rivalski prijenos, bonus dogovora i oklada
    Object.assign(g._p('a'), { xb: 300, rx: -200, tb: 150, betRes: 100 });
    g._G.inFinale = false;
    g._throneStart();
    toPhase(g, 'reveal');
    const a = g.view().P.find((p) => p.id === 'a');
    assert.ok(!a.xb && !a.rx && !a.tb && !a.br, 'No stale bonus chips in the throne reveal: ' + JSON.stringify({ xb: a.xb, rx: a.rx, tb: a.tb, br: a.br }));
  } finally { g.stop(); }
});
