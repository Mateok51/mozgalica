// Dnevna tura na serveru: ocjenjivanje, vrijeme, tragovi, jedan pokušaj, nadimci, serija i ljestvica.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { readFile } from 'node:fs/promises';
import { build as buildEngine } from '../build.mjs';

const bundleDaily = await build({ entryPoints: [new URL('../daily.mjs', import.meta.url).pathname], bundle: true, write: false, format: 'esm', platform: 'neutral', loader: { '.json': 'json' } });
const M = await import('data:text/javascript;base64,' + Buffer.from(bundleDaily.outputFiles[0].text).toString('base64'));
const SCHED = JSON.parse(await readFile(new URL('../daily-schedule.json', import.meta.url), 'utf8'));
const DAY1 = Date.parse('2026-12-06T10:00:00+01:00');

function core(t0 = DAY1) { const clock = { t: t0 }; const c = new M.DailyCore(new M.MemoryStore(), () => clock.t); return { c, clock, call: async (a, b) => (await c.handle(a, b)).value, status: async (a, b) => (await c.handle(a, b)).status }; }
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
    const t = SCHED.days[n - 1][i];
    if (i > 0) v = await h.call('start', { sec: s });
    assert.equal(v.run.i, i);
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
  for (let n = 1; n <= 30; n++) SCHED.days[n - 1].forEach((t, i) => {
    const s = JSON.stringify(M.stripTask(t, n, i, 1));
    assert.ok(!/"a":/.test(s) && !s.includes('"src"'), 'nema odgovora ni oznake izvora: ' + s);
    if (t.k === 'who') assert.equal(M.stripTask(t, n, i, 1).cl.length, 1);
    if (t.k === 'ulj') assert.ok(!s.includes(t.t), 'tema uljeza se ne otkriva unaprijed');
    if (t.k === 'link') assert.notDeepEqual(M.stripTask(t, n, i).R, t.p.map((p) => p[1]).slice(), 'parovi desno su promiješani (osim ako je slučajno isto)');
  });
});

test('nadimci: duljina, znakovi, vulgarnosti i zauzetost', async () => {
  assert.equal(M.cleanName('  Ana   Marija '), 'Ana Marija');
  for (const bad of ['A', 'x'.repeat(17), '<b>Ana</b>', 'K.u.r.a.c', 'jeb3m', 'p1zda', 'Admin', '']) assert.equal(M.cleanName(bad), null, bad);
  assert.equal(M.cleanName('Đuro_99'), 'Đuro_99');
  const h = core();
  assert.equal((await h.call('name', { sec: sec(1), name: 'Ana' })).me.name, 'Ana');
  const taken = await h.c.handle('name', { sec: sec(2), name: 'ana' });
  assert.equal(taken.status, 409);
  assert.equal((await h.call('name', { sec: sec(1), name: 'Ana B' })).me.name, 'Ana B', 'vlasnik može promijeniti nadimak');
  assert.equal(await h.status('start', { sec: sec(3) }), 403, 'bez nadimka nema igre');
  assert.equal(await h.status('state', { sec: 'kratko' }), 400);
});

test('cijela tura: ocjena na serveru, jedan pokušaj, serija i bodovi', async () => {
  const h = core();
  await h.call('name', { sec: sec(1), name: 'Ana' });
  const v = await playDay(h, sec(1), 1, [1]);
  assert.equal(v.run.done, 1);
  const t0 = SCHED.days[0][0];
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
  const t = SCHED.days[0][0]; assert.equal(t.k, 'who');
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
  const late = await h.c.handle('answer', { sec: sec(1), i: 1, ans: SCHED.days[0][1].a });
  assert.equal(late.status, 409, 'zadatak je već zaključen s 0 bodova');
  v = await h.call('state', { sec: sec(1) });
  assert.deepEqual(v.run.res, [1, 0]);
  // odgovor u zadnjoj sekundi (mrežno kašnjenje) se priznaje
  v = await h.call('start', { sec: sec(1) });
  h.clock.t += M.TIME[SCHED.days[0][2].k] * 1000 + 1500;
  v = await h.call('answer', { sec: sec(1), i: 2, ans: correct(SCHED.days[0][2], 1, 2) });
  assert.equal(v.last.g, 2);
});

test('djelomični napredak u Poveži i Poredaj, neispravni odgovori', () => {
  const link = SCHED.days[0][2]; assert.equal(link.k, 'link');
  const ok = correct(link, 1, 2);
  assert.equal(M.grade(link, 1, 2, 1, ok), 2);
  assert.equal(M.grade(link, 1, 2, 1, [ok[0], ok[1], -1, -1]), 1);
  assert.equal(M.grade(link, 1, 2, 1, [ok[0], ok[0], ok[2], ok[3]]), 0, 'isti par dvaput');
  assert.equal(M.grade(link, 1, 2, 1, 'x'), 0);
  const ord = SCHED.days[2][2]; assert.equal(ord.k, 'order');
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
  assert.equal(b.today.players, 2);
  assert.equal(b.today.rank, 2);
  assert.equal(b.all.top[0].name, 'Igrac 1');
  assert.ok(!JSON.stringify(b).includes('"pid"') && !JSON.stringify(b).includes('"id"'), 'ljestvica ne otkriva ključeve igrača');
  assert.equal(b.week.me.rank, 2); assert.equal(b.week.me.of, 2);
  assert.equal(b.today.pct.length, 5);
  // brisanje: igrač nestaje s ljestvice i nadimak je slobodan
  await h.call('forget', { sec: sec(1) });
  const b2 = await h.call('board', { sec: sec(3) });
  assert.ok(!b2.all.top.some((r) => r.name === 'Igrac 1'));
  assert.equal((await h.call('name', { sec: sec(4), name: 'Igrac 1' })).me.name, 'Igrac 1');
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
  } finally { await mf.dispose(); }
});
