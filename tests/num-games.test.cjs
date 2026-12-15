// Krčmareva procjena (est) i Koje godine? (god), obična partija (od v207): jedno pitanje, jedan odgovor, bez povratne informacije;
// najbliži +300, drugi +200, treći +100 (jednako udaljeni dijele mjesto); odgovori skriveni do otkrivanja; botovi.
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
const np = (s, id) => Array.from(s.game.view().P.find((p) => p.id === id).np);

test('est: jedno pitanje, jedan odgovor, odgovor skriven, bez smjera i blizine', () => {
  const s = session('est');
  try {
    const v = s.game.view();
    assert.equal(v.ph, 'num'); assert.equal(v.nm.k, 'est'); assert.equal(v.nm.list.length, 1);
    assert.ok(v.nm.list.every((x) => x.a === undefined), 'točan broj ne ide igračima prije otkrivanja');
    const a = s.game._G.nm.list[0].a;
    assert.equal(s.input('one', { i: 0, g: a * 3 }), true);
    assert.deepEqual(fb(s, 'one'), [[[a * 3, 0, -1]]], 'samo moj broj, bez smjera i blizine');
    assert.equal(s.input('one', { i: 0, g: a }), false, 'drugi pokušaj nije dopušten');
    assert.equal(s.game._p('one').done, true);
    assert.ok(!JSON.stringify(s.game.priv('one')).includes('"a"'), 'priv bez točnog broja');
    s.input('two', { i: 0, g: Math.round(a * 1.5) });
    assert.equal(s.game.view().ph, 'numReveal');
    assert.deepEqual(np(s, 'two'), [300]); assert.deepEqual(np(s, 'one'), [200]);
    assert.equal(s.game._p('two').cnt, 1); assert.equal(s.game._p('one').cnt, 0);
    assert.ok(s.game.view().nm.list.every((x) => Number.isInteger(x.a)));
  } finally { s.game.stop(); }
});

test('num: bodovi po poretku blizine, jednako udaljeni dijele mjesto, bez odgovora 0', () => {
  for (const [offs, want] of [
    [[5, -1, 30, 2], [100, 300, 0, 200]],     // udaljenosti 5, 1, 30, 2: mjesta 3., 1., 4., 2.
    [[3, null, -3, 10], [300, 0, 300, 100]],  // dvoje jednako blizu: oboje prvi, sljedeći je treći; bez odgovora 0
  ]) {
    const s = session('god', 2);
    try {
      for (let t = 0; t < 400 && s.game._G.ph !== 'num'; t++) { s.input('one', { ok: 1 }); s.input('two', { ok: 1 }); s.advance(250); }
      assert.equal(s.game._G.ph, 'num');
      const a = s.game._G.nm.list[0].a, ids = ['one', 'two', 'bot0', 'bot1'];
      offs.forEach((o, k) => { if (o !== null) assert.equal(s.input(ids[k], { r: [[a + o]] }), true, ids[k]); });
      if (s.game._G.ph === 'num') s.timeout();
      assert.equal(s.game.view().ph, 'numReveal');
      assert.deepEqual(ids.map((id) => np(s, id)[0] || 0), want, JSON.stringify(offs));
    } finally { s.game.stop(); }
  }
});

test('num: neispravan unos i niz od više brojeva se odbijaju', () => {
  const s = session('god');
  try {
    const a = s.game._G.nm.list[0].a;
    assert.equal(s.input('one', { i: 1, g: a }), false, 'nema drugog zadatka');
    for (const g of [1.5, -1, '1989', 3000, null]) assert.equal(s.input('two', { i: 0, g }), false, String(g));
    for (const r of [[1.5], [-1], ['1989'], [3000], [[1, 2]], [1, 2], 'x']) assert.equal(s.input('two', { r }), false, JSON.stringify(r));
    assert.equal(s.input('one', { i: 0, g: a + 50 }), true);
    assert.equal(s.input('one', { r: [a] }), false, 'nema prepisivanja nakon odgovora');
  } finally { s.game.stop(); }
});

test('num: botovi daju jedan odgovor i ponekad su najbliži', () => {
  let first = 0, all = 0;
  for (let n = 0; n < 40; n++) {
    const kind = n % 2 ? 'est' : 'god', s = session(kind, 3);
    try {
      for (let t = 0; t < 400 && s.game._G.ph !== 'num'; t++) { s.input('one', { ok: 1 }); s.input('two', { ok: 1 }); s.advance(250); }
      assert.equal(s.game._G.ph, 'num');
      const a = s.game._G.nm.list[0].a;
      s.input('one', { r: [[kind === 'god' ? a + 40 : a * 4]] }); s.input('two', { r: [null] });
      for (let t = 0; t < 200 && s.game._G.ph === 'num'; t++) s.advance(250);
      assert.equal(s.game._G.ph, 'numReveal');
      for (let b = 0; b < 3; b++) {
        const rows = s.game._p('bot' + b).nmA;
        assert.equal(rows.length, 1); assert.equal(rows[0].length, 1);
        all++; if (np(s, 'bot' + b)[0] === 300) first++;
      }
    } finally { s.game.stop(); }
  }
  assert.ok(first >= 30 && first <= 80, 'svaki krug barem jedan bot najbliži, ali ne svi: ' + first + '/' + all);
});

