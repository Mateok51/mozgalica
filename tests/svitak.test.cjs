// Zapečaćeni svitak: tri pečata iznutra prema van, odgovor sloja tek nakon odabira (priv), bodovi 100/150/250 + 100,
// botovi, otkrivanje i oblik sadržaja (DATA.svitak).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const context = vm.createContext({ console, setTimeout, clearTimeout, crypto: require('node:crypto').webcrypto });
vm.runInContext(require('./engine-source.cjs') + '\nthis.createGame=createGame; this.svStage=svStage; this.HOWTO=HOWTO; this.CHALLENGES=CHALLENGES;', context);
const DATA = new Function(fs.readFileSync(path.join(__dirname, '..', 'data', 'questions.js'), 'utf8') + ';return DATA')();

function session(bots = 0) {
  let clock = 1000000, seq = 0;
  const pending = new Map();
  const game = context.createGame({ code: 'TEST', plan: [{ t: 'challenge' }], cfg: { chal: ['svitak'] }, now: () => clock,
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
  return { game, input, advance };
}
const sf = (s, id) => JSON.parse(JSON.stringify(s.game.priv(id).svF));

test('svitak je mini-igra s uputom', () => {
  assert.ok(context.CHALLENGES.includes('svitak'));
  assert.equal(context.HOWTO.svitak.n, 'Zapečaćeni svitak');
});

test('pečati se otvaraju redom, odgovor sloja tek nakon odabira', () => {
  const s = session();
  try {
    const v = s.game.view();
    assert.equal(v.ph, 'svitak');
    assert.equal(v.sv.ln, 3);
    assert.equal(v.sv.l, undefined, 'ponuđeni i točni odgovori ne idu u javni pogled');
    const l = s.game._G.sv.l;
    let f = sf(s, 'one');
    assert.equal(f.i, 0); assert.equal(f.h.length, 0); assert.equal(f.o.length, 4);
    assert.equal(f.t, v.sv.t);
    assert.ok(!JSON.stringify(s.game.priv('one')).includes(l[1].o[l[1].a]) || l[0].o.includes(l[1].o[l[1].a]), 'sljedeći sloj ostaje skriven');
    assert.equal(s.input('one', { i: 1, c: 0 }), false, 'ne preskače pečat');
    assert.equal(s.input('one', { i: 0, c: 4 }), false);
    assert.equal(s.input('one', { i: 0, c: l[0].a }), true);
    f = sf(s, 'one');
    assert.equal(f.i, 1); assert.deepEqual(f.h[0], [l[0].a, 1, l[0].o[l[0].a]]);
    assert.ok(f.t.includes('{' + l[0].r + '}'), 'otvoreni pečat je zamijenjen odgovorom');
    assert.equal(f.t.split('[').length, 2, 'ostaje jedan pečat');
    const wrong = (l[1].a + 1) % 4;
    assert.equal(s.input('one', { i: 1, c: wrong }), true);
    f = sf(s, 'one');
    assert.deepEqual(f.h[1], [wrong, 0, l[1].o[l[1].a]]);
    assert.ok(!f.t.includes('['), 'zadnji sloj je cijelo pitanje');
    assert.ok(f.t.includes('{' + l[1].r + '}'), 'svitak se odmotava i nakon pogrešnog odgovora');
    assert.equal(s.game._p('one').done, false);
    assert.equal(s.input('one', { i: 1, c: 0 }), false, 'odabir se ne mijenja');
    assert.equal(s.input('one', { i: 2, c: l[2].a }), true);
    assert.equal(s.game._p('one').done, true);
    s.input('two', { i: 0, c: l[0].a }); s.input('two', { i: 1, c: l[1].a }); s.input('two', { i: 2, c: l[2].a });
    const r = s.game.view();
    assert.equal(r.ph, 'svitakReveal');
    assert.equal(s.game._p('one').gained, 100 + 250);
    assert.equal(s.game._p('two').gained, 600);
    const one = r.P.find((p) => p.id === 'one');
    assert.deepEqual(Array.from(one.sp), [100, 0, 250]); assert.equal(one.k, 2);
    assert.equal(r.sv.l.length, 3); assert.ok(r.sv.l.every((x) => Number.isInteger(x.a) && x.o.length === 4));
  } finally { s.game.stop(); }
});

test('botovi odgovaraju, isteklo vrijeme boduje otvorene pečate', () => {
  const s = session(3);
  try {
    const l = s.game._G.sv.l;
    s.input('one', { i: 0, c: l[0].a });
    s.advance(80000);
    const G = s.game._G;
    assert.ok(['svitakReveal', 'svitakReveal'].includes(s.game.view().ph) || G.ph !== 'svitak', 'faza je završila');
    assert.equal(s.game._p('one').svP[0], 100);
    for (let b = 0; b < 3; b++) assert.equal(s.game._p('bot' + b).svA.length, 3);
    assert.equal(s.game._p('two').gained, 0);
  } finally { s.game.stop(); }
});

test('svStage zamjenjuje iznutra prema van', () => {
  const l = [{ r: 'A' }, { r: 'B' }, {}];
  assert.equal(context.svStage('x [y [z] w] v?', l, 0), 'x [y [z] w] v?');
  assert.equal(context.svStage('x [y [z] w] v?', l, 1), 'x [y {A} w] v?');
  assert.equal(context.svStage('x [y [z] w] v?', l, 2), 'x {B} v?');
  assert.equal(context.svStage('x [y [z] w] v?', l, 3), 'x {B} v?');
});

test('sadržaj: dvije ugniježđene zagrade, tri sloja, četiri različita odgovora', () => {
  assert.ok(DATA.svitak.length >= 30);
  const seen = new Set();
  for (const x of DATA.svitak) {
    assert.match(x.t, /^[^[\]{}]*\[[^[\]{}]*\[[^[\]{}]+\][^[\]{}]*\][^[\]{}]*\?$/, x.t);
    assert.ok(x.t.length <= 140, 'predugo: ' + x.t);
    assert.equal(x.l.length, 3, x.t);
    x.l.forEach((y, i) => {
      assert.equal(y.o.length, 4, x.t); assert.equal(new Set(y.o).size, 4, x.t);
      assert.ok(Number.isInteger(y.a) && y.a >= 0 && y.a < 4, x.t);
      assert.ok(y.o.every((o) => typeof o === 'string' && o.length > 0 && o.length <= 30 && !/[[\]{}]/.test(o)), x.t);
      if (i < 2) assert.ok(typeof y.r === 'string' && y.r.length > 0 && y.r.length <= 30 && !/[[\]{}]/.test(y.r), x.t);
    });
    const fin = context.svStage(x.t, x.l, 2).replace(/[{}]/g, '');
    assert.ok(!seen.has(fin), 'dvaput isto pitanje: ' + fin); seen.add(fin);
  }
});
