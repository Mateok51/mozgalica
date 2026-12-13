// Krčmareva procjena (est) i Koje godine? (god): 3 pokušaja sa smjerom i blizinom, bodovi 300/250/200 za pogodak,
// 100/50 po zadnjem pokušaju, odgovori skriveni do otkrivanja, stari unos (jedan broj) i botovi.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const context = vm.createContext({ console, setTimeout, clearTimeout, crypto: require('node:crypto').webcrypto });
vm.runInContext(require('./engine-source.cjs') + '\nthis.createGame=createGame;', context);

function session(kind, bots = 0) {
  let clock = 1000000, seq = 0;
  const pending = new Map();
  const game = context.createGame({ code: 'TEST', plan: [{ t: 'challenge' }, { t: 'challenge' }],
    cfg: { chal: [kind, kind] }, now: () => clock,
    schedule(fn, ms) { const id = ++seq; pending.set(id, { fn, at: clock + ms }); return id; },
    cancel(id) { pending.delete(id); } });
  game.addPlayer('one', 'Ana', 0, false);
  game.addPlayer('two', 'Ivo', 1, false);
  for (let b = 0; b < bots; b++) game.addPlayer('bot' + b, 'Bot' + b, 2 + b, true);
  const input = (id, values) => game.setInput(id, { s: game._G.s, ...values });
  const advance = (ms) => {
    const until = clock + ms;
    for (;;) {
      const next = [...pending].filter(([, v]) => v.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      pending.delete(next[0]); clock = next[1].at; next[1].fn();
    }
    clock = until;
  };
  game.start();
  input('one', { ok: 1 }); input('two', { ok: 1 });
  return { game, input, advance, timeout() { advance(Math.max(0, game._G.endsAt - clock) + 400); } };
}

const fb = (s, id) => JSON.parse(JSON.stringify(s.game.priv(id).nmF));

test('est: 2 zadatka, odgovori skriveni, pogodak iz 1. i 2. pokušaja', () => {
  const s = session('est');
  try {
    const v = s.game.view();
    assert.equal(v.ph, 'num'); assert.equal(v.nm.k, 'est'); assert.equal(v.nm.list.length, 2);
    assert.ok(v.nm.list.every((x) => x.a === undefined), 'točan broj ne ide igračima prije otkrivanja');
    const a = s.game._G.nm.list.map((x) => x.a);
    assert.equal(s.input('one', { i: 0, g: Math.round(a[0] * 1.04) }), true);   // 🎯 iz prvog
    assert.deepEqual(fb(s, 'one')[0].map((x) => x[2]), [3]);
    assert.equal(s.game._p('one').done, false);
    assert.equal(s.input('one', { i: 1, g: Math.round(a[1] * 3) }), true);       // 🧊, treba manje
    assert.deepEqual(Array.from(fb(s, 'one')[1][0]).slice(1), [-1, 0]);
    assert.equal(s.input('one', { i: 1, g: Math.round(a[1] * 0.97) }), true);    // 🎯 iz drugog
    assert.equal(s.game._p('one').done, true);
    assert.ok(!JSON.stringify(s.game.priv('one')).includes('"a"'), 'priv bez točnog broja');
    s.input('two', { r: [null, null] });
    assert.equal(s.game.view().ph, 'numReveal');
    assert.equal(s.game._p('one').gained, 550);
    assert.equal(s.game._p('one').cnt, 2);
    assert.deepEqual(Array.from(s.game.view().P.find((p) => p.id === 'one').np), [300, 250]);
    assert.ok(s.game.view().nm.list.every((x) => Number.isInteger(x.a)));
  } finally { s.game.stop(); }
});

test('god: blizina i bodovi bez pogotka idu po zadnjem pokušaju', () => {
  for (const [off, pts] of [[0, 300], [-2, 300], [2, 300], [3, 100], [-5, 100], [6, 50], [-20, 50], [21, 0]]) {
    const t = session('god');
    try {
      const a = t.game._G.nm.list.map((x) => x.a);
      assert.equal(t.input('one', { r: [a[0] + off], p: 1 }), true);
      t.timeout();
      assert.equal(t.game._p('one').gained, pts, 'pomak ' + off);
    } finally { t.game.stop(); }
  }
  const s = session('god');
  try {
    const a = s.game._G.nm.list.map((x) => x.a);
    s.input('one', { i: 0, g: a[0] - 30 }); s.input('one', { i: 0, g: a[0] + 10 }); s.input('one', { i: 0, g: a[0] + 4 });
    assert.deepEqual(fb(s, 'one')[0].map((x) => [x[1], x[2]]), [[1, 0], [-1, 1], [-1, 2]]);
    s.input('one', { i: 1, g: a[1] + 1 });
    assert.equal(s.game._p('one').done, true);
    s.timeout();
    assert.deepEqual(Array.from(s.game.view().P.find((p) => p.id === 'one').np), [100, 300]);
  } finally { s.game.stop(); }
});

test('num: zadaci redom, najviše 3 pokušaja, bez ponavljanja broja i bez naknadnog prepisivanja', () => {
  const s = session('god');
  try {
    const a = s.game._G.nm.list.map((x) => x.a);
    assert.equal(s.input('one', { i: 1, g: a[1] }), false, 'drugi zadatak tek nakon prvog');
    assert.equal(s.input('one', { i: 0, g: a[0] + 50 }), true);
    assert.equal(s.input('one', { i: 0, g: a[0] + 50 }), false, 'isti broj dvaput');
    assert.equal(s.input('one', { r: [a[0], a[1]] }), false, 'cijeli niz nakon povratne informacije');
    s.input('one', { i: 0, g: a[0] + 40 }); s.input('one', { i: 0, g: a[0] + 30 });
    assert.equal(s.input('one', { i: 0, g: a[0] }), false, 'četvrti pokušaj');
    assert.equal(s.game._p('one').nmA[0].length, 3);
    for (const g of [1.5, -1, '1989', 3000, null]) assert.equal(s.input('two', { i: 0, g }), false, String(g));
    for (const r of [[1.5], [-1], ['1989'], [3000], [1, 2, 3], [[1, 2, 3, 4]], 'x']) assert.equal(s.input('two', { r }), false, JSON.stringify(r));
  } finally { s.game.stop(); }
});

test('num: botovi pogađaju u najviše 3 pokušaja i staju na pogotku', () => {
  let hits = 0, all = 0;
  for (let n = 0; n < 40; n++) {
    const kind = n % 2 ? 'est' : 'god', s = session(kind, 3);
    try {
      s.input('one', { r: [null, null] }); s.input('two', { r: [null, null] });
      for (let t = 0; t < 200 && s.game._G.ph === 'num'; t++) s.advance(250);
      assert.equal(s.game._G.ph, 'numReveal');
      const L0 = s.game._G.nm.list;
      for (let b = 0; b < 3; b++) {
        const rows = s.game._p('bot' + b).nmA;
        assert.equal(rows.length, 2);
        rows.forEach((r, i) => {
          assert.ok(r.length >= 1 && r.length <= 3, JSON.stringify(r));
          all++; if (s.game.view().P.find((p) => p.id === 'bot' + b).np[i] >= 200) hits++;
        });
      }
    } finally { s.game.stop(); }
  }
  if (process.env.NUM_DBG) console.log('pogoci botova', hits, '/', all);
  assert.ok(hits > all * 0.2 && hits < all * 0.9, 'botovi ni savršeni ni beznadni: ' + hits + '/' + all);
});
