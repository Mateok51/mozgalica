// Izazov vođi od prihvaćanja do kraja: najava, nadvlačenje konopa, rezultat i nastavak igre.
// Klasični dvoboj (brži točan odgovor) je uklonjen; ovo je jedini dvoboj u igri.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

function game() {
  const box = vm.createContext({ setTimeout, clearTimeout });
  vm.runInContext(require('./engine-source.cjs') + '\nthis.game=createGame({code:"ROPE",noTv:true});', box);
  const g = box.game;
  for (const [id, n] of [['a', 'Ana'], ['b', 'Boris'], ['c', 'Cvita']]) g.addPlayer(id, n, 0, false);
  g.start();
  for (let i = 0; i < 30 && g._G.ph !== 'vote'; i++) g.skip();
  g._p('a').score = 100; g._p('b').score = 900;
  Object.assign(g._G, { ph: 'reveal', s: g._G.s + 1, q: { c: 'x', t: 'x', o: ['1', '2', '3', '4'], a: 0 }, lc: { id: 5, a: 'a', b: 'b', st: 'o', sa: 200, sb: 300, g: 100 } });
  return g;
}

test('accepted leader challenge goes intro → rope → result → game continues', async () => {
  const g = game();
  try {
    assert.equal(g.pactAction('a', { k: 'krCh', yes: true, id: 5 }), true);
    g.skip();
    assert.equal(g._G.ph, 'duelIntro');
    assert.equal(g.view().du.rope, 1, 'the only duel is the rope');
    g.skip();
    assert.equal(g._G.ph, 'rope');
    const v = g.view();
    assert.deepEqual([v.du.a, v.du.b], ['a', 'b']);
    assert.ok(v.rp.list.length > 0);
    const right = g._G.rp.list.map((x) => x[1]);
    g.setInput('a', { s: g._G.s, r: right, p: 1 });
    await new Promise((r) => setTimeout(r, 30));
    const res = g.view();
    assert.equal(res.ph, 'duelResult');
    assert.equal(res.du.w, 'a');
    assert.ok(!('q' in res) && !('cor' in res), 'rope result carries no stale question');
    assert.equal(g._p('a').score + g._p('b').score, 1000, 'points move between the two, none are created');
    assert.ok(g._p('a').score > 100);
    g.skip();
    assert.notEqual(g._G.ph, 'duelResult');
  } finally { g.stop(); }
});

test('the classic duel phase no longer accepts answers', () => {
  const g = game();
  try {
    Object.assign(g._G, { ph: 'duel', du: { a: 'a', b: 'b' } });
    assert.equal(g.setInput('a', { s: g._G.s, c: 0 }), false);
  } finally { g.stop(); }
});
