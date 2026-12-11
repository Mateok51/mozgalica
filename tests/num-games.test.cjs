// Procjena (est) i Koje godine? (god): bodovanje po blizini, odgovori skriveni do otkrivanja, djelomični unos.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const context = vm.createContext({ console, setTimeout, clearTimeout, crypto: require('node:crypto').webcrypto });
vm.runInContext(require('./engine-source.cjs') + '\nthis.createGame=createGame;', context);

function session(kind) {
  let clock = 1000000, seq = 0;
  const pending = new Map();
  const game = context.createGame({ code: 'TEST', plan: [{ t: 'challenge' }, { t: 'challenge' }],
    cfg: { chal: [kind, kind] }, now: () => clock,
    schedule(fn, ms) { const id = ++seq; pending.set(id, { fn, at: clock + ms }); return id; },
    cancel(id) { pending.delete(id); } });
  game.addPlayer('one', 'Ana', 0, false);
  game.addPlayer('two', 'Ivo', 1, false);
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
  return { game, input, timeout() { advance(Math.max(0, game._G.endsAt - clock) + 400); } };
}

test('est: within 10 % = 200, within 25 % = 100, further = 0; answers hidden until reveal', () => {
  const s = session('est');
  try {
    assert.equal(s.game.view().ph, 'num');
    const v = s.game.view();
    assert.equal(v.nm.k, 'est');
    assert.equal(v.nm.list.length, 3);
    assert.ok(v.nm.list.every((x) => x.a === undefined), 'answer must not reach players before reveal');
    const a = s.game._G.nm.list.map((x) => x.a);
    assert.equal(s.input('one', { r: [Math.round(a[0] * 1.09)], p: 1 }), true);
    assert.equal(s.game._p('one').done, false);
    assert.equal(s.input('one', { r: [Math.round(a[0] * 1.09), Math.round(a[1] * 0.8), Math.round(a[2] * 2)] }), true);
    assert.equal(s.input('two', { r: [null, null, null] }), true);
    assert.equal(s.game.view().ph, 'numReveal');
    assert.equal(s.game._p('one').gained, 300);
    assert.equal(s.game._p('two').gained, 0);
    const me = s.game.view().P.find((p) => p.id === 'one');
    assert.deepEqual(Array.from(me.np), [200, 100, 0]);
    assert.ok(s.game.view().nm.list.every((x) => Number.isInteger(x.a)));
  } finally { s.game.stop(); }
});

test('god: graded points (0:200, 2:150, 5:100, 10:50, 11:0); partial answers count on timeout', () => {
  const s = session('god');
  try {
    const a = s.game._G.nm.list.map((x) => x.a);
    assert.equal(s.input('one', { r: [a[0], a[1] + 3], p: 1 }), true);
    s.timeout();
    assert.equal(s.game.view().ph, 'numReveal');
    assert.equal(s.game._p('one').gained, 300);
    assert.equal(s.game._p('one').cnt, 1);
  } finally { s.game.stop(); }
  for (const [off, pts] of [[0, 200], [-2, 150], [2, 150], [3, 100], [-5, 100], [6, 50], [-10, 50], [11, 0]]) {
    const t = session('god');
    try {
      const a = t.game._G.nm.list.map((x) => x.a);
      assert.equal(t.input('one', { r: [a[0] + off], p: 1 }), true);
      t.timeout();
      assert.equal(t.game._p('one').gained, pts, 'pomak ' + off);
    } finally { t.game.stop(); }
  }
});

test('num: invalid input is rejected', () => {
  const s = session('god');
  try {
    for (const r of [[1.5], [-1], ['1989'], [3000], [1, 2, 3, 4], 'x']) assert.equal(s.input('one', { r }), false, JSON.stringify(r));
  } finally { s.game.stop(); }
});

test('data: every est/god item is a positive integer with a question', () => {
  const ctx = vm.createContext({});
  vm.runInContext(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'data', 'questions.js'), 'utf8') + '\nthis.D = DATA;', ctx);
  assert.ok(ctx.D.est.length >= 20 && ctx.D.god.length >= 20);
  for (const x of ctx.D.est) assert.ok(x.q && Number.isInteger(x.a) && x.a > 0 && x.u, JSON.stringify(x));
  for (const x of ctx.D.god) assert.ok(x.q && Number.isInteger(x.a) && x.a > 0 && x.a <= new Date().getFullYear(), JSON.stringify(x));
  assert.equal(new Set(ctx.D.est.map((x) => x.q)).size, ctx.D.est.length);
  assert.equal(new Set(ctx.D.god.map((x) => x.q)).size, ctx.D.god.length);
});
