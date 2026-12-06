#!/usr/bin/env node
// Raspored Dnevne ture: node tools/daily-gen.cjs [broj dana]
// Svaki dan ima pet zadataka: zagonetka (Tko sam ja? ili emoji), kviz, logika (Poveži, Uljez ili Poredaj), kviz, pitanje za krunu.
// Raspored se samo nadopunjuje: već objavljeni dani se nikad ne mijenjaju (svi igrači moraju imati iste zadatke),
// a novi dani uzimaju samo sadržaj koji se u rasporedu još nije pojavio. Izmjena pitanja u data/questions.js ne mijenja stare dane.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..');
const OUT = path.join(root, 'data', 'daily.js');
const START = '2026-12-06';   // Tura #1
const want = Math.max(1, +(process.argv[2] || 0) || 0);
const DATA = new Function(fs.readFileSync(path.join(root, 'data', 'questions.js'), 'utf8') + ';return DATA')();

let old = { start: START, days: [] };
if (fs.existsSync(OUT)) {
  const ctx = {}; new Function('window', fs.readFileSync(OUT, 'utf8'))(ctx);
  old = ctx.MZ_DAILY_DATA;
  if (old.start !== START) throw new Error('START se ne smije mijenjati nakon objave');
}
const total = Math.max(want, old.days.length);

// Ponovljiv slučajni niz (isti ulaz daje isti raspored)
function rng(seed) { let h = crypto.createHash('sha256').update(seed).digest(); let i = 0; return () => { if (i + 4 > h.length) { h = crypto.createHash('sha256').update(h).digest(); i = 0; } const v = h.readUInt32LE(i); i += 4; return v / 4294967296; }; }
const shuffle = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const key = (o) => crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex').slice(0, 12);
// Kod: odgovor premiješan na stalno mjesto (ovisi o sadržaju, ne o redoslijedu generiranja)
const mixOpts = (o, a, seed) => { const r = rng('opt:' + seed), idx = shuffle(o.map((_, i) => i), r); return { o: idx.map((i) => o[i]), a: idx.indexOf(a) }; };

const used = new Set();
const srcKey = (t) => t.src;
for (const d of old.days) for (const t of d) used.add(srcKey(t));

// Bazeni sadržaja (pitanja sa slikama se izostavljaju: dnevna tura radi bez vanjskih slika)
const pool = {
  who: DATA.who.map((w) => ({ src: 'who:' + key(w), w })),
  emoji: DATA.emoji.map((e) => ({ src: 'emo:' + key(e), e })),
  link: DATA.link.filter((l) => l.p.length === 4).map((l) => ({ src: 'lnk:' + key(l), l })),
  ulj: DATA.ulj.filter((u) => u.y.length >= 4 && u.n.length >= 1).map((u) => ({ src: 'ulj:' + key(u), u })),
  order: DATA.order.filter((o) => o.p.length === 4).map((o) => ({ src: 'ord:' + key(o), o })),
  q: Object.entries(DATA.cats).flatMap(([c, qs]) => qs.filter((q) => !q.img && q.q.length <= 120 && q.o.every((x) => String(x).length <= 34)).map((q) => ({ src: 'q:' + key(q), c, q }))),
};
const free = (k) => pool[k].filter((x) => !used.has(x.src));

function makeWho(x) { const m = mixOpts(x.w.o, x.w.a, x.src); return { k: 'who', src: x.src, c: x.w.c, cl: x.w.cl.slice(0, 4), o: m.o, a: m.a }; }
function makeEmoji(x) { const m = mixOpts(x.e.o, x.e.a, x.src); return { k: 'emoji', src: x.src, c: x.e.c, e: x.e.e, o: m.o, a: m.a }; }
function makeQ(x, crown) { const m = mixOpts(x.q.o, x.q.a, x.src); const t = { k: 'q', src: x.src, c: x.c, t: x.q.q, o: m.o.map(String), a: m.a }; if (crown) t.kr = 1; return t; }
function makeLink(x) { return { k: 'link', src: x.src, t: x.l.t, p: x.l.p.map((p) => p.slice(0, 2)) }; }
function makeUlj(x) {
  const r = rng('ulj:' + x.src), y = shuffle(x.u.y, r).slice(0, 4), n = shuffle(x.u.n, r)[0];
  const m = mixOpts([n, ...y], 0, x.src);
  return { k: 'ulj', src: x.src, t: x.u.t, o: m.o, a: m.a };
}
function makeOrder(x) { return { k: 'order', src: x.src, t: x.o.t, lo: x.o.lo, hi: x.o.hi, p: x.o.p.slice(), v: x.o.v ? x.o.v.slice() : null }; }

const days = old.days.slice();
for (let n = days.length; n < total; n++) {
  const r = rng('day:' + n);
  const pick = (k) => { const f = free(k); if (!f.length) throw new Error('Nema više neiskorištenog sadržaja: ' + k + ' (dan ' + (n + 1) + ')'); const x = f[Math.floor(r() * f.length)]; used.add(x.src); return x; };
  // zagonetka: Tko sam ja? i emoji naizmjence; logika: Poveži, Uljez, Poredaj redom
  const z = n % 2 === 0 ? makeWho(pick('who')) : makeEmoji(pick('emoji'));
  const logic = ['link', 'ulj', 'order'][n % 3];
  const lg = logic === 'link' ? makeLink(pick('link')) : logic === 'ulj' ? makeUlj(pick('ulj')) : makeOrder(pick('order'));
  // tri pitanja iz tri različite kategorije
  const cats = new Set(), qs = [];
  while (qs.length < 3) {
    const f = free('q').filter((x) => !cats.has(x.c));
    const x = f[Math.floor(r() * f.length)]; used.add(x.src); cats.add(x.c); qs.push(x);
  }
  days.push([z, makeQ(qs[0]), lg, makeQ(qs[1]), makeQ(qs[2], true)]);
}

const body = '// Generirano: node tools/daily-gen.cjs (ne uređivati ručno; objavljeni dani se ne smiju mijenjati)\n' +
  'window.MZ_DAILY_DATA = {"v":1,"start":' + JSON.stringify(START) + ',"days":[\n' + days.map((d) => JSON.stringify(d)).join(',\n') + '\n]};\n';
fs.writeFileSync(OUT, body);
const last = new Date(Date.parse(START + 'T00:00:00Z') + (days.length - 1) * 864e5).toISOString().slice(0, 10);
console.log('dana:', days.length, '(do ' + last + ')', Math.round(body.length / 1024) + ' KB');
console.log('preostalo:', Object.keys(pool).map((k) => k + ' ' + free(k).length).join(', '));
