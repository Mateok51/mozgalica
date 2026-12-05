// Pitanja sa slikom (kadar iz filma, img): ispravan YouTube ID i kadar, 4 različita odgovora, bez starih isječaka.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'data', 'questions.js'), 'utf8');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(src + ';this.DATA = DATA;', ctx);
const imgs = [];
for (const [cat, list] of Object.entries(ctx.DATA.cats)) for (const q of list) if (q.img) imgs.push({ cat, q });

test('postoji barem jedno pitanje sa slikom i nema starih isječaka (clip)', () => {
  assert.ok(imgs.length >= 1);
  for (const list of Object.values(ctx.DATA.cats)) for (const q of list) assert.equal(q.clip, undefined, 'video isječci su uklonjeni: ' + q.q);
});

test('slika je Commons datoteka (s autorom i slobodnom licencom) ili YouTube kadar', () => {
  for (const { q } of imgs) {
    if (q.img.cm !== undefined) {
      assert.deepEqual(Object.keys(q.img).sort(), q.img.fit ? ['by', 'cm', 'fit', 'lic'] : ['by', 'cm', 'lic'], q.q);
      assert.ok(q.img.fit === undefined || q.img.fit === 'contain' || q.img.fit === 'logo', 'fit: ' + q.q);
      assert.match(q.img.cm, /^[0-9a-f]\/[0-9a-f]{2}\/[^/]+\.(jpe?g|png|svg)$/i, q.q);
      assert.match(q.img.lic, /^(Public domain|CC0|CC BY(-SA)? [0-9.]+)$/, q.q);
      // Autor je obavezan samo uz CC BY (javna domena i CC0 ga ne traže)
      assert.ok(q.img.by.length <= 60 && (!/^CC BY/.test(q.img.lic) || q.img.by.trim().length > 0), 'autor: ' + q.q);
    } else {
      assert.deepEqual(Object.keys(q.img).sort(), q.img.z !== undefined ? ['f', 'v', 'z'] : ['f', 'v'], q.q);
      assert.ok(q.img.z === undefined || (typeof q.img.z === 'number' && q.img.z > 1 && q.img.z <= 1.4), 'zoom: ' + q.q);
      assert.match(q.img.v, /^[A-Za-z0-9_-]{11}$/);
      assert.ok(['hqdefault', 'hq1', 'hq2', 'hq3', 'sd1', 'sd2', 'sd3', 'maxres1', 'maxres2', 'maxres3'].includes(q.img.f), q.q);
    }
  }
});

test('ista slika se ne koristi dvaput', () => {
  const keys = imgs.map(({ q }) => q.img.cm || q.img.v + '/' + q.img.f);
  assert.equal(new Set(keys).size, keys.length);
});

test('pitanja sa slikom su kratka (raspored na mobitelu)', () => {
  for (const { q } of imgs) {
    assert.ok(q.q.length <= 60, q.q);
    for (const o of q.o) assert.ok(o.length <= 26, o);
  }
});

test('svako pitanje sa slikom ima 4 različita odgovora i ispravan indeks', () => {
  for (const { q } of imgs) {
    assert.equal(q.o.length, 4);
    assert.ok(Number.isInteger(q.a) && q.a >= 0 && q.a < 4);
    assert.equal(new Set(q.o).size, 4, 'odgovori moraju biti različiti');
  }
});

test('tekst pitanja sa slikom nije duplikat drugog pitanja u kategoriji', () => {
  for (const cat of new Set(imgs.map((x) => x.cat))) {
    // isti tekst smije se ponoviti uz različit točan odgovor (npr. „Čija je ovo zastava?”); povijest se vodi po tekstu + odgovoru
    const texts = ctx.DATA.cats[cat].map((q) => q.q + '|' + q.o[q.a]);
    assert.equal(new Set(texts).size, texts.length, cat);
  }
});

test('CSP dopušta slike s i.ytimg.com i ne dopušta iframe', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /img-src [^;]*https:\/\/i\.ytimg\.com/);
  assert.match(html, /img-src [^;]*https:\/\/thumb\.wikimedia\.org/);
  assert.match(html, /frame-src 'none'/);
});

test('server dopušta postavke cm i clips (samo slike)', async () => {
  const { controlAllowed } = await import('../server/policy.mjs');
  assert.equal(controlAllowed('setOpt', ['clips', true]), true);
  assert.equal(controlAllowed('setOpt', ['clips', 'da']), false);
  assert.equal(controlAllowed('setOpt', ['cm', false]), true);
});

function game(clips) {
  const box = vm.createContext({ setTimeout, clearTimeout });
  vm.runInContext(require('./engine-source.cjs') + '\nthis.game=createGame(' + JSON.stringify({ code: 'IMG', noTv: true }) + ');', box);
  const g = box.game;
  g.addPlayer('a', 'A', 1, false); g.addPlayer('b', 'B', 2, false);
  if (clips) g.setOpt('clips', true);
  Object.assign(g._G, { cats: ['Film i TV', 'Film i TV'], cw: 0 });
  return g;
}

test('engine: samo slike najprije daje sva pitanja sa slikom, zatim obična', () => {
  const g = game(true), got = [];
  for (let i = 0; i < imgs.length + 2; i++) { g._startQ(); assert.equal(g._G.ph, 'question', 'slika ne uvodi posebnu fazu'); got.push(g._G.q.img ? g._G.q.img.cm || g._G.q.img.v : null); }
  assert.deepEqual(got.slice(0, imgs.length).sort(), imgs.map((x) => x.q.img.cm || x.q.img.v).sort());
  assert.deepEqual(got.slice(imgs.length), [null, null], 'kad slika ponestane, igra nastavlja običnim pitanjima');
  const v = JSON.parse(JSON.stringify(g.view()));
  assert.equal(v.q.img, undefined);
  g.stop();
});

test('engine: obična igra nikad ne bira pitanje sa slikom (ostalo bi bez slike)', () => {
  const g = game(false);
  for (let i = 0; i < 80; i++) { g._startQ(); assert.equal(g._G.q.img, undefined, g._G.q.t); }
  g.stop();
});

test('engine: pogled pitanja i otkrivanja nosi sliku, finale ne', () => {
  const g = game(true);
  g._startQ();
  const img = JSON.parse(JSON.stringify(g._G.q.img));
  assert.deepEqual(JSON.parse(JSON.stringify(g.view().q.img)), img);
  g._G.ph = 'reveal'; assert.deepEqual(JSON.parse(JSON.stringify(g.view().q.img)), img);
  g._G.ph = 'fq'; assert.equal(g.view().q.img, undefined);
  g.stop();
});
