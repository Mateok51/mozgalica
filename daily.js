// Dnevna tura: pet kratkih zadataka dnevno, isti za sve igrače, jedan pokušaj.
// Zadaci su u data/daily.js (učitava se tek kad igrač otvori turu). Napredak, serija i statistika ostaju u pregledniku (localStorage).
// app.js poziva MZ_DAILY.render(root, api) dok je mode 'daily' i MZ_DAILY.homeInfo() za gumb na početnom ekranu.
(function () {
  'use strict';
  const START = '2026-12-06';            // Tura #1 (mora biti isti kao u tools/daily-gen.cjs)
  const KEY = 'mz_daily_v1';
  const TIME = { who: 60, emoji: 25, q: 20, link: 45, ulj: 20, order: 40 };   // sekunde po zadatku
  const NAME = { who: 'Tko sam ja?', emoji: 'Emoji zagonetka', q: 'Kviz', link: 'Poveži parove', ulj: 'Uljez', order: 'Poredaj' };
  const ICON = { who: '🕵️', emoji: '🎬', q: '❓', link: '🔗', ulj: '🧩', order: '📏' };
  const SQ = ['🟥', '🟨', '🟩'];
  const SHAPES = ['A', 'B', 'C', 'D', 'E'];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- datum (ponoć po hrvatskom vremenu) ----------
  function zg(now) {
    const o = {};
    try {
      const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
      for (const p of f.formatToParts(now)) o[p.type] = p.value;
    } catch (e) { const d = new Date(now.getTime() + 3600e3); o.year = d.getUTCFullYear(); o.month = d.getUTCMonth() + 1; o.day = d.getUTCDate(); o.hour = d.getUTCHours(); o.minute = d.getUTCMinutes(); o.second = d.getUTCSeconds(); }
    return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second };
  }
  const startUtc = Date.UTC(+START.slice(0, 4), +START.slice(5, 7) - 1, +START.slice(8, 10));
  function dayNo(now) { const p = zg(now || new Date()); return Math.round((Date.UTC(p.y, p.m - 1, p.d) - startUtc) / 864e5) + 1; }
  function msToNext(now) { const p = zg(now || new Date()); return Math.max(60e3, ((23 - p.h) * 3600 + (59 - p.mi) * 60 + (60 - p.s)) * 1000); }
  function untilText(ms) { const m = Math.ceil(ms / 60e3), h = Math.floor(m / 60); return h ? h + ' h ' + (m % 60) + ' min' : m + ' min'; }
  function untilShort(ms) { const m = Math.ceil(ms / 60e3), h = Math.floor(m / 60); return h ? h + ' h' : m + ' min'; }

  // ---------- spremanje ----------
  function load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (!s || s.v !== 1 || typeof s.h !== 'object' || !s.h) s = { v: 1, h: {}, cur: 0, max: 0, last: 0, frz: 0, run: null };
    return s;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) {} }
  let ST = load();
  // Serija: uzastopni odigrani dani. Svakih 7 dana zarađuje se jedno zamrzavanje (najviše jedno) koje pokriva jedan propušteni dan.
  function streakNow(n) {
    if (!ST.last) return 0;
    if (ST.last >= n - 1) return ST.cur;
    if (ST.last === n - 2 && ST.frz > 0) return ST.cur;
    return 0;
  }
  function closeDay(n) {
    if (ST.last === n) return;
    if (ST.last === n - 1) ST.cur++;
    else if (ST.last === n - 2 && ST.frz > 0) { ST.frz--; ST.cur++; ST.usedFrz = n; }
    else ST.cur = 1;
    ST.last = n; ST.max = Math.max(ST.max || 0, ST.cur);
    if (ST.cur % 7 === 0) ST.frz = 1;
  }

  // ---------- podaci ----------
  let dataP = null;
  function ensureData() {
    if (window.MZ_DAILY_DATA) return Promise.resolve();
    if (!dataP) dataP = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'data/daily.js';
      s.onload = () => (window.MZ_DAILY_DATA ? res() : rej(new Error('no data')));
      s.onerror = () => rej(new Error('no data'));
      document.head.appendChild(s);
    }).catch((e) => { dataP = null; throw e; });
    return dataP;
  }
  function tasksFor(n) {
    const D = window.MZ_DAILY_DATA;
    if (!D || D.start !== START || !D.days.length) return null;
    return D.days[(n - 1) % D.days.length];
  }
  // Isti "slučajni" raspored za sve (npr. redoslijed pojmova za Poveži i Poredaj)
  function seeded(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
  function perm(len, seed) { const r = seeded(seed), a = [...Array(len).keys()]; for (let i = len - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---------- ocjena ----------
  // 2 = točno (🟩), 1 = djelomično (🟨), 0 = netočno ili isteklo (🟥)
  function grade(t, s, timeUp) {
    if (t.k === 'who') return s.pick === t.a ? (s.cl <= 2 ? 2 : 1) : 0;
    if (t.k === 'q' || t.k === 'emoji' || t.k === 'ulj') return s.pick === t.a ? 2 : 0;
    if (t.k === 'link') { const ok = (s.m || []).filter((r, l) => r === l).length; return ok === 4 ? 2 : ok >= 2 ? 1 : 0; }
    if (t.k === 'order') { const seq = s.seq || [], ok = seq.filter((x, i) => x === i).length; return ok === 4 ? 2 : ok >= 2 ? 1 : 0; }
    return 0;
  }

  // ---------- stanje prikaza ----------
  let root = null, API = {}, view = 'load', fb = null, clock = 0, note = '', noteT = 0, loadErr = false;
  const N = () => dayNo();
  function run() { const n = N(); if (!ST.run || ST.run.n !== n) return null; return ST.run; }
  function played(n) { return !!ST.h[n]; }

  function startRun(n) { ST.run = { n, i: 0, res: [], dl: 0, s: {} }; save(); }
  function startTask() {
    const r = run(), t = tasksFor(r.n)[r.i];
    r.s = t.k === 'who' ? { cl: 1, pick: -1 } : t.k === 'link' ? { m: [-1, -1, -1, -1], sel: -1 } : t.k === 'order' ? { seq: [] } : { pick: -1 };
    r.dl = Date.now() + TIME[t.k] * 1000; save();
    view = 'task'; draw();
  }
  function finishTask(timeUp) {
    const r = run(); if (!r || view !== 'task') return;
    const t = tasksFor(r.n)[r.i], g = grade(t, r.s, timeUp);
    r.res[r.i] = { g, w: t.k === 'who' && r.s.pick === t.a ? r.s.cl : 0, tu: timeUp ? 1 : 0 };
    fb = { t, s: JSON.parse(JSON.stringify(r.s)), g, timeUp };
    r.dl = 0; r.i++;
    if (r.i >= 5) {
      const n = r.n;
      ST.h[n] = { r: r.res.map((x) => x.g), w: r.res[0] ? r.res[0].w : 0 };
      closeDay(n); ST.run = null;
    }
    save();
    sfx(g === 2 ? 'correct' : g === 1 ? 'pop' : 'wrong');
    view = 'fb'; draw();
  }
  function sfx(n) { try { if (API.sfx) API.sfx(n); } catch (e) {} }

  // ---------- iscrtavanje ----------
  function draw() {
    if (!root || !root.classList.contains('daily-screen')) return stopClock();
    const n = N();
    let h;
    if (loadErr) h = errV();
    else if (!window.MZ_DAILY_DATA) { h = '<div class="dl-load">Učitavam dnevnu turu…</div>'; }
    else if (!tasksFor(n)) h = errV();
    else {
      // zastarjeli prikaz (npr. ponoć je prošla tijekom gledanja rezultata)
      if (view === 'task' && !run()) view = played(n) ? 'res' : 'intro';
      if (view === 'load') view = played(n) ? 'res' : run() ? (run().dl ? 'task' : 'ready') : 'intro';
      if (view === 'intro' && played(n)) view = 'res';
      h = view === 'intro' ? introV(n) : view === 'ready' ? readyV(n) : view === 'task' ? taskV(n) : view === 'fb' ? fbV(n) : resV(n);
    }
    root.innerHTML = '<div class="dl" data-v="' + view + '">' + h + '</div>';
    if (view === 'task') startClock(); else if (view === 'res') startClock(); else stopClock();
    tickClock();
  }
  function errV() { return '<div class="dl-head"><div class="dl-t">Dnevna tura</div></div><div class="dl-sub">Dnevna tura se nije učitala. Provjeri internet i pokušaj ponovno.</div><div class="dl-act"><button class="btn" data-dl="retry">Pokušaj ponovno</button><button class="btn ghost" data-dl="home">Početni ekran</button></div>'; }
  function head(n, extra) { return '<div class="dl-head"><div class="dl-t">Dnevna tura <b>#' + n + '</b></div>' + (extra || '') + '</div>'; }
  function taskLabel(t) { return t.kr ? '👑 Pitanje za krunu' : ICON[t.k] + ' ' + NAME[t.k]; }
  function introV(n) {
    const ts = tasksFor(n), s = streakNow(n);
    return head(n, s ? '<div class="dl-streak">🔥 ' + s + ' ' + dani(s) + ' zaredom</div>' : '') +
      '<ol class="dl-plan">' + ts.map((t, i) => '<li><span class="dl-ic">' + (t.kr ? '👑' : ICON[t.k]) + '</span><span>' + esc(t.kr ? 'Pitanje za krunu' : NAME[t.k]) + (t.k === 'q' ? '<small>' + esc(t.c) + '</small>' : '') + '</span><em>' + TIME[t.k] + ' s</em></li>').join('') + '</ol>' +
      '<div class="dl-rules"><p>Pet kratkih zadataka, svaki ima svoje vrijeme.</p><p>Jedan pokušaj dnevno, zadaci su isti za sve.</p><p>Na kraju rezultat podijeliš s društvom.</p></div>' +
      '<div class="dl-act"><button class="btn home-cta dl-go" data-dl="go"><span class="hb-t">Kreni</span></button><button class="btn ghost" data-dl="home">Natrag</button></div>';
  }
  function readyV(n) {
    const r = run(), t = tasksFor(n)[r.i];
    return head(n) + progress(r) + '<div class="dl-sub">Sljedeći zadatak: <b>' + esc(taskLabel(t)) + '</b> · ' + TIME[t.k] + ' s</div>' +
      '<div class="dl-act"><button class="btn home-cta dl-go" data-dl="next"><span class="hb-t">Nastavi</span></button><button class="btn ghost" data-dl="home">Početni ekran</button></div>';
  }
  function progress(r, cur) {
    return '<div class="dl-prog" aria-label="Zadatak ' + Math.min(5, (cur != null ? cur : r.i) + 1) + ' od 5">' + [0, 1, 2, 3, 4].map((i) => {
      const x = r && r.res[i];
      return '<span class="' + (x ? 'g' + x.g : i === (cur != null ? cur : r ? r.i : -1) ? 'now' : '') + '"></span>';
    }).join('') + '</div>';
  }
  function timer(r, t) {
    const left = Math.max(0, r.dl - Date.now()), fr = left / (TIME[t.k] * 1000);
    return '<div class="dl-tm"><div class="timer' + (left <= 5000 ? ' urgent' : '') + '" id="dltimer"><div id="dlbar" style="width:' + (fr * 100).toFixed(1) + '%"></div></div><span id="dlnum">' + Math.ceil(left / 1000) + '</span></div>';
  }
  function optsHtml(o, pick, cls, show) {
    return '<div class="dl-opts' + (cls ? ' ' + cls : '') + '">' + o.map((x, i) => '<button class="p-opt o' + (i % 4) + (show ? (i === show.a ? ' dl-ok' : i === pick ? ' dl-bad' : ' dim') : '') + '" data-dl="opt" data-i="' + i + '"' + (show ? ' disabled' : '') + '><span class="shape">' + SHAPES[i] + '</span><span class="otxt">' + esc(x) + '</span></button>').join('') + '</div>';
  }
  function taskV(n) {
    const r = run(), t = tasksFor(n)[r.i], s = r.s;
    const top = progress(r) + timer(r, t) + '<div class="dl-k">' + esc(taskLabel(t)) + (t.k === 'q' ? '<small>' + esc(t.c) + '</small>' : '') + '</div>';
    if (t.k === 'who') {
      return top + '<div class="dl-who"><div class="dl-wk">' + esc(t.c) + '</div><ol>' + t.cl.slice(0, s.cl).map((c, i) => '<li><i>' + (i + 1) + '.</i>' + esc(c) + '</li>').join('') + '</ol></div>' +
        optsHtml(t.o, -1, 'two') + '<div class="dl-row"><button class="btn ghost dl-small" data-dl="clue"' + (s.cl >= 4 ? ' disabled' : '') + '>Još jedan trag (' + s.cl + '/4)</button></div>' +
        '<div class="dl-hint">Pogodak iz 1. ili 2. traga je 🟩, iz 3. ili 4. je 🟨.</div>';
    }
    if (t.k === 'emoji') return top + '<div class="dl-emo" aria-label="Emoji zagonetka">' + esc(t.e) + '</div><div class="dl-sub">' + esc(t.c) + '</div>' + optsHtml(t.o, -1);
    if (t.k === 'q') return top + '<div class="p-q dl-q">' + esc(t.t) + '</div>' + optsHtml(t.o, -1);
    if (t.k === 'ulj') return top + '<div class="dl-sub">Četiri pojma imaju nešto zajedničko. Koji je uljez?</div>' + optsHtml(t.o, -1, 'ulj');
    if (t.k === 'link') {
      const rp = perm(4, 'lnk' + n), col = (l) => (l >= 0 ? ' c' + l : '');
      const L = t.p.map((p, l) => '<button class="mg-btn dl-lk' + col(s.m[l] >= 0 ? l : -1) + (s.sel === l ? ' sel' : '') + '" data-dl="L" data-i="' + l + '">' + esc(p[0]) + '</button>').join('');
      const R = rp.map((ri) => { const l = s.m.indexOf(ri); return '<button class="mg-btn dl-lk' + col(l) + '" data-dl="R" data-i="' + ri + '"' + (s.sel < 0 && l < 0 ? '' : '') + '>' + esc(t.p[ri][1]) + '</button>'; }).join('');
      const done = s.m.every((x) => x >= 0);
      return top + '<div class="dl-sub">' + esc(t.t) + ': dodirni pojam lijevo, pa njegov par desno.</div><div class="dl-link"><div>' + L + '</div><div>' + R + '</div></div>' +
        '<div class="dl-row"><button class="btn dl-small" data-dl="check"' + (done ? '' : ' disabled') + '>Provjeri</button></div>';
    }
    if (t.k === 'order') {
      const sh = perm(4, 'ord' + n);
      return top + '<div class="dl-sub"><b>' + esc(t.t) + '</b><br>Dodiruj redom: 1 = ' + esc(t.lo) + ' … 4 = ' + esc(t.hi) + '</div><div class="mg-list dl-ord">' +
        sh.map((ix) => { const pos = s.seq.indexOf(ix); return '<button class="mg-btn' + (pos >= 0 ? ' set' : '') + '" data-dl="ord" data-i="' + ix + '"' + (pos >= 0 ? ' disabled' : '') + '><span class="n">' + (pos >= 0 ? pos + 1 : '') + '</span>' + esc(t.p[ix]) + '</button>'; }).join('') + '</div>' +
        '<div class="dl-row"><button class="btn ghost dl-small" data-dl="undo"' + (s.seq.length ? '' : ' disabled') + '>Poništi</button><button class="btn dl-small" data-dl="check"' + (s.seq.length === 4 ? '' : ' disabled') + '>Provjeri</button></div>';
    }
    return '';
  }
  function fbV(n) {
    const { t, s, g, timeUp } = fb, r = ST.run && ST.run.n === n ? ST.run : null, last = !r;
    const verdict = '<div class="dl-verdict g' + g + '">' + (timeUp && g === 0 ? '⏱ Vrijeme je isteklo' : g === 2 ? '✔︎ Točno!' : g === 1 ? 'Djelomično točno' : '✘ Netočno') + '</div>';
    let body = '';
    if (t.k === 'who') body = '<div class="dl-who all"><div class="dl-wk">' + esc(t.c) + '</div><ol>' + t.cl.map((c, i) => '<li' + (i < s.cl ? '' : ' class="more"') + '><i>' + (i + 1) + '.</i>' + esc(c) + '</li>').join('') + '</ol></div><div class="dl-ans">' + esc(t.o[t.a]) + (g ? ' · pogođeno iz ' + s.cl + '. traga' : '') + '</div>';
    else if (t.k === 'emoji') body = '<div class="dl-emo">' + esc(t.e) + '</div><div class="dl-ans">' + esc(t.o[t.a]) + '</div>';
    else if (t.k === 'q') body = '<div class="p-q dl-q">' + esc(t.t) + '</div>' + optsHtml(t.o, s.pick, '', { a: t.a });
    else if (t.k === 'ulj') body = '<div class="dl-ans">Uljez: <b>' + esc(t.o[t.a]) + '</b><br><small>Ostali: ' + esc(t.t) + '</small></div>';
    else if (t.k === 'link') body = '<div class="dl-sub">' + esc(t.t) + '</div><div class="mg-list">' + t.p.map((p, l) => '<div class="mg-btn set dl-pair' + (s.m[l] === l ? ' ok' : ' no') + '">' + esc(p[0]) + ' — ' + esc(p[1]) + '</div>').join('') + '</div>';
    else if (t.k === 'order') body = '<div class="dl-sub">' + esc(t.t) + '</div><div class="mg-list">' + t.p.map((p, i) => '<div class="mg-btn set dl-pair' + (s.seq[i] === i ? ' ok' : ' no') + '"><span class="n">' + (i + 1) + '</span>' + esc(p) + (t.v ? '<span class="val">' + esc(t.v[i]) + '</span>' : '') + '</div>').join('') + '</div>';
    const rr = r || { res: (ST.h[n] ? ST.h[n].r.map((x) => ({ g: x })) : []), i: 5 };
    return progress(rr, -1) + '<div class="dl-k">' + esc(taskLabel(t)) + '</div>' + verdict + body +
      '<div class="dl-act"><button class="btn home-cta dl-go" data-dl="' + (last ? 'res' : 'next') + '"><span class="hb-t">' + (last ? 'Rezultat' : 'Dalje') + '</span></button></div>';
  }
  function dani(k) { return k % 10 === 1 && k % 100 !== 11 ? 'dan' : 'dana'; }
  function stats() {
    const days = Object.keys(ST.h).map(Number), dist = [0, 0, 0, 0, 0, 0];
    let pts = 0;
    for (const d of days) { const r = ST.h[d].r, w = r.filter((x) => x === 2).length; dist[w]++; pts += w; }
    return { played: days.length, dist, avg: days.length ? pts / days.length : 0 };
  }
  function shareText(n) {
    const h = ST.h[n], w = h.r.filter((x) => x === 2).length, s = streakNow(n);
    const t0 = tasksFor(n)[0];
    const extra = [t0.k === 'who' && h.w ? '🕵️ ' + h.w + '. trag' : '', s ? '🔥 ' + s : ''].filter(Boolean).join(' · ');
    return 'Trivia Tavern · Dnevna tura #' + n + '\n' + h.r.map((g) => SQ[g]).join('') + ' ' + w + '/5' + (extra ? '\n' + extra : '') + '\n' + (API.url ? API.url() : location.origin + location.pathname);
  }
  function resV(n) {
    const h = ST.h[n];
    if (!h) return introV(n);
    const w = h.r.filter((x) => x === 2).length, s = streakNow(n), st = stats(), mx = Math.max(1, ...st.dist);
    const msg = w === 5 ? 'Savršena tura!' : w >= 4 ? 'Odlično!' : w >= 3 ? 'Dobro odigrano.' : w >= 1 ? 'Sutra ide bolje.' : 'Teška tura danas.';
    const bars = st.dist.map((c, k) => '<div class="dl-bar' + (k === w ? ' me' : '') + '"><span class="k">' + k + '</span><span class="b"><i style="width:' + Math.max(c ? 8 : 0, Math.round((c / mx) * 100)) + '%"></i></span><span class="c">' + c + '</span></div>').join('');
    return head(n) +
      '<div class="dl-sq" aria-label="' + w + ' od 5 točno">' + h.r.map((g) => '<span>' + SQ[g] + '</span>').join('') + '</div>' +
      '<div class="dl-score"><b>' + w + '/5</b> · ' + msg + '</div>' +
      '<div class="dl-stats"><div><b>' + s + '</b><span>🔥 serija</span></div><div><b>' + (ST.max || 0) + '</b><span>najduža</span></div><div><b>' + st.played + '</b><span>odigrano</span></div><div><b>' + st.avg.toFixed(1).replace('.', ',') + '</b><span>prosjek</span></div></div>' +
      (ST.frz ? '<div class="dl-frz">❄️ Imaš zamrzavanje: jedan propušteni dan neće prekinuti seriju.</div>' : '<div class="dl-frz">Sedam dana zaredom donosi ❄️ zamrzavanje serije.</div>') +
      '<div class="dl-dist" role="table" aria-label="Raspodjela: broj tura po broju točnih zadataka"><div class="dl-dt">Točnih zadataka po turi</div>' + bars + '</div>' +
      '<div class="dl-next">Nova tura za <b id="dlnext">' + untilText(msToNext()) + '</b></div>' +
      (note ? '<div class="dl-note" role="status">' + esc(note) + '</div>' : '') +
      '<div class="dl-act"><button class="btn home-cta dl-go" data-dl="share"><span class="hb-t">Podijeli rezultat</span></button><button class="btn ghost" data-dl="home">Početni ekran</button></div>';
  }

  // ---------- sat ----------
  function startClock() { if (!clock) clock = setInterval(tickClock, 200); }
  function stopClock() { if (clock) { clearInterval(clock); clock = 0; } }
  let lastSec = -1;
  function tickClock() {
    if (!root || !root.classList.contains('daily-screen')) return stopClock();
    if (view === 'res') {
      const el = document.getElementById('dlnext'); if (el) el.textContent = untilText(msToNext());
      if (played(N()) === false) { view = 'intro'; draw(); }
      return;
    }
    if (view !== 'task') return;
    const r = run(); if (!r) { draw(); return; }
    const t = tasksFor(r.n)[r.i], left = Math.max(0, r.dl - Date.now());
    const bar = document.getElementById('dlbar'), num = document.getElementById('dlnum'), tm = document.getElementById('dltimer');
    if (bar) bar.style.width = (left / (TIME[t.k] * 1000) * 100).toFixed(1) + '%';
    if (num) num.textContent = Math.ceil(left / 1000);
    if (tm) tm.classList.toggle('urgent', left <= 5000);
    const sec = Math.ceil(left / 1000);
    if (left > 0 && sec <= 3 && sec !== lastSec) { lastSec = sec; sfx('beep'); }
    if (left <= 0) { lastSec = -1; finishTask(true); }
  }

  // ---------- radnje ----------
  async function share(n) {
    const text = shareText(n);
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); flash('Rezultat je kopiran. Zalijepi ga u razgovor.'); return; }
      flash(text);
    } catch (e) { if (!(e && e.name === 'AbortError')) flash('Dijeljenje nije uspjelo. Pokušaj ponovno.'); }
  }
  function flash(t) { note = t; clearTimeout(noteT); noteT = setTimeout(() => { note = ''; if (view === 'res') draw(); }, 4000); draw(); }
  function onClick(e) {
    const b = e.target.closest('[data-dl]');
    if (!b || b.disabled || !root || !root.classList.contains('daily-screen')) return;
    const a = b.dataset.dl, i = +b.dataset.i, n = N();
    if (a === 'home') { stopClock(); view = 'load'; if (API.home) API.home(); return; }
    if (a === 'retry') { loadErr = false; open(); return; }
    if (a === 'go') { if (played(n)) { view = 'res'; return draw(); } if (!run()) startRun(n); sfx('tap'); return startTask(); }
    if (a === 'next') { if (run()) { sfx('tap'); return startTask(); } view = played(n) ? 'res' : 'intro'; return draw(); }
    if (a === 'res') { view = 'res'; sfx('fanfare'); return draw(); }
    if (a === 'share') return share(n);
    if (view !== 'task') return;
    const r = run(); if (!r) return draw();
    const t = tasksFor(n)[r.i], s = r.s;
    if (a === 'opt') { s.pick = i; save(); return finishTask(false); }
    if (a === 'clue' && t.k === 'who') { s.cl = Math.min(4, s.cl + 1); save(); sfx('pop'); return draw(); }
    if (t.k === 'link') {
      if (a === 'L') { if (s.m[i] >= 0) { s.m[i] = -1; s.sel = -1; } else s.sel = s.sel === i ? -1 : i; save(); sfx('tap'); return draw(); }
      if (a === 'R') { const had = s.m.indexOf(i); if (s.sel >= 0) { if (had >= 0) s.m[had] = -1; s.m[s.sel] = i; s.sel = -1; } else if (had >= 0) { s.m[had] = -1; } save(); sfx('tap'); return draw(); }
      if (a === 'check' && s.m.every((x) => x >= 0)) return finishTask(false);
    }
    if (t.k === 'order') {
      if (a === 'ord' && !s.seq.includes(i) && s.seq.length < 4) { s.seq.push(i); save(); sfx('tap'); return draw(); }
      if (a === 'undo') { s.seq.pop(); save(); return draw(); }
      if (a === 'check' && s.seq.length === 4) return finishTask(false);
    }
  }
  function open() {
    draw();
    if (!window.MZ_DAILY_DATA) ensureData().then(() => { if (view === 'load' || !view) view = 'load'; draw(); }, () => { loadErr = true; draw(); });
  }

  window.MZ_DAILY = {
    // Poziva app.js kad je mode 'daily'. root je #app; api: { home(), sfx(name), url() }
    render(el, api) {
      ST = load();
      if (root !== el) { root = el; root.addEventListener('click', onClick); }
      API = api || {};
      el.className = 'screen phone daily-screen';
      if (view === 'res' || view === 'fb' || view === 'task' || view === 'ready' || view === 'intro') draw(); else { view = 'load'; open(); }
    },
    leave() { stopClock(); view = 'load'; },
    // Za gumb na početnom ekranu (ne treba podatke o zadacima)
    homeInfo() {
      ST = load();
      const n = dayNo(), h = ST.h[n], s = streakNow(n), r = ST.run && ST.run.n === n ? ST.run : null;
      return { n, played: !!h, won: h ? h.r.filter((x) => x === 2).length : 0, streak: s, inProgress: !!r && !h, next: untilShort(msToNext()) };
    },
    // za testove
    _test: { dayNo, msToNext, grade, closeDay: (n) => { closeDay(n); return { cur: ST.cur, max: ST.max, frz: ST.frz }; }, reset: () => { ST = { v: 1, h: {}, cur: 0, max: 0, last: 0, frz: 0, run: null }; save(); }, shareText },
  };
})();
