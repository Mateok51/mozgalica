// Dnevna tura na serveru: raspored s odgovorima ostaje ovdje, igrač dobiva zadatak bez odgovora,
// server mjeri vrijeme, broji tragove, ocjenjuje i vodi ljestvicu. Bez računa: igrača predstavlja tajni ključ
// s uređaja (spremamo samo njegov SHA-256) i nadimak koji vide samo prijatelji iz „Moje krčme”.
// Drugi igrači ne vide tuđe nadimke ni koliko igrača ima: samo vlastiti položaj i postotak po zadatku.
// IP adrese i otisci uređaja se ne spremaju.
import FIXED from './daily-fixed.json' with { type: 'json' };
import { makeDay } from './daily-gen.mjs';

// Tura #1. Prva dva dana su objavljena prije nego što je server počeo sam slagati dane (daily-fixed.json);
// sve ostale server složi kad ih prvi put zatraži i spremi (rasporeda s odgovorima nema u repozitoriju).
export const START = FIXED.start;
export const TIME = { who: 60, emoji: 25, q: 20, link: 45, ulj: 20, order: 40, num: 30, sv: 45 };   // sekunde po zadatku
export const GRACE = 3500;          // mreža: odgovor poslan u zadnjoj sekundi još se priznaje
export const MAX_NEW_PER_DAY = 2000; // gornja granica novih igrača u 24 h (besplatni Cloudflare plan)
export const MAX_FRIENDS = 50;      // najviše prijatelja u krčmi
export const MIN_PCT = 20;          // postotak po zadatku tek kad ga je riješilo barem toliko igrača (ne otkriva koliko ih igra)
const MAX_JOIN_FAILS = 20;          // pogrešnih kodova pozivnice po igraču dnevno
// Titule krčme prema ukupnim bodovima dnevne ture (najviše 10 na dan); titula se nikad ne gubi.
export const TITLES = [[0, 'Šegrt'], [25, 'Perač vrčeva'], [60, 'Konobar'], [120, 'Točilac'], [220, 'Kuhar'], [400, 'Pivar'], [700, 'Krčmar'], [1200, 'Legenda krčme']];
export function titleOf(pts) { let i = 0; while (i + 1 < TITLES.length && pts >= TITLES[i + 1][0]) i++; return i; }
// Postotak zaokružen na 5 (iz promjena tijekom dana ne može se izračunati broj igrača)
export const pct5 = (ok, n) => (n >= MIN_PCT ? Math.round((ok / n) * 20) * 5 : null);
// Kod pozivnice: 8 znakova bez sličnih slova (0/O, 1/I/L)
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newCode() { const b = new Uint8Array(8); crypto.getRandomValues(b); return [...b].map((x) => CODE_ABC[x % CODE_ABC.length]).join(''); }
export const validCode = (c) => typeof c === 'string' && /^[A-HJKMNP-Z2-9]{8}$/.test(c);
const handle = (pid) => pid.slice(0, 16);   // oznaka prijatelja za klijent (ne otkriva ključ)

// ---------- vrijeme (ponoć po Zagrebu; EU ljetno računanje: zadnja nedjelja ožujka i listopada u 01:00 UTC) ----------
const startUtc = Date.UTC(+START.slice(0, 4), +START.slice(5, 7) - 1, +START.slice(8, 10));
export function zagrebOffsetH(ms) {
  const y = new Date(ms).getUTCFullYear();
  const lastSun = (m) => { const end = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, end.getUTCDate() - end.getUTCDay(), 1); };
  return ms >= lastSun(2) && ms < lastSun(9) ? 2 : 1;
}
export function dayNo(ms) { const local = ms + zagrebOffsetH(ms) * 3600e3; return Math.floor((local - startUtc) / 864e5) + 1; }
export function msToNext(ms) {
  const off = zagrebOffsetH(ms), local = ms + off * 3600e3, next = (Math.floor(local / 864e5) + 1) * 864e5;
  let utc = next - off * 3600e3;
  const off2 = zagrebOffsetH(utc); if (off2 !== off) utc = next - off2 * 3600e3;
  return utc - ms;
}
export function weekStart(n) { const wd = new Date(startUtc + (n - 1) * 864e5).getUTCDay(); return n - ((wd + 6) % 7); }   // ponedjeljak

// ---------- zadaci ----------
// Krčmareva procjena (num): godina (nk 'god') ili broj (nk 'est') u 3 pokušaja; nakon svakog smjer i blizina.
// Iste granice kao u glavnoj igri (engine.js NUM_HEAT; tests/num-games.test.cjs provjerava da su jednake).
export const NUM_TRIES = 3;
export const NUM_HEAT = { god: [2, 5, 20], est: [0.05, 0.15, 0.5] };
export function numHeat(k, a, g) {
  const d = Math.abs(g - a), t = NUM_HEAT[k === 'god' ? 'god' : 'est'];
  const x = k === 'god' ? d : (a > 0 ? d / a : (d === 0 ? 0 : Infinity));
  return x <= t[0] ? 3 : x <= t[1] ? 2 : x <= t[2] ? 1 : 0;
}
// pokušaj za igrača: [broj, smjer (1 = više/kasnije, -1 = manje/ranije, 0 = pogodak), blizina 0–3]
const numFb = (t, gs) => (gs || []).map((g) => { const h = numHeat(t.nk, t.a, g); return [g, h === 3 ? 0 : g < t.a ? 1 : -1, h]; });
// 2 = pogodak, 1 = bez pogotka ali zadnji pokušaj 🔥 blizu, 0 = inače
export function numGrade(t, gs) {
  if (!Array.isArray(gs) || !gs.length) return 0;
  if (gs.some((g) => numHeat(t.nk, t.a, g) === 3)) return 2;
  return numHeat(t.nk, t.a, gs[gs.length - 1]) === 2 ? 1 : 0;
}
const numMax = (t) => (t.nk === 'god' ? 2100 : 1e10);
// Zapečaćeni svitak (sv): rečenica s ugniježđenim zagradama, tri pečata iznutra prema van (isto kao svStage u engine.js).
// Igrač dobiva samo trenutni sloj; točan odgovor sloja tek nakon svog odabira, pa se svitak odmotava i kad pogriješi.
export const SV_RE = /^[^[\]{}]*\[[^[\]{}]*\[[^[\]{}]+\][^[\]{}]*\][^[\]{}]*$/;
export function svStage(t, l, n) { let s = t; for (let i = 0; i < n && i < l.length - 1; i++) s = s.replace(/\[([^[\]]*)\]/, '{' + l[i].r + '}'); return s; }
const svFb = (t, gs) => (gs || []).slice(0, t.l.length).map((c, j) => [c, c === t.l[j].a ? 1 : 0, t.l[j].o[t.l[j].a]]);
const svOk = (t, gs) => svFb(t, gs).filter((x) => x[1]).length;
// 2 = sva tri pečata točno, 1 = dva, 0 = inače
export const svGrade = (t, gs) => { const ok = svOk(t, gs); return ok >= 3 ? 2 : ok === 2 ? 1 : 0; };
function seeded(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
export function perm(len, seed) { const r = seeded(seed), a = [...Array(len).keys()]; for (let i = len - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const lperm = (n, i) => perm(4, 'lnk' + n + ':' + i), operm = (n, i) => perm(4, 'ord' + n + ':' + i);

// Što igrač vidi tijekom zadatka (bez točnog odgovora i bez podataka iz kojih se on može izračunati)
export function stripTask(t, n, i, cl, gs) {
  if (t.k === 'num') return { k: t.k, nk: t.nk, t: t.t, u: t.u || '', fb: numFb(t, gs) };
  if (t.k === 'sv') { const n0 = Math.min((gs || []).length, t.l.length); return { k: t.k, t: svStage(t.t, t.l, n0), o: n0 < t.l.length ? t.l[n0].o : null, fb: svFb(t, gs) }; }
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
  if (t.k === 'num') return { a: t.a };
  if (t.k === 'sv') return { a: t.l.map((x) => x.a), w: t.l.map((x) => x.o[x.a]), t: svStage(t.t, t.l, t.l.length) };
  return { a: t.a };
}
// Pregled nakon završene ture: pitanje i točan odgovor kao tekst (šalje se tek kad je igrač završio sve zadatke)
export function review(t) {
  const o = () => (t.o && t.o[t.a]) || '';
  if (t.k === 'who') return { q: 'Tko sam ja? (' + t.c + ')', a: o(), x: t.cl.join(' · ') };
  if (t.k === 'emoji') return { q: t.e + ' (' + t.c + ')', a: o() };
  if (t.k === 'ulj') return { q: 'Uljez: tema „' + t.t + '”', a: o(), x: t.o.filter((_, i) => i !== t.a).join(', ') };
  if (t.k === 'link') return { q: t.t, a: t.p.map((x) => x[0] + ' – ' + x[1]).join(' · ') };
  if (t.k === 'order') return { q: t.t, a: t.p.map((x, i) => x + (t.v && t.v[i] != null ? ' (' + t.v[i] + ')' : '')).join(' → ') };
  if (t.k === 'sv') return { q: svStage(t.t, t.l, t.l.length).replace(/[{}]/g, ''), a: t.l.map((x) => x.o[x.a]).join(' → ') };
  if (t.k === 'num') return { q: t.t, a: t.nk === 'god' ? t.a + '.' : String(t.a).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + (t.u ? ' ' + t.u : '') };
  return { q: t.t, a: o() };
}
const isIdx = (x, len) => Number.isInteger(x) && x >= 0 && x < len;
// 2 = točno, 1 = djelomično, 0 = netočno ili isteklo. Za Poveži i Poredaj priznaje se djelomični napredak.
// Duh prijatelja: koliko je od 4 para ili mjesta točno (za prikaz prijateljeva odgovora)
export function okCount(t, n, i, ans) {
  if (!Array.isArray(ans)) return 0;
  const used = ans.filter((x) => x >= 0);
  if (new Set(used).size !== used.length) return 0;
  if (t.k === 'link') { const rp = lperm(n, i); return ans.filter((x, l) => isIdx(x, 4) && rp[x] === l).length; }
  if (t.k === 'order') { const op = operm(n, i); return ans.filter((x, k) => isIdx(x, 4) && op[x] === k).length; }
  return 0;
}
// spremljeni odabir: samo cijeli broj ili kratak niz cijelih brojeva (ništa drugo od klijenta ne ide u bazu)
const cleanAns = (a) => (Number.isInteger(a) && a >= -1 && a < 10 ? a : Array.isArray(a) && a.length <= 4 && a.every((x) => Number.isInteger(x) && x >= -1 && x < 10) ? a.slice() : null);
// lik prijatelja u dnevnoj turi: stalan za igrača (iz oznake), jedan od 8 likova iz igre
const charOf = (pid) => parseInt(pid.slice(0, 6), 16) % 8;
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
// Vide ih prijatelji: 2–16 znakova (slova, brojke, razmak, . _ -), bez vulgarnosti i uvreda. Ne moraju biti jedinstveni.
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

// ---------- pripremljene ture (Worker secret DAILY_DAY_<n>: JSON s 5 zadataka; odgovori nisu u repozitoriju) ----------
const str = (x, max = 200) => typeof x === 'string' && x.trim().length > 0 && x.length <= max;
const strs = (a, len, max) => Array.isArray(a) && a.length === len && a.every((x) => str(x, max));
function validTask(t) {
  if (!t || typeof t !== 'object' || !str(t.src, 80)) return false;
  const opts = (k) => Array.isArray(t.o) && t.o.length === k && t.o.every((x) => str(x, 80)) && Number.isInteger(t.a) && t.a >= 0 && t.a < k;
  if (t.k === 'who') return str(t.c, 40) && strs(t.cl, 4, 90) && opts(4);
  if (t.k === 'emoji') return str(t.c, 40) && str(t.e, 40) && opts(4);
  if (t.k === 'q') return str(t.c, 40) && str(t.t, 160) && opts(4);
  if (t.k === 'ulj') return str(t.t, 60) && opts(5);
  if (t.k === 'link') return str(t.t, 60) && Array.isArray(t.p) && t.p.length === 4 && t.p.every((x) => strs(x, 2, 40));
  if (t.k === 'order') return str(t.t, 60) && str(t.lo, 20) && str(t.hi, 20) && strs(t.p, 4, 40) && (t.v == null || strs(t.v, 4, 30));
  if (t.k === 'sv') return str(t.t, 160) && SV_RE.test(t.t) && Array.isArray(t.l) && t.l.length === 3 &&
    t.l.every((x, i) => x && Array.isArray(x.o) && x.o.length === 4 && x.o.every((y) => str(y, 40)) && Number.isInteger(x.a) && x.a >= 0 && x.a < 4 && (i === 2 || (str(x.r, 40) && !/[[\]{}]/.test(x.r))));
  if (t.k === 'num') return (t.nk === 'god' || t.nk === 'est') && str(t.t, 160) && Number.isInteger(t.a) && t.a >= 0 && t.a <= numMax(t) && (t.u == null || t.u === '' || str(t.u, 20));
  return false;
}
export function planDay(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  let ts; try { ts = JSON.parse(raw); } catch { return null; }
  return Array.isArray(ts) && ts.length === 5 && ts.every(validTask) && ts[4].k === 'q' && ts.filter((t) => t.kr).length <= 1 ? ts.map((t, i) => (i === 4 ? { ...t, kr: 1 } : t)) : null;
}

// ---------- jezgra (spremište se predaje: SQLite u Durable Objectu, memorija u testovima) ----------
export class DailyCore {
  // data: pitanja (DATA iz data/questions.js); Worker ih predaje iz generated/engine.mjs
  // plan(n): pripremljena tura za dan n ili null (u Workeru iz tajne DAILY_DAY_<n>)
  constructor(store, now = () => Date.now(), data = null, plan = null) { this.store = store; this.now = now; this.data = data; this.plan = plan; }
  // Zadaci ture n: objavljeni dan ostaje isti zauvijek; novi se složi jednom i spremi prije nego što ga itko vidi.
  tasksFor(n) {
    if (n >= 1 && n <= FIXED.days.length) return FIXED.days[n - 1];
    const saved = this.store.day(n);
    if (saved) return saved;
    // pripremljena tura vrijedi samo ako dan još nije složen (složeni dan se nikad ne mijenja)
    const planned = this.plan ? this.plan(n) : null;
    if (planned) { this.store.saveDay(n, planned); return planned; }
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
    const err = (reason, message, status = 400) => { const run = p ? this.settle(S.run(n, pid), n, now) : null; return { status, value: { t: 'error', reason, message, ...(p ? { view: this.view(S.player(pid), run, n, now) } : {}) } }; };
    if (action === 'forget') { if (p) { S.deletePlayer(pid); } return { status: 200, value: { ok: true } }; }
    if (action === 'name') {
      const name = cleanName(body.name);
      if (!name) return err('name', 'Nadimak treba imati 2 do 16 slova ili brojki i ne smije biti uvredljiv.');
      // key je stupac UNIQUE iz prve verzije; nadimci više ne moraju biti jedinstveni, pa je key sada oznaka igrača
      if (!p) {
        if (S.countNewSince(now - 864e5) >= MAX_NEW_PER_DAY) return err('capacity', 'Danas je prijavljeno previše novih igrača. Pokušaj sutra.', 429);
        p = { id: pid, name, key: pid, created: now, pts: 0, played: 0, cur: 0, max: 0, last: 0, frz: 0 };
      } else { p.name = name; p.key = pid; }
      S.savePlayer(p);
      const run = this.settle(S.run(n, pid), n, now);
      return { status: 200, value: this.view(S.player(pid), run, n, now) };
    }
    if (action === 'board') return { status: 200, value: this.board(p, n) };
    if (action === 'state') { const run = this.settle(S.run(n, pid), n, now); return { status: 200, value: this.view(S.player(pid), run, n, now) }; }
    if (!p) return err('noname', 'Prvo odaberi nadimak.', 403);
    if (action === 'invite') {
      let code = S.inviteOf(pid);
      if (!code || body.fresh === true) { do code = newCode(); while (S.inviter(code)); S.saveInvite(pid, code, now); }
      return { status: 200, value: { t: 'invite', code } };
    }
    if (action === 'peek' || action === 'join') {
      const fails = S.fails(pid, n);
      if (fails >= MAX_JOIN_FAILS) return err('limit', 'Previše pogrešnih kodova danas. Pokušaj sutra.', 429);
      const code = typeof body.code === 'string' ? body.code.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
      const host = validCode(code) ? S.inviter(code) : null, hp = host && S.player(host);
      if (!hp) { S.addFail(pid, n); return err('code', 'Ta pozivnica ne vrijedi. Zamoli prijatelja za novu.', 404); }
      if (hp.id === pid) return err('self', 'To je tvoja pozivnica. Pošalji je prijatelju.');
      const already = S.isFriend(pid, hp.id);
      if (action === 'peek') return { status: 200, value: { t: 'peek', name: hp.name, title: titleOf(hp.pts), already: already ? 1 : 0 } };
      if (!already) {
        if (S.friendCount(pid) >= MAX_FRIENDS || S.friendCount(hp.id) >= MAX_FRIENDS) return err('full', 'Krčma je puna: najviše ' + MAX_FRIENDS + ' prijatelja.', 409);
        S.addFriends(pid, hp.id, now);
      }
      return { status: 200, value: this.board(p, n) };
    }
    if (action === 'unfriend') {
      const f = typeof body.id === 'string' && /^[0-9a-f]{16}$/.test(body.id) ? S.friends(pid).find((x) => handle(x) === body.id) : null;
      if (f) S.removeFriends(pid, f);
      return { status: 200, value: this.board(p, n) };
    }
    let run = this.settle(S.run(n, pid), n, now);
    p = S.player(pid);   // settle je možda zaključio turu i ažurirao igrača
    const ts = this.tasksFor(n);
    if (action === 'start') {
      const fresh = !run;
      if (!run) run = { day: n, pid, i: 0, started: 0, cl: 1, res: [], done: 0, pts: 0, w: 0 };
      // duh prijatelja se bira samo prije prvog zadatka: prijatelj iz Moje krčme koji je današnju turu već završio
      if (run.i === 0 && !run.started && !run.done) {
        const gh = typeof body.gh === 'string' ? this.ghosts(p, n).find((x) => x.id === body.gh) : null;
        const pk = S.picks(n, pid);
        if (gh) pk.gh = gh.pid; else delete pk.gh;
        S.savePicks(n, pid, pk);
      }
      if (fresh && S.prune) S.prune(n);
      if (!run.done && !run.started) { run.started = now; run.cl = 1; S.saveRun(run); }
      return { status: 200, value: this.view(p, run, n, now) };
    }
    if (!run || run.done || !run.started) return err('stale', 'Zadatak nije u tijeku.', 409);
    const t = ts[run.i];
    if (action === 'clue') {
      if (t.k !== 'who') return err('invalid', 'Ovaj zadatak nema tragove.');
      if (body.i !== undefined && body.i !== run.i) return err('stale', 'Zadatak je promijenjen.', 409);
      run.cl = Math.min(4, run.cl + 1); S.saveRun(run);
      return { status: 200, value: this.view(p, run, n, now) };
    }
    const done = (g, late) => {
      const i = run.i, cl = run.cl;
      const pk = S.picks(n, pid); pk.p = pk.p || {};
      pk.p[i] = { a: t.k === 'num' || t.k === 'sv' ? null : cleanAns(body.ans), cl, ms: Math.max(0, now - run.started) };
      S.savePicks(n, pid, pk);
      this.finish(p, run, g, n);
      const v = this.view(p, run, n, now);
      const st = S.taskStats(n, i);
      v.last = { i, g, cl, late: late ? 1 : 0, rv: reveal(t, n, i), pct: pct5(st.ok, st.n) };
      if (t.k === 'num') v.last.fb = numFb(t, S.guesses(n, pid)[i]);
      if (t.k === 'sv') v.last.fb = svFb(t, S.guesses(n, pid)[i]);
      const gh = this.ghostTask(pk.gh, pid, n, i, t);
      if (gh) v.last.gh = gh;
      return { status: 200, value: v };
    };
    if (action === 'guess' && t.k === 'sv') {
      // Zapečaćeni svitak: odabir za sljedeći pečat (0–3); nakon trećeg zadatak se zaključuje
      if (body.i !== run.i) return err('stale', 'Taj zadatak je već završen.', 409);
      const late = now - run.started > TIME[t.k] * 1000 + GRACE;
      const all = S.guesses(n, pid), gs = all[run.i] || [];
      if (late) return done(svGrade(t, gs), true);
      const g = body.g;
      if (!Number.isInteger(g) || g < 0 || g > 3 || gs.length >= t.l.length) return err('invalid', 'Neispravan odabir.');
      gs.push(g); all[run.i] = gs; S.saveGuesses(n, pid, all);
      if (gs.length >= t.l.length) return done(svGrade(t, gs), false);
      return { status: 200, value: this.view(p, run, n, now) };
    }
    if (action === 'guess') {
      // Krčmareva procjena: jedan pokušaj; nakon pogotka ili trećeg pokušaja zadatak se zaključuje
      if (t.k !== 'num') return err('invalid', 'Ovaj zadatak nema pokušaje.');
      if (body.i !== run.i) return err('stale', 'Taj zadatak je već završen.', 409);
      const late = now - run.started > TIME[t.k] * 1000 + GRACE;
      const all = S.guesses(n, pid), gs = all[run.i] || [];
      if (late) return done(numGrade(t, gs), true);
      const g = body.g;
      if (!Number.isInteger(g) || g < 0 || g > numMax(t) || gs.includes(g) || gs.length >= NUM_TRIES) return err('invalid', 'Neispravan pokušaj.');
      gs.push(g); all[run.i] = gs; S.saveGuesses(n, pid, all);
      if (numHeat(t.nk, t.a, g) === 3 || gs.length >= NUM_TRIES) return done(numGrade(t, gs), false);
      return { status: 200, value: this.view(p, run, n, now) };
    }
    if (action === 'answer') {
      if (body.i !== run.i) return err('stale', 'Taj zadatak je već završen.', 409);
      const late = now - run.started > TIME[t.k] * 1000 + GRACE;
      // procjena: kraj vremena ili odustajanje; vrijede pokušaji poslani na vrijeme
      if (t.k === 'num') return done(numGrade(t, S.guesses(n, pid)[run.i]), late);
      if (t.k === 'sv') return done(svGrade(t, S.guesses(n, pid)[run.i]), late);
      return done(late ? 0 : grade(t, n, run.i, run.cl, body.ans), late);
    }
    return err('invalid', 'Nepoznata radnja.', 404);
  }
  // Zadatak kojem je isteklo vrijeme (npr. igrač je zatvorio aplikaciju) zaključuje se s 0 bodova.
  settle(run, n, now) {
    if (!run || run.done) return run;
    const ts = this.tasksFor(n);
    let changed = false;
    while (!run.done && run.started && now - run.started > TIME[ts[run.i].k] * 1000 + GRACE) {
      const t = ts[run.i], gs = t.k === 'num' || t.k === 'sv' ? this.store.guesses(n, run.pid)[run.i] : null, g = t.k === 'num' ? numGrade(t, gs) : t.k === 'sv' ? svGrade(t, gs) : 0;
      this.finish(this.store.player(run.pid), run, g, n, true); changed = true;
    }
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
    const v = { t: 'daily', n, next: msToNext(now), plan: ts.map((t) => ({ k: t.k, ...(t.k === 'q' ? { c: t.c } : {}), ...(t.k === 'num' ? { nk: t.nk } : {}), ...(t.kr ? { kr: 1 } : {}), s: TIME[t.k] })) };
    v.me = p ? { name: p.name, streak: streakNow(p, n), max: p.max, pts: p.pts, played: p.played, frz: p.frz, title: titleOf(p.pts) } : null;
    if (run) {
      v.run = { i: run.i, res: run.res, done: run.done, pts: run.pts, w: run.w };
      if (!run.done && run.started) { const t = ts[run.i]; v.run.task = stripTask(t, n, run.i, run.cl, t.k === 'num' || t.k === 'sv' ? this.store.guesses(n, run.pid)[run.i] : null); v.run.cl = run.cl; v.run.left = Math.max(0, run.started + TIME[t.k] * 1000 - now); }
    } else v.run = null;
    if (p && (!run || (run.i === 0 && !run.started && !run.done))) v.ghosts = this.ghosts(p, n).map(({ id, name, ch }) => ({ id, name, ch }));
    if (p && run) {
      const g = this.ghostOf(this.store.picks(n, p.id).gh, p.id, n);
      // rezultat prijatelja tek kad je i moja tura gotova; do tada samo tko je za šankom
      if (g) v.gh = { id: handle(g.f.id), name: g.f.name, ch: charOf(g.f.id), ...(run.done ? { res: g.r.res, pts: g.r.pts } : {}) };
    }
    return v;
  }
  // prijatelji koji su danas završili turu, najbliži meni na tjednoj ljestvici prvi
  ghosts(p, n) {
    const S = this.store, ids = S.friends(p.id); if (!ids.length) return [];
    const done = new Map(S.dayRuns(n).filter((r) => ids.includes(r.pid)).map((r) => [r.pid, r])); if (!done.size) return [];
    const ws = weekStart(n), wk = S.weekPts([p.id, ...done.keys()], ws, n), me = wk.get(p.id) || 0;
    return [...done.keys()].map((id) => ({ id: handle(id), pid: id, f: S.player(id), d: Math.abs((wk.get(id) || 0) - me) })).filter((x) => x.f)
      .sort((a, b) => a.d - b.d || a.f.name.localeCompare(b.f.name)).slice(0, 6).map((x) => ({ id: x.id, pid: x.pid, name: x.f.name, ch: charOf(x.pid) }));
  }
  ghostOf(gid, pid, n) {
    if (!gid || !this.store.isFriend(pid, gid)) return null;
    const f = this.store.player(gid), r = f && this.store.run(n, gid);
    return f && r && r.done ? { f, r } : null;
  }
  // prijateljev odgovor na zadatak i: šalje se tek nakon mog zaključanog odgovora
  ghostTask(gid, pid, n, i, t) {
    const g = this.ghostOf(gid, pid, n); if (!g) return null;
    const x = (this.store.picks(n, gid).p || {})[i] || null, out = { name: g.f.name, ch: charOf(g.f.id), g: g.r.res[i] };
    if (x && x.ms != null) out.ms = x.ms;
    if (t.k === 'num') out.fb = numFb(t, this.store.guesses(n, gid)[i]);
    else if (t.k === 'sv') out.ok = svOk(t, this.store.guesses(n, gid)[i]);
    else if (t.k === 'link' || t.k === 'order') { if (x && Array.isArray(x.a)) out.ok = okCount(t, n, i, x.a); }
    else if (x && Number.isInteger(x.a)) out.a = x.a;
    if (t.k === 'who') { const cl = x ? x.cl : i === 0 ? g.r.w : 0; if (cl) out.cl = cl; }
    return out;
  }
  // Javno: samo vlastiti položaj (bez ukupnog broja igrača) i zaokruženi postotak po zadatku.
  // Moja krčma: nadimci i rezultati prijatelja (i moji), danas, ovaj tjedan i ukupno.
  board(p, n) {
    const S = this.store, today = S.dayRuns(n), per = [0, 0, 0, 0, 0];
    for (const r of today) r.res.forEach((g, i) => { if (g === 2) per[i]++; });
    const mine = p && today.find((r) => r.pid === p.id);
    const ws = weekStart(n);
    const out = {
      t: 'board', n,
      today: { pct: per.map((x) => pct5(x, today.length)), rank: mine ? today.filter((r) => r.pts > mine.pts).length + 1 : 0 },
      week: { rank: p ? (S.rank('week', ws, n, p.id) || {}).rank || 0 : 0 },
      all: { rank: p ? (S.rank('all', 0, 0, p.id) || {}).rank || 0 : 0 },
      krcma: [],
    };
    if (p) {
      const ids = [p.id, ...S.friends(p.id)], wk = S.weekPts(ids, ws, n), runs = new Map(today.filter((r) => ids.includes(r.pid)).map((r) => [r.pid, r]));
      for (const id of ids) {
        const f = id === p.id ? p : S.player(id); if (!f) continue;
        const r = runs.get(id);
        out.krcma.push({ id: handle(id), me: id === p.id ? 1 : 0, name: f.name, title: titleOf(f.pts), streak: streakNow(f, n), today: r ? r.pts : null, res: r ? r.res : null, week: wk.get(id) || 0, all: f.pts });
      }
      out.code = S.inviteOf(p.id) || null;
      if (mine && mine.res && mine.res.length >= 5) out.rev = this.tasksFor(n).map(review);
    }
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
    sql.exec('CREATE TABLE IF NOT EXISTS friends (a TEXT NOT NULL, b TEXT NOT NULL, since INTEGER NOT NULL, PRIMARY KEY (a, b))');
    sql.exec('CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, pid TEXT NOT NULL UNIQUE, created INTEGER NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS joinfails (pid TEXT NOT NULL, day INTEGER NOT NULL, c INTEGER NOT NULL, PRIMARY KEY (pid, day))');
    // pokušaji Krčmareve procjene: JSON { indeks zadatka: [brojevi] } po igraču i danu
    sql.exec('CREATE TABLE IF NOT EXISTS guesses (day INTEGER NOT NULL, pid TEXT NOT NULL, g TEXT NOT NULL, PRIMARY KEY (day, pid))');
    // odabiri po zadatku (za duha prijatelja) i odabrani duh: JSON { gh, p: { indeks: { a, cl, ms } } } po igraču i danu
    sql.exec('CREATE TABLE IF NOT EXISTS picks (day INTEGER NOT NULL, pid TEXT NOT NULL, d TEXT NOT NULL, PRIMARY KEY (day, pid))');
  }
  picks(day, pid) { const r = this.sql.exec('SELECT d FROM picks WHERE day = ? AND pid = ?', day, pid).toArray()[0]; return r ? JSON.parse(r.d) : {}; }
  savePicks(day, pid, d) { this.sql.exec('INSERT INTO picks (day, pid, d) VALUES (?, ?, ?) ON CONFLICT(day, pid) DO UPDATE SET d = excluded.d', day, pid, JSON.stringify(d)); }
  // stari odabiri i pokušaji ne trebaju nakon tjedan dana
  prune(n) { this.sql.exec('DELETE FROM picks WHERE day < ?', n - 7); this.sql.exec('DELETE FROM guesses WHERE day < ?', n - 7); }
  guesses(day, pid) { const r = this.sql.exec('SELECT g FROM guesses WHERE day = ? AND pid = ?', day, pid).toArray()[0]; return r ? JSON.parse(r.g) : {}; }
  saveGuesses(day, pid, g) { this.sql.exec('INSERT INTO guesses (day, pid, g) VALUES (?, ?, ?) ON CONFLICT(day, pid) DO UPDATE SET g = excluded.g', day, pid, JSON.stringify(g)); }
  friends(pid) { return this.sql.exec('SELECT b FROM friends WHERE a = ?', pid).toArray().map((r) => r.b); }
  friendCount(pid) { return this.sql.exec('SELECT COUNT(*) AS c FROM friends WHERE a = ?', pid).one().c; }
  isFriend(a, b) { return this.sql.exec('SELECT 1 FROM friends WHERE a = ? AND b = ?', a, b).toArray().length > 0; }
  addFriends(a, b, ts) { this.sql.exec('INSERT OR IGNORE INTO friends (a, b, since) VALUES (?, ?, ?), (?, ?, ?)', a, b, ts, b, a, ts); }
  removeFriends(a, b) { this.sql.exec('DELETE FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', a, b, b, a); }
  inviteOf(pid) { const r = this.sql.exec('SELECT code FROM invites WHERE pid = ?', pid).toArray()[0]; return r ? r.code : null; }
  inviter(code) { const r = this.sql.exec('SELECT pid FROM invites WHERE code = ?', code).toArray()[0]; return r ? r.pid : null; }
  saveInvite(pid, code, ts) { this.sql.exec('DELETE FROM invites WHERE pid = ?', pid); this.sql.exec('INSERT INTO invites (code, pid, created) VALUES (?, ?, ?)', code, pid, ts); }
  fails(pid, day) { const r = this.sql.exec('SELECT c FROM joinfails WHERE pid = ? AND day = ?', pid, day).toArray()[0]; return r ? r.c : 0; }
  addFail(pid, day) { this.sql.exec('DELETE FROM joinfails WHERE day < ?', day - 1); this.sql.exec('INSERT INTO joinfails (pid, day, c) VALUES (?, ?, 1) ON CONFLICT(pid, day) DO UPDATE SET c = c + 1', pid, day); }
  // Zbraja u SQLiteu (bez čitanja i parsiranja svih tura dana u Workeru pri svakom odgovoru)
  taskStats(day, i) { if (!Number.isInteger(i) || i < 0) return { n: 0, ok: 0 }; const r = this.sql.exec("SELECT COUNT(*) AS n, COALESCE(SUM(json_extract(res, ?) = 2), 0) AS ok FROM runs WHERE day = ? AND json_array_length(res) > ?", '$[' + i + ']', day, i).one(); return { n: r.n, ok: r.ok }; }
  weekPts(ids, from, to) { const m = new Map(); for (const id of ids) { const r = this.sql.exec('SELECT COALESCE(SUM(pts), 0) AS s FROM runs WHERE pid = ? AND done = 1 AND day BETWEEN ? AND ?', id, from, to).one(); m.set(id, r.s); } return m; }
  day(n) { const r = this.sql.exec('SELECT tasks FROM days WHERE n = ?', n).toArray()[0]; return r ? JSON.parse(r.tasks) : null; }
  days() { return this.sql.exec('SELECT n, tasks FROM days').toArray().map((r) => [r.n, JSON.parse(r.tasks)]); }
  saveDay(n, ts) { this.sql.exec('INSERT INTO days (n, tasks) VALUES (?, ?) ON CONFLICT(n) DO NOTHING', n, JSON.stringify(ts)); }
  player(id) { const r = this.sql.exec('SELECT * FROM players WHERE id = ?', id).toArray()[0]; return r ? { ...r } : null; }
  countNewSince(ts) { return this.sql.exec('SELECT COUNT(*) AS c FROM players WHERE created >= ?', ts).one().c; }
  savePlayer(p) { this.sql.exec('INSERT INTO players (id, name, key, created, pts, played, cur, max, last, frz) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, key = excluded.key, pts = excluded.pts, played = excluded.played, cur = excluded.cur, max = excluded.max, last = excluded.last, frz = excluded.frz', p.id, p.name, p.key, p.created, p.pts, p.played, p.cur, p.max, p.last, p.frz); }
  deletePlayer(id) { for (const q of ['DELETE FROM runs WHERE pid = ?', 'DELETE FROM friends WHERE a = ?1 OR b = ?1', 'DELETE FROM invites WHERE pid = ?', 'DELETE FROM joinfails WHERE pid = ?', 'DELETE FROM guesses WHERE pid = ?', 'DELETE FROM picks WHERE pid = ?', 'DELETE FROM players WHERE id = ?']) this.sql.exec(q, id); }
  run(day, pid) { const r = this.sql.exec('SELECT * FROM runs WHERE day = ? AND pid = ?', day, pid).toArray()[0]; return r ? { ...r, res: JSON.parse(r.res) } : null; }
  saveRun(r) { this.sql.exec('INSERT INTO runs (day, pid, i, started, cl, res, done, pts, w) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(day, pid) DO UPDATE SET i = excluded.i, started = excluded.started, cl = excluded.cl, res = excluded.res, done = excluded.done, pts = excluded.pts, w = excluded.w', r.day, r.pid, r.i, r.started, r.cl, JSON.stringify(r.res), r.done, r.pts, r.w); }
  dayRuns(day) { return this.sql.exec('SELECT pid, res, pts FROM runs WHERE day = ? AND done = 1', day).toArray().map((r) => ({ pid: r.pid, pts: r.pts, res: JSON.parse(r.res) })); }
  rank(kind, from, to, pid) {
    if (kind === 'week') {
      const me = this.sql.exec('SELECT COALESCE(SUM(pts), 0) AS pts, COUNT(*) AS days FROM runs WHERE pid = ? AND done = 1 AND day BETWEEN ? AND ?', pid, from, to).one();
      if (!me.days) return null;
      const better = this.sql.exec('SELECT COUNT(*) AS c FROM (SELECT SUM(pts) AS s FROM runs WHERE done = 1 AND day BETWEEN ? AND ? GROUP BY pid) WHERE s > ?', from, to, me.pts).one().c;
      return { rank: better + 1, pts: me.pts, days: me.days };
    }
    const p = this.player(pid); if (!p || !p.played) return null;
    const better = this.sql.exec('SELECT COUNT(*) AS c FROM players WHERE played > 0 AND pts > ?', p.pts).one().c;
    return { rank: better + 1, pts: p.pts, days: p.played };
  }
}

// ---------- memorijsko spremište (testovi i lokalni pregled bez servera) ----------
export class MemoryStore {
  constructor() { this.players = new Map(); this.runs = new Map(); this.dayMap = new Map(); this.fr = new Map(); this.inv = new Map(); this.fl = new Map(); this.gs = new Map(); this.pk = new Map(); }
  picks(day, pid) { const d = this.pk.get(day + ':' + pid); return d ? JSON.parse(d) : {}; }
  savePicks(day, pid, d) { this.pk.set(day + ':' + pid, JSON.stringify(d)); }
  guesses(day, pid) { const g = this.gs.get(day + ':' + pid); return g ? JSON.parse(g) : {}; }
  saveGuesses(day, pid, g) { this.gs.set(day + ':' + pid, JSON.stringify(g)); }
  day(n) { const d = this.dayMap.get(n); return d ? JSON.parse(d) : null; }
  days() { return [...this.dayMap].map(([n, d]) => [n, JSON.parse(d)]); }
  saveDay(n, ts) { if (!this.dayMap.has(n)) this.dayMap.set(n, JSON.stringify(ts)); }
  player(id) { const p = this.players.get(id); return p ? { ...p } : null; }
  countNewSince(ts) { return [...this.players.values()].filter((p) => p.created >= ts).length; }
  savePlayer(p) { this.players.set(p.id, { ...p }); }
  deletePlayer(id) {
    this.players.delete(id); for (const k of [...this.runs.keys()]) if (k.endsWith(':' + id)) this.runs.delete(k);
    for (const b of this.friends(id)) this.removeFriends(id, b);
    for (const [c, p] of [...this.inv]) if (p === id) this.inv.delete(c);
    for (const k of [...this.fl.keys()]) if (k.startsWith(id + ':')) this.fl.delete(k);
    for (const k of [...this.gs.keys()]) if (k.endsWith(':' + id)) this.gs.delete(k);
    for (const k of [...this.pk.keys()]) if (k.endsWith(':' + id)) this.pk.delete(k);
  }
  run(day, pid) { const r = this.runs.get(day + ':' + pid); return r ? JSON.parse(JSON.stringify(r)) : null; }
  saveRun(r) { this.runs.set(r.day + ':' + r.pid, JSON.parse(JSON.stringify(r))); }
  dayRuns(day) { return [...this.runs.values()].filter((r) => r.day === day && r.done).map((r) => ({ pid: r.pid, pts: r.pts, res: r.res.slice() })); }
  taskStats(day, i) { let n = 0, ok = 0; for (const r of this.runs.values()) if (r.day === day && r.res.length > i) { n++; if (r.res[i] === 2) ok++; } return { n, ok }; }
  weekRows(from, to) {
    const m = new Map();
    for (const r of this.runs.values()) if (r.done && r.day >= from && r.day <= to && this.players.has(r.pid)) { const x = m.get(r.pid) || { pid: r.pid, pts: 0, days: 0 }; x.pts += r.pts; x.days++; m.set(r.pid, x); }
    return [...m.values()];
  }
  weekPts(ids, from, to) { const rows = this.weekRows(from, to), m = new Map(); for (const id of ids) { const r = rows.find((x) => x.pid === id); m.set(id, r ? r.pts : 0); } return m; }
  rank(kind, from, to, pid) {
    if (kind === 'week') { const rows = this.weekRows(from, to), me = rows.find((r) => r.pid === pid); return me ? { rank: rows.filter((r) => r.pts > me.pts).length + 1, pts: me.pts, days: me.days } : null; }
    const p = this.players.get(pid); if (!p || !p.played) return null;
    const all = [...this.players.values()].filter((x) => x.played > 0);
    return { rank: all.filter((x) => x.pts > p.pts).length + 1, pts: p.pts, days: p.played };
  }
  friends(pid) { return [...(this.fr.get(pid) || [])]; }
  friendCount(pid) { return (this.fr.get(pid) || new Set()).size; }
  isFriend(a, b) { return !!(this.fr.get(a) && this.fr.get(a).has(b)); }
  addFriends(a, b) { for (const [x, y] of [[a, b], [b, a]]) { if (!this.fr.has(x)) this.fr.set(x, new Set()); this.fr.get(x).add(y); } }
  removeFriends(a, b) { if (this.fr.get(a)) this.fr.get(a).delete(b); if (this.fr.get(b)) this.fr.get(b).delete(a); }
  inviteOf(pid) { for (const [c, p] of this.inv) if (p === pid) return c; return null; }
  inviter(code) { return this.inv.get(code) || null; }
  saveInvite(pid, code) { for (const [c, p] of [...this.inv]) if (p === pid) this.inv.delete(c); this.inv.set(code, pid); }
  fails(pid, day) { return this.fl.get(pid + ':' + day) || 0; }
  addFail(pid, day) { this.fl.set(pid + ':' + day, this.fails(pid, day) + 1); }
}

// ---------- Durable Object ----------
export class DailyBoard {
  constructor(ctx, env, data) { this.core = new DailyCore(new SqlStore(ctx.storage.sql), undefined, data, (n) => planDay(env && env['DAILY_DAY_' + n])); }
  async fetch(request) {
    let msg; try { msg = await request.json(); } catch { return Response.json({ t: 'error', reason: 'invalid', message: 'Neispravan zahtjev.' }, { status: 400 }); }
    const r = await this.core.handle(msg && msg.action, msg && msg.body);
    return Response.json(r.value, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
  }
}
