// Dnevna tura: pet kratkih zadataka dnevno, isti za sve igrače, jedan pokušaj, s ljestvicom.
// Zadatke, vrijeme i ocjenu vodi server (server/daily.mjs); preglednik dobiva zadatak bez odgovora.
// Igrača predstavlja tajni ključ s ovog uređaja (localStorage) i javni nadimak; računa nema.
// app.js poziva MZ_DAILY.render(root, api) dok je mode 'daily' i MZ_DAILY.homeInfo() za gumb na početnom ekranu.
(function () {
  'use strict';
  const START = '2026-12-06';            // Tura #1 (isto kao raspored na serveru)
  const KEY = 'mz_daily_v1', SEC = 'mz_daily_sec';
  const API_FALLBACK = 'https://trivia-tavern.chaos-ballad.workers.dev';   // GitHub Pages nema vlastiti server
  const NAME = { who: 'Tko sam ja?', emoji: 'Emoji zagonetka', q: 'Kviz', link: 'Poveži parove', ulj: 'Uljez', order: 'Poredaj' };
  const ICON = { who: '🕵️', emoji: '🎬', q: '❓', link: '🔗', ulj: '🧩', order: '📏' };
  const SQ = ['🟥', '🟨', '🟩'];
  const SHAPES = ['A', 'B', 'C', 'D', 'E'];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (x, d) => x.toFixed(d).replace('.', ',');

  // ---------- vrijeme (isto pravilo kao na serveru: ponoć po Zagrebu) ----------
  const startUtc = Date.UTC(+START.slice(0, 4), +START.slice(5, 7) - 1, +START.slice(8, 10));
  function offH(ms) { const y = new Date(ms).getUTCFullYear(); const ls = (m) => { const e = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, e.getUTCDate() - e.getUTCDay(), 1); }; return ms >= ls(2) && ms < ls(9) ? 2 : 1; }
  function dayNo(ms) { ms = ms == null ? Date.now() : +ms; return Math.floor((ms + offH(ms) * 3600e3 - startUtc) / 864e5) + 1; }
  function msToNext(ms) { ms = ms == null ? Date.now() : +ms; const l = ms + offH(ms) * 3600e3; return (Math.floor(l / 864e5) + 1) * 864e5 - l; }
  function untilText(ms) { const m = Math.ceil(ms / 60e3), h = Math.floor(m / 60); return h ? h + ' h ' + (m % 60) + ' min' : m + ' min'; }
  function untilShort(ms) { const m = Math.ceil(ms / 60e3), h = Math.floor(m / 60); return h ? h + ' h' : m + ' min'; }

  // ---------- lokalna kopija zadnjeg odgovora servera (za početni ekran bez mreže) ----------
  function load() { let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {} if (!s || s.v !== 2 || typeof s.h !== 'object' || !s.h) s = { v: 2, h: {} }; return s; }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function secret() {
    let s = null; try { s = localStorage.getItem(SEC); } catch (e) {}
    if (s && /^[A-Za-z0-9_-]{22,64}$/.test(s)) return s;
    const b = new Uint8Array(24); crypto.getRandomValues(b);
    s = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    try { localStorage.setItem(SEC, s); } catch (e) {}
    return s;
  }
  function remember(v) {
    const s = load(), n = v.n;
    if (v.me) { s.streak = v.me.streak; s.sday = n; }
    if (v.run && v.run.done) s.h[n] = { r: v.run.res };
    s.prog = v.run && !v.run.done ? n : 0;
    for (const d of Object.keys(s.h)) if (+d < n - 60) delete s.h[d];
    save(s);
  }

  // ---------- server ----------
  const api = () => ((window.TAVERN_CLOUD && window.TAVERN_CLOUD.apiOrigin) || API_FALLBACK).replace(/\/$/, '');
  async function call(action, body) {
    let r;
    try { r = await fetch(api() + '/api/daily/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sec: secret(), ...(body || {}) }), cache: 'no-store' }); }
    catch (e) { const x = new Error('net'); x.net = 1; throw x; }
    let v = null; try { v = await r.json(); } catch (e) {}
    if (!r.ok || !v || v.t === 'error') { const x = new Error((v && v.message) || 'Server trenutno nije dostupan.'); x.reason = v && v.reason; x.view = v && v.view; throw x; }
    return v;
  }

  // ---------- stanje prikaza ----------
  let root = null, API = {}, view = 'load', V = null, B = null, T = null, S = null, last = null, busy = false, msg = '', note = '', noteT = 0, tab = 'today', clock = 0, deadline = 0, lastSec = -1, confirmForget = false;
  const sfx = (n) => { try { if (API.sfx) API.sfx(n); } catch (e) {} };
  const active = () => !!root && root.classList.contains('daily-screen');

  function apply(v) {
    V = v; remember(v);
    const r = v.run;
    if (!v.me) view = 'name';
    else if (r && r.done) { view = view === 'fb' && last ? 'fb' : 'res'; if (!B) loadBoard(); }
    else if (r && r.task) {
      if (view !== 'task' || !T || T.i !== r.i) { T = { i: r.i, ...r.task }; S = T.k === 'link' ? { m: [-1, -1, -1, -1], sel: -1 } : T.k === 'order' ? { seq: [] } : { pick: -1 }; }
      else T = { ...T, ...r.task, i: r.i };
      deadline = Date.now() + r.left; view = 'task';
    }
    else if (r && r.i > 0) view = view === 'fb' && last ? 'fb' : 'ready';
    else view = 'intro';
  }
  async function act(action, body, after) {
    if (busy) return; busy = true; msg = ''; draw();
    try { const v = await call(action, body); if (after) after(v); else apply(v); }
    catch (e) {
      if (e.view && view === 'name') V = e.view; else if (e.view) { last = null; apply(e.view); }
      msg = e.net ? 'Nema veze sa serverom. Provjeri internet i pokušaj ponovno.' : e.message;
      if (!V) view = 'err';
    } finally { busy = false; draw(); }
  }
  async function loadBoard() { try { B = await call('board'); } catch (e) { B = { err: 1 }; } if (view === 'res') draw(); }
  function open() { view = 'load'; V = null; B = null; T = null; last = null; msg = ''; confirmForget = false; draw(); act('state'); }

  // ---------- iscrtavanje ----------
  function draw() {
    if (!active()) return stopClock();
    const n = V ? V.n : dayNo();
    let h;
    if (view === 'load') h = '<div class="dl-load">Učitavam dnevnu turu…</div>';
    else if (view === 'err' || !V) h = errV();
    else if (view === 'name') h = nameV(n);
    else if (view === 'intro') h = introV(n);
    else if (view === 'ready') h = readyV(n);
    else if (view === 'task') h = taskV(n);
    else if (view === 'fb') h = fbV(n);
    else h = resV(n);
    const f = document.activeElement && document.activeElement.id === 'dlname' ? document.activeElement.value : null;
    root.innerHTML = '<div class="dl' + (busy ? ' busy' : '') + '" data-v="' + view + '">' + h + '</div>';
    if (f !== null) { const el = document.getElementById('dlname'); if (el) { el.value = f; el.focus(); } }
    if (view === 'task' || view === 'res') startClock(); else stopClock();
    const me = view === 'res' && root.querySelector('.dl-board .dl-lb.me'), pn = me && root.querySelector('.dl-panel');
    if (pn && me.offsetTop + me.offsetHeight > pn.clientHeight) pn.scrollTop = me.offsetTop - pn.clientHeight / 2;
    tickClock();
  }
  const msgV = () => (msg ? '<div class="dl-msg" role="alert">' + esc(msg) + '</div>' : '');
  function errV() { return '<div class="dl-head"><div class="dl-t">Dnevna tura</div></div><div class="dl-sub">' + esc(msg || 'Dnevna tura treba internet. Provjeri vezu i pokušaj ponovno.') + '</div><div class="dl-act"><button class="btn home-cta dl-go" data-dl="retry"><span class="hb-t">Pokušaj ponovno</span></button><button class="btn ghost" data-dl="home">Početni ekran</button></div>'; }
  function head(n, extra) { return '<div class="dl-head"><div class="dl-t">Dnevna tura <b>#' + n + '</b></div>' + (extra || '') + '</div>'; }
  function label(t) { return t.kr ? '👑 Pitanje za krunu' : ICON[t.k] + ' ' + NAME[t.k]; }
  function dani(k) { return k % 10 === 1 && k % 100 !== 11 ? 'dan' : 'dana'; }
  function nameV(n) {
    const rename = !!(V && V.me);
    let pre = ''; try { pre = rename ? V.me.name : localStorage.getItem('mz_name') || ''; } catch (e) {}
    return head(n) + '<form class="dl-name" id="dlform" autocomplete="off"><label for="dlname">' + (rename ? 'Novi nadimak' : 'Tvoj nadimak na ljestvici') + '</label>' +
      '<input id="dlname" maxlength="16" value="' + esc(pre) + '" placeholder="npr. Mateo" autocomplete="off" autocapitalize="words" spellcheck="false">' +
      '<div class="dl-rules"><p>Nadimak je javan na ljestvici dnevne ture.</p><p>Računa nema: igra te prepoznaje po ovom uređaju.</p></div>' + msgV() +
      '<div class="dl-act"><button class="btn home-cta dl-go" type="submit"' + (busy ? ' disabled' : '') + '><span class="hb-t">' + (rename ? 'Spremi' : 'Dalje') + '</span></button><button class="btn ghost" type="button" data-dl="' + (rename ? 'back' : 'home') + '">Natrag</button></div></form>';
  }
  function introV(n) {
    const s = V.me.streak;
    return head(n, '<div class="dl-streak">' + esc(V.me.name) + (s ? ' · 🔥 ' + s + ' ' + dani(s) + ' zaredom' : '') + '</div>') +
      '<ol class="dl-plan">' + V.plan.map((t) => '<li><span class="dl-ic">' + (t.kr ? '👑' : ICON[t.k]) + '</span><span>' + esc(t.kr ? 'Pitanje za krunu' : NAME[t.k]) + (t.c ? '<small>' + esc(t.c) + '</small>' : '') + '</span><em>' + t.s + ' s</em></li>').join('') + '</ol>' +
      '<div class="dl-rules"><p>Jedan pokušaj dnevno, zadaci su isti za sve.</p><p>Bodovi za ljestvicu: 🟩 2, 🟨 1.</p></div>' + msgV() +
      '<div class="dl-act"><button class="btn home-cta dl-go" data-dl="go"' + (busy ? ' disabled' : '') + '><span class="hb-t">Kreni</span></button><button class="btn ghost" data-dl="home">Natrag</button></div>';
  }
  function readyV(n) {
    const r = V.run, t = V.plan[r.i];
    return head(n) + progress(r.res, r.i) + '<div class="dl-sub">Sljedeći zadatak: <b>' + esc(label(t)) + '</b> · ' + t.s + ' s</div>' + msgV() +
      '<div class="dl-act"><button class="btn home-cta dl-go" data-dl="next"' + (busy ? ' disabled' : '') + '><span class="hb-t">Nastavi</span></button><button class="btn ghost" data-dl="home">Početni ekran</button></div>';
  }
  function progress(res, cur) { return '<div class="dl-prog" aria-label="Zadatak ' + Math.min(5, cur + 1) + ' od 5">' + [0, 1, 2, 3, 4].map((i) => '<span class="' + (res[i] != null ? 'g' + res[i] : i === cur ? 'now' : '') + '"></span>').join('') + '</div>'; }
  function timer() { const left = Math.max(0, deadline - Date.now()), fr = left / (V.plan[T.i].s * 1000); return '<div class="dl-tm"><div class="timer' + (left <= 5000 ? ' urgent' : '') + '" id="dltimer"><div id="dlbar" style="width:' + (Math.min(1, fr) * 100).toFixed(1) + '%"></div></div><span id="dlnum">' + Math.ceil(left / 1000) + '</span></div>'; }
  function optsHtml(o, cls, show, pick) {
    return '<div class="dl-opts' + (cls ? ' ' + cls : '') + '">' + o.map((x, i) => '<button class="p-opt o' + (i % 4) + (show ? (i === show.a ? ' dl-ok' : i === pick ? ' dl-bad' : ' dim') : '') + '" data-dl="opt" data-i="' + i + '"' + (show || busy ? ' disabled' : '') + '><span class="shape">' + SHAPES[i] + '</span><span class="otxt">' + esc(x) + '</span></button>').join('') + '</div>';
  }
  function taskV() {
    const t = T, s = S, dis = busy ? ' disabled' : '';
    const top = progress(V.run.res, t.i) + timer() + '<div class="dl-k">' + esc(label(t)) + (t.k === 'q' ? '<small>' + esc(t.c) + '</small>' : '') + '</div>';
    if (t.k === 'who') {
      return top + '<div class="dl-who"><div class="dl-wk">' + esc(t.c) + '</div><ol>' + t.cl.map((c, i) => '<li><i>' + (i + 1) + '.</i>' + esc(c) + '</li>').join('') + '</ol></div>' +
        optsHtml(t.o, 'two') + '<div class="dl-row"><button class="btn ghost dl-small" data-dl="clue"' + (t.cl.length >= 4 || busy ? ' disabled' : '') + '>Još jedan trag (' + t.cl.length + '/4)</button></div>' +
        '<div class="dl-hint">Pogodak iz 1. ili 2. traga je 🟩, iz 3. ili 4. je 🟨.</div>' + msgV();
    }
    if (t.k === 'emoji') return top + '<div class="dl-emo" aria-label="Emoji zagonetka">' + esc(t.e) + '</div><div class="dl-sub">' + esc(t.c) + '</div>' + optsHtml(t.o) + msgV();
    if (t.k === 'q') return top + '<div class="p-q dl-q">' + esc(t.t) + '</div>' + optsHtml(t.o) + msgV();
    if (t.k === 'ulj') return top + '<div class="dl-sub">Četiri pojma imaju nešto zajedničko. Koji je uljez?</div>' + optsHtml(t.o, 'ulj') + msgV();
    if (t.k === 'link') {
      const col = (l) => (l >= 0 ? ' c' + l : '');
      const L = t.L.map((x, l) => '<button class="mg-btn dl-lk' + col(s.m[l] >= 0 ? l : -1) + (s.sel === l ? ' sel' : '') + '" data-dl="L" data-i="' + l + '"' + dis + '>' + esc(x) + '</button>').join('');
      const R = t.R.map((x, j) => '<button class="mg-btn dl-lk' + col(s.m.indexOf(j)) + '" data-dl="R" data-i="' + j + '"' + dis + '>' + esc(x) + '</button>').join('');
      return top + '<div class="dl-sub">' + esc(t.t) + ': dodirni pojam lijevo, pa njegov par desno.</div><div class="dl-link"><div>' + L + '</div><div>' + R + '</div></div>' +
        '<div class="dl-row"><button class="btn dl-small" data-dl="check"' + (s.m.every((x) => x >= 0) && !busy ? '' : ' disabled') + '>Provjeri</button></div>' + msgV();
    }
    if (t.k === 'order') {
      return top + '<div class="dl-sub"><b>' + esc(t.t) + '</b><br>Dodiruj redom: 1 = ' + esc(t.lo) + ' … 4 = ' + esc(t.hi) + '</div><div class="mg-list dl-ord">' +
        t.it.map((x, j) => { const pos = s.seq.indexOf(j); return '<button class="mg-btn' + (pos >= 0 ? ' set' : '') + '" data-dl="ord" data-i="' + j + '"' + (pos >= 0 || busy ? ' disabled' : '') + '><span class="n">' + (pos >= 0 ? pos + 1 : '') + '</span>' + esc(x) + '</button>'; }).join('') + '</div>' +
        '<div class="dl-row"><button class="btn ghost dl-small" data-dl="undo"' + (s.seq.length && !busy ? '' : ' disabled') + '>Poništi</button><button class="btn dl-small" data-dl="check"' + (s.seq.length === 4 && !busy ? '' : ' disabled') + '>Provjeri</button></div>' + msgV();
    }
    return '';
  }
  function fbV(n) {
    if (!last || !T) { view = V.run && V.run.done ? 'res' : 'ready'; return view === 'res' ? resV(n) : readyV(n); }
    const t = T, s = S, g = last.g, rv = last.rv || {}, done = V.run && V.run.done;
    const verdict = '<div class="dl-verdict g' + g + '">' + ((last.timeUp || last.late) && g === 0 ? '⏱ Vrijeme je isteklo' : g === 2 ? '✔︎ Točno!' : g === 1 ? 'Djelomično točno' : '✘ Netočno') + '</div>';
    let body = '';
    if (t.k === 'who' && rv.cl) body = '<div class="dl-who all"><div class="dl-wk">' + esc(t.c) + '</div><ol>' + rv.cl.map((c, i) => '<li' + (i < last.cl ? '' : ' class="more"') + '><i>' + (i + 1) + '.</i>' + esc(c) + '</li>').join('') + '</ol></div><div class="dl-ans">' + esc(t.o[rv.a]) + (g ? ' · pogođeno iz ' + last.cl + '. traga' : '') + '</div>';
    else if (t.k === 'emoji') body = '<div class="dl-emo">' + esc(t.e) + '</div><div class="dl-ans">' + esc(t.o[rv.a]) + '</div>';
    else if (t.k === 'q') body = '<div class="p-q dl-q">' + esc(t.t) + '</div>' + optsHtml(t.o, '', { a: rv.a }, s.pick);
    else if (t.k === 'ulj') body = '<div class="dl-ans">Uljez: <b>' + esc(t.o[rv.a]) + '</b><br><small>Ostali: ' + esc(rv.t) + '</small></div>';
    else if (t.k === 'link' && rv.R) body = '<div class="dl-sub">' + esc(t.t) + '</div><div class="mg-list">' + t.L.map((x, l) => '<div class="mg-btn set dl-pair' + (s.m[l] === rv.R[l] ? ' ok' : ' no') + '">' + esc(x) + ' — ' + esc(t.R[rv.R[l]]) + '</div>').join('') + '</div>';
    else if (t.k === 'order' && rv.seq) body = '<div class="dl-sub">' + esc(t.t) + '</div><div class="mg-list">' + rv.seq.map((j, k) => '<div class="mg-btn set dl-pair' + (s.seq[k] === j ? ' ok' : ' no') + '"><span class="n">' + (k + 1) + '</span>' + esc(t.it[j]) + (rv.v ? '<span class="val">' + esc(rv.v[k]) + '</span>' : '') + '</div>').join('') + '</div>';
    return progress(V.run.res, -1) + '<div class="dl-k">' + esc(label(t)) + '</div>' + verdict + body + msgV() +
      '<div class="dl-act"><button class="btn home-cta dl-go" data-dl="' + (done ? 'res' : 'next') + '"' + (busy ? ' disabled' : '') + '><span class="hb-t">' + (done ? 'Rezultat' : 'Dalje') + '</span></button></div>';
  }
  function boardRows(rows, me) {
    if (!rows || !rows.length) return '<div class="dl-empty">Još nitko nije na ljestvici.</div>';
    const myName = V.me && V.me.name;
    let h = rows.map((r) => '<div class="dl-lb' + (r.name === myName ? ' me' : '') + '"><span class="r">' + (rows.filter((x) => x.pts > r.pts).length + 1) + '.</span><span class="nm">' + esc(r.name) + '</span><span class="p">' + r.pts + '</span></div>').join('');
    if (me && me.rank > rows.length) h += '<div class="dl-lb gap">…</div><div class="dl-lb me"><span class="r">' + me.rank + '.</span><span class="nm">' + esc(myName) + '</span><span class="p">' + me.pts + '</span></div>';
    return h;
  }
  function panel() {
    if (!B) return '<div class="dl-empty">Učitavam ljestvicu…</div>';
    if (B.err) return '<div class="dl-empty">Ljestvica se nije učitala. <button class="dl-link-btn" data-dl="board">Pokušaj ponovno</button></div>';
    if (tab === 'today') {
      const d = B.today;
      return '<div class="dl-today"><div class="dl-tl">Danas igralo <b>' + d.players + '</b> · prosjek <b>' + num(d.avg, 1) + '/5</b>' + (d.rank ? ' · ti si <b>' + d.rank + '.</b>' : '') + '</div>' +
        V.plan.map((t, i) => '<div class="dl-bar"><span class="k">' + (t.kr ? '👑' : ICON[t.k]) + '</span><span class="b"><i style="width:' + d.pct[i] + '%"></i></span><span class="c">' + d.pct[i] + ' %</span></div>').join('') +
        '<div class="dl-dt">Koliko je igrača točno riješilo pojedini zadatak</div></div>';
    }
    const L = tab === 'week' ? B.week : B.all;
    return '<div class="dl-board"><div class="dl-lb hd"><span class="r">#</span><span class="nm">Nadimak</span><span class="p">bodovi</span></div>' + boardRows(L.top, L.me) + '</div>';
  }
  function resV(n) {
    const r = V.run;
    if (!r || !r.done) return introV(n);
    const w = r.res.filter((x) => x === 2).length, me = V.me;
    const tabs = [['today', 'Krčma danas'], ['week', 'Ovaj tjedan'], ['all', 'Sve vrijeme']];
    return head(n) +
      '<div class="dl-sq" aria-label="' + w + ' od 5 točno">' + r.res.map((g) => '<span>' + SQ[g] + '</span>').join('') + '</div>' +
      '<div class="dl-score"><b>' + w + '/5</b> · ' + r.pts + ' bod.' + ' · 🔥 ' + me.streak + (me.frz ? ' · ❄️' : '') + '</div>' +
      '<div class="dl-tabs" role="tablist">' + tabs.map(([k, l]) => '<button role="tab" aria-selected="' + (tab === k) + '" class="' + (tab === k ? 'on' : '') + '" data-dl="tab" data-k="' + k + '">' + l + '</button>').join('') + '</div>' +
      '<div class="dl-panel" role="tabpanel">' + panel() + '</div>' +
      '<div class="dl-next">Nova tura za <b id="dlnext">' + untilText(msToNext()) + '</b></div>' +
      (note ? '<div class="dl-note" role="status">' + esc(note) + '</div>' : '') +
      '<div class="dl-act two"><button class="btn home-cta dl-go" data-dl="share"><span class="hb-t">Podijeli</span></button><button class="btn ghost" data-dl="home">Početni ekran</button></div>' +
      '<div class="dl-foot"><b>' + esc(me.name) + '</b> · <button class="dl-link-btn" data-dl="rename">Promijeni nadimak</button> · ' +
      (confirmForget ? '<button class="dl-link-btn warn" data-dl="forget2">Da, obriši sve</button>' : '<button class="dl-link-btn" data-dl="forget">Obriši moje podatke</button>') + '</div>';
  }
  function shareText() {
    const r = V.run, w = r.res.filter((x) => x === 2).length, s = V.me.streak, rank = B && B.today && B.today.rank;
    const extra = [V.plan[0].k === 'who' && r.w ? '🕵️ ' + r.w + '. trag' : '', s ? '🔥 ' + s : '', rank ? '🏆 ' + rank + './' + B.today.players : ''].filter(Boolean).join(' · ');
    return 'Trivia Tavern · Dnevna tura #' + V.n + '\n' + r.res.map((g) => SQ[g]).join('') + ' ' + w + '/5' + (extra ? '\n' + extra : '') + '\n' + (API.url ? API.url() : location.origin + location.pathname);
  }

  // ---------- sat ----------
  function startClock() { if (!clock) clock = setInterval(tickClock, 200); }
  function stopClock() { if (clock) { clearInterval(clock); clock = 0; } }
  function tickClock() {
    if (!active()) return stopClock();
    if (view === 'res') { const el = document.getElementById('dlnext'); if (el) el.textContent = untilText(msToNext()); if (V && !busy && dayNo() !== V.n) open(); return; }
    if (view !== 'task' || !T) return;
    const left = Math.max(0, deadline - Date.now()), total = V.plan[T.i].s * 1000;
    const bar = document.getElementById('dlbar'), numEl = document.getElementById('dlnum'), tm = document.getElementById('dltimer');
    if (bar) bar.style.width = (Math.min(1, left / total) * 100).toFixed(1) + '%';
    if (numEl) numEl.textContent = Math.ceil(left / 1000);
    if (tm) tm.classList.toggle('urgent', left <= 5000);
    const sec = Math.ceil(left / 1000);
    if (left > 0 && sec <= 3 && sec !== lastSec) { lastSec = sec; sfx('beep'); }
    if (left <= 0 && !busy) { lastSec = -1; submit(true); }
  }

  // ---------- radnje ----------
  // Na isteku vremena šalje se ono što je igrač dotad složio (djelomični parovi i redoslijed vrijede).
  function submit(timeUp) {
    if (busy || view !== 'task' || !T) return;
    const s = S, ans = T.k === 'link' ? s.m.slice() : T.k === 'order' ? s.seq.slice() : s.pick;
    act('answer', { i: T.i, ans }, (v) => {
      last = { ...v.last, timeUp };
      V = v; remember(v); view = 'fb';
      if (v.run && v.run.done) loadBoard();
      sfx(last.g === 2 ? 'correct' : last.g === 1 ? 'pop' : 'wrong');
    });
  }
  async function share() {
    const text = shareText();
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); flash('Rezultat je kopiran. Zalijepi ga u razgovor.'); return; }
      flash(text);
    } catch (e) { if (!(e && e.name === 'AbortError')) flash('Dijeljenje nije uspjelo. Pokušaj ponovno.'); }
  }
  function flash(t) { note = t; clearTimeout(noteT); noteT = setTimeout(() => { note = ''; if (view === 'res') draw(); }, 4000); draw(); }
  function onSubmit(e) {
    if (!active() || !e.target || e.target.id !== 'dlform') return;
    e.preventDefault();
    const el = document.getElementById('dlname'), name = el ? el.value.trim() : '';
    if (el) el.blur();
    try { if (name) localStorage.setItem('mz_name', name.slice(0, 12)); } catch (x) {}
    const renaming = !!(V && V.me);
    act('name', { name }, (v) => { apply(v); if (renaming && v.run && v.run.done) { view = 'res'; B = null; loadBoard(); } });
  }
  function onClick(e) {
    const b = e.target.closest('[data-dl]');
    if (!b || b.disabled || !active()) return;
    const a = b.dataset.dl, i = +b.dataset.i;
    if (a === 'home') { stopClock(); if (API.home) API.home(); return; }
    if (a === 'retry') return open();
    if (a === 'go' || a === 'next') { sfx('tap'); last = null; return act('start'); }
    if (a === 'res') { view = 'res'; sfx('fanfare'); return draw(); }
    if (a === 'share') return share();
    if (a === 'tab') { tab = b.dataset.k; return draw(); }
    if (a === 'board') { B = null; draw(); return loadBoard(); }
    if (a === 'rename') { view = 'name'; msg = ''; confirmForget = false; return draw(); }
    if (a === 'back') { view = 'res'; msg = ''; return draw(); }
    if (a === 'forget') { confirmForget = true; return draw(); }
    if (a === 'forget2') return act('forget', {}, () => { try { localStorage.removeItem(SEC); localStorage.removeItem(KEY); } catch (x) {} stopClock(); if (API.home) API.home(); });
    if (view !== 'task' || !T || busy) return;
    const t = T, s = S;
    if (a === 'opt') { s.pick = i; return submit(false); }
    if (a === 'clue' && t.k === 'who') { sfx('pop'); return act('clue'); }
    if (t.k === 'link') {
      if (a === 'L') { if (s.m[i] >= 0) { s.m[i] = -1; s.sel = -1; } else s.sel = s.sel === i ? -1 : i; sfx('tap'); return draw(); }
      if (a === 'R') { const had = s.m.indexOf(i); if (s.sel >= 0) { if (had >= 0) s.m[had] = -1; s.m[s.sel] = i; s.sel = -1; } else if (had >= 0) s.m[had] = -1; sfx('tap'); return draw(); }
      if (a === 'check' && s.m.every((x) => x >= 0)) return submit(false);
    }
    if (t.k === 'order') {
      if (a === 'ord' && !s.seq.includes(i) && s.seq.length < 4) { s.seq.push(i); sfx('tap'); return draw(); }
      if (a === 'undo') { s.seq.pop(); return draw(); }
      if (a === 'check' && s.seq.length === 4) return submit(false);
    }
  }

  window.MZ_DAILY = {
    // Poziva app.js kad je mode 'daily'. root je #app; api: { home(), sfx(name), url() }
    render(el, apiObj) {
      if (root !== el) { root = el; root.addEventListener('click', onClick); root.addEventListener('submit', onSubmit); }
      API = apiObj || {};
      el.className = 'screen phone daily-screen';
      if (view === 'load' || !V) open(); else draw();
    },
    leave() { stopClock(); view = 'load'; V = null; B = null; T = null; last = null; msg = ''; if (root) root.classList.remove('daily-screen'); },
    // Za gumb na početnom ekranu (bez mreže; iz lokalne kopije zadnjeg odgovora servera)
    homeInfo() {
      const s = load(), n = dayNo(), h = s.h[n];
      const streak = s.sday >= n - 1 ? s.streak || 0 : 0;
      return { n, played: !!h, won: h ? h.r.filter((x) => x === 2).length : 0, streak, inProgress: s.prog === n && !h, next: untilShort(msToNext()) };
    },
    _test: { dayNo, msToNext },
  };
})();
