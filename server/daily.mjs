// Dnevna tura na serveru: raspored s odgovorima ostaje ovdje, igrač dobiva zadatak bez odgovora,
// server mjeri vrijeme, broji tragove, ocjenjuje i vodi ljestvicu. Bez računa: igrača predstavlja tajni ključ
// s uređaja (spremamo samo njegov SHA-256), uz javni nadimak. IP adrese i otisci uređaja se ne spremaju.
import FIXED from './daily-fixed.json' with { type: 'json' };
import { makeDay } from './daily-gen.mjs';

// Tura #1. Prva dva dana su objavljena prije nego što je server počeo sam slagati dane (daily-fixed.json);
// sve ostale server složi kad ih prvi put zatraži i spremi (rasporeda s odgovorima nema u repozitoriju).
export const START = FIXED.start;
export const TIME = { who: 60, emoji: 25, q: 20, link: 45, ulj: 20, order: 40 };   // sekunde po zadatku
export const GRACE = 3500;          // mreža: odgovor poslan u zadnjoj sekundi još se priznaje
export const MAX_NEW_PER_DAY = 2000; // gornja granica novih igrača u 24 h (besplatni Cloudflare plan)
const TOP = 10;

// ---------- vrijeme (ponoć po Zagrebu; EU ljetno računanje: zadnja nedjelja ožujka i listopada u 01:00 UTC) ----------
const startUtc = Date.UTC(+START.slice(0, 4), +START.slice(5, 7) - 1, +START.slice(8, 10));
export function zagrebOffsetH(ms) {
  const y = new Date(ms).getUTCFullYear();
  const lastSun = (m) => { const end = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, end.getUTCDate() - end.getUTCDay(), 1); };
  return ms >= lastSun(2) && ms < lastSun(9) ? 2 : 1;
}
export function dayNo(ms) { const local = ms + zagrebOffsetH(ms) * 3600e3; return Math.floor((local - startUtc) / 864e5) + 1; }
export function msToNext(ms) { const local = ms + zagrebOffsetH(ms) * 3600e3; return (Math.floor(local / 864e5) + 1) * 864e5 - local; }
export function weekStart(n) { const wd = new Date(startUtc + (n - 1) * 864e5).getUTCDay(); return n - ((wd + 6) % 7); }   // ponedjeljak

// ---------- zadaci ----------
function seeded(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
export function perm(len, seed) { const r = seeded(seed), a = [...Array(len).keys()]; for (let i = len - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const lperm = (n, i) => perm(4, 'lnk' + n + ':' + i), operm = (n, i) => perm(4, 'ord' + n + ':' + i);

// Što igrač vidi tijekom zadatka (bez točnog odgovora i bez podataka iz kojih se on može izračunati)
export function stripTask(t, n, i, cl) {
  if (t.k === 'who') return { k: t.k, c: t.c, o: t.o, cl: t.cl.slice(0, Math.max(1, Math.min(4, cl || 1))) };
  if (t.k === 'emoji') return { k: t.k, c: t.c, e: t.e, o: t.o };
  if (t.k === 'q') return { k: t.k, c: t.c, t: t.t, o: t.o, ...(t.kr ? { kr: 1 } : {}) };
  if (t.k === 'ulj') return { k: t.k, o: t.o };
  if (t.k === 'link') return { k: t.k, t: t.t, L: t.p.map((p) => p[0]), R: lperm(n, i).map((ri) => t.p[ri][1]) };
  if (t.k === 'order') return { k: t.k, t: t.t, lo: t.lo, hi: t.hi, it: operm(n, i).map((ix) => t.p[ix]) };
  return { k: t.k };
}
// Što igrač vidi nakon zadatka
export function reveal(t, n, i) {
  if (t.k === 'who') return { a: t.a, cl: t.cl };
  if (t.k === 'ulj') return { a: t.a, t: t.t };
  if (t.k === 'link') { const rp = lperm(n, i); return { R: t.p.map((_, l) => rp.indexOf(l)) }; }       // za svaki lijevi pojam: mjesto točnog para desno
  if (t.k === 'order') { const op = operm(n, i); return { seq: [0, 1, 2, 3].map((r) => op.indexOf(r)), v: t.v || null }; }   // točan redoslijed kao mjesta na ekranu
  return { a: t.a };
}
const isIdx = (x, len) => Number.isInteger(x) && x >= 0 && x < len;
// 2 = točno, 1 = djelomično, 0 = netočno ili isteklo. Za Poveži i Poredaj priznaje se djelomični napredak.
export function grade(t, n, i, cl, ans) {
  if (t.k === 'who') return isIdx(ans, t.o.length) && ans === t.a ? (cl <= 2 ? 2 : 1) : 0;
  if (t.k === 'q' || t.k === 'emoji' || t.k === 'ulj') return isIdx(ans, t.o.length) && ans === t.a ? 2 : 0;
  if (t.k === 'link') {
    if (!Array.isArray(ans) || ans.length !== 4) return 0;
    const used = ans.filter((x) => x !== -1);
    if (!used.every((x) => isIdx(x, 4)) || new Set(used).size !== used.length) return 0;
    const rp = lperm(n, i), ok = ans.filter((x, l) => x !== -1 && rp[x] === l).length;
    return ok === 4 ? 2 : ok >= 2 ? 1 : 0;
  }
  if (t.k === 'order') {
    if (!Array.isArray(ans) || ans.length > 4 || !ans.every((x) => isIdx(x, 4)) || new Set(ans).size !== ans.length) return 0;
    const op = operm(n, i), ok = ans.filter((x, k) => op[x] === k).length;
    return ok === 4 ? 2 : ok >= 2 ? 1 : 0;
  }
  return 0;
}

// ---------- nadimci ----------
// Javno vidljivi: 2–16 znakova (slova, brojke, razmak, . _ -), bez vulgarnosti i uvreda.
const BAD = ['kurac', 'kurc', 'pick', 'pizd', 'jebe', 'jeba', 'jebo', 'jebi', 'jeben', 'govno', 'sranj', 'kurv', 'drolj', 'peder', 'supak', 'seljacin', 'ciganin', 'ustas', 'cetnik', 'hitler', 'nazi', 'fuck', 'shit', 'bitch', 'cunt', 'dick', 'nigg', 'fagg', 'whore', 'slut', 'retard', 'admin', 'moderator'];
export function cleanName(raw) {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 16 || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(name)) return null;
  const flat = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')
    .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/[^a-z]/g, '');
  if (BAD.some((w) => flat.includes(w))) return null;
  return name;
}
const nameKey = (name) => name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');

async function sha256(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
const validSec = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{22,64}$/.test(s);

// ---------- serija ----------
// Uzastopni odigrani dani; svakih 7 dana jedno zamrzavanje (najviše jedno) pokriva jedan propušteni dan.
export function streakNow(p, n) { if (!p || !p.last) return 0; if (p.last >= n - 1) return p.cur; if (p.last === n - 2 && p.frz > 0) return p.cur; return 0; }
export function closeDay(p, n) {
  if (p.last === n) return p;
  if (p.last === n - 1) p.cur++;
  else if (p.last === n - 2 && p.frz > 0) { p.frz--; p.cur++; }
  else p.cur = 1;
  p.last = n; p.max = Math.max(p.max || 0, p.cur);
  if (p.cur % 7 === 0) p.frz = 1;
  return p;
}

// ---------- jezgra (spremište se predaje: SQLite u Durable Objectu, memorija u testovima) ----------
export class DailyCore {
  // data: pitanja (DATA iz data/questions.js); Worker ih predaje iz generated/engine.mjs
  constructor(store, now = () => Date.now(), data = null) { this.store = store; this.now = now; this.data = data; }
  // Zadaci ture n: objavljeni dan ostaje isti zauvijek; novi se složi jednom i spremi prije nego što ga itko vidi.
  tasksFor(n) {
    if (n >= 1 && n <= FIXED.days.length) return FIXED.days[n - 1];
    const saved = this.store.day(n);
    if (saved) return saved;
    const last = new Map();
    FIXED.days.forEach((d, i) => d.forEach((t) => last.set(t.src, i + 1)));
    for (const [m, ts] of this.store.days()) for (const t of ts) if ((last.get(t.src) || 0) < m) last.set(t.src, m);
    if (!this.data) throw new Error('Dnevna tura: nema pitanja za slaganje novog dana');
    const ts = makeDay(this.data, n, last);
    this.store.saveDay(n, ts);
    return ts;
  }
  async handle(action, body) {
    if (!body || typeof body !== 'object' || !validSec(body.sec)) return { status: 400, value: { t: 'error', reason: 'invalid', message: 'Neispravan zahtjev.' } };
    const pid = await sha256('daily:' + body.sec), now = this.now(), n = dayNo(now), S = this.store;
    let p = S.player(pid);
    const err = (reason, message, status = 400) => ({ status, value: { t: 'error', reason, message, ...(p ? { view: this.view(p, this.settle(S.run(n, pid), n, now), n, now) } : {}) } });
    if (action === 'forget') { if (p) { S.deletePlayer(pid); } return { status: 200, value: { ok: true } }; }
    if (action === 'name') {
      const name = cleanName(body.name);
      if (!name) return err('name', 'Nadimak treba imati 2 do 16 slova ili brojki i ne smije biti uvredljiv.');
      const other = S.playerByKey(nameKey(name));
      if (other && other.id !== pid) return err('taken', 'Taj nadimak je zauzet. Odaberi drugi.', 409);
      if (!p) {
        if (S.countNewSince(now - 864e5) >= MAX_NEW_PER_DAY) return err('capacity', 'Danas je prijavljeno previše novih igrača. Pokušaj sutra.', 429);
        p = { id: pid, name, key: nameKey(name), created: now, pts: 0, played: 0, cur: 0, max: 0, last: 0, frz: 0 };
      } else { p.name = name; p.key = nameKey(name); }
      S.savePlayer(p);
      return { status: 200, value: this.view(p, this.settle(S.run(n, pid), n, now), n, now) };
    }
    if (action === 'board') return { status: 200, value: this.board(p, n) };
    if (action === 'state') { const run = this.settle(S.run(n, pid), n, now); return { status: 200, value: this.view(S.player(pid), run, n, now) }; }
    if (!p) return err('noname', 'Prvo odaberi nadimak.', 403);
    let run = this.settle(S.run(n, pid), n, now);
    p = S.player(pid);   // settle je možda zaključio turu i ažurirao igrača
    const ts = this.tasksFor(n);
    if (action === 'start') {
      if (!run) run = { day: n, pid, i: 0, started: 0, cl: 1, res: [], done: 0, pts: 0, w: 0 };
      if (!run.done && !run.started) { run.started = now; run.cl = 1; S.saveRun(run); }
      return { status: 200, value: this.view(p, run, n, now) };
    }
    if (!run || run.done || !run.started) return err('stale', 'Zadatak nije u tijeku.', 409);
    const t = ts[run.i];
    if (action === 'clue') {
      if (t.k !== 'who') return err('invalid', 'Ovaj zadatak nema tragove.');
      run.cl = Math.min(4, run.cl + 1); S.saveRun(run);
      return { status: 200, value: this.view(p, run, n, now) };
    }
    if (action === 'answer') {
      if (body.i !== run.i) return err('stale', 'Taj zadatak je već završen.', 409);
      const late = now - run.started > TIME[t.k] * 1000 + GRACE;
      const g = late ? 0 : grade(t, n, run.i, run.cl, body.ans);
      const i = run.i, cl = run.cl;
      this.finish(p, run, g, n);
      const v = this.view(p, run, n, now);
      v.last = { i, g, cl, late: late ? 1 : 0, rv: reveal(t, n, i) };
      return { status: 200, value: v };
    }
    return err('invalid', 'Nepoznata radnja.', 404);
  }
  // Zadatak kojem je isteklo vrijeme (npr. igrač je zatvorio aplikaciju) zaključuje se s 0 bodova.
  settle(run, n, now) {
    if (!run || run.done) return run;
    const ts = this.tasksFor(n);
    let changed = false;
    while (!run.done && run.started && now - run.started > TIME[ts[run.i].k] * 1000 + GRACE) { this.finish(this.store.player(run.pid), run, 0, n, true); changed = true; }
    if (changed) this.store.saveRun(run);
    return run;
  }
  finish(p, run, g, n, quiet) {
    const t = this.tasksFor(n)[run.i];
    if (run.i === 0 && t.k === 'who' && g > 0) run.w = run.cl;
    run.res.push(g); run.i++; run.started = 0; run.cl = 1;
    if (run.i >= 5) {
      run.done = 1; run.pts = run.res.reduce((a, b) => a + b, 0);
      if (p) { p.pts += run.pts; p.played++; closeDay(p, n); this.store.savePlayer(p); }
    }
    if (!quiet) this.store.saveRun(run);
  }
  view(p, run, n, now) {
    const ts = this.tasksFor(n);
    const v = { t: 'daily', n, next: msToNext(now), plan: ts.map((t) => ({ k: t.k, ...(t.k === 'q' ? { c: t.c } : {}), ...(t.kr ? { kr: 1 } : {}), s: TIME[t.k] })) };
    v.me = p ? { name: p.name, streak: streakNow(p, n), max: p.max, pts: p.pts, played: p.played, frz: p.frz } : null;
    if (run) {
      v.run = { i: run.i, res: run.res, done: run.done, pts: run.pts, w: run.w };
      if (!run.done && run.started) { const t = ts[run.i]; v.run.task = stripTask(t, n, run.i, run.cl); v.run.cl = run.cl; v.run.left = Math.max(0, run.started + TIME[t.k] * 1000 - now); }
    } else v.run = null;
    return v;
  }
  board(p, n) {
    const S = this.store, today = S.dayRuns(n), dist = [0, 0, 0, 0, 0, 0], per = [0, 0, 0, 0, 0];
    for (const r of today) { dist[r.res.filter((g) => g === 2).length]++; r.res.forEach((g, i) => { if (g === 2) per[i]++; }); }
    const cnt = today.length;
    const mine = p && today.find((r) => r.pid === p.id);
    const todayRank = mine ? today.filter((r) => r.pts > mine.pts).length + 1 : 0;
    const ws = weekStart(n), week = S.top('week', ws, n, TOP), all = S.top('all', 0, 0, TOP);
    const out = {
      t: 'board', n,
      today: { players: cnt, avg: cnt ? today.reduce((a, r) => a + r.res.filter((g) => g === 2).length, 0) / cnt : 0, dist, pct: per.map((x) => (cnt ? Math.round((x / cnt) * 100) : 0)), rank: todayRank },
      week: { from: ws, top: week, me: p ? S.rank('week', ws, n, p.id) : null },
      all: { top: all, me: p ? S.rank('all', 0, 0, p.id) : null },
    };
    return out;
  }
}

// ---------- SQLite spremište (Durable Object) ----------
export class SqlStore {
  constructor(sql) {
    this.sql = sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, pts INTEGER NOT NULL DEFAULT 0, played INTEGER NOT NULL DEFAULT 0, cur INTEGER NOT NULL DEFAULT 0, max INTEGER NOT NULL DEFAULT 0, last INTEGER NOT NULL DEFAULT 0, frz INTEGER NOT NULL DEFAULT 0)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS runs (day INTEGER NOT NULL, pid TEXT NOT NULL, i INTEGER NOT NULL, started INTEGER NOT NULL, cl INTEGER NOT NULL, res TEXT NOT NULL, done INTEGER NOT NULL, pts INTEGER NOT NULL, w INTEGER NOT NULL, PRIMARY KEY (day, pid))`);
    sql.exec('CREATE INDEX IF NOT EXISTS runs_done ON runs (done, day)');
    sql.exec('CREATE INDEX IF NOT EXISTS players_pts ON players (pts)');
    sql.exec('CREATE TABLE IF NOT EXISTS days (n INTEGER PRIMARY KEY, tasks TEXT NOT NULL)');
  }
  day(n) { const r = this.sql.exec('SELECT tasks FROM days WHERE n = ?', n).toArray()[0]; return r ? JSON.parse(r.tasks) : null; }
  days() { return this.sql.exec('SELECT n, tasks FROM days').toArray().map((r) => [r.n, JSON.parse(r.tasks)]); }
  saveDay(n, ts) { this.sql.exec('INSERT INTO days (n, tasks) VALUES (?, ?) ON CONFLICT(n) DO NOTHING', n, JSON.stringify(ts)); }
  player(id) { const r = this.sql.exec('SELECT * FROM players WHERE id = ?', id).toArray()[0]; return r ? { ...r } : null; }
  playerByKey(key) { const r = this.sql.exec('SELECT * FROM players WHERE key = ?', key).toArray()[0]; return r ? { ...r } : null; }
  countNewSince(ts) { return this.sql.exec('SELECT COUNT(*) AS c FROM players WHERE created >= ?', ts).one().c; }
  savePlayer(p) { this.sql.exec('INSERT INTO players (id, name, key, created, pts, played, cur, max, last, frz) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, key = excluded.key, pts = excluded.pts, played = excluded.played, cur = excluded.cur, max = excluded.max, last = excluded.last, frz = excluded.frz', p.id, p.name, p.key, p.created, p.pts, p.played, p.cur, p.max, p.last, p.frz); }
  deletePlayer(id) { this.sql.exec('DELETE FROM runs WHERE pid = ?', id); this.sql.exec('DELETE FROM players WHERE id = ?', id); }
  run(day, pid) { const r = this.sql.exec('SELECT * FROM runs WHERE day = ? AND pid = ?', day, pid).toArray()[0]; return r ? { ...r, res: JSON.parse(r.res) } : null; }
  saveRun(r) { this.sql.exec('INSERT INTO runs (day, pid, i, started, cl, res, done, pts, w) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(day, pid) DO UPDATE SET i = excluded.i, started = excluded.started, cl = excluded.cl, res = excluded.res, done = excluded.done, pts = excluded.pts, w = excluded.w', r.day, r.pid, r.i, r.started, r.cl, JSON.stringify(r.res), r.done, r.pts, r.w); }
  dayRuns(day) { return this.sql.exec('SELECT pid, res, pts FROM runs WHERE day = ? AND done = 1', day).toArray().map((r) => ({ pid: r.pid, pts: r.pts, res: JSON.parse(r.res) })); }
  top(kind, from, to, limit) {
    const rows = kind === 'week'
      ? this.sql.exec('SELECT p.name AS name, SUM(r.pts) AS pts, COUNT(*) AS days FROM runs r JOIN players p ON p.id = r.pid WHERE r.done = 1 AND r.day BETWEEN ? AND ? GROUP BY r.pid ORDER BY pts DESC, days ASC, p.created ASC LIMIT ?', from, to, limit).toArray()
      : this.sql.exec('SELECT name, pts, played AS days, max FROM players WHERE played > 0 ORDER BY pts DESC, played ASC, created ASC LIMIT ?', limit).toArray();
    return rows.map((r) => ({ ...r }));
  }
  rank(kind, from, to, pid) {
    if (kind === 'week') {
      const me = this.sql.exec('SELECT COALESCE(SUM(pts), 0) AS pts, COUNT(*) AS days FROM runs WHERE pid = ? AND done = 1 AND day BETWEEN ? AND ?', pid, from, to).one();
      if (!me.days) return null;
      const better = this.sql.exec('SELECT COUNT(*) AS c FROM (SELECT SUM(pts) AS s FROM runs WHERE done = 1 AND day BETWEEN ? AND ? GROUP BY pid) WHERE s > ?', from, to, me.pts).one().c;
      const total = this.sql.exec('SELECT COUNT(DISTINCT pid) AS c FROM runs WHERE done = 1 AND day BETWEEN ? AND ?', from, to).one().c;
      return { rank: better + 1, pts: me.pts, days: me.days, of: total };
    }
    const p = this.player(pid); if (!p || !p.played) return null;
    const better = this.sql.exec('SELECT COUNT(*) AS c FROM players WHERE played > 0 AND pts > ?', p.pts).one().c;
    const total = this.sql.exec('SELECT COUNT(*) AS c FROM players WHERE played > 0').one().c;
    return { rank: better + 1, pts: p.pts, days: p.played, of: total };
  }
}

// ---------- memorijsko spremište (testovi i lokalni pregled bez servera) ----------
export class MemoryStore {
  constructor() { this.players = new Map(); this.runs = new Map(); this.dayMap = new Map(); }
  day(n) { const d = this.dayMap.get(n); return d ? JSON.parse(d) : null; }
  days() { return [...this.dayMap].map(([n, d]) => [n, JSON.parse(d)]); }
  saveDay(n, ts) { if (!this.dayMap.has(n)) this.dayMap.set(n, JSON.stringify(ts)); }
  player(id) { const p = this.players.get(id); return p ? { ...p } : null; }
  playerByKey(key) { for (const p of this.players.values()) if (p.key === key) return { ...p }; return null; }
  countNewSince(ts) { return [...this.players.values()].filter((p) => p.created >= ts).length; }
  savePlayer(p) { this.players.set(p.id, { ...p }); }
  deletePlayer(id) { this.players.delete(id); for (const k of [...this.runs.keys()]) if (k.endsWith(':' + id)) this.runs.delete(k); }
  run(day, pid) { const r = this.runs.get(day + ':' + pid); return r ? JSON.parse(JSON.stringify(r)) : null; }
  saveRun(r) { this.runs.set(r.day + ':' + r.pid, JSON.parse(JSON.stringify(r))); }
  dayRuns(day) { return [...this.runs.values()].filter((r) => r.day === day && r.done).map((r) => ({ pid: r.pid, pts: r.pts, res: r.res.slice() })); }
  weekRows(from, to) {
    const m = new Map();
    for (const r of this.runs.values()) if (r.done && r.day >= from && r.day <= to && this.players.has(r.pid)) { const x = m.get(r.pid) || { pid: r.pid, pts: 0, days: 0 }; x.pts += r.pts; x.days++; m.set(r.pid, x); }
    return [...m.values()];
  }
  top(kind, from, to, limit) {
    const order = (a, b) => b.pts - a.pts || a.days - b.days || a.created - b.created;
    const rows = kind === 'week' ? this.weekRows(from, to).map((x) => ({ ...x, created: this.players.get(x.pid).created, name: this.players.get(x.pid).name }))
      : [...this.players.values()].filter((p) => p.played > 0).map((p) => ({ name: p.name, pts: p.pts, days: p.played, max: p.max, created: p.created }));
    return rows.sort(order).slice(0, limit).map((r) => (kind === 'week' ? { name: r.name, pts: r.pts, days: r.days } : { name: r.name, pts: r.pts, days: r.days, max: r.max }));
  }
  rank(kind, from, to, pid) {
    if (kind === 'week') { const rows = this.weekRows(from, to), me = rows.find((r) => r.pid === pid); return me ? { rank: rows.filter((r) => r.pts > me.pts).length + 1, pts: me.pts, days: me.days, of: rows.length } : null; }
    const p = this.players.get(pid); if (!p || !p.played) return null;
    const all = [...this.players.values()].filter((x) => x.played > 0);
    return { rank: all.filter((x) => x.pts > p.pts).length + 1, pts: p.pts, days: p.played, of: all.length };
  }
}

// ---------- Durable Object ----------
export class DailyBoard {
  constructor(ctx, env, data) { this.core = new DailyCore(new SqlStore(ctx.storage.sql), undefined, data); }
  async fetch(request) {
    let msg; try { msg = await request.json(); } catch { return Response.json({ t: 'error', reason: 'invalid', message: 'Neispravan zahtjev.' }, { status: 400 }); }
    const r = await this.core.handle(msg && msg.action, msg && msg.body);
    return Response.json(r.value, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
  }
}
