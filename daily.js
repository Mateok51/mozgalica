// Dnevna tura: pet kratkih zadataka dnevno, isti za sve igrače, jedan pokušaj.
// Zadatke, vrijeme i ocjenu vodi server (server/daily.mjs); preglednik dobiva zadatak bez odgovora.
// Igrača predstavlja tajni ključ s ovog uređaja (localStorage) i nadimak koji vide samo prijatelji iz „Moje krčme”;
// prema svima ostalima igrač vidi samo vlastiti položaj i postotak po zadatku. Računa nema.
// app.js poziva MZ_DAILY.render(root, api) dok je mode 'daily' i MZ_DAILY.homeInfo() za gumb na početnom ekranu.
(function () {
  'use strict';
  const START = '2026-12-06';            // Tura #1 (isto kao raspored na serveru)
  const KEY = 'mz_daily_v1', SEC = 'mz_daily_sec';
  const API_FALLBACK = 'https://trivia-tavern.chaos-ballad.workers.dev';   // GitHub Pages nema vlastiti server
  const NAME = { who: 'Tko sam ja?', emoji: 'Emoji zagonetka', q: 'Kviz', link: 'Poveži parove', ulj: 'Uljez', order: 'Poredaj', num: 'Krčmareva procjena', sv: 'Zapečaćeni svitak' };
  const ICON = { who: '🕵️', emoji: '🎬', q: '❓', link: '🔗', ulj: '🧩', order: '📏', num: '🎯', sv: '📜' };
  // Krčmareva procjena: smjer i blizina dolaze sa servera ([broj, 1 više / -1 manje / 0 pogodak, blizina 0–3])
  const NUM_TRIES = 3, HEAT = [['🧊', 'hladno'], ['🌡️', 'toplo'], ['🔥', 'blizu'], ['🎯', 'pogodak']];
  const numFmt = (n, k) => k === 'god' ? n + '.' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  const numDir = (k, d) => (d > 0 ? '⬆️ ' + (k === 'god' ? 'kasnije' : 'više') : d < 0 ? '⬇️ ' + (k === 'god' ? 'ranije' : 'manje') : '');
  const numTrail = (r) => r.map((x, j) => (x[2] === 3 ? '🎯' : (x[1] > 0 ? '⬆️' : '⬇️') + (j === r.length - 1 && r.length >= NUM_TRIES ? HEAT[x[2]][0] : ''))).join('');
  // Duh prijatelja: lik iz igre (isti za igrača), poza prema uspjehu
  const CHARS = ['macak', 'kuhar', 'zlata', 'kovac', 'zar', 'sova', 'sjena', 'njusko'];
  const ghImg = (ch, pose) => '<img class="dl-gh-av" src="chars/' + CHARS[(ch | 0) % 8] + '/' + (pose || 'idle') + '.webp" alt="" draggable="false">';
  let ghSel = null;   // izabrani prijatelj na uvodu (null = prvi predloženi, '' = sam)
  function ghSay(gh, g, i) {
    const n = esc(gh.name), k = i % 2;
    if (g > gh.g) return k ? 'Bod više za tebe, ' + n + ' gleda u vrč.' : 'Ova runda ide tebi, ' + n + ' plaća.';
    if (g < gh.g) return k ? 'Pobjeda runde: ' + n + '.' : n + ' ovo zna napamet.';
    if (g) return k ? 'Oboje točno. Krčmar diže čašu.' : 'Složni ko dva vrča na šanku.';
    return k ? 'Krčmar šuti i toči dvije utjehe.' : 'Ni ' + n + ' ni ti. Bar ste zajedno u krivu.';
  }
  const ghPose = (g) => (g === 2 ? 'happy' : g === 1 ? 'idle' : 'sad');
  const numChips = (r, k) => '<div class="nm-chips">' + r.map((y) => '<span class="nm-try h' + y[2] + '"><b>' + esc(numFmt(y[0], k)) + '</b> ' + (y[2] === 3 ? '' : y[1] > 0 ? '⬆️' : '⬇️') + HEAT[y[2]][0] + '</span>').join('') + '</div>';
  // Zapečaćeni svitak: zatvoreni dio u [ ], otvoreni (točan odgovor sloja) u { }; najdublja zagrada je crveni pečat (isto kao u igri)
  function svHtml(t, fresh) {
    const h = esc(t).replace(/\{([^{}]*)\}/g, (_, x) => '<span class="sv-open' + (fresh ? ' fresh' : '') + '">' + x + '</span>')
      .replace(/\[([^[\]]*)\]/, (_, x) => { const k = x.indexOf(' ') < 0 ? x.length : x.indexOf(' '); return '<span class="sv-seal"><span class="sv-nb"><i class="sv-wax" aria-hidden="true"></i>' + x.slice(0, k) + '</span>' + x.slice(k) + '</span>'; });
    return h.replace(/\[/g, '<span class="sv-out">').replace(/\]/g, '</span>');
  }
  const svDots = (fb, cur) => '<div class="sv-dots" aria-hidden="true">' + [0, 1, 2].map((j) => '<span class="sv-dot' + (j < fb.length ? (fb[j][1] ? ' ok' : ' bad') : j === cur ? ' cur' : '') + '"></span>').join('') + '</div>';
  const svTrail = (fb) => fb.map((x) => (x[1] ? '✅' : '❌')).join('');
  const SQ = ['🟥', '🟨', '🟩'];
  const SHAPES = ['A', 'B', 'C', 'D', 'E'];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Titule krčme (isti pragovi kao na serveru): ukupni bodovi dnevne ture, titula se nikad ne gubi
  const TITLES = [[0, 'Šegrt', 'Svaka legenda je počela brišući stolove.'], [25, 'Perač vrčeva', 'Vrčevi nikad nisu bili čišći.'], [60, 'Konobar', 'Sad smiješ nositi pladanj. Pažljivo.'],
    [120, 'Točilac', 'Krčmar ti povjerava bačvu. Ne kušaj previše.'], [220, 'Kuhar', 'Gosti pitaju tko je danas za štednjakom.'], [400, 'Pivar', 'Tvoje pivo spominju i u susjednom selu.'],
    [700, 'Krčmar', 'Ključevi krčme su sada tvoji.'], [1200, 'Legenda krčme', 'O tebi se pjeva kad padne mrak.']];
  function titleOf(pts) { let i = 0; while (i + 1 < TITLES.length && pts >= TITLES[i + 1][0]) i++; return i; }
  // genitiv za „do Točioca”
  const GEN = ['Šegrta', 'Perača vrčeva', 'Konobara', 'Točioca', 'Kuhara', 'Pivara', 'Krčmara', 'Legende krčme'];
  const INV_RE = /^[A-HJKMNP-Z2-9]{8}$/;

  // ---------- vrijeme (isto pravilo kao na serveru: ponoć po Zagrebu) ----------
  const startUtc = Date.UTC(+START.slice(0, 4), +START.slice(5, 7) - 1, +START.slice(8, 10));
  function offH(ms) { const y = new Date(ms).getUTCFullYear(); const ls = (m) => { const e = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, e.getUTCDate() - e.getUTCDay(), 1); }; return ms >= ls(2) && ms < ls(9) ? 2 : 1; }
  function dayNo(ms) { ms = ms == null ? Date.now() : +ms; return Math.floor((ms + offH(ms) * 3600e3 - startUtc) / 864e5) + 1; }
  function msToNext(ms) {
    ms = ms == null ? Date.now() : +ms;
    const o = offH(ms), l = ms + o * 3600e3, nx = (Math.floor(l / 864e5) + 1) * 864e5;
    let u = nx - o * 3600e3;
    const o2 = offH(u); if (o2 !== o) u = nx - o2 * 3600e3;
    return u - ms;
  }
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
  let root = null, API = {}, view = 'load', V = null, B = null, T = null, S = null, last = null, busy = false, msg = '', note = '', noteT = 0, tab = 'krcma', kp = 'today', pend = null, inv = null, unf = '', clock = 0, deadline = 0, lastSec = -1, confirmForget = false;
  const sfx = (n) => { try { if (API.sfx) API.sfx(n); } catch (e) {} };
  const active = () => !!root && root.classList.contains('daily-screen');

  function apply(v) {
    V = v; remember(v);
    const r = v.run;
    if (!v.me) view = 'name';
    else if (r && r.done) { view = view === 'fb' && last ? 'fb' : 'res'; if (!B) loadBoard(); }
    else if (r && r.task) {
      if (view !== 'task' || !T || T.i !== r.i) { T = { i: r.i, ...r.task }; S = T.k === 'link' ? { m: [-1, -1, -1, -1], sel: -1, selR: -1 } : T.k === 'order' ? { seq: [] } : T.k === 'num' ? { buf: '' } : T.k === 'sv' ? { at: 0, seen: 0 } : { pick: -1 }; }
      else T = { ...T, ...r.task, i: r.i };
      deadline = Date.now() + r.left; view = 'task';
    }
    else if (r && r.i > 0) view = view === 'fb' && last ? 'fb' : 'ready';
    else view = 'intro';
  }
  let sessionGen = 0, holdTimer = null, timeoutTried = -1, rolloverRetryAt = 0;
  async function act(action, body, after) {
    if (busy) return; busy = true; const v0 = view, gen = sessionGen;
    // zadatak i povratna informacija: dok se čeka server, tipke se onemoguće na mjestu (bez ponovnog crtanja i mjerenja
    // cijelog ekrana: na sporijem Androidu to je bilo i do pola sekune zastoja po dodiru, npr. za svaki trag)
    if ((view === 'task' || view === 'fb') && !msg && root) { root.classList.add('dl-busy'); root.querySelectorAll('button[data-dl]').forEach((b) => { b.disabled = true; }); }
    else { msg = ''; redraw(v0); }
    msg = '';
    try { const v = await call(action, body); if (gen !== sessionGen) return; if (after) after(v); else apply(v); }
    catch (e) {
      if (gen !== sessionGen) return;
      if (e.view && (view === 'name' || action === 'peek' || action === 'join')) V = e.view; else if (e.view) { last = null; apply(e.view); }
      msg = e.net ? 'Nema veze sa serverom. Provjeri internet i pokušaj ponovno.' : e.message;
      if (!V) view = 'err';
    } finally { if (gen === sessionGen) { busy = false; redraw(v0); } }
  }
  // isti ekran s pločom krčme: osvježi samo ploču (vrh se ne animira ponovno)
  function redraw(v0) { if (view === v0 && (view === 'res' || view === 'krcma')) refreshBoard(); else draw(); }
  let boardBusy = false, peekTimer = null;
  // pri ulasku ekran s pločom čeka i ploču (hold), da se ne pokaže prazan pa popuni
  let hold = null;
  function release() { holdTimer = null; if (view === 'load' && hold) { view = hold; hold = null; draw(); return true; } hold = null; return false; }
  async function loadBoard() {
    if (boardBusy) return; boardBusy = true; const gen = sessionGen;
    let res;
    try { res = await call('board'); } catch (e) { res = { err: 1 }; }
    if (gen !== sessionGen) return;
    B = res; boardBusy = false;
    if (release()) return;
    if (view === 'res' || view === 'krcma') refreshBoard(); else if (view === 'set') draw();
  }
  function open(fromRollover) {
    const prevN = fromRollover && V ? V.n : -1;
    clearTimeout(holdTimer); holdTimer = null;
    hold = null; view = 'load'; V = null; B = null; T = null; last = null; msg = ''; confirmForget = false; unf = ''; timeoutTried = -1;
    draw();
    act('state', {}, (v) => {
      if (prevN >= 0 && v && v.n === prevN) rolloverRetryAt = Date.now() + 30000;
      else if (fromRollover) rolloverRetryAt = 0;
      apply(v);
      if ((view === 'res' || view === 'krcma') && !B && boardBusy) { hold = view; view = 'load'; clearTimeout(holdTimer); holdTimer = setTimeout(release, 3000); }
      if (pend && v.me) { clearTimeout(peekTimer); peekTimer = setTimeout(peek, 0); }
    });
  }
  // Pozivnica u krčmu: prvo pokaži čija je, prihvaća se tek na potvrdu
  function peek(code) {
    code = typeof code === 'string' ? code : pend; pend = null;
    if (!code || !INV_RE.test(code)) return;
    act('peek', { code }, (p) => { inv = { ...p, code }; view = 'inv'; });
  }
  function afterInvite() { inv = null; if (V.run && V.run.done) view = 'res'; else { view = 'krcma'; } }

  // ---------- iscrtavanje ----------
  // Sve se crta kroz MZ_UI.swap iz app.js (isti prijelazi scena kao u glavnoj igri); zadatak i povratna informacija
  // idu izravno u #app kao ekrani glavne igre (gornja traka, sat, pitanje, odgovori), ostali ekrani u omotač .dl.
  let lastKey = '';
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
    else if (view === 'inv') h = invV(n);
    else if (view === 'krcma') h = krcmaV(n);
    else if (view === 'set') h = setV(n);
    else h = resV(n);
    const game = view === 'task' || view === 'fb';
    if (!game) h = '<div class="dl' + (busy ? ' busy' : '') + '">' + h + '</div>';
    const key = 'd:' + view + ':' + (game && T ? T.i : '');
    // s ekrana učitavanja nema što izblijedjeti: bez prijelaza (WebKit se rušio na „duhu” praznog ekrana)
    const fresh = key !== lastKey && !lastKey.startsWith('d:load'); lastKey = key;
    const f = document.activeElement && document.activeElement.id === 'dlname' ? document.activeElement.value : null;
    root.className = 'screen phone daily-screen' + (game ? ' dl-game' : '') + (busy ? ' dl-busy' : '');
    root.dataset.v = view;
    if (window.MZ_UI) MZ_UI.swap(h, fresh, key); else root.innerHTML = h;
    if (view === 'task' && T && T.k === 'link' && S.selR >= 0) { const c = root.querySelector('[data-lr="' + S.selR + '"]'); if (c) c.classList.add('sel'); }
    if (f !== null) { const el = document.getElementById('dlname'); if (el) { el.value = f; el.focus(); } }
    if (view === 'task' || view === 'res') startClock(); else stopClock();
    tickClock();
    if (view !== 'res' && view !== 'krcma') invOpen = false;
    drawInv();
  }
  const msgV = () => (msg ? '<div class="dl-msg" role="alert">' + esc(msg) + '</div>' : '');
  function errV() { return '<div class="dl-head dl-err-h"><div class="dl-t">Dnevna tura</div></div><div class="dl-sub">' + esc(msg || 'Dnevna tura treba internet. Provjeri vezu i pokušaj ponovno.') + '</div><div class="dl-act"><button class="btn home-cta dl-go" data-dl="retry"><span class="hb-t">Pokušaj ponovno</span></button><button class="btn ghost" data-dl="home">Početni ekran</button></div>'; }
  function head(n, extra) { return '<div class="dl-head"><div class="dl-t">Dnevna tura <b>#' + n + '</b></div>' + (extra || '') + '</div>'; }
  function label(t) { return t.kr ? '👑 Pitanje za krunu' : ICON[t.k] + ' ' + NAME[t.k]; }
  function dani(k) { return k % 10 === 1 && k % 100 !== 11 ? 'dan' : 'dana'; }
  function nameV(n) {
    const rename = !!(V && V.me);
    let pre = ''; try { pre = rename ? V.me.name : localStorage.getItem('mz_name') || ''; } catch (e) {}
    return head(n) + '<form class="dl-name" id="dlform" autocomplete="off"><label for="dlname">' + (rename ? 'Novi nadimak' : 'Tvoj nadimak') + '</label>' +
      '<input id="dlname" maxlength="16" value="' + esc(pre) + '" placeholder="npr. Mateo" autocomplete="off" autocapitalize="words" spellcheck="false">' +
      '<div class="dl-rules"><p>Nadimak vide samo prijatelji u tvojoj krčmi.</p><p>Računa nema: igra te prepoznaje po ovom uređaju.</p></div>' +
      // poruka o grešci ima stalno mjesto, pa obrazac i tipke ne skaču kad se pojavi
      '<div class="dl-msg dl-msg-slot"' + (msg ? ' role="alert">' + esc(msg) : ' aria-hidden="true">&nbsp;') + '</div>' +
      '<div class="dl-act"><button class="btn home-cta dl-go" type="submit"' + (busy ? ' disabled' : '') + '><span class="hb-t">' + (rename ? 'Spremi' : 'Dalje') + '</span></button><button class="home-link" type="button" data-dl="' + (rename ? 'back' : 'home') + '">Natrag</button></div></form>';
  }
  function introV(n) {
    const s = V.me.streak;
    return head(n, '<div class="dl-streak">' + esc(V.me.name) + (s ? ' · 🔥 ' + s + ' ' + dani(s) + ' zaredom' : '') + '</div>') +
      '<ol class="dl-plan">' + V.plan.map((t) => '<li><span class="dl-ic">' + (t.kr ? '<img class="ic" src="ui/ic-crown.webp" alt="" draggable="false">' : ICON[t.k]) + '</span><span>' + esc(t.kr ? 'Pitanje za krunu' : t.k === 'num' && t.nk === 'god' ? 'Koje godine?' : NAME[t.k]) + (t.c ? '<small>' + esc(t.c) + '</small>' : '') + '</span><em>' + t.s + ' s</em></li>').join('') + '</ol>' +
      (V.ghosts && V.ghosts.length ? ghPick() : '<div class="dl-rules"><p>Jedan pokušaj dnevno, zadaci su isti za sve.</p><p>Bodovi: 🟩 2, 🟨 1. Titula: ' + esc(TITLES[titleOf(V.me.pts)][1]) + '.</p></div>') + msgV() +
      '<div class="dl-act"><button class="btn home-cta dl-go" data-dl="go"' + (busy ? ' disabled' : '') + '><span class="hb-t">Kreni</span></button><button class="btn ghost" data-dl="krcma">🍺 Moja krčma</button><button class="home-link" data-dl="home">Natrag</button></div>';
  }
  // izbor društva za šankom: prijatelji koji su danas već odigrali (najbliži na tjednoj ljestvici prvi) ili sam
  function ghCur() { const g = V.ghosts || []; return ghSel === '' ? '' : g.some((x) => x.id === ghSel) ? ghSel : g.length ? g[0].id : ''; }
  function ghPick() {
    const cur = ghCur(), chip = (id, label, av) => '<button type="button" class="dl-gh-chip' + (cur === id ? ' on' : '') + '" data-dl="ghsel" data-id="' + id + '" aria-pressed="' + (cur === id) + '">' + av + '<span>' + label + '</span></button>';
    return '<div class="dl-gh-pick"><div class="dl-gh-t">🍺 Igraj uz prijatelja <small>prijateljev odgovor vidiš tek nakon svog</small></div><div class="dl-gh-row">' +
      V.ghosts.slice(0, 3).map((g) => chip(g.id, esc(g.name), ghImg(g.ch))).join('') + chip('', 'Sam', '') + '</div></div>';
  }
  function readyV(n) {
    const r = V.run, t = V.plan[r.i];
    return head(n) + progress(r.res, r.i) + '<div class="dl-sub">Sljedeći zadatak: <b>' + esc(label(t)) + '</b> · ' + t.s + ' s</div>' + msgV() +
      '<div class="dl-act"><button class="btn home-cta dl-go" data-dl="next"' + (busy ? ' disabled' : '') + '><span class="hb-t">Nastavi</span></button><button class="btn ghost" data-dl="home">Početni ekran</button></div>';
  }
  function progress(res, cur) { return '<div class="dl-prog" aria-label="Zadatak ' + Math.min(5, cur + 1) + ' od 5">' + [0, 1, 2, 3, 4].map((i) => '<span class="' + (res[i] != null ? 'g' + res[i] : i === cur ? 'now' : '') + '"></span>').join('') + '</div>'; }
  const bodova = (k) => (k % 10 === 1 && k % 100 !== 11 ? 'bod' : k % 10 >= 2 && k % 10 <= 4 && (k % 100 < 12 || k % 100 > 14) ? 'boda' : 'bodova');
  // gornja traka kao u glavnoj igri: tko, koji zadatak, bodovi
  function hud(i) {
    const pts = (V.run.res || []).reduce((a, b) => a + b, 0);
    return '<div class="p-top dl-hud"><span class="p-me"><span><img class="ic" src="ui/ic-calendar.webp" alt="" draggable="false"> Tura #' + V.n + '</span></span><span>Zadatak ' + Math.min(5, i + 1) + '/5</span><span data-bk="dlpts">' + pts + ' b</span></div>';
  }
  function pill(t) { return t.k === 'q' ? (t.kr ? '👑 ' : '') + t.c : label(t); }
  function timer() {
    const left = Math.max(0, deadline - Date.now()), fr = Math.min(1, left / (V.plan[T.i].s * 1000));
    return '<div class="timer' + (left <= 5000 ? ' urgent' : '') + '" id="dltimer"><div id="dlbar" data-lv="' + (fr > 0.5 ? 'g' : fr > 0.2 ? 'a' : 'r') + '" style="width:' + (fr * 100).toFixed(1) + '%"></div></div>' +
      '<div class="p-top"><span class="pill">' + esc(pill(T)) + '</span><span id="dlnum">' + Math.ceil(left / 1000) + '</span></div>';
  }
  function optsHtml(o) {
    return '<div class="q-area"><div class="p-opts">' + o.map((x, i) => '<button class="p-opt o' + (i % 4) + '" data-dl="opt" data-i="' + i + '"' + (busy ? ' disabled' : '') + '><span class="shape">' + SHAPES[i] + '</span><span class="otxt">' + esc(x) + '</span></button>').join('') + '</div></div>';
  }
  // otkrivanje kao u glavnoj igri: točan odgovor svijetli, krivi izbor je crven, ostali se povuku
  function revHtml(o, a, pick, gh) {
    const w = (i) => (gh && gh.a === i ? '<span class="dl-ghw" title="' + esc(gh.name) + '">' + ghImg(gh.ch, ghPose(gh.g)) + '</span>' : '');
    return '<div class="rv-opts">' + o.map((x, i) => '<div class="p-opt o' + (i % 4) + (i === a ? ' rv-ok' + (pick === i ? ' mine' : '') : pick === i ? ' rv-bad' : ' rv-dim') + '"><span class="shape">' + SHAPES[i] + '</span><span class="otxt">' + esc(x) + '</span>' + w(i) + '</div>').join('') + '</div>';
  }
  // redak prijatelja ispod otkrivanja: lik, ime, njegov rezultat (trag, parovi, vrijeme) i krčmarov komentar
  function ghLine(t, gh, g, i) {
    let what = SQ[gh.g] || '';
    if (t.k === 'sv' && gh.ok != null) what = gh.ok + ' od 3 pečata';
    else if (t.k === 'num' && gh.fb && gh.fb.length) what = gh.fb.map((x) => (x[2] === 3 ? '🎯' : x[1] > 0 ? '⬆️' : '⬇️')).join('') + (gh.fb.some((x) => x[2] === 3) ? '' : HEAT[gh.fb[gh.fb.length - 1][2]][0]);
    else if ((t.k === 'link' || t.k === 'order') && gh.ok != null) what = gh.ok + ' od 4';
    else if (t.k === 'who' && gh.g && gh.cl) what = SQ[gh.g] + ' iz ' + gh.cl + '. traga';
    const sec = gh.ms != null && gh.ms < 600000 ? ' · ' + Math.max(1, Math.round(gh.ms / 1000)) + ' s' : '';
    return '<div class="dl-gh-line" data-bk="dlgh">' + ghImg(gh.ch, ghPose(gh.g)) + '<div><b>' + esc(gh.name) + '</b> ' + what + sec + '<small>' + ghSay(gh, g, i) + '</small></div></div>';
  }
  function whoHtml(t, cl, upto, hold) { return '<div class="whoq all"><div class="whoq-k">' + esc(t.c) + '</div><ol>' + cl.map((c, i) => '<li data-bk="dlcl' + i + '"' + (upto != null && i >= upto ? ' class="more"' : '') + '><i>' + (i + 1) + '.</i>' + esc(c) + '</li>').join('') +
    // na zadatku sva četiri traga imaju mjesto od početka: novi trag ne mijenja veličinu ni položaj ostatka ekrana
    (hold ? [0, 1, 2, 3].slice(cl.length).map((i) => '<li class="hold" aria-hidden="true"><i>' + (i + 1) + '.</i>&nbsp;</li>').join('') : '') + '</ol></div>'; }
  function taskV() {
    const t = T, s = S, dis = busy ? ' disabled' : '';
    const top = hud(t.i) + timer();
    if (t.k === 'who') {
      return top + whoHtml(t, t.cl, null, true) + optsHtml(t.o) +
        '<div class="mg-row"><button class="btn ghost" data-dl="clue"' + (t.cl.length >= 4 || busy ? ' disabled' : '') + '>Još jedan trag (' + t.cl.length + '/4)</button></div>' +
        '<div class="dl-who-hint">Pogodak iz 1. ili 2. traga je 🟩, iz 3. ili 4. je 🟨.</div>' + msgV();
    }
    if (t.k === 'emoji') return top + '<div class="emo" aria-label="Emoji zagonetka">' + esc(t.e) + '</div><div class="p-sub">' + esc(t.c) + '</div>' + optsHtml(t.o) + msgV();
    if (t.k === 'q') return top + '<div class="p-q">' + esc(t.t) + '</div>' + optsHtml(t.o) + msgV();
    if (t.k === 'ulj') return top + '<div class="mg"><div class="mg-s">Četiri pojma imaju nešto zajedničko. Koji je uljez?</div></div>' + optsHtml(t.o) + msgV();
    if (t.k === 'link') {
      const left = s.m.filter((x) => x < 0).length;
      return top + '<div class="lnk"><div class="srt-head"><div class="p-sub">' + esc(t.t) + '</div><div class="p-sub">Dodirni pojam lijevo, pa njegov par desno.</div></div>' +
        MZ_UI.lnk(t.L, t.R, s.m, null, s.sel >= 0 ? s.sel : null) +
        '<button class="btn ghost" data-dl="check"' + (left || busy ? ' disabled' : '') + '>Provjeri</button></div>' + msgV();
    }
    if (t.k === 'num') {
      const r = t.fb || [], lastF = r[r.length - 1], g = t.nk === 'god';
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', g ? '' : '000', '0', 'b'];
      const key = (k) => k === 'b' ? '<button class="nm-k nm-del" data-dl="nk" data-k="b" aria-label="Obriši"' + dis + '><span>⌫</span></button>' : !k ? '<span class="nm-k nm-gap" aria-hidden="true"></span>' : '<button class="nm-k" data-dl="nk" data-k="' + k + '"' + dis + '>' + k + '</button>';
      return top + '<div class="mg mg-num dl-num"><div class="nm-qbox"><span class="nm-tab">' + (g ? 'Koje godine? · p' : 'P') + 'okušaj ' + Math.min(NUM_TRIES, r.length + 1) + '/' + NUM_TRIES + '</span><div class="mg-q">' + esc(t.t) + '</div>' +
        '<div class="nm-disp" aria-live="polite">' + numDisp(s.buf, t) + '</div></div>' +
        '<div class="nm-tries" aria-live="polite">' + numChips(r, t.nk) + '<div class="nm-cap">' + (lastF ? numDir(t.nk, lastF[1]) + ' · ' + HEAT[lastF[2]].join(' ') : NUM_TRIES + ' pokušaja · nakon svakog ⬆️⬇️ i 🔥 🌡️ 🧊') + '</div></div>' +
        '<div class="nm-pad">' + keys.map(key).join('') + '</div>' +
        '<button class="p-opt o3 nm-ok" data-dl="nk" data-k="ok"' + (s.buf && !busy ? '' : ' disabled') + '><span class="otxt">Pogađaj</span></button></div>' + msgV();
    }
    if (t.k === 'sv') {
      const fb = t.fb || [], x = fb[fb.length - 1], ago = performance.now() - (s.at || 0), fresh = fb.length > 0 && ago < 1600;
      const line = x && ago < 6000 ? '<div class="sv-fb ' + (x[1] ? 'ok' : 'bad') + (fresh ? ' pop' : '') + '" role="status">' + (x[1] ? '✓ Točno! Pečat je otvoren.' : '✗ Točno je: ' + esc(x[2])) + '</div>' : '';
      return top + '<div class="mg mg-sv dl-sv" style="--ago:' + Math.round(Math.min(ago, 9999)) + 'ms">' + svDots(fb, fb.length) + '<div class="mg-q sv-scroll' + (fresh ? ' sv-new' : '') + '"><div class="sv-txt">' + svHtml(t.t, fresh) + '</div></div>' + line +
        '<div class="sv-ask">' + (fb.length < 2 ? 'Pečat ' + (fb.length + 1) + '/3: što se krije pod crvenim pečatom?' : 'Svi pečati su otvoreni: odgovori na pitanje!') + '</div>' +
        '<div class="q-area"><div class="p-opts">' + (t.o || []).map((o, k) => '<button class="p-opt o' + k + '" data-dl="svo" data-i="' + k + '"' + dis + '><span class="shape">' + SHAPES[k] + '</span><span class="otxt">' + esc(o) + '</span></button>').join('') + '</div></div></div>' + msgV();
    }
    if (t.k === 'order') {
      return top + '<div class="mg"><div class="mg-t">' + esc(t.t) + '</div><div class="mg-s">Dodiruj redom: <b>1 = ' + esc(t.lo) + '</b> … <b>4 = ' + esc(t.hi) + '</b></div><div class="mg-list">' +
        t.it.map((x, j) => { const pos = s.seq.indexOf(j); return '<button class="mg-btn' + (pos >= 0 ? ' set' : '') + '" data-dl="ord" data-i="' + j + '"' + (pos >= 0 || busy ? ' disabled' : '') + '><span class="n">' + (pos >= 0 ? pos + 1 : '') + '</span>' + esc(x) + '</button>'; }).join('') + '</div>' +
        '<div class="mg-row"><button class="btn ghost" data-dl="undo"' + (s.seq.length && !busy ? '' : ' disabled') + '>Poništi</button><button class="btn ghost" data-dl="check"' + (s.seq.length === 4 && !busy ? '' : ' disabled') + '>Provjeri</button></div></div>' + msgV();
    }
    return '';
  }
  function numDisp(buf, t) {
    const g = t.nk === 'god';
    return buf ? '<b>' + (g ? buf + '.' : numFmt(+buf, t.nk)) + '</b>' + (!g && t.u ? '<small>' + esc(t.u) + '</small>' : '') : '<i>' + (g ? 'upiši godinu' : 'upiši broj') + '</i>';
  }
  function fbV(n) {
    if (!last || !T) { view = V.run && V.run.done ? 'res' : 'ready'; return view === 'res' ? resV(n) : readyV(n); }
    const t = T, s = S, g = last.g, rv = last.rv || {}, done = V.run && V.run.done;
    const timeUp = (last.timeUp || last.late) && g === 0;
    const pts = '<div class="rv-pts' + (g ? '' : ' zero') + '" data-bk="dlrv">+' + g + ' <small>' + bodova(g) + '</small></div>';
    const note = (x) => '<div class="p-sub dl-verdict g' + g + '">' + x + '</div>';
    const title = timeUp ? '⏱ Vrijeme je isteklo' : g === 2 ? '✔︎ Točno!' : g === 1 ? 'Djelomično točno' : '✘ Netočno';
    let body = '';
    if (t.k === 'who') body = whoHtml(t, (rv.cl || t.cl).slice(0, Math.max(1, last.cl || 1))) + revHtml(t.o, rv.a, s.pick, last.gh) + note(title + (g ? ' · pogođeno iz ' + last.cl + '. traga' : '')) + pts;
    else if (t.k === 'emoji') body = '<div class="emo">' + esc(t.e) + '</div>' + revHtml(t.o, rv.a, s.pick, last.gh) + note(title) + pts;
    else if (t.k === 'q') body = '<div class="p-q">' + esc(t.t) + '</div>' + revHtml(t.o, rv.a, s.pick, last.gh) + note(title) + pts;
    else if (t.k === 'num') {
      const r = last.fb || t.fb || [], h = r.findIndex((x) => x[2] === 3);
      const nt = timeUp && !r.length ? '⏱ Vrijeme je isteklo' : h >= 0 ? '🎯 Pogodak iz ' + (h + 1) + '. pokušaja!' : g === 1 ? '🔥 Blizu, ali bez pogotka' : (timeUp ? '⏱ ' : '') + 'Promašaj';
      body = '<div class="mg mg-num dl-num"><div class="mg-q">' + esc(t.t) + '</div><div class="nm-disp nm-ans" data-bk="dlna"><i>Točno:</i><b>' + numFmt(rv.a, t.nk) + '</b>' + (t.nk !== 'god' && t.u ? '<small>' + esc(t.u) + '</small>' : '') + '</div>' +
        (r.length ? '<div class="nm-tries">' + numChips(r, t.nk) + '</div>' : '') + '</div>' + note(nt) + pts;
    }
    else if (t.k === 'sv') {
      const fb = last.fb || t.fb || [], ok = fb.filter((x) => x[1]).length;
      const nt = timeUp && !fb.length ? '⏱ Vrijeme je isteklo' : ok === 3 ? '📜 Svitak je otvoren: sva tri pečata!' : (timeUp ? '⏱ ' : '') + 'Točno ' + ok + ' od 3 pečata';
      body = '<div class="mg mg-sv dl-sv">' + svDots(fb, 3) + '<div class="mg-q sv-scroll"><div class="sv-txt">' + svHtml(rv.t || t.t) + '</div></div><div class="mg-list">' + (rv.w || []).map((w, j) => '<div class="mg-btn set dl-pair' + (fb[j] && fb[j][1] ? ' ok' : ' no') + '"><span class="n">' + (j + 1) + '</span>' + esc(w) + '</div>').join('') + '</div></div>' + note(nt) + pts;
    }
    else if (t.k === 'ulj') body = '<div class="mg"><div class="mg-s">Ostali: ' + esc(rv.t) + '</div></div>' + revHtml(t.o, rv.a, s.pick, last.gh) + note(title) + pts;
    else {
      const ok = t.k === 'link' ? s.m.filter((j, l) => j === rv.R[l]).length : s.seq.filter((j, k) => j === rv.seq[k]).length;
      const result = '<div class="result ' + (g ? 'ok' : 'none') + '"><div class="p-title">' + (timeUp ? '⏱ Vrijeme je isteklo' : 'Točno ' + ok + ' od 4') + '</div><div class="pts" data-bk="dlrv">+' + g + '</div><div class="score-detail">' + bodova(g) + '</div></div>';
      if (t.k === 'link') body = '<div class="lnk sent"><div class="srt-head"><div class="p-sub">' + esc(t.t) + '</div></div>' + MZ_UI.lnk(t.L, t.R, s.m, rv.R, null) + '</div>' + result;
      else body = '<div class="mg"><div class="mg-t">' + esc(t.t) + '</div><div class="mg-list">' + rv.seq.map((j, k) => '<div class="mg-btn set dl-pair' + (s.seq[k] === j ? ' ok' : ' no') + '"><span class="n">' + (k + 1) + '</span>' + esc(t.it[j]) + (rv.v ? '<span class="val">' + esc(rv.v[k]) + '</span>' : '') + '</div>').join('') + '</div></div>' + result;
    }
    if (last.gh) body += ghLine(t, last.gh, g, t.i);
    if (last.pct != null) body += '<div class="dl-pct" data-bk="dlpct"><b>' + last.pct + ' %</b> je ovo znalo · ' + esc(pctLine(g, last.pct)) + '</div>';
    // --el: vrijeme od otkrivanja, da ponovno iscrtavanje ne pokreće animacije ispočetka (kao u glavnoj igri)
    return hud(t.i) + '<div class="timer spent" aria-hidden="true"><div style="width:0"></div></div><div class="p-top"><span class="pill">' + esc(pill(t)) + '</span><span>' + SQ[g] + '</span></div>' +
      '<div class="rv dl-rv" style="--el:' + Math.round(performance.now() - (last.at || 0)) + 'ms"><div class="rv-a">' + body + '</div></div>' + msgV() +
      '<button class="btn home-cta dl-go" data-dl="' + (done ? 'res' : 'next') + '"' + (busy ? ' disabled' : '') + '><span class="hb-t">' + (done ? 'Rezultat' : 'Dalje') + '</span></button>';
  }
  // Krčmarov komentar uz postotak igrača koji su zadatak riješili
  function pctLine(g, p) {
    if (g === 2) return p <= 25 ? 'Rijetka zvjerka! Krčmar diže čašu u tvoju čast.' : p <= 60 ? 'Bolji si od većine gostiju.' : 'Znala je cijela krčma, pa i ti.';
    return p >= 70 ? 'Ovo je znala cijela krčma… sutra je novi dan.' : p <= 30 ? 'Bez brige, ovo je malo tko znao.' : 'Na ovome je pola krčme palo.';
  }
  // Titula: crvena vrpca (kao naslovi u igri) i traka napretka u okviru sata iz igre; levelUp kad je današnja tura donijela novu
  const TEM = ['🧹', '🫧', '🍽️', '🍺', '🍲', '🛢️', '🔑', '👑'];
  function titleHtml(levelUp) {
    const pts = V.me.pts, i = titleOf(pts), nx = TITLES[i + 1];
    const fr = nx ? (pts - TITLES[i][0]) / (nx[0] - TITLES[i][0]) : 1, left = nx ? nx[0] - pts : 0;
    // bez teksta ispod trake: dodir na titulu kaže što traka znači
    const why = 'Titula raste s bodovima iz dnevnih tura. Imaš ' + pts + ' ' + bodova(pts) + (nx ? '; još ' + left + ' do ' + GEN[i + 1] + '.' : '. Ovo je najviša titula u krčmi.');
    return '<button type="button" class="dl-title' + (levelUp ? ' up' : '') + '" data-dl="tip" data-tip="' + esc((levelUp ? '„' + TITLES[i][2] + '” ' : '') + why) + '" aria-label="' + esc(TITLES[i][1] + '. ' + why) + '">' +
      '<small class="dl-tk">' + (levelUp ? 'Nova titula' : 'Tvoja titula') + '</small><span class="dl-ribbon"><span>' + esc(TITLES[i][1]) + '</span></span>' +
      '<span class="dl-xp" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(fr * 100) + '"><i style="width:' + (fr * 100).toFixed(1) + '%"></i></span></button>';
  }
  const MIC = { who: 'ic-mask', link: 'ic-rope', order: 'ic-ladder', ulj: 'ic-scales', sv: 'ic-seal', kr: 'ic-crown' };
  // Rezultat ture: pet drvenih medaljona (ikona zadatka, oznaka uspjeha)
  // ikona zadatka kao u medaljonima (slika iz igre ili „?”), da redovi i medaljoni izgledaju isto
  function tIco(t) { const m = MIC[t.kr ? 'kr' : t.k]; return m ? '<img class="ic" src="ui/' + m + '.webp" alt="" draggable="false">' : t.k === 'q' ? '<i class="q">?</i>' : '<i>' + (ICON[t.k] || '?') + '</i>'; }
  function medals(res) {
    const w = res.filter((x) => x === 2).length;
    const pts = V.run && V.run.pts || 0;
    return '<div class="dl-md-row" role="button" tabindex="0" data-dl="tip" data-tip="' + w + ' od 5 točno · danas ' + pts + ' ' + bodova(pts) + '" aria-label="' + w + ' od 5 točno">' + res.map((g, i) => { const t = V.plan[i] || {};
      return '<span class="dl-md g' + g + '" data-g="' + g + '" style="--d:' + i * 90 + 'ms">' + (MIC[t.kr ? 'kr' : t.k] ? '<i><img class="ic" src="ui/' + MIC[t.kr ? 'kr' : t.k] + '.webp" alt="" draggable="false"></i>' : t.k === 'q' ? '<i class="q">?</i>' : '<i>' + (ICON[t.k] || '?') + '</i>') + '<b>' + (g === 2 ? '✓' : g === 1 ? '½' : '✗') + '</b></span>'; }).join('') + '</div>';
  }
  const PERIODS = [['today', 'Danas'], ['week', 'Tjedan'], ['all', 'Ukupno']];
  let invOpen = false;
  // Moja krčma: isti poredak kao ploča bodova u igri
  function krcmaPanel() {
    if (!B) return '<div class="dl-empty">Učitavam krčmu…</div>';
    if (B.err) return '<div class="dl-empty">Krčma se nije učitala. <button class="dl-link-btn" data-dl="board">Pokušaj ponovno</button></div>';
    const val = (r) => (kp === 'today' ? r.today : kp === 'week' ? r.week : r.all);
    const all = B.krcma || [], rows = all.slice().sort((a, b) => (val(b) == null ? -1 : val(b)) - (val(a) == null ? -1 : val(a)) || b.me - a.me);
    let h = '<div class="dl-per" role="tablist">' + PERIODS.map(([k, l]) => '<button role="tab" aria-selected="' + (kp === k) + '" class="' + (kp === k ? 'on' : '') + '" data-dl="kp" data-k="' + k + '">' + l + '</button>').join('') + '</div>';
    h += '<div class="mboard wide dl-km">' + rows.map((r) => {
      const v = val(r), rank = v == null ? '–' : rows.filter((x) => val(x) != null && val(x) > v).length + 1 + '.';
      const rm = !r.me && unf === r.id ? '<button class="betb neg dl-rm" data-dl="unf2" data-id="' + esc(r.id) + '">Ukloni iz krčme</button>' : '';
      return '<div class="rank-row dl-lb' + (r.me ? ' me' : ' fr') + '"' + (r.me ? '' : ' data-dl="unf" data-id="' + esc(r.id) + '" role="button" tabindex="0" aria-label="' + esc(r.name) + ': dodirni za uklanjanje"') + '>' +
        '<span class="pos">' + rank + '</span><span class="mini dl-em" title="' + esc(TITLES[r.title] ? TITLES[r.title][1] : '') + '">' + (TEM[r.title] || '🍺') + '</span>' +
        '<span class="nm">' + esc(r.name) + (r.me ? '<span class="you">Ti</span>' : '<small>' + esc(TITLES[r.title] ? TITLES[r.title][1] : '') + (r.streak ? ' · 🔥' + r.streak : '') + '</small>') + rm + '</span>' +
        '<span class="sc">' + (v == null ? '—' : v) + '</span></div>';
    }).join('') + '</div>';
    if (all.length < 2) h += '<div class="dl-empty">Uspoređuj se s prijateljima. Nadimke vidite samo vi.</div>';
    h += '<div class="dl-inv-box"><button class="btn ghost dl-invite" data-dl="invmenu" aria-haspopup="dialog"><img class="ic" src="ui/ic-crowd.webp" alt="" draggable="false"> Pozovi prijatelje</button></div>';
    return h;
  }
  // Svi igrači: samo moj položaj (medaljoni) i koliko je igrača riješilo svaki zadatak
  function allPanel() {
    if (!B) return '<div class="dl-empty">Učitavam…</div>';
    if (B.err) return '<div class="dl-empty">Poredak se nije učitao. <button class="dl-link-btn" data-dl="board">Pokušaj ponovno</button></div>';
    const d = B.today, res = (V.run && V.run.res) || [];
    // položaj: broj u medaljonu, oznaka ispod (u krug ne stane tekst)
    const stat = (v, l) => '<div class="dl-stw"><div class="dl-st"><b>' + (v ? v + '.' : '—') + '</b></div><span>' + l + '</span></div>';
    // zadaci: jedan red po zadatku; dodir pokaže pitanje i točan odgovor (server ih šalje tek nakon završene ture)
    const rev = B.rev || [];
    const row = (t, i) => { const rv = rev[i], ok = res[i] === 2, part = res[i] === 1, p = d.pct[i];
      const tipText = rv ? rv.q + '\n✓ ' + rv.a + (rv.x ? '\n' + rv.x : '') : 'Pitanje i odgovor vidiš kad završiš turu.';
      return '<button type="button" class="dl-pr" data-dl="tip" data-tip="' + esc(tipText) + '"><i class="dl-pr-bar" aria-hidden="true"><i style="width:' + (p || 0) + '%"></i></i><span class="dl-pr-m ' + (ok ? 'ok' : part ? 'half' : 'no') + '">' + (part ? '½' : '<img src="ui/' + (ok ? 'mark-ok' : 'mark-no') + '.webp" alt="' + (ok ? 'točno' : 'netočno') + '" draggable="false">') + '</span>' +
        '<span class="dl-pr-i" aria-hidden="true">' + tIco(t) + '</span><span class="dl-pr-n">' + esc(t.kr ? 'Pitanje za krunu' : t.k === 'q' && t.c ? t.c : t.k === 'num' && t.nk === 'god' ? 'Koje godine?' : NAME[t.k]) + '</span><span class="dl-pr-p">' + (p == null ? '—' : p + ' %') + '</span></button>'; };
    // na računalu su položaj i postoci jedno do drugog (CSS .dl-all), na mobitelu jedno ispod drugog
    return '<div class="dl-all"><div class="dl-all-a"><div class="dl-h">Tvoje mjesto među svim igračima</div><div class="dl-stats">' + stat(d.rank, 'Danas') + stat(B.week.rank, 'Tjedan') + stat(B.all.rank, 'Ukupno') + '</div></div>' +
      '<div class="dl-all-b"><div class="dl-h">Koliko je igrača znalo</div><div class="dl-prs">' + V.plan.map(row).join('') + '</div>' +
      '<div class="dl-leg">Dodirni zadatak za pitanje i odgovor' + (d.pct.some((x) => x == null) ? '. Postotak se pokaže kad zaigra dovoljno igrača.' : '.') + '</div></div></div>';
  }
  function resV(n) {
    const r = V.run;
    if (!r || !r.done) return introV(n);
    const me = V.me;
    const fire = me.streak ? '<button type="button" class="dl-fire" data-dl="tip" data-tip="Dnevnu turu igraš ' + me.streak + ' ' + dani(me.streak) + ' zaredom' + (me.frz ? '. 🛡️ Štit čuva niz ako jedan dan propustiš.' : '.') + '"><span aria-hidden="true">🔥</span>' + me.streak + (me.frz ? '<small aria-hidden="true">🛡️</small>' : '') + '</button>' : '';
    const gh = V.gh && V.gh.res ? V.gh : null;
    const duel = gh ? '<button type="button" class="dl-duel" data-dl="tip" data-tip="' + esc(gh.name) + ': ' + gh.res.map((g) => SQ[g]).join('') + '">' + ghImg(gh.ch, r.pts > gh.pts ? 'sad' : r.pts < gh.pts ? 'victory' : 'happy') + '<span>Ti <b>' + r.pts + ' : ' + gh.pts + '</b> ' + esc(gh.name) + '</span><small>' + (r.pts > gh.pts ? 'Dvoboj za šankom je tvoj!' : r.pts < gh.pts ? 'Danas dvoboj ide na drugu stranu šanka.' : 'Neriješeno za šankom.') + '</small></button>' : '';
    return '<div class="dl-head dl-hrow"><div class="dl-t">Dnevna tura <b>#' + n + '</b></div>' + fire + '</div>' + medals(r.res) + duel +
      titleHtml(titleOf(me.pts - r.pts) < titleOf(me.pts)) + boardHtml() +
      '<div class="dl-foot"><span>Nova tura za <b id="dlnext">' + untilText(msToNext()) + '</b></span> · <button class="dl-link-btn" data-dl="set">' + esc(me.name) + ' ⚙︎</button></div>' +
      '<div class="home-try dl-back"><button class="home-link" data-dl="home">Natrag</button></div>';
  }
  // Ploča s karticama (Moja krčma / Svi igrači): jedna pozadina; promjena kartice osvježi samo ploču, bez ponovne animacije vrha
  function boardHtml() {
    const tabs = [['krcma', 'Moja krčma'], ['all', 'Svi igrači']], res = view === 'res';
    return '<div class="dl-board">' + (res ? '<div class="dl-tabs" role="tablist">' + tabs.map(([k, l]) => '<button role="tab" aria-selected="' + (tab === k) + '" class="' + (tab === k ? 'on' : '') + '" data-dl="tab" data-k="' + k + '">' + l + '</button>').join('') + '</div>' : '') +
      (res ? '<div class="dl-panes">' + [['krcma', krcmaPanel], ['all', allPanel]].map(([k, f]) => '<div class="dl-panel" role="tabpanel" data-p="' + k + '"' + (tab === k ? '' : ' aria-hidden="true" inert') + '>' + f() + '</div>').join('') + '</div>'
        : '<div class="dl-panel" role="tabpanel">' + krcmaPanel() + '</div>') +
      (invOpen ? '' : (note ? '<div class="dl-note" role="status">' + esc(note) + '</div>' : '') + msgV()) + '</div>';
  }
  function refreshBoard() {
    const el = root && root.querySelector('.dl-board');
    if (!el || (view !== 'res' && view !== 'krcma')) return draw();
    const f = document.activeElement && document.activeElement.id === 'dlcode' ? document.activeElement.value : null;
    const tmp = document.createElement('div'); tmp.innerHTML = boardHtml(); el.replaceWith(tmp.firstChild);
    if (f !== null) { const c = document.getElementById('dlcode'); if (c) { c.value = f; c.focus(); } }
    if (window.MZ_UI && MZ_UI.fit) MZ_UI.fit();
    drawInv();
  }
  // Mali oblačić s objašnjenjem (vatrica, medaljoni, titula); ne zauzima mjesto na ekranu
  let tipEl = null;
  function tip(el, text) {
    if (tipEl === el && document.getElementById('dlTip')) return hideTip();   // ponovni dodir zatvara
    hideTip(); if (!text) return; tipEl = el;
    const t = document.createElement('div'); t.id = 'dlTip'; t.className = 'dl-tip'; t.setAttribute('role', 'status'); t.textContent = text;
    document.body.appendChild(t);
    const r = el.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
    const x = Math.max(10, Math.min(innerWidth - w - 10, r.left + r.width / 2 - w / 2));
    const below = r.bottom + 10 + h < innerHeight;
    t.style.left = x + 'px'; t.style.top = Math.max(10, Math.min(innerHeight - h - 10, below ? r.bottom + 8 : r.top - h - 8)) + 'px';
    t.style.setProperty('--ax', (r.left + r.width / 2 - x) + 'px'); t.classList.add(below ? 'dn' : 'up');
    tipT = setTimeout(hideTip, Math.min(9000, 3000 + text.length * 45));
  }
  function hideTip() { clearTimeout(tipT); tipEl = null; const t = document.getElementById('dlTip'); if (t) t.remove(); }
  let tipT = 0;
  // Pozovi prijatelje: skočni prozor s mojim kodom, slanjem pozivnice, upisom tuđeg koda i novim kodom
  function invHtml() {
    const code = B && B.code;
    return '<div class="inv-card dl-invcard"><div class="season-head"><h2>Pozovi prijatelje</h2><button class="season-x" type="button" data-dl="invclose" aria-label="Zatvori">✕</button></div>' +
      '<p class="dl-inv-p">Prijatelji u tvojoj krčmi vide tvoj nadimak i rezultate, a ti njihove.</p>' +
      '<div class="dl-mycode"><small>Tvoj kod</small><b>' + (code ? esc(code.slice(0, 4) + ' ' + code.slice(4)) : '· · · ·') + '</b></div>' +
      '<button class="btn dl-go" data-dl="invite"' + (busy ? ' disabled' : '') + '><img class="ic" src="ui/ic-crowd.webp" alt="" draggable="false"> Pošalji pozivnicu</button>' +
      '<div class="dl-inv-or">Imaš prijateljev kod?</div>' +
      '<form class="dl-join" id="dljoin" autocomplete="off"><input id="dlcode" maxlength="9" placeholder="KOD" autocapitalize="characters" spellcheck="false" aria-label="Kod prijatelja"><button class="btn ghost" type="submit"' + (busy ? ' disabled' : '') + '>Dodaj</button></form>' +
      (note ? '<div class="dl-note" role="status">' + esc(note) + '</div>' : '') + msgV() +
      '<button class="dl-link-btn dl-fresh" data-dl="fresh"' + (busy ? ' disabled' : '') + '>Novi kod (stari prestaje vrijediti)</button></div>';
  }
  function drawInv() {
    let m = document.getElementById('dlInv');
    if (!invOpen || !active()) { if (m) m.remove(); return; }
    const f = document.activeElement && document.activeElement.id === 'dlcode' ? document.activeElement.value : null;
    if (!m) {
      m = document.createElement('div'); m.id = 'dlInv'; m.className = 'inv-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Pozovi prijatelje');
      m.addEventListener('click', (e) => { if (e.target === m) { closeInv(); return; } onClick(e); });
      m.addEventListener('submit', onSubmit); m.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeInv(); });
      document.body.appendChild(m);
      m.innerHTML = invHtml();
    } else {
      m.classList.add('ready');
      m.innerHTML = invHtml();
    }
    const c = document.getElementById('dlcode'); if (c && f !== null) { c.value = f; c.focus(); }
  }
  function openInv() {
    invOpen = true; msg = ''; drawInv();
    if (!B || !B.code) invite(false, true);
  }
  function closeInv() { invOpen = false; msg = ''; drawInv(); }
  // Nadimak i podaci (prije u podnožju rezultata)
  function setV(n) {
    return head(n, '<div class="dl-streak">' + esc(V.me.name) + ' · ' + esc(TITLES[titleOf(V.me.pts)][1]) + '</div>') +
      '<div class="dl-set">' +
      '<button class="btn ghost" data-dl="rename">Promijeni nadimak</button>' +
      (confirmForget ? '<button class="btn ghost" data-dl="forget0">Odustani</button><button class="btn ghost warn" data-dl="forget2">Da, obriši sve moje podatke</button>' : '<button class="btn ghost" data-dl="forget">Obriši moje podatke</button>') +
      '<p class="dl-rules">Brisanje uklanja nadimak, rezultate i prijatelje iz krčme.</p></div>' +
      (note ? '<div class="dl-note" role="status">' + esc(note) + '</div>' : '') + msgV() +
      '<div class="dl-act"><button class="btn home-cta dl-go" data-dl="back"><span class="hb-t">Natrag</span></button></div>';
  }
  // Krčma prije današnje ture (s uvodnog ekrana ili nakon prihvaćene pozivnice)
  function krcmaV(n) {
    if (!B) loadBoard();
    return head(n, '<div class="dl-streak">Moja krčma</div>') + titleHtml(false) + boardHtml() +
      '<div class="dl-act"><button class="btn home-cta dl-go" data-dl="back"><span class="hb-t">' + (V.run && V.run.i > 0 ? 'Nastavi turu' : 'Natrag na turu') + '</span></button></div>';
  }
  function invV(n) {
    const t = TITLES[inv.title] ? TITLES[inv.title][1] : '';
    return head(n, '<div class="dl-streak">🍺 Pozivnica u krčmu</div>') +
      '<div class="dl-inv"><b>' + esc(inv.name) + '</b><small>' + esc(t) + '</small></div>' +
      '<div class="dl-sub">' + (inv.already ? 'Već ste zajedno u krčmi.' : 'te zove u svoju krčmu. Vidjet ćete jedno drugome nadimak i rezultate dnevne ture.') + '</div>' + msgV() +
      '<div class="dl-act">' + (inv.already ? '<button class="btn home-cta dl-go" data-dl="invno"><span class="hb-t">U redu</span></button>' :
        '<button class="btn home-cta dl-go" data-dl="invok"' + (busy ? ' disabled' : '') + '><span class="hb-t">Prihvati</span></button><button class="btn ghost" data-dl="invno">Ne sada</button>') + '</div>';
  }


  // ---------- sat ----------
  function startClock() { if (!clock) clock = setInterval(tickClock, 200); }
  function stopClock() { if (clock) { clearInterval(clock); clock = 0; } }
  function tickClock() {
    if (!active()) return stopClock();
    if (view === 'res') { const el = document.getElementById('dlnext'); if (el) el.textContent = untilText(msToNext()); if (V && !busy && dayNo() !== V.n && Date.now() >= rolloverRetryAt) open(true); return; }
    if (view !== 'task' || !T) return;
    const left = Math.max(0, deadline - Date.now()), total = V.plan[T.i].s * 1000;
    const bar = document.getElementById('dlbar'), numEl = document.getElementById('dlnum'), tm = document.getElementById('dltimer');
    if (bar) { const fr = Math.min(1, left / total); bar.style.width = (fr * 100).toFixed(1) + '%'; bar.dataset.lv = fr > 0.5 ? 'g' : fr > 0.2 ? 'a' : 'r'; }
    if (numEl) numEl.textContent = Math.ceil(left / 1000);
    if (tm) tm.classList.toggle('urgent', left <= 5000);
    const sec = Math.ceil(left / 1000);
    if (left > 0 && sec <= 3 && sec !== lastSec) { lastSec = sec; sfx('beep'); }
    if (left <= 0 && !busy && !msg && timeoutTried !== T.i) { lastSec = -1; timeoutTried = T.i; submit(true); }
  }

  // ---------- radnje ----------
  // Na isteku vremena šalje se ono što je igrač dotad složio (djelomični parovi i redoslijed vrijede).
  function submit(timeUp) {
    if (busy || view !== 'task' || !T) return;
    const s = S, ans = T.k === 'link' ? s.m.slice() : T.k === 'order' ? s.seq.slice() : T.k === 'num' ? null : s.pick;
    act('answer', { i: T.i, ans }, (v) => finish(v, timeUp));
  }
  function finish(v, timeUp) {
    last = { ...v.last, timeUp, at: performance.now() };
    if (T && T.k === 'num' && last.fb) { const st = load(); st.nt = { n: v.n, t: numTrail(last.fb) }; save(st); }
    if (T && T.k === 'sv' && last.fb) { const st = load(); st.svt = { n: v.n, t: svTrail(last.fb) }; save(st); }
    V = v; remember(v); view = 'fb';
    if (v.run && v.run.done) loadBoard();
    sfx(last.g === 2 ? 'correct' : last.g === 1 ? 'pop' : 'wrong');
    if (window.MZ_UI) MZ_UI.haptic(last.g ? 'confirm' : 'error');
  }
  // Krčmareva procjena: tipke mijenjaju samo prikaz broja (bez crtanja cijelog ekrana), pokušaj ide na server
  function numKey(k) {
    const s = S, t = T, max = t.nk === 'god' ? 4 : 10;
    if (k === 'ok') {
      if (!s.buf) return;
      const g = +s.buf;
      if (t.nk === 'god' && g > 2100) { s.buf = ''; msg = 'Upiši godinu do 2100.'; return draw(); }
      if ((t.fb || []).some((y) => y[0] === g)) { s.buf = ''; msg = 'Taj je broj već isproban.'; return draw(); }
      s.buf = ''; sfx('tap');
      return act('guess', { i: t.i, g }, (v) => {
        if (v.last) return finish(v, false);
        apply(v);
        const r = T.fb || [], x = r[r.length - 1];
        if (x) { sfx(x[2] >= 2 ? 'pop' : 'tap'); if (window.MZ_UI) MZ_UI.haptic(x[2] >= 2 ? 'confirm' : 'error'); }
      });
    }
    if (k === 'b') s.buf = s.buf.slice(0, -1);
    else if (s.buf !== '' || (k !== '0' && k !== '000')) { const nb = (s.buf + k).slice(0, max); if (nb === s.buf) return; s.buf = nb; }
    else return;
    sfx('tap');
    const disp = root.querySelector('.nm-disp'), ok = root.querySelector('.nm-ok');
    if (disp) disp.innerHTML = numDisp(s.buf, t);
    if (ok) ok.disabled = !s.buf;
  }

  // trag Krčmareve procjene (samo strelice i blizina, bez brojeva) za dijeljenje
  function numShare() { const st = load(); return V.plan.some((t) => t.k === 'num') && st.nt && st.nt.n === V.n && st.nt.t ? '🎯 Procjena: ' + st.nt.t + '\n' : V.plan.some((t) => t.k === 'sv') && st.svt && st.svt.n === V.n && st.svt.t ? '📜 Svitak: ' + st.svt.t + '\n' : ''; }
  async function invite(fresh, onlyCode) {
    if (busy) return;
    const gen = sessionGen;
    if (fresh || !B || !B.code) {
      busy = true; redraw(view);
      try { const v = await call('invite', fresh ? { fresh: true } : {}); if (gen !== sessionGen) return; if (B && !B.err) B.code = v.code; else { B = null; await loadBoard(); } }
      catch (e) { if (gen !== sessionGen) return; msg = e.net ? 'Nema veze sa serverom.' : e.message; }
      finally { if (gen === sessionGen) { busy = false; redraw(view); } }
      if (gen !== sessionGen || fresh || onlyCode || !B || !B.code) return;
    }
    if (onlyCode || !V) return;
    const link = (API.url ? API.url() : location.origin + location.pathname) + '#krcma-' + B.code;
    // nakon ture pozivnica nosi i današnji rezultat (bez odgovora), da prijatelj ima s čime se usporediti
    const r = V.run, done = r && r.done;
    const text = (done ? 'Trivia Tavern · Dnevna tura #' + V.n + '\n' + r.res.map((g) => SQ[g]).join('') + ' ' + r.res.filter((x) => x === 2).length + '/5' + (V.me.streak ? ' · 🔥 ' + V.me.streak : '') + '\n' + numShare() + (V.gh && V.gh.res ? '🍺 Dvoboj za šankom ' + r.pts + ':' + V.gh.pts + '\n' : '') : '') + 'Dođi u moju krčmu u Trivia Tavernu i uspoređujmo dnevnu turu: ' + link;
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); flash('Pozivnica je kopirana. Pošalji je prijatelju.'); return; }
      flash(link);
    } catch (e) { if (!(e && e.name === 'AbortError')) flash('Dijeljenje nije uspjelo. Kod: ' + B.code); }
  }
  function flash(t) { note = t; clearTimeout(noteT); noteT = setTimeout(() => { note = ''; if (view === 'res' || view === 'krcma') refreshBoard(); else if (view === 'set') draw(); }, 4000); if (view === 'res' || view === 'krcma') refreshBoard(); else draw(); }
  function onSubmit(e) {
    if (!active() || !e.target) return;
    if (e.target.id === 'dljoin') {
      e.preventDefault();
      const el = document.getElementById('dlcode'), code = el ? el.value.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
      if (el) el.blur();
      if (!INV_RE.test(code)) { msg = 'Kod ima 8 znakova, npr. ABCD 2345.'; return refreshBoard(); }
      return peek(code);
    }
    if (e.target.id !== 'dlform') return;
    e.preventDefault();
    const el = document.getElementById('dlname'), name = el ? el.value.trim() : '';
    if (el) el.blur();
    try { if (name) localStorage.setItem('mz_name', name.slice(0, 12)); } catch (x) {}
    const renaming = !!(V && V.me);
    act('name', { name }, (v) => { apply(v); if (renaming && v.run && v.run.done) { view = 'res'; B = null; loadBoard(); } if (pend) { clearTimeout(peekTimer); peekTimer = setTimeout(peek, 0); } });
  }
  // Poveži: isto kao u glavnoj igri, dodirni pojam s bilo koje strane pa njegov par; dodir na spojeni pojam ga odspaja
  function linkTap(left, i) {
    const s = S, pair = (l, j) => { const o = s.m.indexOf(j); if (o >= 0) s.m[o] = -1; s.m[l] = j; s.sel = -1; s.selR = -1; sfx('pop'); };
    if (left) { if (s.selR >= 0) pair(i, s.selR); else if (s.m[i] >= 0) { s.m[i] = -1; s.sel = i; sfx('tap'); } else { s.sel = s.sel === i ? -1 : i; sfx('tap'); } }
    else { const o = s.m.indexOf(i); if (s.sel >= 0) pair(s.sel, i); else if (o >= 0) { s.m[o] = -1; s.selR = i; sfx('tap'); } else { s.selR = s.selR === i ? -1 : i; sfx('tap'); } }
    draw();
  }
  function onKey(e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('.lnk-card[tabindex], .dl-lb.fr')) { e.preventDefault(); onClick(e); }
  }
  function onClick(e) {
    if (!(e.target.closest && e.target.closest('[data-dl="tip"]'))) hideTip();
    const card = e.target.closest && e.target.closest('.lnk-card');
    if (card && active() && view === 'task' && T && T.k === 'link' && !busy) return linkTap(card.dataset.ll !== undefined, +(card.dataset.ll !== undefined ? card.dataset.ll : card.dataset.lr));
    const b = e.target.closest('[data-dl]');
    if (!b || b.disabled || !active()) return;
    const a = b.dataset.dl, i = +b.dataset.i;
    if (a === 'home') { stopClock(); if (API.home) API.home(); return; }
    if (a === 'retry') return open();
    if (a === 'go' || a === 'next') { sfx('tap'); last = null; return act('start', a === 'go' && view === 'intro' && V.ghosts && V.ghosts.length ? { gh: ghCur() } : {}); }
    if (a === 'ghsel') { sfx('tap'); ghSel = b.dataset.id || ''; root.querySelectorAll('.dl-gh-chip').forEach((c) => { const on = c.dataset.id === ghSel; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); }); return; }
    if (a === 'res') { view = 'res'; sfx('fanfare'); return draw(); }
    if (a === 'tip') { sfx('tap'); return tip(b, b.dataset.tip); }
    if (a === 'tab') { if (tab !== b.dataset.k) sfx('tap'); tab = b.dataset.k; unf = ''; return refreshBoard(); }
    if (a === 'kp') { kp = b.dataset.k; unf = ''; return refreshBoard(); }
    if (a === 'invmenu') { sfx('tap'); return openInv(); }
    if (a === 'invclose') { sfx('tap'); return closeInv(); }
    if (a === 'krcma') { view = 'krcma'; msg = ''; return draw(); }
    if (a === 'set') { view = 'set'; msg = ''; confirmForget = false; if (!B) loadBoard(); return draw(); }
    if (a === 'invite') return invite(false);
    if (a === 'fresh') return invite(true);
    if (a === 'unf') { unf = unf === b.dataset.id ? '' : b.dataset.id; return refreshBoard(); }
    if (a === 'unf2') return act('unfriend', { id: b.dataset.id }, (v) => { B = v; unf = ''; });
    if (a === 'invok') { const gen = sessionGen; return act('join', { code: inv.code }, (v) => { const nm = inv.name; B = v; tab = 'krcma'; afterInvite(); flash(nm + ' je sada u tvojoj krčmi.');
      // novi prijatelj je možda već odigrao: uvod dobije osvježen popis društva za šankom
      if (!(V.run && (V.run.i > 0 || V.run.task || V.run.done))) call('state').then((x) => { if (gen !== sessionGen || !V) return; if (x && x.n === V.n) { V.ghosts = x.ghosts; if (view === 'intro') draw(); } }).catch(() => {}); }); }
    if (a === 'invno') { afterInvite(); if (view === 'krcma' && !(V.run && V.run.done)) apply(V); return draw(); }
    if (a === 'board') { B = null; draw(); return loadBoard(); }
    if (a === 'rename') { view = 'name'; msg = ''; confirmForget = false; return draw(); }
    if (a === 'back') { msg = ''; confirmForget = false; if ((view === 'krcma' || view === 'set') && !(V.run && V.run.done)) { apply(V); return draw(); } view = V.run && V.run.done ? 'res' : view; if (view === 'name') apply(V); return draw(); }
    if (a === 'forget') { confirmForget = true; return draw(); }
    if (a === 'forget0') { confirmForget = false; return draw(); }
    if (a === 'forget2') return act('forget', {}, () => { try { localStorage.removeItem(SEC); localStorage.removeItem(KEY); } catch (x) {} stopClock(); if (API.home) API.home(); });
    if (view !== 'task' || !T || busy) return;
    const t = T, s = S;
    if (a === 'opt') { s.pick = i; return submit(false); }
    if (a === 'nk' && t.k === 'num') return numKey(b.dataset.k);
    if (a === 'svo' && t.k === 'sv' && t.o && Number.isInteger(i) && i >= 0 && i < 4) {
      sfx('tap');
      return act('guess', { i: t.i, g: i }, (v) => {
        if (v.last) return finish(v, false);
        apply(v); S.at = performance.now();
        const x = (T.fb || [])[(T.fb || []).length - 1];
        if (x) { sfx(x[1] ? 'crack' : 'wrong'); if (window.MZ_UI) MZ_UI.haptic(x[1] ? 'confirm' : 'error'); }
      });
    }
    if (a === 'clue' && t.k === 'who') { sfx('pop'); return act('clue', { i: t.i }); }
    if (t.k === 'link') {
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
      if (root !== el) { root = el; root.addEventListener('click', onClick); root.addEventListener('submit', onSubmit); root.addEventListener('keydown', onKey); }
      API = apiObj || {};
      el.className = 'screen phone daily-screen';
      if (view === 'load' || !V) open(); else draw();
    },
    // Poveznica #krcma-KOD (app.js): pozivnica čeka dok igrač nema nadimak, zatim se pokaže na potvrdu
    invite(code) { code = String(code || '').toUpperCase(); if (INV_RE.test(code)) pend = code; },
    leave() { sessionGen++; clearTimeout(peekTimer); peekTimer = null; clearTimeout(holdTimer); holdTimer = null; clearTimeout(noteT); noteT = null; note = ''; busy = false; boardBusy = false; timeoutTried = -1; rolloverRetryAt = 0; hideTip(); invOpen = false; drawInv(); stopClock(); pend = null; inv = null; hold = null; lastKey = ''; if (root) delete root.dataset.v; view = 'load'; V = null; B = null; T = null; last = null; msg = ''; if (root) root.classList.remove('daily-screen'); },
    // Za gumb na početnom ekranu (bez mreže; iz lokalne kopije zadnjeg odgovora servera)
    homeInfo() {
      const s = load(), n = dayNo(), h = s.h[n];
      const streak = s.sday >= n - 1 ? s.streak || 0 : 0;
      return { n, played: !!h, won: h ? h.r.filter((x) => x === 2).length : 0, streak, inProgress: s.prog === n && !h, next: untilShort(msToNext()) };
    },
    _test: { dayNo, msToNext },
  };
})();
