// Pitanja s isječkom (clip): format YouTube ID-a, kratki raspon i ispravan točan odgovor.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'data', 'questions.js'), 'utf8');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(src + ';this.DATA = DATA;', ctx);
const clips = [];
for (const [cat, list] of Object.entries(ctx.DATA.cats)) for (const q of list) if (q.clip) clips.push({ cat, q });

test('postoji barem jedan isječak i svi su u kategoriji Film i TV', () => {
  assert.ok(clips.length >= 1);
  for (const { cat } of clips) assert.equal(cat, 'Film i TV');
});

test('YouTube ID je točno 11 znakova i raspon je kratak (do 10 s)', () => {
  for (const { q } of clips) {
    assert.match(q.clip.v, /^[A-Za-z0-9_-]{11}$/);
    assert.ok(Number.isInteger(q.clip.s) && Number.isInteger(q.clip.e), 'cijeli brojevi');
    assert.ok(q.clip.s >= 0 && q.clip.e > q.clip.s && q.clip.e - q.clip.s <= 10, q.q);
  }
});

test('oznaka oblika je samo r: "p" (okomiti video) ili je nema', () => {
  for (const { q } of clips) {
    assert.ok(q.clip.r === undefined || q.clip.r === 'p', q.q);
    assert.deepEqual(Object.keys(q.clip).filter((k) => !['v', 's', 'e', 'r'].includes(k)), [], 'nepoznato polje u isječku');
  }
});

test('svako pitanje s isječkom ima 4 odgovora i ispravan indeks', () => {
  for (const { q } of clips) {
    assert.equal(q.o.length, 4);
    assert.ok(Number.isInteger(q.a) && q.a >= 0 && q.a < 4);
    assert.equal(new Set(q.o).size, 4, 'odgovori moraju biti različiti');
  }
});

test('tekst pitanja s isječkom nije duplikat drugog pitanja u kategoriji', () => {
  const texts = ctx.DATA.cats['Film i TV'].map((q) => q.q);
  assert.equal(new Set(texts).size, texts.length);
});

test('server dopušta postavke cm i clips (prije je cm bio odbijen)', async () => {
  const { controlAllowed } = await import('../server/policy.mjs');
  assert.equal(controlAllowed('setOpt', ['clips', true]), true);
  assert.equal(controlAllowed('setOpt', ['clips', 'da']), false);
  assert.equal(controlAllowed('setOpt', ['cm', false]), true);
});
