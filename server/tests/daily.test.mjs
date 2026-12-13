// Dnevna tura na serveru: ocjenjivanje, vrijeme, tragovi, jedan pokušaj, nadimci, serija i ljestvica.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { readFile } from 'node:fs/promises';
import { build as buildEngine } from '../build.mjs';

const bundleDaily = await build({ entryPoints: [new URL('../daily.mjs', import.meta.url).pathname], bundle: true, write: false, format: 'esm', platform: 'neutral', loader: { '.json': 'json' } });
const M = await import('data:text/javascript;base64,' + Buffer.from(bundleDaily.outputFiles[0].text).toString('base64'));
const DATA = new Function(await readFile(new URL('../../data/questions.js', import.meta.url), 'utf8') + ';return DATA')();
const FIXED = JSON.parse(await readFile(new URL('../daily-fixed.json', import.meta.url), 'utf8'));
const DAY = (n) => FIXED.days[n - 1];
const DAY1 = Date.parse('2026-12-06T10:00:00+01:00');

function core(t0 = DAY1) { const clock = { t: t0 }; const c = new M.DailyCore(new M.MemoryStore(), () => clock.t, DATA); return { c, clock, call: async (a, b) => (await c.handle(a, b)).value, status: async (a, b) => (await c.handle(a, b)).status }; }
const sec = (k) => ('s' + k).padEnd(22, 'x');
// Točan odgovor u obliku koji šalje preglednik (za Poveži i Poredaj: mjesta na ekranu)
function correct(t, n, i) {
  if (t.k === 'link') { const rp = M.perm(4, 'lnk' + n + ':' + i); return [0, 1, 2, 3].map((l) => rp.indexOf(l)); }
  if (t.k === 'order') { const op = M.perm(4, 'ord' + n + ':' + i); return [0, 1, 2, 3].map((r) => op.indexOf(r)); }
  return t.a;
}
async function playDay(h, s, n, wrong = []) {
  let v = await h.call('start', { sec: s });
  for (let i = 0; i < 5; i++) {
    const t = h.c.tasksFor(n)[i];
    if (i > 0) v = await h.call('start', { sec: s });
    assert.equal(v.run.i, i);
    if (t.k === 'num') { v = await h.call('guess', { sec: s, i, g: wrong.includes(i) ? t.a * 3 + 100 : t.a }); if (!v.last) v = await h.call('answer', { sec: s, i }); continue; }
    if (t.k === 'sv') { for (const x of t.l) v = await h.call('guess', { sec: s, i, g: wrong.includes(i) ? (x.a + 1) % 4 : x.a }); continue; }
    v = await h.call('answer', { sec: s, i, ans: wrong.includes(i) ? (t.k === 'link' || t.k === 'order' ? [] : (t.a + 1) % t.o.length) : correct(t, n, i) });
  }
  return v;
}

test('vrijeme: tura se mijenja u ponoć po Zagrebu, i ljeti', () => {
  assert.equal(M.dayNo(DAY1), 1);
  assert.equal(M.dayNo(Date.parse('2026-12-06T23:30:00Z')), 2);
  assert.equal(M.dayNo(Date.parse('2027-07-01T22:30:00Z')) - M.dayNo(Date.parse('2027-07-01T21:30:00Z')), 1);
  assert.equal(M.zagrebOffsetH(Date.parse('2027-03-28T00:59:00Z')), 1); assert.equal(M.zagrebOffsetH(Date.parse('2027-03-28T01:00:00Z')), 2);
  assert.equal(M.zagrebOffsetH(Date.parse('2027-10-31T00:59:00Z')), 2); assert.equal(M.zagrebOffsetH(Date.parse('2027-10-31T01:00:00Z')), 1);
  assert.equal(M.weekStart(1), -5, '6. 12. 2026. je nedjelja; tjedan počinje u ponedjeljak 30. 11.');
  assert.equal(M.weekStart(2), 2);
});

test('zadatak koji dobije preglednik ne otkriva odgovor', () => {
  const g = core().c;
  for (let n = 1; n <= 30; n++) g.tasksFor(n).forEach((t, i) => {
    const s = JSON.stringify(M.stripTask(t, n, i, 1));
    assert.ok(!/"a":/.test(s) && !s.includes('"src"'), 'nema odgovora ni oznake izvora: ' + s);
    if (t.k === 'who') assert.equal(M.stripTask(t, n, i, 1).cl.length, 1);
    if (t.k === 'ulj') assert.ok(!s.includes(t.t), 'tema uljeza se ne otkriva unaprijed');
    if (t.k === 'link') assert.notDeepEqual(M.stripTask(t, n, i).R, t.p.map((p) => p[1]).slice(), 'parovi desno su promiješani (osim ako je slučajno isto)');
  });
});

test('dani: objavljeni ostaju isti, novi se slože jednom i spreme, sadržaj se ne ponavlja dok ga ima', () => {
  const store = new M.MemoryStore(), c = new M.DailyCore(store, () => DAY1, DATA);
  assert.deepEqual(c.tasksFor(1), DAY(1)); assert.deepEqual(c.tasksFor(2), DAY(2));
  const d5 = c.tasksFor(5);
  assert.deepEqual(c.tasksFor(5), d5, 'isti dan se ne slaže ponovno');
  assert.deepEqual(new M.DailyCore(store, () => DAY1, DATA).tasksFor(5), d5, 'spremljeni dan vrijedi i nakon ponovnog pokretanja');
  assert.ok(!store.day(1) && store.day(5), 'objavljeni dani se ne spremaju, novi da');
  assert.throws(() => new M.DailyCore(new M.MemoryStore(), () => DAY1).tasksFor(9), /nema pitanja/, 'bez pitanja se dan ne slaže');
  const seen = new Map();
  for (let n = 1; n <= 200; n++) {
    const day = c.tasksFor(n);
    assert.equal(day.length, 5, 'dan ' + n);
    assert.ok(['who', 'emoji'].includes(day[0].k) && day[1].k === 'q' && ['link', 'ulj', 'order', 'num', 'sv'].includes(day[2].k) && day[3].k === 'q' && day[4].k === 'q' && day[4].kr === 1, 'struktura dana ' + n);
    assert.equal(day[0].k, n % 2 ? 'who' : 'emoji'); if (n > 2) assert.equal(day[2].k, ['link', 'ulj', 'order', 'num', 'sv'][(n - 1) % 5]);
    assert.equal(new Set([day[1].c, day[3].c, day[4].c]).size, 3, 'tri različite kategorije, dan ' + n);
    for (const t of day) {
      if (n <= 100) assert.ok(!seen.has(t.src), 'sadržaj se ponavlja: ' + t.src + ' (dan ' + n + ', prije ' + seen.get(t.src) + ')');
      seen.set(t.src, n);
      if (t.o) { assert.ok(Number.isInteger(t.a) && t.a >= 0 && t.a < t.o.length, 'točan odgovor ' + t.src); assert.equal(new Set(t.o).size, t.o.length, 'jednaki odgovori ' + t.src); }
      if (t.k === 'who') assert.equal(t.cl.length, 4);
      if (t.k === 'link') { assert.equal(t.p.length, 4); assert.equal(new Set(t.p.map((x) => x[1])).size, 4); }
      if (t.k === 'order') assert.equal(t.p.length, 4);
      if (t.k === 'ulj') assert.equal(t.o.length, 5);
      if (t.k === 'num') { assert.ok(Number.isInteger(t.a) && ['god', 'est'].includes(t.nk) && t.t, 'procjena ' + t.src); assert.equal(t.nk, Math.floor((n - 1) / 5) % 2 ? 'est' : 'god'); }
      if (t.k === 'sv') { assert.equal(t.l.length, 3); assert.ok(t.l.every((x) => x.o.length === 4 && Number.isInteger(x.a))); assert.ok(M.planDay(JSON.stringify([day[0], day[1], t, day[3], day[4]])), 'svitak iz generatora prolazi provjeru'); }
      if (t.k === 'q') { assert.ok(t.t.length <= 120); assert.ok(t.o.every((x) => x.length <= 34)); }
    }
  }
});

test('kad sadržaja ponestane, uzima se onaj koji je najdavnije bio', () => {
  const tiny = { ...DATA, who: DATA.who.slice(0, 2) }, c = new M.DailyCore(new M.MemoryStore(), () => DAY1, tiny);
  const who = [3, 5, 7, 9].map((n) => c.tasksFor(n)[0].src);
  assert.equal(new Set(who.slice(0, 2)).size, 2, 'prvo oba neiskorištena');
  assert.deepEqual(who.slice(2), who.slice(0, 2), 'zatim redom od najdavnijeg');
});

test('pripremljena tura iz tajne: vrijedi ako je ispravna i dan još nije složen', () => {
  const day = JSON.stringify([
    { k: 'who', src: 'p:1', c: 'Glazba', cl: ['a1', 'a2', 'a3', 'a4'], o: ['A', 'B', 'C', 'D'], a: 2 },
    { k: 'q', src: 'p:2', c: 'Glazba', t: 'Pitanje?', o: ['A', 'B', 'C', 'D'], a: 1 },
    { k: 'order', src: 'p:3', t: 'Red', lo: 'prvi', hi: 'zadnji', p: ['1', '2', '3', '4'], v: ['a', 'b', 'c', 'd'] },
    { k: 'q', src: 'p:4', c: 'Sport', t: 'Pitanje?', o: ['A', 'B', 'C', 'D'], a: 3 },
    { k: 'q', src: 'p:5', c: 'Znanost', t: 'Kruna?', o: ['A', 'B', 'C', 'D'], a: 0 },
  ]);
  const plan = { 5: day, 7: '{"nije": "tura"}' }, store = new M.MemoryStore();
  const c = new M.DailyCore(store, () => DAY1, DATA, (n) => M.planDay(plan[n]));
  assert.deepEqual(c.tasksFor(5).map((t) => t.src), ['p:1', 'p:2', 'p:3', 'p:4', 'p:5']);
  assert.equal(c.tasksFor(5)[4].kr, 1, 'zadnje pitanje je za krunu');
  assert.ok(!c.tasksFor(7)[0].src.startsWith('p:'), 'neispravna tura: dan se složi iz baze');
  // već složen dan se ne mijenja ni kad tura stigne kasnije
  plan[7] = day; assert.ok(!c.tasksFor(7)[0].src.startsWith('p:'));
  assert.equal(M.planDay('[1,2]'), null); assert.equal(M.planDay(undefined), null);
});

test('nadimci: duljina, znakovi, vulgarnosti; ne moraju biti jedinstveni', async () => {
  assert.equal(M.cleanName('  Ana   Marija '), 'Ana Marija');
  for (const bad of ['A', 'x'.repeat(17), '<b>Ana</b>', 'K.u.r.a.c', 'jeb3m', 'p1zda', 'Admin', '']) assert.equal(M.cleanName(bad), null, bad);
  assert.equal(M.cleanName('Đuro_99'), 'Đuro_99');
  const h = core();
  assert.equal((await h.call('name', { sec: sec(1), name: 'Ana' })).me.name, 'Ana');
  assert.equal((await h.call('name', { sec: sec(2), name: 'ana' })).me.name, 'ana', 'isti nadimak smije imati i drugi igrač');
  assert.equal((await h.call('name', { sec: sec(1), name: 'Ana B' })).me.name, 'Ana B', 'vlasnik može promijeniti nadimak');
  assert.equal(await h.status('start', { sec: sec(3) }), 403, 'bez nadimka nema igre');
  assert.equal(await h.status('state', { sec: 'kratko' }), 400);
});

test('cijela tura: ocjena na serveru, jedan pokušaj, serija i bodovi', async () => {
  const h = core();
  await h.call('name', { sec: sec(1), name: 'Ana' });
  const v = await playDay(h, sec(1), 1, [1]);
  assert.equal(v.run.done, 1);
  const t0 = DAY(1)[0];
  // Tko sam ja? iz prvog traga je točno (2); drugi zadatak namjerno netočan
  assert.deepEqual(v.run.res, [2, 0, 2, 2, 2]);
  assert.equal(v.run.pts, 8); assert.equal(v.me.streak, 1); assert.equal(v.me.played, 1);
  assert.equal(v.run.w, t0.k === 'who' ? 1 : 0);
  // ponovni pokušaj istog dana ne mijenja ništa
  const again = await h.call('start', { sec: sec(1) });
  assert.equal(again.run.done, 1); assert.equal(again.me.pts, 8);
  assert.equal(await h.status('answer', { sec: sec(1), i: 0, ans: 0 }), 409);
});

test('tragovi i vrijeme mjeri server', async () => {
  const h = core();
  await h.call('name', { sec: sec(1), name: 'Ana' });
  let v = await h.call('start', { sec: sec(1) });
  const t = DAY(1)[0]; assert.equal(t.k, 'who');
  assert.equal(v.run.task.cl.length, 1);
  v = await h.call('clue', { sec: sec(1) }); v = await h.call('clue', { sec: sec(1) });
  assert.equal(v.run.task.cl.length, 3);
  h.clock.t += 20e3;
  // osvježavanje: isti zadatak, vrijeme teče dalje, tragovi ostaju
  v = await h.call('start', { sec: sec(1) });
  assert.equal(v.run.i, 0); assert.equal(v.run.task.cl.length, 3); assert.ok(v.run.left <= 40e3 && v.run.left > 39e3);
  v = await h.call('answer', { sec: sec(1), i: 0, ans: t.a });
  assert.equal(v.last.g, 1, 'iz trećeg traga je djelomično');
  assert.deepEqual(v.last.rv.cl, t.cl, 'nakon odgovora vide se svi tragovi');
  // drugi zadatak: odgovor nakon isteka vremena (i dopuštenog kašnjenja) ne vrijedi
  v = await h.call('start', { sec: sec(1) });
  h.clock.t += M.TIME.q * 1000 + M.GRACE + 10;
  const late = await h.c.handle('answer', { sec: sec(1), i: 1, ans: DAY(1)[1].a });
  assert.equal(late.status, 409, 'zadatak je već zaključen s 0 bodova');
  v = await h.call('state', { sec: sec(1) });
  assert.deepEqual(v.run.res, [1, 0]);
  // odgovor u zadnjoj sekundi (mrežno kašnjenje) se priznaje
  v = await h.call('start', { sec: sec(1) });
  h.clock.t += M.TIME[DAY(1)[2].k] * 1000 + 1500;
  v = await h.call('answer', { sec: sec(1), i: 2, ans: correct(DAY(1)[2], 1, 2) });
  assert.equal(v.last.g, 2);
});

test('djelomični napredak u Poveži i Poredaj, neispravni odgovori', () => {
  const link = DAY(1)[2]; assert.equal(link.k, 'link');
  const ok = correct(link, 1, 2);
  assert.equal(M.grade(link, 1, 2, 1, ok), 2);
  assert.equal(M.grade(link, 1, 2, 1, [ok[0], ok[1], -1, -1]), 1);
  assert.equal(M.grade(link, 1, 2, 1, [ok[0], ok[0], ok[2], ok[3]]), 0, 'isti par dvaput');
  assert.equal(M.grade(link, 1, 2, 1, 'x'), 0);
  const ord = core().c.tasksFor(3)[2]; assert.equal(ord.k, 'order');
  const seq = correct(ord, 3, 2);
  assert.equal(M.grade(ord, 3, 2, 1, seq), 2);
  assert.equal(M.grade(ord, 3, 2, 1, seq.slice(0, 2)), 1);
  assert.equal(M.grade(ord, 3, 2, 1, [seq[0], seq[0]]), 0);
});

test('serija preko dana, zamrzavanje i ljestvica (tjedan, sve vrijeme, danas)', async () => {
  const h = core();
  for (let k = 1; k <= 3; k++) await h.call('name', { sec: sec(k), name: 'Igrac ' + k });
  for (let d = 1; d <= 7; d++) { h.clock.t = DAY1 + (d - 1) * 864e5; await playDay(h, sec(1), d); if (d % 2) await playDay(h, sec(2), d, [0, 1]); }
  let v = await h.call('state', { sec: sec(1) });
  assert.equal(v.me.streak, 7); assert.equal(v.me.frz, 1);
  h.clock.t = DAY1 + 8 * 864e5; // dan 8 propušten
  v = await playDay(h, sec(1), 9);
  assert.equal(v.me.streak, 8, 'zamrzavanje je pokrilo propušteni dan'); assert.equal(v.me.frz, 0);
  await playDay(h, sec(3), 9, [0]);
  const b = await h.call('board', { sec: sec(3) });
  assert.equal(b.today.rank, 2);
  assert.equal(b.week.rank, 2); assert.equal(b.all.rank, 3);
  const pub = JSON.stringify({ today: b.today, week: b.week, all: b.all });
  assert.ok(!/players|top|of|avg|dist|Igrac/.test(pub), 'javno nema ukupnog broja igrača ni tuđih nadimaka: ' + pub);
  assert.deepEqual(b.today.pct, [null, null, null, null, null], 'ispod 20 igrača nema postotka');
  assert.deepEqual(b.krcma.map((r) => r.name), ['Igrac 3'], 'bez prijatelja krčma ima samo mene');
  // pregled pitanja s odgovorima tek nakon završene ture
  assert.equal(b.rev.length, 5); assert.ok(b.rev.every((r) => typeof r.q === 'string' && r.q && typeof r.a === 'string' && r.a), JSON.stringify(b.rev));
  assert.equal((await h.call('board', { sec: sec(2) })).rev, undefined, 'tko nije odigrao današnju turu ne vidi odgovore');
  // brisanje: igrač nestaje s ljestvice
  await h.call('forget', { sec: sec(1) });
  assert.equal((await h.call('board', { sec: sec(3) })).all.rank, 2);
});

test('titule krčme i zaokruženi postotak', () => {
  assert.deepEqual([0, 24, 25, 59, 60, 119, 120, 220, 399, 400, 700, 1199, 1200, 9999].map(M.titleOf), [0, 0, 1, 1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 7]);
  assert.equal(M.pct5(3, 19), null);
  assert.equal(M.pct5(3, 20), 15); assert.equal(M.pct5(7, 23), 30); assert.equal(M.pct5(23, 23), 100);
});

test('postotak po zadatku: broje se i nedovršene ture, tek od 20 igrača', async () => {
  const h = core();
  for (let k = 1; k <= 20; k++) await h.call('name', { sec: sec(k), name: 'Igrac ' + k });
  const t0 = DAY(1)[0];
  let v;
  for (let k = 1; k <= 20; k++) {
    await h.call('start', { sec: sec(k) });
    v = await h.call('answer', { sec: sec(k), i: 0, ans: k <= 7 ? t0.a : (t0.a + 1) % t0.o.length });
    if (k < 20) assert.equal(v.last.pct, null, 'ispod 20 nema postotka');
  }
  assert.equal(v.last.pct, 35, '7 od 20 = 35 %');
  assert.equal(v.run.done, 0, 'tura nije gotova, a ipak se broji');
});

test('Moja krčma: pozivnica, uzajamno prijateljstvo, uklanjanje, nova pozivnica i brisanje', async () => {
  const h = core();
  for (const [k, n] of [[1, 'Ana'], [2, 'Bruno'], [3, 'Cvita']]) await h.call('name', { sec: sec(k), name: n });
  const inv = await h.call('invite', { sec: sec(1) });
  assert.ok(M.validCode(inv.code), inv.code);
  assert.equal((await h.call('invite', { sec: sec(1) })).code, inv.code, 'pozivnica je stalna dok je ne promijeniš');
  assert.equal((await h.c.handle('join', { sec: sec(1), code: inv.code })).status, 400, 'ne možeš dodati sebe');
  const pk = await h.call('peek', { sec: sec(2), code: inv.code.toLowerCase() });
  assert.equal(pk.name, 'Ana'); assert.equal(pk.already, 0); assert.equal(pk.title, 0);
  let b = await h.call('join', { sec: sec(2), code: inv.code });
  assert.deepEqual(b.krcma.map((r) => r.name).sort(), ['Ana', 'Bruno']);
  assert.equal(b.krcma.find((r) => r.me).name, 'Bruno');
  b = await h.call('board', { sec: sec(1) });
  assert.deepEqual(b.krcma.map((r) => r.name).sort(), ['Ana', 'Bruno'], 'prijateljstvo je uzajamno');
  assert.ok(!JSON.stringify(b).includes(sec(2)) && b.krcma.every((r) => r.id.length === 16));
  assert.equal((await h.call('board', { sec: sec(3) })).krcma.length, 1, 'treći igrač ne vidi tuđe nadimke');
  await playDay(h, sec(2), 1, [1]);
  b = await h.call('board', { sec: sec(1) });
  const br = b.krcma.find((r) => r.name === 'Bruno');
  assert.equal(br.today, 8); assert.equal(br.all, 8); assert.equal(br.streak, 1); assert.equal(br.title, 0);
  assert.equal(b.krcma.find((r) => r.me).today, null, 'Ana još nije igrala');
  // nova pozivnica poništava staru
  const inv2 = await h.call('invite', { sec: sec(1), fresh: true });
  assert.notEqual(inv2.code, inv.code);
  assert.equal((await h.c.handle('join', { sec: sec(3), code: inv.code })).status, 404);
  assert.equal((await h.call('join', { sec: sec(3), code: inv2.code })).krcma.length, 2);
  // uklanjanje prijatelja (oboje prestaju vidjeti jedno drugo)
  b = await h.call('unfriend', { sec: sec(1), id: br.id });
  assert.deepEqual(b.krcma.map((r) => r.name).sort(), ['Ana', 'Cvita']);
  assert.equal((await h.call('board', { sec: sec(2) })).krcma.length, 1);
  // brisanje podataka briše i prijateljstva i pozivnicu
  await h.call('forget', { sec: sec(1) });
  assert.equal((await h.call('board', { sec: sec(3) })).krcma.length, 1);
  assert.equal((await h.c.handle('peek', { sec: sec(3), code: inv2.code })).status, 404);
  // previše pogrešnih kodova
  for (let i = 0; i < 20; i++) await h.c.handle('peek', { sec: sec(3), code: 'AAAAAAAA' });
  assert.equal((await h.c.handle('peek', { sec: sec(3), code: 'AAAAAAAA' })).status, 429);
});

test('Durable Object sa SQLiteom kroz Worker: ruta, CORS, ograničenje tijela i trajnost', async () => {
  await buildEngine();
  const bundle = await build({ entryPoints: [new URL('../worker.mjs', import.meta.url).pathname], bundle: true, write: false, format: 'esm', platform: 'browser', loader: { '.json': 'json' } });
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2026-11-01', bindings: { ALLOWED_ORIGINS: 'https://mateok51.github.io' },
    durableObjects: { DIRECTORY: { className: 'RoomDirectory', useSQLite: true }, ROOMS: { className: 'GameRoom', useSQLite: true }, DAILY: { className: 'DailyBoard', useSQLite: true } } }));
  try {
    const post = (a, b, origin) => mf.dispatchFetch('http://localhost/api/daily/' + a, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) }, body: JSON.stringify(b) });
    let r = await post('name', { sec: sec(1), name: 'Ana' }, 'https://mateok51.github.io');
    assert.equal(r.status, 200); assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'https://mateok51.github.io');
    const v = await r.json(); assert.equal(v.me.name, 'Ana'); assert.equal(v.plan.length, 5);
    r = await post('start', { sec: sec(1) }); const s = await r.json(); assert.ok(s.run.task && s.run.left > 0);
    assert.equal((await post('state', { sec: sec(1) }, 'https://evil.example')).status, 403);
    assert.equal((await post('nepostoji', { sec: sec(1) })).status, 404);
    r = await mf.dispatchFetch('http://localhost/api/daily/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sec: sec(1), pad: 'x'.repeat(70000) }) });
    assert.equal(r.status, 400, 'preveliko tijelo se odbija');
    r = await post('board', { sec: sec(1) }); assert.equal(r.status, 200); assert.equal((await r.json()).t, 'board');
    // krčma u SQLiteu: pozivnica, prijateljstvo, tjedni bodovi, brisanje
    await post('name', { sec: sec(2), name: 'Ana' });
    const code = (await (await post('invite', { sec: sec(1) })).json()).code;
    r = await post('join', { sec: sec(2), code }); assert.equal(r.status, 200);
    const k = (await r.json()).krcma; assert.equal(k.length, 2); assert.ok(k.every((x) => x.name === 'Ana' && x.week === 0));
    r = await post('answer', { sec: sec(1), i: 0, ans: 0 }); assert.equal(r.status, 200); assert.ok('pct' in (await r.json()).last);
    assert.equal((await post('forget', { sec: sec(1) })).status, 200);
    assert.equal((await (await post('board', { sec: sec(2) })).json()).krcma.length, 1);
    assert.equal((await post('peek', { sec: sec(2), code })).status, 404);
    // postotak po zadatku zbraja SQLite: 20 igrača s istim odgovorom daje 100 ili 0 %, a nedovršeni zadatak 1 se ne broji
    let last;
    for (let k = 10; k < 30; k++) {
      await post('name', { sec: sec(k), name: 'Igrac' + k }); await post('start', { sec: sec(k) });
      last = (await (await post('answer', { sec: sec(k), i: 0, ans: 0 })).json()).last;
      if (k === 10) await post('start', { sec: sec(k) });
    }
    assert.equal(last.pct, last.rv.a === 0 ? 100 : 0);
  } finally { await mf.dispose(); }
});

test('Krčmareva procjena: 3 pokušaja, smjer i blizina sa servera, ocjena 2/1/0, vrijeme i isti pragovi kao igra', async () => {
  const mk = (nk, a, u = '') => JSON.stringify([
    { k: 'num', src: 'p:n', nk, t: nk === 'god' ? 'Pad Berlinskog zida' : 'Visina Eiffelova tornja?', u, a },
    { k: 'q', src: 'p:2', c: 'Glazba', t: 'Pitanje?', o: ['A', 'B', 'C', 'D'], a: 1 },
    { k: 'q', src: 'p:3', c: 'Sport', t: 'Pitanje?', o: ['A', 'B', 'C', 'D'], a: 1 },
    { k: 'q', src: 'p:4', c: 'Film', t: 'Pitanje?', o: ['A', 'B', 'C', 'D'], a: 3 },
    { k: 'q', src: 'p:5', c: 'Znanost', t: 'Kruna?', o: ['A', 'B', 'C', 'D'], a: 0 },
  ]);
  const clock = { t: DAY1 };
  const plan = { 1: mk('god', 1989) };
  const store = new M.MemoryStore();
  // dan 1 je objavljen (daily-fixed.json), zato testni dan ide kao 3 i sat se pomakne
  clock.t = DAY1 + 2 * 864e5; plan[3] = plan[1];
  const c = new M.DailyCore(store, () => clock.t, DATA, (n) => M.planDay(plan[n]));
  const call = async (a, b) => (await c.handle(a, b)).value;
  for (const [k, guesses, want] of [['a', [1950, 1980, 1988], 2], ['b', [1900, 1985], 1], ['c', [1900, 1960, 2010], 0], ['d', [1989], 2]]) {
    const s = sec('num' + k);
    await call('name', { sec: s, name: 'Igrac' + k });
    let v = await call('start', { sec: s });
    assert.equal(v.run.task.k, 'num'); assert.equal(v.run.task.a, undefined, 'bez točnog broja');
    assert.equal(v.plan[0].nk, 'god'); assert.equal(v.plan[0].s, 30);
    for (const g of guesses) {
      v = await call('guess', { sec: s, i: 0, g });
      if (v.last) break;
      const fb = v.run.task.fb[v.run.task.fb.length - 1];
      assert.equal(fb[0], g); assert.equal(fb[1], g < 1989 ? 1 : -1); assert.equal(fb[2], M.numHeat('god', 1989, g));
    }
    if (!v.last) v = await call('answer', { sec: s, i: 0 });   // odustao / isteklo vrijeme: vrijede poslani pokušaji
    assert.equal(v.last.g, want, k + ': ' + guesses);
    assert.equal(v.last.rv.a, 1989);
    assert.equal(v.run.res[0], want);
  }
  // neispravni pokušaji: ponovljeni broj, decimalni, izvan raspona, četvrti, pogrešan zadatak
  const s = sec('numx'); await call('name', { sec: s, name: 'Treci' }); await call('start', { sec: s });
  assert.equal((await c.handle('guess', { sec: s, i: 0, g: 1700 })).status, 200);
  for (const g of [1700, 1800.5, -3, 5000, '1989']) assert.equal((await c.handle('guess', { sec: s, i: 0, g })).status, 400, String(g));
  assert.equal((await c.handle('guess', { sec: s, i: 1, g: 1990 })).status, 409);
  assert.equal((await c.handle('clue', { sec: s })).status, 400);
  // istek vremena: zadatak se zaključi po poslanim pokušajima (1985 je 🔥 → 1 bod)
  await c.handle('guess', { sec: s, i: 0, g: 1985 });
  clock.t += 31000 + M.GRACE;
  const st = await call('state', { sec: s });
  assert.equal(st.run.res[0], 1);
  // procjena brojeva: postotak
  assert.equal(M.numHeat('est', 330, 345), 3); assert.equal(M.numHeat('est', 330, 370), 2); assert.equal(M.numHeat('est', 330, 480), 1); assert.equal(M.numHeat('est', 330, 600), 0);
  assert.ok(M.planDay(mk('est', 330, 'm'))); assert.equal(M.planDay(mk('xx', 330)), null); assert.equal(M.planDay(mk('god', 1.5)), null);
  // isti pragovi kao u glavnoj igri
  const eng = await readFile(new URL('../../engine.js', import.meta.url), 'utf8');
  assert.ok(eng.includes("const NUM_HEAT = " + JSON.stringify(M.NUM_HEAT).replace(/"(\w+)":/g, '$1: ').replace(/,(\S)/g, ', $1').replace(/^\{/, '{ ').replace(/\}$/, ' }') + ';'), 'NUM_HEAT u engine.js i daily.mjs mora biti isti');
  // generator: Krčmareva procjena svaki peti dan, naizmjence godine i brojevi
  const kinds = []; for (let n = 9; n <= 24; n++) kinds.push(c.tasksFor(n)[2]);
  const nums = kinds.filter((t) => t.k === 'num');
  assert.equal(nums.length, 4); assert.deepEqual(nums.map((t) => t.nk).sort(), ['est', 'est', 'god', 'god']);
  assert.ok(nums.every((t) => Number.isInteger(t.a) && t.t));
});

test('duh prijatelja: samo prijatelj koji je završio, odgovor tek nakon mog, rezultat na kraju, brisanje', async () => {
  const h = core(), n = 1, ts = h.c.tasksFor(n);
  for (const [k, nm] of [[1, 'Ana'], [2, 'Branko'], [3, 'Ceco'], [4, 'Duje']]) await h.call('name', { sec: sec(k), name: nm });
  const inv = await h.call('invite', { sec: sec(1) });
  await h.call('join', { sec: sec(2), code: inv.code }); await h.call('join', { sec: sec(4), code: inv.code });
  // Ana (1) igra: prvi zadatak krivo, ostalo točno; Ceco (3) nije prijatelj; Duje (4) je prijatelj, ali nije završio
  h.clock.t += 2000;
  const wrongPick = ts[0].k === 'who' || ts[0].o ? (ts[0].a + 1) % ts[0].o.length : null;
  await playDay(h, sec(1), n, [0]);
  await playDay(h, sec(3), n);
  await h.call('start', { sec: sec(4) });
  // Branko (2): ponuda samo Ane, bez Duje (nije gotov) i Ceca (nije prijatelj)
  let v = await h.call('state', { sec: sec(2) });
  assert.deepEqual(v.ghosts.map((x) => x.name), ['Ana']);
  assert.ok(/^[0-9a-f]{16}$/.test(v.ghosts[0].id) && Number.isInteger(v.ghosts[0].ch) && !('pid' in v.ghosts[0]), 'samo oznaka, ne ključ');
  // tuđa oznaka (Ceco) se ne prihvaća
  const ceco = (await h.call('board', { sec: sec(3) })).krcma.find((x) => x.me).id;
  v = await h.call('start', { sec: sec(2), gh: ceco });
  assert.equal(v.gh, undefined, 'duh mora biti prijatelj');
  // nova tura za Branka: drugi igrač, isti dan; bira Anu
  await h.call('name', { sec: sec(5), name: 'Eva' }); await h.call('join', { sec: sec(5), code: inv.code });
  const ana = (await h.call('state', { sec: sec(5) })).ghosts[0].id;
  v = await h.call('start', { sec: sec(5), gh: ana });
  assert.deepEqual(v.gh, { id: ana, name: 'Ana', ch: v.gh.ch }, 'prije odgovora: samo tko je za šankom');
  assert.equal(v.ghosts, undefined); assert.equal(JSON.stringify(v).includes('"res":[0'), false);
  // nakon mog odgovora: Anin odabir, bodovi i vrijeme
  h.clock.t += 3000;
  v = await h.call('answer', { sec: sec(5), i: 0, ans: correct(ts[0], n, 0) });
  assert.equal(v.last.gh.name, 'Ana'); assert.equal(v.last.gh.g, 0);
  if (wrongPick != null) assert.equal(v.last.gh.a, wrongPick);
  assert.ok(Number.isInteger(v.last.gh.ms));
  for (let i = 1; i < 5; i++) {
    const t = ts[i]; await h.call('start', { sec: sec(5) });
    v = await h.call('answer', { sec: sec(5), i, ans: correct(t, n, i) });
    assert.equal(v.last.gh.g, 2, 'zadatak ' + i);
    if (t.k === 'link' || t.k === 'order') assert.equal(v.last.gh.ok, 4); else assert.equal(v.last.gh.a, t.a);
  }
  assert.ok(v.run.done); assert.deepEqual(v.gh.res, [0, 2, 2, 2, 2]); assert.equal(v.gh.pts, 8);
  // duh se ne može promijeniti usred ili nakon ture
  assert.equal((await h.call('start', { sec: sec(5), gh: '' })).gh.name, 'Ana');
  // prijatelj obriše podatke: duh nestaje, odabiri su obrisani
  await h.call('forget', { sec: sec(1) });
  assert.equal((await h.call('state', { sec: sec(5) })).gh, undefined);
  assert.ok(![...h.c.store.pk.keys()].some((k) => k.startsWith(n + ':') && !h.c.store.players.has(k.split(':')[1])), 'odabiri obrisanog igrača ostali');
  // odabir koji nije broj ili kratak niz brojeva ne ide u bazu
  assert.equal(M.okCount(ts.find((t) => t.k === 'link') || { k: 'link' }, n, 2, 'x'), 0);
});

test('Zapečaćeni svitak: pečat po pečat, odgovor sloja tek nakon odabira, ocjena 2/1/0, vrijeme, duh prijatelja', async () => {
  const sv = { k: 'sv', src: 'p:s', t: 'Grad u kojem je rođen [pisac [knjige o mostu]]?', l: [
    { o: ['Na Drini ćuprija', 'Gospođica', 'Prokleta avlija', 'Travnička hronika'], a: 0, r: 'Na Drini ćuprija' },
    { o: ['Meša Selimović', 'Ivo Andrić', 'Danilo Kiš', 'Miroslav Krleža'], a: 1, r: 'Ivo Andrić' },
    { o: ['Sarajevo', 'Travnik', 'Višegrad', 'Dolac'], a: 3 }] };
  const day = (x) => JSON.stringify([x,
    { k: 'q', src: 'p:2', c: 'Glazba', t: 'Pitanje?', o: ['A', 'B', 'C', 'D'], a: 1 },
    { k: 'q', src: 'p:3', c: 'Sport', t: 'Pitanje?', o: ['A', 'B', 'C', 'D'], a: 1 },
    { k: 'q', src: 'p:4', c: 'Film', t: 'Pitanje?', o: ['A', 'B', 'C', 'D'], a: 3 },
    { k: 'q', src: 'p:5', c: 'Znanost', t: 'Kruna?', o: ['A', 'B', 'C', 'D'], a: 0 }]);
  assert.ok(M.planDay(day(sv)));
  for (const bad of [{ ...sv, t: 'Bez zagrada?' }, { ...sv, t: '[a] [b]?' }, { ...sv, l: sv.l.slice(0, 2) }, { ...sv, l: [{ ...sv.l[0], r: '' }, sv.l[1], sv.l[2]] }, { ...sv, l: [sv.l[0], { ...sv.l[1], a: 4 }, sv.l[2]] }])
    assert.equal(M.planDay(day(bad)), null, JSON.stringify(bad).slice(0, 60));
  const clock = { t: DAY1 + 2 * 864e5 }, plan = { 3: day(sv) }, store = new M.MemoryStore();
  const c = new M.DailyCore(store, () => clock.t, DATA, (n) => M.planDay(plan[n]));
  const call = async (a, b) => (await c.handle(a, b)).value;
  for (const [k, picks, want] of [['a', [0, 1, 3], 2], ['b', [0, 0, 3], 1], ['c', [1, 1, 0], 0]]) {
    const s = sec('sv' + k);
    await call('name', { sec: s, name: 'Svitak' + k });
    let v = await call('start', { sec: s });
    assert.equal(v.plan[0].k, 'sv'); assert.equal(v.plan[0].s, 45);
    let t = v.run.task;
    assert.equal(t.k, 'sv'); assert.equal(t.t, sv.t); assert.deepEqual(t.o, sv.l[0].o); assert.deepEqual(t.fb, []);
    assert.ok(!JSON.stringify(v).includes('Ivo Andrić') && !JSON.stringify(v).includes('Dolac') && !('a' in t) && !('l' in t), 'bez sljedećih slojeva i točnih odgovora');
    for (let j = 0; j < 3; j++) {
      v = await call('guess', { sec: s, i: 0, g: picks[j] });
      if (j < 2) {
        t = v.run.task;
        assert.deepEqual(t.fb[j], [picks[j], picks[j] === sv.l[j].a ? 1 : 0, sv.l[j].o[sv.l[j].a]]);
        assert.deepEqual(t.o, sv.l[j + 1].o);
        assert.ok(t.t.includes('{' + sv.l[j].r + '}'), 'svitak se odmotava i nakon pogreške');
        if (j === 0) assert.ok(!JSON.stringify(v).includes('Dolac'));
      }
    }
    assert.equal(v.last.g, want, k);
    assert.deepEqual(v.last.rv.a, [0, 1, 3]); assert.equal(v.last.rv.t, 'Grad u kojem je rođen {Ivo Andrić}?');
    assert.equal(v.last.fb.length, 3);
  }
  // neispravno: indeks izvan raspona, decimalni, pogrešan zadatak; nema tragova
  const s = sec('svx'); await call('name', { sec: s, name: 'Svitakx' }); await call('start', { sec: s });
  for (const g of [4, -1, 1.5, '0']) assert.equal((await c.handle('guess', { sec: s, i: 0, g })).status, 400, String(g));
  assert.equal((await c.handle('guess', { sec: s, i: 1, g: 0 })).status, 409);
  assert.equal((await c.handle('clue', { sec: s })).status, 400);
  // istek vremena: vrijede otvoreni pečati (dva točna → 1)
  await c.handle('guess', { sec: s, i: 0, g: 0 }); await c.handle('guess', { sec: s, i: 0, g: 1 });
  clock.t += 46000 + M.GRACE;
  assert.equal((await call('state', { sec: s })).run.res[0], 1);
  // pregled nakon ture
  assert.deepEqual(M.review(sv), { q: 'Grad u kojem je rođen Ivo Andrić?', a: 'Na Drini ćuprija → Ivo Andrić → Dolac' });
});
