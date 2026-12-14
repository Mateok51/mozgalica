// Slaganje zadataka Dnevne ture. Rasporeda nema u repozitoriju: server složi dan kad ga prvi put zatraži
// (nasumično, tajnim slučajnim brojevima) i trajno ga spremi, pa svi igrači tog dana dobiju iste zadatke,
// a unaprijed ih nitko ne može pročitati. Već složeni dani se nikad ne mijenjaju.
// Svaki dan: zagonetka (Tko sam ja? ili emoji), kviz, logika (Poveži, Uljez, Poredaj, Krčmareva procjena ili Zapečaćeni svitak), kviz, pitanje za krunu.

// Stalna oznaka sadržaja (ne ovisi o redoslijedu u data/questions.js): FNV-1a, 48 bita
export function contentKey(o) {
  const s = JSON.stringify(o);
  let a = 0x811c9dc5, b = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822519) ^ (b >>> 13); }
  return ((a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}

// Bazeni sadržaja (pitanja sa slikama se izostavljaju: dnevna tura radi bez vanjskih slika)
const POOLS = new WeakMap();
export function pools(DATA) {
  let p = POOLS.get(DATA);
  if (p) return p;
  p = {
    who: DATA.who.map((w) => ({ src: 'who:' + contentKey(w), w })),
    emoji: DATA.emoji.map((e) => ({ src: 'emo:' + contentKey(e), e })),
    link: DATA.link.filter((l) => l.p.length === 4).map((l) => ({ src: 'lnk:' + contentKey(l), l })),
    ulj: DATA.ulj.filter((u) => u.y.length >= 4 && u.n.length >= 1).map((u) => ({ src: 'ulj:' + contentKey(u), u })),
    order: DATA.order.filter((o) => o.p.length === 4).map((o) => ({ src: 'ord:' + contentKey(o), o })),
    god: (DATA.god || []).filter((x) => Number.isInteger(x.a) && x.q.length <= 120).map((x) => ({ src: 'god:' + contentKey(x), x })),
    sv: (DATA.svitak || []).filter((x) => x.t.length <= 160 && x.l.length === 3).map((x) => ({ src: 'sv:' + contentKey(x), x })),
    est: (DATA.est || []).filter((x) => Number.isInteger(x.a) && x.a > 0 && x.q.length <= 120).map((x) => ({ src: 'est:' + contentKey(x), x })),
    q: Object.entries(DATA.cats).flatMap(([c, qs]) => qs.filter((q) => !q.img && q.q.length <= 120 && q.o.every((x) => String(x).length <= 34)).map((q) => ({ src: 'q:' + contentKey(q), c, q }))),
  };
  POOLS.set(DATA, p);
  return p;
}

export function secureRandom() { const u = new Uint32Array(1); crypto.getRandomValues(u); return u[0] / 4294967296; }
const shuffle = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const mixOpts = (o, a, r) => { const idx = shuffle(o.map((_, i) => i), r); return { o: idx.map((i) => o[i]), a: idx.indexOf(a) }; };

// n: broj ture (1 = prvi dan); last: Map oznaka sadržaja → zadnja tura u kojoj se pojavio.
// Prednost ima sadržaj koji se još nije pojavio, a kad ga ponestane, onaj koji je najdavnije bio.
export function makeDay(DATA, n, last, r = secureRandom) {
  const P = pools(DATA), taken = new Set();
  const pickFrom = (list) => {
    const ok = list.filter((x) => !taken.has(x.src));
    if (!ok.length) throw new Error('Nema sadržaja za dnevnu turu');
    const age = (x) => last.get(x.src) || 0, oldest = Math.min(...ok.map(age)), f = ok.filter((x) => age(x) === oldest);
    const x = f[Math.floor(r() * f.length)]; taken.add(x.src); return x;
  };
  const d = n - 1;
  let z;
  if (d % 2 === 0) { const x = pickFrom(P.who), m = mixOpts(x.w.o, x.w.a, r); z = { k: 'who', src: x.src, c: x.w.c, cl: x.w.cl.slice(0, 4), o: m.o, a: m.a }; }
  else { const x = pickFrom(P.emoji), m = mixOpts(x.e.o, x.e.a, r); z = { k: 'emoji', src: x.src, c: x.e.c, e: x.e.e, o: m.o, a: m.a }; }
  let lg;
  // logika u krugu od pet dana (Zapečaćeni svitak od v203); Krčmareva procjena izmjenjuje godine i brojeve
  const logic = ['link', 'ulj', 'order', 'num', 'sv'][d % 5];
  if (logic === 'link') { const x = pickFrom(P.link); lg = { k: 'link', src: x.src, t: x.l.t, p: x.l.p.map((p) => p.slice(0, 2)) }; }
  else if (logic === 'ulj') { const x = pickFrom(P.ulj), y = shuffle(x.u.y, r).slice(0, 4), no = shuffle(x.u.n, r)[0], m = mixOpts([no, ...y], 0, r); lg = { k: 'ulj', src: x.src, t: x.u.t, o: m.o, a: m.a }; }
  else if (logic === 'num') { const nk = Math.floor(d / 5) % 2 ? 'est' : 'god', x = pickFrom(P[nk]); lg = { k: 'num', src: x.src, nk, t: x.x.q, u: x.x.u || '', a: x.x.a }; }
  else if (logic === 'sv') { const x = pickFrom(P.sv); lg = { k: 'sv', src: x.src, t: x.x.t, l: x.x.l.map((y) => { const m = mixOpts(y.o, y.a, r); return y.r ? { o: m.o, a: m.a, r: y.r } : { o: m.o, a: m.a }; }) }; }
  else { const x = pickFrom(P.order); lg = { k: 'order', src: x.src, t: x.o.t, lo: x.o.lo, hi: x.o.hi, p: x.o.p.slice(), v: x.o.v ? x.o.v.slice() : null }; }
  // tri pitanja iz tri različite kategorije
  const cats = new Set(), qs = [];
  while (qs.length < 3) { const x = pickFrom(P.q.filter((q) => !cats.has(q.c))); cats.add(x.c); qs.push(x); }
  const makeQ = (x, crown) => { const m = mixOpts(x.q.o, x.q.a, r); const t = { k: 'q', src: x.src, c: x.c, t: x.q.q, o: m.o.map(String), a: m.a }; if (crown) t.kr = 1; return t; };
  return [z, makeQ(qs[0]), lg, makeQ(qs[1]), makeQ(qs[2], true)];
}
