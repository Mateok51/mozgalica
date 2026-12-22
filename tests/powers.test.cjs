const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const context = vm.createContext({ setTimeout, clearTimeout, console });
vm.runInContext(require('./engine-source.cjs') + '\nthis.createGame = createGame;', context);
function resolve({ finale = false, throne = false, shield = false, random = () => 0.5 } = {}) {
  const game = context.createGame({ code: 'TEST', random });
  const ids = ['target', 'a', 'b', 'c', 'd'];
  for (let i = 0; i < ids.length; i++) game.addPlayer(ids[i], ids[i], i, false);
  Object.assign(game._G, { ph: 'power', s: 31, inFinale: finale, throne, endsAt: Date.now() + 12000 });
  for (const id of ids) game._p(id).offers = id === 'target' ? ['stit'] : ['led', 'sluz', 'grick', 'bomba'];
  for (const [i, id] of ids.slice(1).entries()) assert.equal(game.setInput(id, { s: 31, p: ['led','sluz','grick','bomba'][i], t: 'target' }), true);
  assert.equal(game.setInput('target', { s: 31, p: shield ? 'stit' : '' }), true);
  return game;
}
for (const [name, finale, throne] of [['ordinary', false, false], ['pyramid', true, false], ['throne', true, true]]) {
  test(`${name}: at most two attacks affect a player`, () => {
    const game = resolve({ finale, throne });
    try {
      const attacks = game._G.ev.filter(e => e.t === 'target');
      assert.equal(attacks.length, 4);
      assert.equal(game._p('target').fx.length, 2);
      assert.equal(attacks.filter(e => !e.b).length, 2);
      assert.equal(attacks.filter(e => e.b && e.cap).length, 2);
      assert.equal(game._p('target').sh, false);
    } finally { game.stop(); }
  });
  test(`${name}: shield blocks all attacks without invoking the limit`, () => {
    const game = resolve({ finale, throne, shield: true });
    try {
      const attacks = game._G.ev.filter(e => e.t === 'target');
      assert.equal(game._p('target').fx.length, 0);
      assert.equal(attacks.length, 4);
      assert.ok(attacks.every(e => e.b && !e.cap));
      assert.equal(game._p('target').sh, true);
      // odbijanac: svaki napadač dobiva vlastiti napad i obavijest
      for (const [i, id] of ['a', 'b', 'c', 'd'].entries()) {
        assert.deepEqual([...game._p(id).fx], [['led', 'sluz', 'grick', 'bomba'][i]], id);
        assert.ok(attacks.find(e => e.f === id).rb && !attacks.find(e => e.f === id).fz);
        assert.ok(/vratio tvoj napad/.test(game._p(id).note.t), game._p(id).note.t);
      }
    } finally { game.stop(); }
  });
}
test('bounced attack fizzles when the attacker also has a shield or already has two attacks', () => {
  const game = context.createGame({ code: 'TEST', random: () => 0.5 });
  try {
    for (const [i, id] of ['t', 'a', 'b', 'x', 'y'].entries()) game.addPlayer(id, id, i, false);
    Object.assign(game._G, { ph: 'power', s: 31, endsAt: Date.now() + 12000 });
    game._p('t').offers = ['stit']; game._p('a').offers = ['led', 'stit']; game._p('b').offers = ['led', 'sluz', 'bomba']; game._p('x').offers = ['led', 'sluz']; game._p('y').offers = ['grick', 'bomba'];
    assert.equal(game.setInput('t', { s: 31, p: 'stit' }), true);
    // a ima štit i napada t: nema ping-ponga; b napada t, a x i y su ga prije toga već napali dvaput
    assert.equal(game.setInput('a', { s: 31, p: 'stit' }), true);
    assert.equal(game.setInput('x', { s: 31, p: 'led', t: 'b' }), true);
    assert.equal(game.setInput('y', { s: 31, p: 'bomba', t: 'b' }), true);
    assert.equal(game.setInput('b', { s: 31, p: 'sluz', t: 't' }), true);
    const ev = game._G.ev, fromB = ev.find(e => e.f === 'b');
    assert.equal(game._p('t').fx.length, 0);
    assert.ok(game._p('b').fx.length <= 2, 'never more than two effects');
    if (game._p('b').fx.length === 2 && !game._p('b').fx.includes('sluz')) assert.ok(fromB.rb && fromB.fz, 'full attacker: the bounce fizzles');
    else assert.ok(fromB.rb && (fromB.fz || game._p('b').fx.includes('sluz')));
  } finally { game.stop(); }
});
test('attacking a shielded player who has a shield and is attacked by a shielded attacker: no ping-pong', () => {
  const game = context.createGame({ code: 'TEST', random: () => 0.5 });
  try {
    for (const [i, id] of ['t', 'a', 'c'].entries()) game.addPlayer(id, id, i, false);
    Object.assign(game._G, { ph: 'power', s: 31, endsAt: Date.now() + 12000 });
    game._p('t').offers = ['stit']; game._p('a').offers = ['led']; game._p('c').offers = ['stit'];
    game._p('a').sh = false;
    assert.equal(game.setInput('t', { s: 31, p: 'stit' }), true);
    assert.equal(game.setInput('c', { s: 31, p: 'stit' }), true);
    assert.equal(game.setInput('a', { s: 31, p: 'led', t: 't' }), true);
    const e = game._G.ev.find(x => x.f === 'a');
    assert.ok(e.b && e.rb && !e.fz); assert.deepEqual([...game._p('a').fx], ['led']); assert.equal(game._p('t').fx.length, 0);
  } finally { game.stop(); }
});
test('attack selection does not always favour the same join order', () => {
  const low = resolve({ random: () => 0 }), high = resolve({ random: () => 0.999 });
  try {
    const succeeded = game => game._G.ev.filter(e => e.t === 'target' && !e.b).map(e => e.f).sort().join(',');
    assert.notEqual(succeeded(low), succeeded(high));
  } finally { low.stop(); high.stop(); }
});

test('each multiplayer power offer provides both attack and personal choice', () => {
  for (const [finale, throne] of [[false, false], [true, false], [true, true]]) {
    for (const random of [() => 0, () => 0.25, () => 0.5, () => 0.999]) {
      const g = context.createGame({ code: 'TEST', random });
      try {
        g.addPlayer('one', 'Ana', 0, false); g.addPlayer('two', 'Ivo', 1, false);
        Object.assign(g._G, { ph: 'vote', s: 10, bdone: 1, inFinale: finale, throne, endsAt: Date.now() + 10000 });
        g._startPower();
        for (const id of ['one', 'two']) {
          const offers = Array.from(g._p(id).offers);
          assert.equal(offers.length, 3);
          assert.equal(new Set(offers).size, 3);
          const atks = ['led', 'sluz', 'grick', 'bomba', 'zrcalo', 'fitilj', 'ples'];
          assert.ok(offers.some(k => atks.includes(k)));
          // u piramidi vodeći (ovdje oba igrača, jer su izjednačeni) ne dobiva osobnu moć u svakoj ponudi; vidi testove štita niže
          if (!(finale && !throne)) assert.ok(offers.some(k => !atks.includes(k)));
          if (finale) assert.ok(!offers.includes('utjeha'));
        }
      } finally { g.stop(); }
    }
  }
});

test('consolation rewards only a submitted wrong answer and does not turn it correct', () => {
  const g = context.createGame({ code: 'TEST' });
  try {
    for (const [i, id] of ['wrong', 'right', 'silent', 'bettor'].entries()) g.addPlayer(id, id, i, false);
    Object.assign(g._G, { ph: 'question', s: 20, q: { c: 'Kviz', t: 'Pitanje', o: ['A', 'B', 'C', 'D'], a: 1 }, startedAt: Date.now(), endsAt: Date.now() + 20000, dur: 20000 });
    for (const id of ['wrong', 'right', 'silent']) g._p(id).uc = true;
    g._p('bettor').okl = 'wrong';
    g._p('silent').done = true; // simulira istek bez predanog odgovora
    assert.equal(g.view().P.find(p => p.id === 'wrong').uc, 1);
    assert.equal(g.view().P.find(p => p.id === 'wrong').ub, undefined);
    assert.equal(g.setInput('wrong', { s: 20, c: 0, t: 1000 }), true);
    assert.equal(g.setInput('right', { s: 20, c: 1, t: 1000 }), true);
    assert.equal(g.setInput('bettor', { s: 20, c: 1, t: 1000 }), true);
    const byId = id => g.view().P.find(p => p.id === id);
    assert.equal(g._G.ph, 'reveal');
    assert.equal(byId('wrong').g, 0); assert.equal(byId('wrong').ub, 350); assert.equal(byId('wrong').sc, 350);
    assert.equal(byId('right').ub, undefined); assert.ok(byId('right').g > 0);
    assert.equal(byId('silent').ub, undefined); assert.equal(byId('silent').sc, 0);
    assert.equal(g._p('bettor').ob, 0); assert.equal(g._p('bettor').oq, -1);
    assert.equal(g.view().P.find(p => p.id === 'wrong').uc, undefined);
    g._G.ph = 'final'; g.restart(); assert.equal(g._p('wrong').uc, false); assert.equal(g._p('wrong').ub, 0);
  } finally { g.stop(); }
});

test('power selection handles solo play and previous offer exclusions', () => {
  const g = context.createGame({ code: 'TEST', random: () => 0.999 });
  try {
    g.addPlayer('one', 'Ana', 0, false);
    Object.assign(g._G, { ph: 'vote', s: 10, bdone: 1, endsAt: Date.now() + 10000 });
    Object.assign(g._p('one'), { offers: ['oklada'], lastPw: 'dupli' });
    g._startPower();
    const offers = Array.from(g._p('one').offers);
    assert.equal(offers.length, 3); assert.equal(new Set(offers).size, 3);
    assert.ok(offers.every(k => !['led', 'sluz', 'grick', 'bomba', 'oklada'].includes(k)));
    assert.ok(!offers.includes('dupli'));
  } finally { g.stop(); }
});

// Ponuda moći za tri igrača s jasnim poretkom: lead (vodeći), mid, last.
function deal({ finale, lastPw = '', random } = {}) {
  const g = context.createGame(random ? { code: 'TEST', random } : { code: 'TEST' });
  ['lead', 'mid', 'last'].forEach((id, i) => g.addPlayer(id, id, i, false));
  Object.assign(g._G, { ph: 'vote', s: 10, bdone: 1, inFinale: !!finale, throne: false, endsAt: Date.now() + 10000 });
  const steps = { lead: 5, mid: 3, last: 1 }, scores = { lead: 3000, mid: 2000, last: 1000 };
  for (const id of ['lead', 'mid', 'last']) { const p = g._p(id); p.score = scores[id]; p.lastPw = lastPw; if (finale) { p.fu = steps[id]; p.fstep = steps[id]; } }
  g._startPower();
  const offers = Object.fromEntries(['lead', 'mid', 'last'].map((id) => [id, Array.from(g._p(id).offers)]));
  g.stop();
  return offers;
}
const realRandom = Math.random;

test('the shield is never offered right after it was used, in rounds or in the pyramid', () => {
  try {
    for (const finale of [false, true]) for (let i = 0; i < 300; i++) {
      Math.random = realRandom;
      const offers = deal({ finale, lastPw: 'stit' });
      for (const id of ['lead', 'mid', 'last']) assert.ok(!offers[id].includes('stit'), id + ' was offered the shield twice in a row');
    }
  } finally { Math.random = realRandom; }
});

test('the pyramid offers no shield to anyone (a bounced attack would punish the chasers)', () => {
  try {
    for (let i = 0; i < 1000; i++) { Math.random = realRandom; const o = deal({ finale: true }); for (const id of ['lead', 'mid', 'last']) assert.ok(!o[id].includes('stit'), id + ': ' + o[id].join(',')); }
  } finally { Math.random = realRandom; }
});

test('a pyramid leader without a personal power still gets three different attacks to choose from', () => {
  try {
    const offers = deal({ finale: true, lastPw: 'stit' }).lead;
    assert.equal(offers.length, 3);
    assert.equal(new Set(offers).size, 3);
    assert.ok(offers.every((k) => ['led', 'sluz', 'bomba', 'zrcalo', 'fitilj'].includes(k)), offers.join(','));
  } finally { Math.random = realRandom; }
});

test('players behind in the pyramid keep a personal power (double points) in every deal', () => {
  try {
    for (let i = 0; i < 300; i++) {
      Math.random = realRandom;
      const offers = deal({ finale: true });
      for (const id of ['mid', 'last']) assert.ok(offers[id].includes('dupli'), id + ' got no personal power: ' + offers[id].join(','));
    }
  } finally { Math.random = realRandom; }
});

test('outside the pyramid the leader still always gets a personal power', () => {
  try {
    for (let i = 0; i < 300; i++) {
      Math.random = realRandom;
      const offers = deal({ finale: false }).lead;
      assert.ok(offers.some((k) => !['led', 'sluz', 'grick', 'bomba'].includes(k)), offers.join(','));
    }
  } finally { Math.random = realRandom; }
});
