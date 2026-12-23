(function () {
  'use strict';
  const $app = document.getElementById('app');
  const SHAPES = ['A', 'B', 'C', 'D'];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IC_MAP = { '⚔️': 'swords', '⚔': 'swords', '🛡️': 'shield', '👑': 'crown', '📜': 'scroll', '🏆': 'trophy', '📅': 'calendar', '🍺': 'crowd', '🍻': 'crowd', '⚡': 'bolt',
    '🕵️': 'mask', '🎭': 'mask', '⚖️': 'scales', '🪢': 'rope', '🔗': 'rope', '🪜': 'ladder', '✔︎': 'check', '✓': 'check' };
  // oslikana ikona umjesto emojija; emoji bez oslikane ikone se izostavlja (sistemski emojiji ne pristaju stilu)
  const mkImg = (ok) => '<img class="ic mk" src="ui/mark-' + (ok ? 'ok' : 'no') + '.webp" alt="' + (ok ? 'točno' : 'netočno') + '" draggable="false">';
  const icImg = (n) => '<img class="ic" src="ui/ic-' + n + '.webp" alt="" draggable="false">';
  const icx = (h, fb) => { const r = String(h).replace(/([\u{1F300}-\u{1FAFF}\u2600-\u27BF\u2B50])[\uFE0E\uFE0F]?(\s?)/gu, (e, c, sp) => { const n = IC_MAP[c + '\uFE0F'] || IC_MAP[c + '\uFE0E'] || IC_MAP[c]; return n ? icImg(n) + sp : ''; }).trim(); return r || (fb ? icImg(fb) : ''); };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  // iPhone, iPod i iPad (svi iOS preglednici koriste WebKit). iPadOS se predstavlja kao Mac, pa ga prepoznajemo po dodiru.
  const IS_IOS = (() => { try { const n = navigator; return /iPad|iPhone|iPod/.test(n.userAgent || '') || (n.platform === 'MacIntel' && n.maxTouchPoints > 1); } catch (e) { return false; } })();
  if (IS_IOS) { try { document.documentElement.classList.add('ios'); } catch (e) {} }

  // ---------- likovi (originalni, sjenčani) ----------
  const AV = [
    { n: 'Mjauzer', spr: 'macak' },
    { n: 'Šnicl',  spr: 'kuhar' },
    { n: 'Zlata',  spr: 'zlata' },
    { n: 'Iskrić', spr: 'kovac' },
    { n: 'Žar',    spr: 'zar' },
    { n: 'Huhuko', spr: 'sova' },
    { n: 'Sjena',  spr: 'sjena' },
    { n: 'Njuško', spr: 'njusko' },
  ];
  // naslikani likovi: jedna slika po pozi; prvi se nude pri odabiru
  const PICK_ORDER = [0, 1, 2, 3, 4, 5, 6, 7];
  const SPR_POSES = ['idle', 'happy', 'sad', 'shocked', 'attack', 'victory'];
  // Preload u fazama: start (odmah), predvorje (likovi), početak igre (ploče, vrata, moći), finale (stepenice).
  // Sve ide tiho u pozadini; prethodna faza uvijek daje dovoljno vremena da slike budu spremne prije svoje scene.
  const PRELOAD = (() => {
    const W = (n) => 'ui/' + n + '.webp';
    const SETS = {
      start: [innerWidth > innerHeight ? 'bg-tv' : 'bg-tavern', 'logo', 'home-plank', 'home-plank2', 'home-garl', 'menu-round', 'set-panel'].map(W),
      lobby: [].concat(...AV.filter((a) => a.spr).map((a) => SPR_POSES.map((p) => 'chars/' + a.spr + '/' + p + '.webp'))).concat([W('bg-tv')]),
      game: ['qpanel3', 'ans3-red', 'ans3-blue', 'ans3-gold', 'ans3-green', 'door7-red', 'door7-blue', 'door7-gold', 'door7-green', 'timer2', 'bar-top', 'bar-track', 'sign3', 'sign-arc', 'pp-card4', 'hdr', 'hdr-plain', 'hdr-top', 'rosette', 'pp-tab', 'coin3', 'pp-badge', 'medal1', 'medal2', 'medal3', 'key4', 'pad4', 'qnum', 'bet-green', 'bet-blue', 'bet-gold', 'bet-red', 'bet-silver', 'bet-bronze', 'win-pod', 'win-title', 'btn-green4', 'row-parch', 'row-wood', 'lob-card', 'lob-ring', 'lob-title', 'tag-green', 'tag-yellow', 'code-plaque', 'lob-frame', 'btn-avatar', 'btn-settings', 'btn-invite', 'set-sign', 'set-panel', 'set-minus', 'set-plus', 'set-counter', 'bot-gold', 'bot-iron', 'set-rope', 'rope-plain', 'rope-bow', 'set-ribbon', 'set-orn-l', 'set-orn-r', 'btn-parch', 'btn-red4', 'ic-hourglass', 'ic-dice', 'ic-chain', 'ic-bolt2', 'ic-xswords', 'ic-crown2', 'ic-pyramid', 'chip-off', 'chip-on', 'tgl-off', 'tgl-on', 'hang', 'qframe', 'mark-ok', 'mark-no', 'pw-card', 'btn3-wood', 'btn3-purple',
        'pwm-led', 'pwm-sluz', 'pwm-grick', 'pwm-bomba', 'pwm-dupli', 'pwm-pola', 'pwm-stit', 'pwm-copy', 'pwm-oklada', 'pwm-utjeha',
        'pwm-zrcalo', 'pwm-ples', 'pwm-sapat'].map(W),
      finale: ['step'].map(W),
    };
    const done = {};
    const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 900 }) : setTimeout(fn, 120));
    function img(u) {
      // samo u priručnu memoriju preglednika (HTTP/SW); ne držimo dekodirane slike (Android ruši karticu)
      if (window.fetch && location.protocol !== 'file:') return fetch(u).then((r) => r.blob()).then(() => {}, () => {});
      return new Promise((res) => { const i = new Image(); i.onload = i.onerror = () => res(); i.src = u; });
    }
    function stage(k) {
      if (!done[k]) done[k] = new Promise((r) => { const go = () => Promise.all(SETS[k].map(img)).then(r); if (k === 'start') go(); else idle(go); });
      return done[k];
    }
    // ph = 't:lobby' / 'p:question' …; lobby i odabir lika pripremaju likove, a odmah iza toga i igru; igra priprema finale
    function on(ph) {
      const p = String(ph || '').replace(/^[tp]:/, '');
      if (!p || p === 'home') return;
      stage('lobby').then(() => stage('game')).then(() => { if (p !== 'lobby') stage('finale'); });
    }
    stage('start');
    return { stage, on };
  })();
  // slika se ne učita: poza lika pada na idle, ostalo se samo sakrije (nikad ikona slomljene slike)
  document.addEventListener('error', (e) => {
    const t = e.target; if (!t || t.tagName !== 'IMG') return;
    const m = (t.getAttribute('src') || '').match(/^chars\/([^/]+)\/(\w+)\.webp$/);
    if (m && m[2] !== 'idle') { t.src = 'chars/' + m[1] + '/idle.webp'; return; }
    t.classList.add('img-fail');
  }, true);
  // Existing painted poses only. No generated frames or image deformation.
  function characterReaction(d, p, elapsed, revealEnd) {
    if (!d || !p) return { pose: 'idle', effect: 'none', label: '' };
    const result = (yes, label) => ({ pose: yes ? 'happy' : 'sad', effect: yes ? 'success' : 'miss', label });
    if (d.ph === 'final') return p.id === d.win
      ? { pose: 'victory', effect: 'victory', label: 'Pobjednik' }
      : { pose: 'happy', effect: 'none', label: 'Igra je završena' };
    if (d.ph === 'reveal') {
      if (elapsed < revealEnd) return { pose: 'idle', effect: 'none', label: 'Čeka rezultat' };
      return result(p.ch === d.cor, p.ch === d.cor ? 'Točan odgovor' : p.ch < 0 ? 'Bez odgovora' : 'Netočan odgovor');
    }
    if (d.ph === 'duelResult' && d.du && (p.id === d.du.a || p.id === d.du.b))
      return result(p.id === d.du.w, p.id === d.du.w ? 'Dobiven dvoboj' : 'Dvoboj je završen');
    if (d.ph === 'fr') return result(!!p.mv || (p.ch === d.cor && !!p.ug), p.mv ? 'Napredak na piramidi' : 'Rezultat pitanja');
    if (['sortReveal', 'linkReveal'].includes(d.ph)) return result(p.k > 0, p.k > 0 ? 'Osvojeni bodovi' : 'Bez bodova');
    if (['orderReveal', 'hiloReveal', 'blitzReveal', 'uljezReveal', 'numReveal', 'svitakReveal'].includes(d.ph)) return result(p.g > 0, p.g > 0 ? 'Osvojeni bodovi' : 'Bez bodova');
    if (d.ph === 'majReveal' && d.mj && Array.isArray(d.mj.win)) return result(d.mj.win.includes(p.mv), 'Rezultat glasanja');
    if (d.ph === 'question' || d.ph === 'fq') {
      const fx = Array.isArray(p.fx) ? p.fx : [];
      const effects = { led: 'ice', sluz: 'slime', grick: 'bug', bomba: 'bomb' };
      const hit = fx.find(k => effects[k]);
      if (hit) return { pose: 'shocked', effect: effects[hit], label: 'Pod učinkom moći' };
      if (p.sh) return { pose: 'idle', effect: 'shield', label: 'Zaštićen štitom' };
      if (p.ok) return { pose: 'idle', effect: 'ready', label: 'Odgovor je primljen' };
    }
    return { pose: 'idle', effect: 'none', label: '' };
  }
  function characterFrame(d, p) {
    const elapsed = Math.max(0, (d.dur || 0) - (d.ms || 0));
    const end = d.ph === 'reveal' ? whT(d).end : 0;
    const r = characterReaction(d, p, elapsed, end);
    return '<span class="character-frame" data-character-id="' + esc(p.id) + '" data-character-step="' + d.s + '" data-pose="' + r.pose + '" data-effect="' + r.effect + '" style="--reaction-elapsed:-' + Math.max(0, elapsed - end) + 'ms"' + (r.label ? ' title="' + esc(r.label) + '"' : '') + '>' + avSvg(p.a, r.pose) + '</span>';
  }
  let characterReactionTimer = null;
  function syncCharacterReactions(d) {
    clearTimeout(characterReactionTimer); characterReactionTimer = null;
    if (!d || d.ph !== 'reveal') return;
    const elapsed = Math.max(0, d.dur - d.ms), end = whT(d).end;
    if (elapsed >= end) return;
    characterReactionTimer = setTimeout(() => {
      const current = mode === 'host' ? game && game.view() : S;
      if (!current || current.s !== d.s || current.ph !== 'reveal') return;
      $app.querySelectorAll('.character-frame').forEach(frame => {
        if (frame.dataset.characterStep !== String(d.s)) return;
        const player = d.P.find(p => p.id === frame.dataset.characterId);
        if (!player) return;
        const r = characterReaction(d, player, end, end);
        frame.dataset.pose = r.pose; frame.dataset.effect = r.effect;
        frame.title = r.label; frame.style.setProperty('--reaction-elapsed', '0ms');
        frame.innerHTML = avSvg(player.a, r.pose);
      });
    }, Math.max(0, end - elapsed + 40));
  }
  const OLD_MOOD = { sad: 'dizzy', shocked: 'dizzy', victory: 'happy', attack: '' };
  const TOP = { round: 22, square: 26, tall: 14, pear: 20 };
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const f = (c) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
    return '#' + ((1 << 24) + (f(n >> 16) << 16) + (f((n >> 8) & 255) << 8) + f(n & 255)).toString(16).slice(1);
  }
  const avCache = {};
  const PRE_AV = new Set(), PRE_AV_IMG = [];
  function avSvg(i, mood) {
    const A = AV[i] || AV[0];
    if (A.spr) {
      const pose = SPR_POSES.includes(mood) ? mood : mood === 'dizzy' ? 'sad' : 'idle';
      if (!PRE_AV.has(A.spr)) { PRE_AV.add(A.spr); for (const ps of SPR_POSES) { const im = new Image(); im.src = 'chars/' + A.spr + '/' + ps + '.webp'; PRE_AV_IMG.push(im); } }
      return '<img class="av spr spr-' + A.spr + ' m-' + pose + '" src="chars/' + A.spr + '/' + pose + '.webp" alt="" draggable="false" decoding="sync">';
    }
    if (mood in OLD_MOOD) mood = OLD_MOOD[mood];
    const k = i + ':' + (mood || '');
    if (avCache[k]) return avCache[k];
    const a = AV[i] || AV[0];
    const t = TOP[a.s];
    const ink = '#1a1530';
    const hi = shade(a.c, 0.5), lo = shade(a.c, -0.5), gid = 'avb' + i, eid = 'ave' + i;
    const fill = 'url(#' + gid + ')';
    let shape = '';
    if (a.s === 'round') shape = '<ellipse cx="50" cy="62" rx="38" ry="40"/>';
    else if (a.s === 'square') shape = '<rect x="14" y="26" width="72" height="76" rx="24"/>';
    else if (a.s === 'tall') shape = '<rect x="22" y="14" width="56" height="90" rx="28"/>';
    else shape = '<path d="M50 20C72 20 76 44 74 54C88 66 90 102 50 104C10 102 12 66 26 54C24 44 28 20 50 20Z"/>';
    const defs = '<defs>' +
      '<radialGradient id="' + gid + '" cx="34%" cy="26%" r="80%"><stop offset="0" stop-color="' + hi + '"/><stop offset=".5" stop-color="' + a.c + '"/><stop offset="1" stop-color="' + lo + '"/></radialGradient>' +
      '<radialGradient id="' + eid + '" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#d9dcf0"/></radialGradient>' +
      '</defs>';
    const feet = '<ellipse cx="36" cy="103" rx="10" ry="5" fill="' + lo + '"/><ellipse cx="64" cy="103" rx="10" ry="5" fill="' + lo + '"/>';
    const shadow = '<ellipse cx="50" cy="107" rx="30" ry="5" fill="#000" opacity=".28"/>';
    const body = '<g fill="' + fill + '">' + shape + '</g>';
    const belly = '<ellipse cx="50" cy="82" rx="20" ry="13" fill="' + hi + '" opacity=".35"/>';
    const spec = '<ellipse cx="33" cy="' + (t + 15) + '" rx="10" ry="5.5" fill="#fff" opacity=".55" transform="rotate(-28 33 ' + (t + 15) + ')"/>' +
      '<circle cx="45" cy="' + (t + 9) + '" r="2.4" fill="#fff" opacity=".6"/>';
    const eyePos = a.e === 1 ? [[50, 52, 13]] : a.e === 3 ? [[32, 56, 8], [50, 45, 8], [68, 56, 8]] : [[38, 52, 9.5], [62, 52, 9.5]];
    let eyes = '';
    for (const [x, y, r] of eyePos) {
      if (mood === 'dizzy') {
        eyes += '<path d="M' + (x - r * 0.6) + ' ' + (y - r * 0.6) + 'l' + r * 1.2 + ' ' + r * 1.2 + 'M' + (x + r * 0.6) + ' ' + (y - r * 0.6) + 'l-' + r * 1.2 + ' ' + r * 1.2 + '" stroke="' + ink + '" stroke-width="3.6" stroke-linecap="round"/>';
      } else if (mood === 'happy') {
        eyes += '<path d="M' + (x - r * 0.8) + ' ' + (y + 2) + 'Q' + x + ' ' + (y - r * 1.1) + ' ' + (x + r * 0.8) + ' ' + (y + 2) + '" stroke="' + ink + '" stroke-width="3.8" fill="none" stroke-linecap="round"/>';
      } else {
        eyes += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="url(#' + eid + ')"/>' +
          '<circle cx="' + (x + 1.2) + '" cy="' + (y + 1) + '" r="' + (r * 0.58) + '" fill="#3a2a8c"/>' +
          '<circle cx="' + (x + 1.2) + '" cy="' + (y + 1) + '" r="' + (r * 0.32) + '" fill="' + ink + '"/>' +
          '<circle cx="' + (x - r * 0.15) + '" cy="' + (y - r * 0.3) + '" r="' + (r * 0.2) + '" fill="#fff"/>' +
          '<ellipse class="lid" cx="' + x + '" cy="' + y + '" rx="' + (r + 1) + '" ry="' + (r + 1) + '" fill="' + a.c + '"/>';
      }
    }
    const cheeks = a.x === 'brkovi' ? '' : '<circle cx="27" cy="68" r="5" fill="#ff7aa8" opacity=".45"/><circle cx="73" cy="68" r="5" fill="#ff7aa8" opacity=".45"/>';
    let mouth;
    if (mood === 'happy') mouth = '<path d="M35 70Q50 94 65 70Z" fill="' + ink + '"/><path d="M42 80Q50 88 58 80Q50 76 42 80Z" fill="#ff6f91"/>';
    else if (mood === 'dizzy') mouth = '<path d="M39 81Q44 76 50 81Q56 86 61 81" stroke="' + ink + '" stroke-width="3.6" fill="none" stroke-linecap="round"/>';
    else mouth = '<path d="M38 73Q50 85 62 73" stroke="' + ink + '" stroke-width="3.8" fill="none" stroke-linecap="round"/>';
    let acc = '';
    switch (a.x) {
      case 'antena': acc = '<path d="M50 ' + t + 'Q47 14 52 6" stroke="' + ink + '" stroke-width="3" fill="none"/><circle cx="52" cy="6" r="6.5" fill="#ffcf4a" stroke="#b7760d" stroke-width="1.5"/><circle cx="50" cy="4" r="2" fill="#fff"/>'; break;
      case 'brkovi': acc = '<path d="M30 67Q40 58 50 65Q60 58 70 67Q60 73 50 69Q40 73 30 67Z" fill="#3b2412"/>'; break;
      case 'sesir': acc = '<ellipse cx="50" cy="' + (t + 1) + '" rx="32" ry="5" fill="#241a3c"/><rect x="32" y="' + (t - 20) + '" width="36" height="21" rx="5" fill="#2e2350"/><rect x="32" y="' + (t - 8) + '" width="36" height="5" fill="#ff3d81"/><rect x="35" y="' + (t - 18) + '" width="6" height="14" rx="3" fill="#fff" opacity=".2"/>'; break;
      case 'masna': acc = '<path d="M50 ' + (t + 2) + 'L33 ' + (t - 9) + 'Q30 ' + (t + 2) + ' 33 ' + (t + 13) + 'Z M50 ' + (t + 2) + 'L67 ' + (t - 9) + 'Q70 ' + (t + 2) + ' 67 ' + (t + 13) + 'Z" fill="#ff3d81"/><circle cx="50" cy="' + (t + 2) + '" r="5.5" fill="#ff7fae"/>'; break;
      case 'list': acc = '<path d="M50 ' + (t + 2) + 'V' + (t - 7) + '" stroke="#5c3d1e" stroke-width="3.5" stroke-linecap="round"/><path d="M50 ' + (t - 4) + 'C50 ' + (t - 16) + ' 62 ' + (t - 20) + ' 73 ' + (t - 16) + 'C68 ' + (t - 5) + ' 59 ' + (t - 2) + ' 50 ' + (t - 4) + 'Z" fill="#37b24d"/><path d="M53 ' + (t - 6) + 'Q62 ' + (t - 12) + ' 70 ' + (t - 15) + '" stroke="#b2f2bb" stroke-width="1.5" fill="none"/>'; break;
      case 'rogovi': acc = '<path d="M28 ' + (t + 12) + 'Q18 ' + (t - 2) + ' 22 ' + (t - 12) + 'Q30 ' + (t - 2) + ' 41 ' + (t + 4) + 'Z M72 ' + (t + 12) + 'Q82 ' + (t - 2) + ' 78 ' + (t - 12) + 'Q70 ' + (t - 2) + ' 59 ' + (t + 4) + 'Z" fill="#fff1d6" stroke="#d9b98a" stroke-width="1.5"/>'; break;
      case 'naocale': acc = '<g fill="rgba(255,255,255,.15)" stroke="' + ink + '" stroke-width="3"><circle cx="38" cy="52" r="13"/><circle cx="62" cy="52" r="13"/></g><path d="M51 50h-2" stroke="' + ink + '" stroke-width="3"/>'; break;
      case 'kruna': acc = '<path d="M29 ' + (t + 4) + 'L29 ' + (t - 13) + 'L39 ' + (t - 4) + 'L50 ' + (t - 18) + 'L61 ' + (t - 4) + 'L71 ' + (t - 13) + 'L71 ' + (t + 4) + 'Z" fill="#ffcf4a" stroke="#b7760d" stroke-width="2" stroke-linejoin="round"/><circle cx="50" cy="' + (t - 4) + '" r="3" fill="#ff3d81"/>'; break;
    }
    const svg = '<svg class="av" viewBox="0 0 100 112" aria-hidden="true">' + defs + shadow + feet + body + belly + spec + cheeks + eyes + mouth + acc + '</svg>';
    avCache[k] = svg;
    return svg;
  }
  // ---------- ikone moći: slike ui/pwm-<moć>.webp (okrugla pločica bez okvira) ----------
  const ICON = {};
  for (const k in POWERS) ICON[k] = '<img class="ic pw-img pwm" src="ui/pwm-' + k + '.webp" alt="" draggable="false">';
  const bugSvg = '<img src="ui/bug-effect.webp" alt="" aria-hidden="true" draggable="false">';
  const bombSvg = '<img src="ui/bomb-effect.webp" alt="" aria-hidden="true" draggable="false">';

  // ---------- zvuk (sintetiziran, bez datoteka) ----------
  const SFX = (() => {
    let ctx = null;
    let muted = store.get('mz_mute') === '1';
    // iOS: Web Audio inače šuti kad je bočni prekidač na "tiho"; 'playback' ga svrstava među medije. Isključivanje zvuka u igri i dalje vrijedi.
    function playbackSession() { try { const s = typeof navigator !== 'undefined' && navigator.audioSession; if (s && s.type !== 'playback') s.type = 'playback'; } catch (e) {} }
    function ac() {
      if (!ctx) { playbackSession(); const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; try { ctx = new C(); } catch (e) { return null; } }
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(() => {});
      return ctx;
    }
    function tone(f, t0, dur, type, vol, f2) {
      const c = ac(); if (!c || muted) return;
      const o = c.createOscillator(), g = c.createGain(), s = c.currentTime + t0;
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, s);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, s + dur);
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol || 0.2, s + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
      o.connect(g); g.connect(c.destination); o.start(s); o.stop(s + dur + 0.05);
    }
    function noise(t0, dur, vol, freq, type) {
      const c = ac(); if (!c || muted) return;
      const len = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain(), s = c.currentTime + t0;
      src.buffer = buf; flt.type = type || 'highpass'; flt.frequency.value = freq || 1000;
      g.gain.setValueAtTime(vol || 0.2, s); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
      src.connect(flt); flt.connect(g); g.connect(c.destination); src.start(s); src.stop(s + dur);
    }
    const P = {
      pick: () => { tone(120, 0, 0.2, 'sine', 0.3, 60); noise(0, 0.05, 0.1, 2600, 'highpass'); tone(1319, 0.03, 0.5, 'sine', 0.12); tone(1976, 0.08, 0.6, 'sine', 0.09); [392, 523, 659, 784].forEach((f, k) => tone(f, 0.22 + k * 0.09, 0.28, 'triangle', 0.11)); },
      tap: () => { noise(0, 0.035, 0.05, 1400, 'bandpass'); tone(330, 0, 0.05, 'triangle', 0.045, 220); },
      confirm: () => { noise(0, 0.05, 0.08, 900, 'bandpass'); tone(523, 0, 0.09, 'triangle', 0.11); tone(784, 0.05, 0.12, 'triangle', 0.08); },
      score: () => { tone(880, 0, 0.08, 'triangle', 0.08); tone(1175, 0.06, 0.12, 'triangle', 0.07); },
      stingUp: () => [392, 523, 659].forEach((f, i) => tone(f, i * 0.07, 0.22, 'triangle', 0.12)),
      stingRise: () => { tone(262, 0, 0.5, 'triangle', 0.1, 523); [523, 659, 784].forEach((f, i) => tone(f, 0.32 + i * 0.07, 0.25, 'triangle', 0.12)); },
      stingTension: () => { tone(147, 0, 0.45, 'sawtooth', 0.05); tone(156, 0, 0.45, 'sawtooth', 0.04); tone(220, 0.22, 0.4, 'triangle', 0.08, 208); },
      stingDuel: () => { noise(0, 0.12, 0.12, 2200); tone(330, 0.02, 0.16, 'square', 0.06); tone(494, 0.18, 0.28, 'square', 0.06); },
      stingSmall: () => { tone(659, 0, 0.12, 'triangle', 0.08); tone(988, 0.08, 0.16, 'triangle', 0.07); },
      tick: () => tone(1250, 0, 0.05, 'square', 0.05),
      beep: (n) => { const f = [0, 1568, 1319, 1175, 988, 880][n] || 880; tone(f, 0, 0.16, 'square', 0.09); tone(f / 2, 0, 0.16, 'triangle', 0.08); },
      timeup: () => { tone(220, 0, 0.5, 'sawtooth', 0.12, 150); tone(233, 0, 0.5, 'square', 0.06, 160); noise(0, 0.3, 0.1, 600, 'lowpass'); },
      pop: () => { tone(420, 0, 0.14, 'sine', 0.22, 900); tone(880, 0.05, 0.1, 'triangle', 0.08); },
      whoosh: () => { noise(0, 0.6, 0.22, 400, 'bandpass'); tone(180, 0, 0.6, 'sawtooth', 0.04, 1200); tone(523, 0.35, 0.3, 'triangle', 0.12); tone(784, 0.45, 0.4, 'triangle', 0.12); },
      correct: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.075, 0.3, 'triangle', 0.17)),
      wrong: () => { tone(260, 0, 0.18, 'sawtooth', 0.1, 200); tone(196, 0.16, 0.35, 'sawtooth', 0.1, 120); },
      zap: () => { tone(1600, 0, 0.28, 'sawtooth', 0.07, 180); noise(0, 0.22, 0.08, 2500); },
      freeze: () => { noise(0, 0.5, 0.14, 5000); tone(2600, 0, 0.4, 'sine', 0.06, 1300); },
      crack: () => { noise(0, 0.07, 0.3, 1800); tone(3000, 0, 0.05, 'square', 0.03, 1500); },
      splat: () => { noise(0, 0.25, 0.25, 300, 'lowpass'); tone(160, 0, 0.2, 'sine', 0.2, 60); },
      squish: () => { tone(300, 0, 0.1, 'square', 0.08, 90); noise(0, 0.08, 0.12, 900); },
      boom: () => { noise(0, 0.9, 0.55, 140, 'lowpass'); tone(110, 0, 0.7, 'sine', 0.45, 32); },
      step: () => { tone(392, 0, 0.12, 'triangle', 0.14, 523); tone(784, 0.1, 0.18, 'triangle', 0.12); },
      fanfare: () => [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.4], [784, 0.62], [1047, 0.76]].forEach(([f, t]) => { tone(f, t, 0.36, 'triangle', 0.18); tone(f / 2, t, 0.36, 'sine', 0.08); }),
    };
    // Zvučni assetovi: kad postoji datoteka u audio/<ime>.mp3, upiši ime u AUDIO_FILES i igra je koristi umjesto sintetiziranog zvuka.
    // Dok datoteka ne postoji (ili se ne uspije učitati), svira postojeći sintetizirani zvuk.
    const AUDIO_FILES = ["beep", "boom", "confirm", "correct", "crack", "fanfare", "freeze", "pick", "pop", "score", "splat", "squish", "step", "stingDuel", "stingRise", "stingSmall", "stingTension", "stingUp", "tap", "tick", "timeup", "whoosh", "wrong", "zap"];
    const ALIAS = { powerIce: 'freeze', powerSlime: 'splat', powerBug: 'squish', powerBomb: 'boom', powerZap: 'zap', victory: 'fanfare',
      stingLeader: 'stingUp', stingComeback: 'stingRise', stingRival: 'stingTension', stingStreak: 'stingSmall' };
    // datoteke su već ujednačene po glasnoći; ovdje samo fino podešavanje za ugodno slušanje tijekom cijele večeri
    const VOL = { tap: 0.65, tick: 0.45, beep: 0.55, pop: 0.7, whoosh: 0.6, wrong: 0.7, timeup: 0.75, freeze: 0.7 };
    const JITTER = { tap: 0.04, pop: 0.04, crack: 0.05, squish: 0.06, step: 0.03 };
    const fileOf = (n) => (AUDIO_FILES.indexOf(n) >= 0 ? n : ALIAS[n] && AUDIO_FILES.indexOf(ALIAS[n]) >= 0 ? ALIAS[n] : null);
    let preloaded = false;
    const bufs = {}, loading = {};
    function load(n) {
      if (loading[n] || bufs[n] === null || AUDIO_FILES.indexOf(n) < 0) return;
      const c = ac(); if (!c || !window.fetch || location.protocol === 'file:') return;
      loading[n] = 1;
      fetch('audio/' + n + '.mp3').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((ab) => new Promise((ok, no) => c.decodeAudioData(ab, ok, no)))
        .then((b) => { bufs[n] = b; }).catch(() => { delete loading[n]; bufs[n] = null; });
    }
    function playBuf(n) {
      const c = ac(), b = bufs[n]; if (!c || !b || muted) return false;
      const src = c.createBufferSource(), g = c.createGain(); src.buffer = b; g.gain.value = VOL[n] != null ? VOL[n] : 0.8;
      if (JITTER[n]) src.playbackRate.value = 1 + (Math.random() * 2 - 1) * JITTER[n];
      src.connect(g); g.connect(c.destination); src.start(); return true;
    }
    let serial = 0; const lastAt = {};
    return {
      get serial() { return serial; },
      play(n, a) {
        try {
          if (muted) return;
          // isti zvuk dvaput u istom trenutku (npr. opći klik i klik same tipke) zvuči kao dvoklik
          const now = performance.now(); if (now - (lastAt[n] || -1e9) < 60) return; lastAt[n] = now; serial++;
          const f = fileOf(n);
          if (f && bufs[f] && playBuf(f)) return;
          if (f && bufs[f] !== null) load(f);
          const k = P[n] ? n : ALIAS[n];
          if (k && P[k]) P[k](a);
        } catch (e) {}
      },
      preload() { AUDIO_FILES.forEach(load); },
      ctx() { return ac(); },
      unlock() { const c = ac(); if (c && !preloaded) { preloaded = true; AUDIO_FILES.forEach(load); } },
      get muted() { return muted; },
      toggle() { muted = !muted; store.set('mz_mute', muted ? '1' : '0'); },
    };
  })();
  const AUDIO = SFX;
  // svi oblici fontova odmah (i latin-ext za č, ć, š, ž): inače se deblji oblik učita tek na ekranu koji ga prvi koristi
  // (npr. otkrivanje odgovora) i tekst se u prvoj sličici prelomi drukčije pa ekran poskoči
  try { if (document.fonts && document.fonts.load) ['600', '800', '900'].forEach((w) => document.fonts.load(w + ' 16px Nunito', 'Aa čćšžđ ČĆŠŽĐ').catch(() => {})), document.fonts.load('800 16px Cinzel', 'Aa čćšžđ ČĆŠŽĐ').catch(() => {}); } catch (e) {}
  // ---------- optional Android capabilities: haptics, lifecycle and explicit sharing ----------
  // Invitations and anonymous reports are shared only on request; no arbitrary native/file calls.
  const ANDROID = (() => {
    const kinds = new Set(['tap', 'confirm', 'error', 'impact', 'bomb', 'step', 'victory']);
    let port = null;
    window.addEventListener('message', (event) => {
      if (port || event.data !== 'trivia-native-connect' || (event.source !== null && event.source !== window) ||
          (event.origin !== '' && event.origin !== 'null' && event.origin !== location.origin) || !event.ports || event.ports.length !== 1) return;
      const candidate = event.ports[0];
      if (!candidate || typeof candidate.postMessage !== 'function') return;
      port = candidate;
      if (typeof TAVERN_DIAGNOSTICS !== 'undefined') TAVERN_DIAGNOSTICS.setNative();
      port.onmessage = (message) => {
        if (message.data === 'resume') { diagnostic('app_resume'); if (typeof resumeConnection === 'function') resumeConnection(); else checkConnection(); }
        else if (message.data === 'pause') {
          diagnostic('app_pause');
          if (typeof nativeRecoveryPause === 'function') nativeRecoveryPause();
        } else if (message.data === 'share-opened') toolNotice('Pozivnica je spremna za dijeljenje.');
        else if (message.data === 'share-failed') toolNotice('Dijeljenje nije uspjelo. Pokušaj ponovno.');
        else if (message.data === 'diagnostics-opened') toolNotice('Izvještaj je spreman za dijeljenje.');
        else if (message.data === 'diagnostics-failed') toolNotice('Izvoz nije uspio. Pokušaj ponovno.');
      };
      if (port.start) port.start();
      HAPTIC.sync();
      if (typeof nativeRecoveryReady === 'function') nativeRecoveryReady();
    });
    return {
      get available() { return !!port; },
      setHapticLevel(level) {
        if (!port || !['off', 'mild', 'normal'].includes(level)) return false;
        try { port.postMessage('haptic-level:' + level); return true; } catch (e) { return false; }
      },
      command(type, payload) {
        if (!port || !['share-invite', 'export-diagnostics'].includes(type) || typeof payload !== 'string') return false;
        if (type === 'share-invite' && (payload.length > 256 || !/^https:\/\/(?:mateok51\.github\.io\/mozgalica|trivia-tavern\.chaos-ballad\.workers\.dev)\/(?:index\.html)?#[A-Z]{4}(?:-[A-Za-z0-9_-]{22})?$/.test(payload))) return false;
        if (type === 'export-diagnostics' && payload.length > 32768) return false;
        const command = type === 'share-invite' ? { type, url: payload } : { type, report: payload };
        try { port.postMessage(JSON.stringify(command)); return true; } catch (e) { return false; }
      },
      haptic(kind) {
        if (!port || !kinds.has(kind)) return false;
        try { port.postMessage(kind); return true; } catch (e) { return false; }
      },
    };
  })();
  // ---------- vibracija: browser fallback remains available without Android ----------
  const HAPTIC = (() => {
    const saved = typeof store !== 'undefined' ? store.get('mz_haptic_level') : null;
    let level = ['off', 'mild', 'normal'].includes(saved) ? saved : 'mild', serial = 0;
    function sync() { ANDROID.setHapticLevel(level); }
    function v(kind, normal, mild) {
      serial++;
      if (level === 'off') return;
      if (ANDROID.haptic(kind)) return;
      try { if (navigator.vibrate) navigator.vibrate(level === 'mild' ? mild : normal); } catch (e) {}
    }
    return {
      get serial() { return serial; },
      get level() { return level; },
      sync,
      setLevel(value) {
        if (!['off', 'mild', 'normal'].includes(value)) return false;
        level = value;
        if (typeof store !== 'undefined') store.set('mz_haptic_level', value);
        sync();
        if (value === 'off') { try { if (navigator.vibrate) navigator.vibrate(0); } catch (e) {} }
        return true;
      },
      tap: () => v('tap', 12, 8), confirm: () => v('confirm', 20, 12),
      error: () => v('error', [25, 60, 25], [15, 60, 15]), impact: () => v('impact', 50, 25),
      bomb: () => v('bomb', [80, 40, 120], [35, 50, 55]), step: () => v('step', 15, 8),
      victory: () => v('victory', [30, 70, 30, 70, 110], [15, 70, 15, 70, 45]),
    };
  })();
  // ---------- glazba u pozadini (sintetizirana petlja, A-mol: Am F C G) ----------
  const MUSIC = (() => {
    let on = store.get('mz_music') !== '0', gain = null, timer = null, next = 0, step = 0, playing = false;
    const BPM = 108, S16 = 60 / BPM / 4;
    const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const CH = [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]], BASS = [45, 41, 48, 43];
    const ARP = [0, 1, 2, 1, 0, 2, 1, 2];
    function out(c) {
      if (!gain) {
        gain = c.createGain(); gain.gain.value = 0;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
        gain.connect(lp); lp.connect(c.destination);
      }
      return gain;
    }
    function note(c, f, t, dur, type, vol, f2) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(out(c)); o.start(t); o.stop(t + dur + 0.05);
    }
    let nbuf = null;
    function hat(c, t, vol, dur) {
      if (!nbuf) { const len = Math.floor(c.sampleRate * 0.3); nbuf = c.createBuffer(1, len, c.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }
      const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = nbuf; f.type = dur > 0.08 ? 'bandpass' : 'highpass'; f.frequency.value = dur > 0.08 ? 1800 : 7000;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(out(c)); src.start(t); src.stop(t + dur);
    }
    function schedule() {
      const c = SFX.ctx(); if (!c || c.state !== 'running') return;
      const now = c.currentTime;
      // Browser timers may pause while the audio clock keeps running. Skip the
      // missed beats instead of creating every past sound in one resume burst.
      if (next < now) {
        const missed = Math.ceil((now - next) / S16);
        next += missed * S16; step += missed;
      }
      while (next < now + 0.25) {
        const bar = Math.floor(step / 16) % 4, st = step % 16, t = next, ch = CH[bar];
        if (st === 0) ch.forEach((m) => note(c, mf(m), t, S16 * 15, 'triangle', 0.035));
        if (st === 0 || st === 6 || st === 8 || st === 14) note(c, mf(BASS[bar]), t, S16 * 1.8, 'sine', 0.16);
        if (st % 2 === 0) note(c, mf(ch[ARP[(st / 2) % 8]] + 12), t, S16 * 1.6, 'square', 0.018);
        if (st === 0 || st === 8) note(c, 120, t, 0.18, 'sine', 0.22, 42);
        if (st === 4 || st === 12) hat(c, t, 0.06, 0.12);
        if (st % 4 === 2) hat(c, t, 0.035, 0.04);
        next += S16; step++;
      }
    }
    let mbuf = null, mload = false, mFail = false, msrc = null, mgain = null, mStopTimer = 0, mFading = null;
    function loadMusic(c) {
      if (mload || mFail || mbuf || !window.fetch || location.protocol === 'file:') return; mload = true;
      fetch('audio/music.mp3').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((ab) => new Promise((ok, no) => c.decodeAudioData(ab, ok, no)))
        .then((b) => { mbuf = b; if (playing) { stopSynth(); startBuf(c); } }).catch(() => { mload = false; mFail = true; });
    }
    function stopSynth() { clearInterval(timer); timer = null; if (gain) { const c = SFX.ctx(); if (c) gain.gain.setTargetAtTime(0, c.currentTime, 0.3); } }
    function stopFading() {
      if (mStopTimer) { clearTimeout(mStopTimer); mStopTimer = 0; }
      if (mFading) { try { mFading.stop(); } catch (e) {} mFading = null; }
    }
    function startBuf(c) {
      stopFading();
      if (!mgain) { mgain = c.createGain(); mgain.gain.value = 0; mgain.connect(c.destination); }
      if (msrc) { try { msrc.stop(); } catch (e) {} }
      msrc = c.createBufferSource(); msrc.buffer = mbuf; msrc.loop = true; msrc.connect(mgain); msrc.start();
      mgain.gain.cancelScheduledValues(c.currentTime); mgain.gain.setTargetAtTime(0.34, c.currentTime, 0.6);
    }
    function want(play) {
      const c = play ? SFX.ctx() : null;
      if (c) loadMusic(c);
      if (play && c && c.state === 'running' && !playing && mbuf) { playing = true; startBuf(c); return; }
      if (!play && playing && msrc) {
        playing = false; const cc = SFX.ctx(); const src = msrc; msrc = null;
        stopFading(); mFading = src;
        if (cc && mgain) { mgain.gain.cancelScheduledValues(cc.currentTime); mgain.gain.setTargetAtTime(0, cc.currentTime, 0.2); }
        mStopTimer = setTimeout(() => { mStopTimer = 0; if (mFading === src) mFading = null; try { src.stop(); } catch (e) {} }, 900);
        return;
      }
      if (play && c && c.state === 'running' && !playing) {
        playing = true; out(c); next = c.currentTime + 0.05; step = 0;
        gain.gain.cancelScheduledValues(c.currentTime); gain.gain.setTargetAtTime(0.5, c.currentTime, 0.4);
        timer = setInterval(schedule, 90); schedule();
      } else if (!play && playing) {
        playing = false; clearInterval(timer); timer = null;
        const cc = SFX.ctx(); if (cc && gain) gain.gain.setTargetAtTime(0, cc.currentTime, 0.15);
      }
    }
    return { want, get on() { return on; }, toggle() { on = !on; store.set('mz_music', on ? '1' : '0'); } };
  })();
  document.addEventListener('pointerdown', (e) => {
    keyNav = false;
    SFX.unlock();
  }, true);
  // slika uz pitanje koja se ne učita: umjesto prazne crne kutije kratka poruka
  document.addEventListener('error', (e) => {
    const box = e.target && e.target.tagName === 'IMG' && e.target.closest && e.target.closest('.q-img');
    if (box) box.classList.add('fail');
  }, true);
  // zadnji unos: tipkovnica ili dodir (programski fokus pomiče se samo za tipkovnicu, da dodir ne ostavlja prsten fokusa)
  let keyNav = false;
  document.addEventListener('keydown', (e) => { if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ' || String(e.key || '').startsWith('Arrow')) keyNav = true; }, true);

  // Defer generic button feedback until its handler has had a chance to emit a richer effect.
  document.addEventListener('click', (event) => {
    const button = event.target && event.target.closest && event.target.closest('button');
    if (!event.isTrusted || !button || button.disabled || button.getAttribute('aria-disabled') === 'true') return;
    const serial = HAPTIC.serial, ss = SFX.serial;
    // opći zvuk klika samo ako tipka nije pustila svoj (inače se čuju dva klika)
    setTimeout(() => { if (HAPTIC.serial === serial) HAPTIC.tap(); if (SFX.serial === ss && !button.closest('#fx')) SFX.play('tap'); }, 0);
  }, true);

  // ---------- konfete ----------
  const reduceMotionMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const isReducedMotion = () => !!(reduceMotionMQ && reduceMotionMQ.matches);
  function confetti(n) {
    if (isReducedMotion()) return;
    const c = document.createElement('canvas');
    c.id = 'fxlayer';
    document.body.appendChild(c);
    const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
    c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px';
    const g = c.getContext('2d'); g.scale(dpr, dpr);
    const cols = ['#f2c35b', '#e2ac54', '#c9783a', '#fbefd6', '#8fae5a', '#b5543c'];
    const P = Array.from({ length: n || 160 }, () => ({
      x: W / 2 + (Math.random() - 0.5) * W * 0.4, y: H * 0.4,
      vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 15 - 5,
      r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.35,
      w: 7 + Math.random() * 8, h: 4 + Math.random() * 6, c: cols[Math.floor(Math.random() * cols.length)],
    }));
    const t0 = performance.now();
    (function frame(t) {
      const e = t - t0;
      g.clearRect(0, 0, W, H);
      g.globalAlpha = Math.max(0, 1 - Math.max(0, e - 1500) / 1300);
      for (const p of P) {
        p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c;
        g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 1);
        g.restore();
      }
      if (e < 3800) requestAnimationFrame(frame); else c.remove();
    })(t0);
  }

  // ---------- ambijent krčme: vrlo suptilne iskre iz kamina, prašina u svjetlu i lagani dim; canvas #ambient je iza sučelja (#app ima z-index 1) ----------
  (function ambient() {
    const c = document.getElementById('ambient');
    if (!c || !c.getContext) return;
    const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (mq && mq.matches) { c.remove(); return; }
    const weak = (navigator.hardwareConcurrency || 4) <= 2 || (navigator.deviceMemory || 4) <= 2;
    const g = c.getContext('2d');
    let W = 0, H = 0, dust = [], embers = [], haze = [], last = 0, acc = 0, slow = 0, frames = 0, lvl = weak ? 1 : 2, raf = 0, t0 = 0;
    const rnd = (a, b) => a + Math.random() * (b - a);
    const land = () => false;   // od v203 pozadina u landscapeu je zid od dasaka (bg-tv.webp), bez kamina
    const hearth = () => ({ x: W * 0.09, y: H * 0.6 });   // otvor kamina na slici pozadine
    function mkDust(init) { return { x: rnd(0, W), y: init ? rnd(0, H) : H + 6, r: rnd(0.9, 2.1), vy: rnd(4, 11), ph: rnd(0, 6.28), sw: rnd(5, 16), a: rnd(0.22, 0.55), tw: rnd(0.4, 1.2) }; }
    function mkEmber() { const h = hearth(); return { x: h.x + rnd(-W * 0.03, W * 0.03), y: h.y + rnd(-H * 0.02, H * 0.04), r: rnd(1.3, 2.6), vy: rnd(16, 34), ph: rnd(0, 6.28), sw: rnd(6, 16), life: 0, max: rnd(3, 5.5) }; }
    function seed() {
      const k = (W > H ? 60 : 36) * (lvl === 1 ? 0.45 : 1);
      dust = Array.from({ length: Math.round(k) }, () => mkDust(true));
      embers = [];
      haze = lvl >= 2 ? Array.from({ length: 4 }, (_, i) => ({ x: rnd(0, W), by: H * rnd(0.2, 0.85), amp: H * rnd(0.12, 0.22), ph: rnd(0, 6.28), sp: rnd(0.05, 0.11), r: Math.max(W, H) * rnd(0.26, 0.42), br: rnd(0.04, 0.09), vx: rnd(7, 15) * (i % 2 ? -1 : 1), a: rnd(0.03, 0.05) })) : [];
    }
    function size() {
      const cw = innerWidth || 360, ch = innerHeight || 640, s = Math.min(1, 900 / Math.max(cw, ch));
      W = Math.max(2, Math.round(cw * s)); H = Math.max(2, Math.round(ch * s));
      c.width = W; c.height = H; seed();
    }
    function draw(dt, t) {
      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      // dim: tri vrlo blijeda, spora oblaka pri dnu
      for (const z of haze) {
        z.x += z.vx * dt; if (z.x < -z.r * 0.6) z.x = W + z.r * 0.6; else if (z.x > W + z.r * 0.6) z.x = -z.r * 0.6;
        z.y = z.by + Math.sin(t * z.sp * 6.2832 + z.ph) * z.amp;   // dim lebdi i gore-dolje, ne samo ulijevo/udesno
        const zr = z.r * (1 + 0.08 * Math.sin(t * z.br * 6.2832 + z.ph)), gr = g.createRadialGradient(z.x, z.y, 0, z.x, z.y, zr);
        gr.addColorStop(0, 'rgba(255,196,130,' + z.a + ')'); gr.addColorStop(1, 'rgba(255,196,130,0)');
        g.fillStyle = gr; g.fillRect(z.x - zr, z.y - zr, zr * 2, zr * 2);
      }
      // titranje svjetla kamina (nepravilno, vrlo blago)
      if (land()) { const h = hearth(), fl = 0.5 + 0.5 * Math.sin(t * 1.9) * Math.sin(t * 0.7 + 1) + 0.15 * Math.sin(t * 7.3), a = 0.06 + 0.07 * Math.max(0, Math.min(1, fl)), R = H * 0.55;
        const gr = g.createRadialGradient(h.x, h.y, 0, h.x, h.y, R); gr.addColorStop(0, 'rgba(255,150,60,' + a + ')'); gr.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = gr; g.fillRect(h.x - R, h.y - R, R * 2, R * 2); }
      // prašina
      for (let i = 0; i < dust.length; i++) {
        const p = dust[i]; p.y -= p.vy * dt; p.ph += dt * p.tw;
        if (p.y < -6) { dust[i] = mkDust(false); continue; }
        const x = p.x + Math.sin(p.ph) * p.sw, a = p.a * (0.55 + 0.45 * Math.sin(p.ph * 1.7));
        g.fillStyle = 'rgba(255,222,170,' + a.toFixed(3) + ')'; g.beginPath(); g.arc(x, p.y, p.r, 0, 6.2832); g.fill();
      }
      // iskre iz kamina
      if (lvl >= 2 && land() && embers.length < 14 && Math.random() < dt * 2.2) embers.push(mkEmber());
      for (let i = embers.length - 1; i >= 0; i--) {
        const e = embers[i]; e.life += dt; e.y -= e.vy * dt; e.ph += dt * 2.2;
        if (e.life > e.max || e.y < -6) { embers.splice(i, 1); continue; }
        const k = e.life / e.max, a = 0.9 * Math.sin(Math.min(1, k * 1.15) * 3.1416), x = e.x + Math.sin(e.ph) * e.sw * (0.4 + k);
        const rr = e.r * (1 - 0.4 * k); g.fillStyle = 'rgba(255,120,40,' + (Math.max(0, a) * 0.22).toFixed(3) + ')'; g.beginPath(); g.arc(x, e.y, rr * 3.2, 0, 6.2832); g.fill();   // mekani sjaj oko iskre
        g.fillStyle = 'rgba(255,' + Math.round(190 - 70 * k) + ',80,' + Math.max(0, a).toFixed(3) + ')'; g.beginPath(); g.arc(x, e.y, rr, 0, 6.2832); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    function loop(ts) {
      raf = requestAnimationFrame(loop);
      if (!t0) t0 = ts;
      const dtm = ts - last; if (dtm < 33) return;   // najviše ~30 sličica u sekundi
      last = ts; const dt = Math.min(0.1, dtm / 1000);
      const t = performance.now();
      draw(dt, (ts - t0) / 1000);
      // ako uređaj kasni, smanji sloj (i na kraju ugasi) — igra ima prednost
      if (++frames > 20) { const cost = performance.now() - t; slow = cost > 9 ? slow + 1 : Math.max(0, slow - 1); if (slow > 25) { slow = 0; frames = 0; if (lvl > 1) { lvl = 1; seed(); } else { stop(); c.remove(); } } }
    }
    function start() { if (!raf && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); } }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    window.addEventListener('resize', () => { size(); });
    if (mq && mq.addEventListener) mq.addEventListener('change', (e) => { if (e.matches) { stop(); c.remove(); } });
    size(); start();
  })();
  // ---------- sve stane na ekran: stranica se nikad ne skrola; ako pravi sadržaj ipak pređe visinu, skrola se samo #app (nikad ne ostaje nedostupan) ----------
  (function fitGuard() {
    const app = document.getElementById('app');
    if (!app) return;
    const SKIP = '.walker, .rv-who, .spot, .cast, [aria-hidden="true"], .pp-tag, .pp-bar';
    let tm = 0;
    function measure() {
      tm = 0;
      // povećan ekran (tablet, računalo; zoom > 1): clientHeight je u nepovećanim pikselima, a položaji elemenata u pikselima zaslona
      const z = app.offsetHeight ? Math.max(1, app.getBoundingClientRect().height / app.offsetHeight) : 1;
      const lim = (app.clientHeight || innerHeight) * z; let mb = 0;
      for (const e of app.querySelectorAll('*')) {
        if (e.closest(SKIP)) continue;
        const r = e.getBoundingClientRect();
        if (r.height < 1 || r.width < 1) continue;
        const cs = getComputedStyle(e);
        if (cs.visibility === 'hidden' || cs.position === 'fixed' || +cs.opacity < 0.05 || cs.display === 'none') continue;
        if (r.bottom > mb) mb = r.bottom;
      }
      const over = Math.max(0, Math.round(mb + app.scrollTop * z - app.getBoundingClientRect().top - lim));
      app.dataset.fitover = String(over);
      app.classList.toggle('fit-scroll', over > 2);
    }
    function schedule() { if (!tm) tm = setTimeout(measure, 350); }
    if (window.MutationObserver) new MutationObserver(schedule).observe(app, { childList: true, subtree: true });
    addEventListener('resize', schedule); addEventListener('orientationchange', schedule);
    schedule();
  })();
  // ---------- pozadina: unutrašnjost krčme (drveni zid, prozor u noć, kamin, svijeće, šank na TV-u) ----------
  (function backdrop() {
    const c = document.getElementById('bg');
    if (!c || !c.getContext || getComputedStyle(c).display === 'none') { if (c) { c.width = c.height = 0; } return; }
    const g = c.getContext('2d');
    let W = 0, H = 0, dpr = 1, wall = null, L = null;
    const rnd = (a, b) => a + Math.random() * (b - a);
    function layout() {
      const port = H > W;
      return port
        ? { win: { x: W * 0.07, y: H * 0.1, w: W * 0.3, h: H * 0.2 }, fire: { x: W * 0.6, y: H * 0.62, w: W * 0.36, h: H * 0.26 }, bar: 0, candles: [[W * 0.5, H * 0.235], [W * 0.88, H * 0.235]] }
        : { win: { x: W * 0.05, y: H * 0.12, w: W * 0.13, h: H * 0.32 }, fire: { x: W * 0.8, y: H * 0.34, w: W * 0.16, h: H * 0.42 }, bar: H * 0.8, candles: [[W * 0.3, H * 0.8], [W * 0.62, H * 0.8], [W * 0.72, H * 0.8]] };
    }
    function paintWall() {
      wall = document.createElement('canvas'); wall.width = W * dpr; wall.height = H * dpr;
      const w = wall.getContext('2d'); w.setTransform(dpr, 0, 0, dpr, 0, 0);
      // daske
      const pw = Math.max(46, W / (H > W ? 6 : 14));
      for (let x = 0, k = 0; x < W; x += pw, k++) {
        const base = 34 + (k * 37 % 11), lg = w.createLinearGradient(x, 0, x + pw, 0);
        lg.addColorStop(0, 'rgb(' + (base + 18) + ',' + (base) + ',' + (base - 14) + ')'); lg.addColorStop(0.5, 'rgb(' + (base + 26) + ',' + (base + 6) + ',' + (base - 10) + ')'); lg.addColorStop(1, 'rgb(' + (base + 10) + ',' + (base - 6) + ',' + (base - 18) + ')');
        w.fillStyle = lg; w.fillRect(x, 0, pw, H);
        w.strokeStyle = 'rgba(0,0,0,0.12)'; w.lineWidth = 1;
        for (let l = 0; l < 7; l++) { const lx = x + rnd(4, pw - 4); w.beginPath(); w.moveTo(lx, 0); for (let y = 0; y <= H; y += 40) w.lineTo(lx + Math.sin(y / 90 + l) * 3, y); w.stroke(); }
        w.fillStyle = 'rgba(10,5,2,0.75)'; w.fillRect(x, 0, 2, H);
        if (k % 2) { w.fillStyle = 'rgba(10,5,2,0.5)'; w.fillRect(x, H * (0.3 + (k % 3) * 0.17), pw, 2); }
      }
      // greda pod stropom
      const bh = Math.max(18, H * 0.035), bg = w.createLinearGradient(0, 0, 0, bh);
      bg.addColorStop(0, '#3a2414'); bg.addColorStop(0.7, '#5a3a22'); bg.addColorStop(1, '#22140a');
      w.fillStyle = bg; w.fillRect(0, 0, W, bh);
      // prozor u noć
      const o = L.win, r = o.w / 2;
      w.save(); w.beginPath(); w.moveTo(o.x, o.y + o.h); w.lineTo(o.x, o.y + r); w.arc(o.x + r, o.y + r, r, Math.PI, 0); w.lineTo(o.x + o.w, o.y + o.h); w.closePath();
      w.fillStyle = '#5a3a22'; w.fill(); w.clip();
      const sk = w.createLinearGradient(0, o.y, 0, o.y + o.h); sk.addColorStop(0, '#1c2558'); sk.addColorStop(1, '#3b2a6a');
      w.fillStyle = sk; w.fillRect(o.x + 6, o.y + 6, o.w - 12, o.h - 12);
      for (let n = 0; n < 26; n++) { w.fillStyle = 'rgba(255,246,220,' + rnd(0.4, 1).toFixed(2) + ')'; w.beginPath(); w.arc(rnd(o.x, o.x + o.w), rnd(o.y, o.y + o.h * 0.8), rnd(0.5, 1.5), 0, 6.283); w.fill(); }
      const mx = o.x + o.w * 0.68, my = o.y + o.h * 0.32, mr = o.w * 0.13;
      w.fillStyle = '#ffe2a0'; w.shadowColor = 'rgba(255,220,140,.8)'; w.shadowBlur = 18; w.beginPath(); w.arc(mx, my, mr, 0, 6.283); w.fill(); w.shadowBlur = 0;
      w.fillStyle = sk; w.beginPath(); w.arc(mx - mr * 0.45, my - mr * 0.2, mr * 0.9, 0, 6.283); w.fill();
      w.restore();
      w.strokeStyle = '#4a2c17'; w.lineWidth = 8; w.beginPath(); w.moveTo(o.x, o.y + o.h); w.lineTo(o.x, o.y + r); w.arc(o.x + r, o.y + r, r, Math.PI, 0); w.lineTo(o.x + o.w, o.y + o.h); w.closePath(); w.stroke();
      w.lineWidth = 5; w.beginPath(); w.moveTo(o.x + r, o.y); w.lineTo(o.x + r, o.y + o.h); w.moveTo(o.x, o.y + o.h * 0.55); w.lineTo(o.x + o.w, o.y + o.h * 0.55); w.stroke();
      w.fillStyle = '#5a3a22'; w.fillRect(o.x - 8, o.y + o.h, o.w + 16, 10);
      // police za svijeće
      if (!L.bar) for (const [cx, cy] of L.candles) { w.fillStyle = '#5a3a22'; w.fillRect(cx - 26, cy, 52, 7); w.fillStyle = '#2a170b'; w.beginPath(); w.moveTo(cx - 14, cy + 7); w.lineTo(cx, cy + 22); w.lineTo(cx + 14, cy + 7); w.fill(); }
      // kamin od kamena
      const f = L.fire;
      for (let y = f.y, row = 0; y < f.y + f.h; y += f.h / 7, row++) for (let x = f.x - (row % 2) * f.w / 10; x < f.x + f.w; x += f.w / 5) {
        const sw = f.w / 5 - 3, sh = f.h / 7 - 3, v = 70 + Math.floor(rnd(-12, 12));
        w.fillStyle = 'rgb(' + v + ',' + (v - 8) + ',' + (v - 16) + ')'; w.beginPath(); w.roundRect(Math.max(f.x, x), y, Math.min(sw, f.x + f.w - x), sh, 4); w.fill();
      }
      const ox = f.x + f.w * 0.2, ow = f.w * 0.6, oy = f.y + f.h * 0.3, oh = f.h * 0.7;
      w.fillStyle = '#0d0603'; w.beginPath(); w.moveTo(ox, oy + oh); w.lineTo(ox, oy + ow / 2); w.arc(ox + ow / 2, oy + ow / 2, ow / 2, Math.PI, 0); w.lineTo(ox + ow, oy + oh); w.fill();
      w.fillStyle = '#4a2c17'; w.fillRect(f.x - 6, f.y - 8, f.w + 12, 12);
      L.open = { x: ox, y: oy, w: ow, h: oh };
      // šank (samo položeni zaslon, na njemu stoje likovi na TV-u)
      if (L.bar) {
        const top = L.bar, tg = w.createLinearGradient(0, top - 10, 0, top + 14);
        tg.addColorStop(0, '#9a6a3a'); tg.addColorStop(0.4, '#6e4424'); tg.addColorStop(1, '#3a2210');
        w.fillStyle = tg; w.fillRect(0, top - 8, W, 22);
        w.fillStyle = 'rgba(255,220,170,.35)'; w.fillRect(0, top - 8, W, 2);
        const fg = w.createLinearGradient(0, top + 14, 0, H); fg.addColorStop(0, '#4a2c17'); fg.addColorStop(1, '#22130a');
        w.fillStyle = fg; w.fillRect(0, top + 14, W, H - top);
        for (let x = 0; x < W; x += W / 9) { w.strokeStyle = 'rgba(0,0,0,.35)'; w.lineWidth = 3; w.strokeRect(x + 14, top + 30, W / 9 - 28, H - top - 44); }
      }
      // sjena po rubovima
      const vg = w.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.8);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)');
      w.fillStyle = vg; w.fillRect(0, 0, W, H);
    }
    function size() {
      dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
      c.width = W * dpr; c.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      L = layout(); paintWall();
    }
    size();
    let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(size, 150); });
    function flame(x, y, s, t, ph) {
      const fl = 0.85 + 0.15 * Math.sin(t * 9 + ph) + 0.08 * Math.sin(t * 23 + ph * 2);
      const gl = g.createRadialGradient(x, y - s, 0, x, y - s, s * 9 * fl);
      gl.addColorStop(0, 'rgba(255,190,90,0.35)'); gl.addColorStop(1, 'rgba(255,150,60,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(x, y - s, s * 9 * fl, 0, 6.283); g.fill();
      g.fillStyle = '#efe0c0'; g.fillRect(x - s * 0.55, y, s * 1.1, s * 2.6);
      g.fillStyle = '#ffd27a'; g.beginPath(); g.ellipse(x + Math.sin(t * 7 + ph) * s * 0.15, y - s * 0.9, s * 0.45, s * 1.1 * fl, 0, 0, 6.283); g.fill();
      g.fillStyle = '#fff4cf'; g.beginPath(); g.ellipse(x, y - s * 0.6, s * 0.18, s * 0.45, 0, 0, 6.283); g.fill();
    }
    function draw(t) {
      t /= 1000;
      g.clearRect(0, 0, W, H);
      g.drawImage(wall, 0, 0, W, H);
      // vatra
      const o = L.open, base = o.y + o.h, cx = o.x + o.w / 2, glow = 0.8 + 0.2 * Math.sin(t * 3.1) + 0.1 * Math.sin(t * 7.7);
      const sp = g.createRadialGradient(cx, base - o.h * 0.3, 0, cx, base - o.h * 0.3, Math.max(W, H) * 0.45);
      sp.addColorStop(0, 'rgba(255,140,50,' + (0.28 * glow).toFixed(3) + ')'); sp.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = sp; g.fillRect(0, 0, W, H);
      g.save(); g.beginPath(); g.rect(o.x, o.y, o.w, o.h); g.clip();
      const ig = g.createRadialGradient(cx, base, 0, cx, base, o.w * 0.7);
      ig.addColorStop(0, 'rgba(255,120,30,' + (0.55 * glow).toFixed(3) + ')'); ig.addColorStop(1, 'rgba(120,30,0,0)');
      g.fillStyle = ig; g.fillRect(o.x, o.y, o.w, o.h);
      g.globalCompositeOperation = 'lighter';
      try { g.filter = 'blur(' + Math.max(1, o.w / 90).toFixed(1) + 'px)'; } catch (e) {}
      const layers = [['rgba(200,40,10,0.55)', 1, 0.95], ['rgba(255,120,20,0.6)', 0.75, 0.8], ['rgba(255,200,80,0.7)', 0.5, 0.6], ['rgba(255,245,200,0.6)', 0.28, 0.35]];
      for (const [col, ws, hs] of layers) {
        g.fillStyle = col;
        for (let k = 0; k < 5; k++) {
          const fx = cx + (k - 2) * o.w * 0.14, fw = o.w * 0.2 * ws + o.w * 0.04, ph = k * 1.9;
          const fh = o.h * hs * (0.5 + 0.18 * Math.sin(t * (3.2 + k * 0.4) + ph) + 0.1 * Math.sin(t * 8.3 + ph)) * (k === 2 ? 1.15 : 1);
          const sway = Math.sin(t * 2.6 + ph) * fw * 0.35;
          g.beginPath(); g.moveTo(fx - fw, base);
          g.bezierCurveTo(fx - fw, base - fh * 0.45, fx - fw * 0.25 + sway, base - fh * 0.7, fx + sway * 1.4, base - fh);
          g.bezierCurveTo(fx + fw * 0.25 + sway, base - fh * 0.7, fx + fw, base - fh * 0.45, fx + fw, base);
          g.fill();
        }
      }
      try { g.filter = 'none'; } catch (e) {}
      g.globalCompositeOperation = 'source-over';
      // cjepanice i žar
      g.fillStyle = '#3a1e0c'; g.beginPath(); g.roundRect(o.x + o.w * 0.12, base - o.h * 0.07, o.w * 0.76, o.h * 0.06, 6); g.fill();
      g.fillStyle = '#4a2810'; g.beginPath(); g.roundRect(o.x + o.w * 0.2, base - o.h * 0.12, o.w * 0.6, o.h * 0.055, 6); g.fill();
      g.fillStyle = 'rgba(255,120,30,' + (0.5 + 0.3 * glow).toFixed(2) + ')'; g.fillRect(o.x + o.w * 0.15, base - o.h * 0.02, o.w * 0.7, o.h * 0.02);
      g.restore();
      for (let k = 0; k < L.candles.length; k++) flame(L.candles[k][0], L.candles[k][1] - 10, Math.max(4, Math.min(W, H) * 0.012), t, k * 1.7);
    }
    let last = 0, rafId = 0;
    function loop(t) {
      rafId = 0;
      if (document.visibilityState !== 'visible') return;
      if (t - last > 40) { last = t; draw(t); }
      rafId = requestAnimationFrame(loop);
    }
    const startLoop = () => { if (!rafId && !isReducedMotion() && document.visibilityState === 'visible') rafId = requestAnimationFrame(loop); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') startLoop(); else if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } });
    if (isReducedMotion()) draw(0); else startLoop();
  })();

  // ---------- ukrasi bajke: lampice na žici, mjesec, loze u kutovima ----------
  (function deco() {
    const box = document.getElementById('deco');
    if (!box || getComputedStyle(box).display === 'none') return;
    const vine = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M2 98 C10 70 8 50 22 36 C34 24 30 10 44 4" fill="none" stroke="#3c7a2a" stroke-width="3.5" stroke-linecap="round"/><path d="M2 98 C24 92 44 96 62 86 C76 78 86 84 98 76" fill="none" stroke="#3c7a2a" stroke-width="3" stroke-linecap="round"/><g fill="#5fa23a"><ellipse cx="16" cy="52" rx="7" ry="3.6" transform="rotate(-50 16 52)"/><ellipse cx="30" cy="30" rx="6" ry="3.2" transform="rotate(-30 30 30)"/><ellipse cx="40" cy="92" rx="7" ry="3.4" transform="rotate(-10 40 92)"/><ellipse cx="70" cy="82" rx="6" ry="3" transform="rotate(-25 70 82)"/></g><circle cx="24" cy="40" r="4.5" fill="#ffd24a"/><circle cx="24" cy="40" r="1.8" fill="#e07a2a"/><circle cx="56" cy="88" r="4" fill="#d79cf0"/><circle cx="56" cy="88" r="1.6" fill="#fff6c8"/><circle cx="86" cy="82" r="3.5" fill="#ff9fb2"/><circle cx="40" cy="8" r="3.4" fill="#ffd24a"/></svg>';
    function lights() {
      const W = innerWidth, n = Math.max(6, Math.round(W / 110)), spans = Math.max(2, Math.round(W / 520)), sag = Math.min(46, 18 + W / 60);
      let path = 'M0 6', bulbs = '';
      for (let i = 0; i < spans; i++) { const x0 = i * W / spans, x1 = (i + 1) * W / spans; path += ' Q' + ((x0 + x1) / 2) + ' ' + (6 + sag * 2) + ' ' + x1 + ' 6'; }
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * W / n, seg = Math.min(spans - 1, Math.floor(x / (W / spans))), lx = (x - seg * W / spans) / (W / spans), y = 6 + 4 * sag * lx * (1 - lx);
        bulbs += '<g class="bulb" style="animation-delay:' + (-i * 0.53).toFixed(2) + 's"><line x1="' + x + '" y1="' + y + '" x2="' + x + '" y2="' + (y + 7) + '" stroke="#2a2418" stroke-width="2"/><circle cx="' + x + '" cy="' + (y + 15) + '" r="18" fill="url(#bulbGlow)"/><ellipse cx="' + x + '" cy="' + (y + 14) + '" rx="5" ry="7" fill="#ffe3a0"/></g>';
      }
      return '<svg class="lights" width="' + W + '" height="' + (sag + 40) + '" aria-hidden="true"><defs><radialGradient id="bulbGlow"><stop offset="0" stop-color="rgba(255,210,120,.8)"/><stop offset="1" stop-color="rgba(255,180,80,0)"/></radialGradient></defs><path d="' + path + '" fill="none" stroke="#2a2418" stroke-width="2.5"/>' + bulbs + '</svg>';
    }
    function build() { box.innerHTML = lights() + '<div class="moon"></div><div class="vine l">' + vine + '</div><div class="vine r">' + vine + '</div>'; }
    build();
    let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(build, 200); });
  })();

  // ---------- zvuk faza ----------
  let tvStep = -1, phoneStep = -1, lastTickSec = -1;
  function tvSound(d) {
    if (d.mo) tdSting(d);
    switch (d.ph) {
      case 'intro': return SFX.play('whoosh');
      case 'fstart': return fstartSound(d);
      case 'vote': case 'sort': case 'link': case 'fq': return SFX.play('pop');
      case 'voteResult': if (d.tb) return rouletteSound(d); return SFX.play('step');
      case 'fr': return SFX.play('step');
      case 'power': return SFX.play('zap');
      case 'tbet': return SFX.play('whoosh');
      case 'howto': return AUDIO.play('whoosh');
      case 'order': case 'hilo': case 'blitz': case 'maj': case 'uljez': case 'uljezVote': case 'num': case 'svitak': return AUDIO.play('pop');
      case 'orderReveal': case 'hiloReveal': case 'blitzReveal': case 'majReveal': case 'uljezReveal': case 'numReveal': case 'svitakReveal': return AUDIO.play('correct');
      case 'duelIntro': return AUDIO.play('stingDuel');
      case 'duelResult': return AUDIO.play(d.du && d.du.w ? 'correct' : 'wrong');
      case 'question': return SFX.play(d.ev && d.ev.some((e) => e.t) ? 'zap' : 'pop');
      case 'reveal': return wheelSound(d, () => SFX.play('correct'));
      case 'sortReveal': case 'linkReveal': return SFX.play('correct');
      case 'final': AUDIO.play('victory'); setTimeout(() => confetti(150), 350); return;
    }
  }
  const FX_SOUND = { led: 'powerIce', sluz: 'powerSlime', grick: 'powerBug', bomba: 'powerZap' };
  function phoneSound(d, me) {
    if (!me) return;
    if (d.mo) tdSting(d);
    switch (d.ph) {
      case 'intro': return SFX.play('whoosh');
      case 'tbet': return SFX.play('pop');
      case 'fstart': if (d.ntv) fstartSound(d); return;
      case 'voteResult': if (d.ntv && d.tb) rouletteSound(d); return;
      case 'howto': return AUDIO.play('whoosh');
      case 'order': case 'hilo': case 'blitz': case 'maj': case 'uljez': case 'uljezVote': case 'num': case 'svitak': return AUDIO.play('pop');
      case 'orderReveal': case 'hiloReveal': case 'blitzReveal': case 'numReveal': case 'svitakReveal': return AUDIO.play(me.g ? 'correct' : 'wrong');
      case 'majReveal': return AUDIO.play(d.mj && d.mj.win.includes(me.mv) ? 'correct' : 'wrong');
      case 'uljezReveal': return AUDIO.play(me.g ? 'correct' : 'wrong');
      case 'duelIntro': AUDIO.play('stingDuel'); if (d.du && (d.du.a === me.id || d.du.b === me.id)) HAPTIC.impact(); return;
      case 'duelResult': if (d.du && d.du.w === me.id) { AUDIO.play('correct'); HAPTIC.confirm(); } else if (d.du && (d.du.a === me.id || d.du.b === me.id)) AUDIO.play('wrong'); return;
      case 'question': case 'fq': if (L.fx || (L.bombs && L.bombs.length) || L.eat) HAPTIC.impact(); if (L.fx) AUDIO.play(FX_SOUND[L.fx.k] || 'powerZap'); else if (L.bombs && L.bombs.length) AUDIO.play('powerZap'); else if (L.eat) AUDIO.play('powerBug'); return;
      case 'reveal': return wheelSound(d, () => { if (me.ch === d.cor) { AUDIO.play('correct'); HAPTIC.confirm(); } else { AUDIO.play('wrong'); HAPTIC.error(); } });
      case 'sortReveal': case 'linkReveal': return AUDIO.play(me.k ? 'correct' : 'wrong');
      case 'fr': if (me.mv) { AUDIO.play('step'); HAPTIC.step(); } else if (me.ch === d.cor && me.ug) AUDIO.play('correct'); else AUDIO.play('wrong'); return;
      case 'final': AUDIO.play('victory'); if (d.win === PID) HAPTIC.victory(); setTimeout(() => confetti(110), 350); return;
    }
  }
  const MUTE_ON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#fff"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  const MUTE_OFF = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#fff"/><path d="M16 9l6 6M22 9l-6 6" stroke="#c0533c" stroke-width="2.2" stroke-linecap="round"/></svg>';
  function updMute() {
    const b = document.getElementById('mute');
    if (!b) return;
    b.innerHTML = SFX.muted ? MUTE_OFF : MUTE_ON;
    b.setAttribute('aria-label', SFX.muted ? 'Uključi zvuk' : 'Isključi zvuk');
  }
  (function () { const b = document.getElementById('mute'); if (b) { b.onclick = () => { SFX.toggle(); updMute(); }; updMute(); } })();
  const NOTE_ON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17V5l11-2v12" stroke="#fff" stroke-width="2" fill="none" stroke-linejoin="round"/><circle cx="6.5" cy="17.5" r="2.8" fill="#fff"/><circle cx="17.5" cy="15.5" r="2.8" fill="#fff"/></svg>';
  const NOTE_OFF = NOTE_ON.replace('</svg>', '<path d="M3 3l18 18" stroke="#c0533c" stroke-width="2.4" stroke-linecap="round"/></svg>');
  function updMusic() {
    const b = document.getElementById('music'); if (!b) return;
    b.innerHTML = MUSIC.on ? NOTE_ON : NOTE_OFF;
    b.setAttribute('aria-label', MUSIC.on ? 'Isključi glazbu' : 'Uključi glazbu');
    b.classList.toggle('off', !MUSIC.on);
  }
  (function () { const b = document.getElementById('music'); if (b) { b.onclick = () => { MUSIC.toggle(); updMusic(); }; updMusic(); } })();
  (function () { const b = document.getElementById('gmBtn'); if (b) { b.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><g fill="#fff4dc"><circle cx="5" cy="6.5" r="1.9"/><circle cx="5" cy="12" r="1.9"/><circle cx="5" cy="17.5" r="1.9"/><rect x="9" y="5" width="12" height="3" rx="1.5"/><rect x="9" y="10.5" width="12" height="3" rx="1.5"/><rect x="9" y="16" width="12" height="3" rx="1.5"/></g></svg>'; b.onclick = () => openGameMenu(); } })();

  // ---------- stanje stranice ----------
  // Igru vodi server (Cloudflare Worker); TV i mobiteli su samo prikaz i unos.
  const cloudEnabled = () => typeof TAVERN_CLOUD !== 'undefined' && !!TAVERN_CLOUD && typeof TAVERN_CLOUD_TRANSPORT !== 'undefined';
  const appUrl = () => cloudEnabled() ? TAVERN_CLOUD.publicUrl : location.origin + location.pathname;
  let mode = 'home';            // home | join | player | host | demo
  let demoView = 'phone';       // phone | tv (u demo načinu)
  let game = null, hostErr = '';
  let perr = '', pcode = '', pname = '', netNote = '';
  let S = null, lastSig = '', lastStateAt = 0, connectionWasLost = false;
  // The server owns room state; this page only renders views and sends commands.
  let cloudSession = null, cloudCredentials = null, cloudAttempt = 0, cloudView = null, cloudTvSig = '', cloudResend = false, cloudRetry = null;
  let cloudTakeover = null, cloudRecoveryDismissed = false;
  const CLOUD_RECOVERY_KEY = 'mz_cloud_resume_v1';
  function clearCloudRecovery(credentials = cloudCredentials) {
    cloudRecoveryDismissed = true;
    // The tab owns its recovery target. Leaving/finalising room A must not
    // erase the cross-tab fallback most recently saved by room B.
    try {
      const raw = sessionStorage.getItem(CLOUD_RECOVERY_KEY);
      if (!credentials && raw) credentials = JSON.parse(raw);
    } catch (e) {}
    try { sessionStorage.setItem(CLOUD_RECOVERY_KEY, JSON.stringify({ version: 1, pid: PID, cleared: true })); }
    catch (e) { try { sessionStorage.removeItem(CLOUD_RECOVERY_KEY); } catch (_) {} }
    if (!credentials) return;
    try {
      const raw = localStorage.getItem(CLOUD_RECOVERY_KEY), r = raw && JSON.parse(raw);
      if (r && r.pid === PID && r.code === credentials.code && (r.secret || null) === (credentials.secret || null))
        localStorage.removeItem(CLOUD_RECOVERY_KEY);
    } catch (e) {}
  }
  function writeCloudRecovery(credentials, noTv) {
    cloudRecoveryDismissed = false;
    const raw = JSON.stringify({ version: 1, savedAt: Date.now(), pid: PID,
      code: credentials.code, secret: credentials.secret, role: credentials.role,
      name: credentials.name, noTv: !!noTv });
    // Reload restores this tab's room even if another room's heartbeat writes
    // the shared fallback. Keep that fallback for newly opened QR tabs.
    try { sessionStorage.setItem(CLOUD_RECOVERY_KEY, raw); } catch (e) {}
    try { localStorage.setItem(CLOUD_RECOVERY_KEY, raw); } catch (e) {}
  }
  function saveCloudRecovery() {
    if (!cloudSession || !cloudCredentials || !cloudView) return;
    if (cloudView.ph === 'final') { clearCloudRecovery(); return; }
    writeCloudRecovery(cloudCredentials, cloudView.cloud.noTv);
  }
  function closeCloud() {
    cloudAttempt++;
    if (cloudSession) cloudSession.close();
    cloudSession = null; cloudCredentials = null; cloudView = null; cloudTvSig = ''; cloudResend = false;
    cloudRetry = null;
    cloudTakeover = null;
  }
  function cloudProxy() {
    const control = (method, args) => { if (cloudSession) cloudSession.send({ t: 'control', method, args }); };
    return { view: () => cloudView, priv: () => PV, stop() {},
      start: () => control('start', []), skip: () => control('skip', []), restart: () => control('restart', []),
      setBots: n => control('setBots', [n]), setOpt: (k, v) => control('setOpt', [k, v]),
    };
  }
  function connectCloud(credentials, noTv, previouslyConfirmed = false) {
    closeCloud();
    let confirmed = previouslyConfirmed;
    cloudCredentials = { ...credentials, pid: PID, sk: SK, av: myAv };
    pcode = credentials.code; pname = credentials.name;
    if (credentials.role === 'host') { hostErr = ''; HOST_RS = credentials.secret; mode = noTv ? 'hostp' : 'host'; }
    else { PLAYER_RS = credentials.secret; mode = 'player'; }
    rememberRS(pcode, credentials.secret);
    cloudPlayedSaved = false;
    cloudSession = TAVERN_CLOUD_TRANSPORT.create({ apiOrigin: TAVERN_CLOUD.apiOrigin,
      onState(d) {
        if (!cloudSession || !cloudCredentials || d.code !== pcode) return;
        cloudView = d;
        if (credentials.role === 'host') {
          if (!d.cloud.owner) return;
          if (d.cloud.played && !cloudPlayedSaved) { cloudPlayedSaved = true; rememberKeys(d.cloud.played); }
          game = game || cloudProxy();
          if (cloudDemoBots && d.ph === 'lobby') { const nb = cloudDemoBots; cloudDemoBots = 0; if (d.P.filter((p) => p.b).length < nb) game.setBots(nb); }
        }
        confirmed = true;
        const resuming = cloudResend;
        const pending = resuming && (L.sent || L.partial), previousStep = L.s;
        cloudResend = false;
        applyState(d, resuming);
        // Re-send only against the same authoritative phase after reconnect.
        if (pending && previousStep === d.s && !((meOf(d) || {}).ok)) cloudSession.send({ t: 'in', in: pending });
        if (mode === 'host') {
          clockEnds = Date.now() + d.ms; clockDur = d.dur;
          const sig = JSON.stringify(d, (key, value) => key === 'ms' ? undefined : value);
          if (sig !== cloudTvSig) { cloudTvSig = sig; render(); }
        }
        saveCloudRecovery();
      },
      onStatus(status) {
        if (!cloudSession && status !== 'connecting') return;
        if (status === 'connected') { cloudResend = true; netNote = ''; }
        else {
          netNote = status === 'connecting' ? 'Spajam se na server…' : 'Veza sa serverom je prekinuta. Ponovno se povezujem…';
          // Prvo spajanje (još nema stanja igre) nije gubitak veze: bez lažne poruke „Veza obnovljena”.
          if (S || cloudView || status !== 'connecting') connectionWasLost = true;
        }
        if (S) { if (phoneShown()) phoneRender(true); else render(); }
      },
      onError(error) {
        if (error.reason === 'identity') {
          // Another tab deliberately opened this same identity. Stay quiet until
          // the user explicitly takes it back, preserving their shared record.
          closeCloud(); clearInputBindings(); stopFxTimer(); cancelBombs();
          closeDiagnostics(); closeGameMenu(); closeSeasonSettings(false); closeHapticSettings(false); closeIosInstall(false); mgOvClose(); catOvClose();
          game = null; S = null; PV = null; lastSig = ''; L = freshLocal(-1);
          cloudTakeover = { credentials: { ...credentials }, noTv: !!noTv };
          mode = 'superseded'; document.documentElement.dataset.ph = 'superseded';
          render(); return;
        }
        const terminal = ['auth', 'full', 'capacity', 'started', 'not_found', 'expired', 'invalid', 'unavailable', 'not_member'].includes(error.reason);
        const message = error.reason === 'full' ? 'Soba je puna: najviše 6 igrača, uključujući domaćina ako igra.'
          : error.reason === 'capacity' ? 'Dosegnut je najveći broj prijava u ovoj sobi.'
          : error.reason === 'auth' ? 'Prijava nije uspjela. Provjeri kod sobe ili pozivnicu domaćina.'
          : error.reason === 'started' ? 'Igra je već počela. Novi igrači mogu ući u sljedeću partiju.'
          : error.reason === 'expired' || error.reason === 'not_found' ? 'Soba je završila ili više nije dostupna.'
          : error.reason === 'not_member' ? 'Više nisi u toj igri (soba te ne prepoznaje). Pridruži se ponovno ili otvori novu igru.'
          : error.reason === 'unavailable' ? 'Ne mogu se spojiti na sobu. Provjeri internet i je li pozivnica još važeća.'
          : 'Server trenutačno ne može obraditi zahtjev. Pokušaj ponovno.';
        if (!terminal) { toolNotice(message); return; }
        const owner = credentials.role === 'host';
        closeCloud();
        if (typeof clearInputBindings === 'function') clearInputBindings();
        if (typeof stopFxTimer === 'function') stopFxTimer();
        if (typeof cancelBombs === 'function') cancelBombs();
        if (typeof closeDiagnostics === 'function') closeDiagnostics();
        if (typeof closeGameMenu === 'function') closeGameMenu();
        if (typeof closeSeasonSettings === 'function') closeSeasonSettings(false);
        if (typeof closeHapticSettings === 'function') closeHapticSettings(false);
        if (typeof closeIosInstall === 'function') closeIosInstall(false);
        if (typeof mgOvClose === 'function') mgOvClose();
        if (typeof catOvClose === 'function') catOvClose();
        if (owner && confirmed && error.reason === 'unavailable') {
          cloudRetry = { code: credentials.code, secret: credentials.secret, noTv: !!noTv, name: credentials.name, savedAt: Date.now() };
        }
        // A network timeout does not revoke an already confirmed player session.
        if (error.reason !== 'unavailable') clearCloudRecovery(credentials);
        game = null; S = null; PV = null; lastSig = '';
        if (typeof freshLocal === 'function') L = freshLocal(-1);
        pcode = '';
        if (owner) { hostErr = message; mode = noTv ? 'hostform' : 'host'; render(); }
        else failJoin(message);
      },
    });
    cloudSession.connect({ ...cloudCredentials, role: noTv && credentials.role === 'host' ? 'player' : credentials.role });
    render(); keepAwake();
  }
  let cloudPlayedSaved = false;
  // „Igraj sam” u online verziji: soba na serveru s botovima (pitanja ostaju na serveru)
  let cloudDemoBots = 0;
  async function startCloudRoom(noTv, name, bots = 0) {
    closeCloud();
    cloudDemoBots = bots;
    const attempt = cloudAttempt;
    game = null; S = null; PV = null; lastSig = ''; hostErr = ''; pcode = ''; L = freshLocal(-1);
    mode = noTv ? 'hostp' : 'host'; render(); keepAwake();
    try {
      const client = TAVERN_CLOUD_TRANSPORT.create({ apiOrigin: TAVERN_CLOUD.apiOrigin });
      const room = await client.createRoom({ pid: PID, sk: SK, name, av: myAv, noTv, history: loadPlayed().filter((x) => /^[a-z0-9]{1,16}$/.test(x)).slice(-600).join(' ') });
      if (attempt !== cloudAttempt || mode !== (noTv ? 'hostp' : 'host')) return;
      // The successful POST already confirms this owner's room. Preserve its
      // receipt before the first WebSocket frame, including across a tab reload.
      const credentials = { code: room.code, secret: room.secret, role: 'host', name };
      writeCloudRecovery(credentials, noTv);
      connectCloud(credentials, noTv, true);
    } catch (e) {
      if (attempt !== cloudAttempt) return;
      hostErr = 'Ne mogu otvoriti sobu na serveru. Provjeri internet i pokušaj ponovno.';
      mode = noTv ? 'hostform' : 'host'; render();
    }
  }
  function restoreCloudRecovery() {
    if (!cloudEnabled() || cloudSession || cloudRecoveryDismissed) return;
    const retryOwner = !['home', 'join'].includes(mode);
    if (retryOwner && (!cloudRetry || !['host', 'hostform'].includes(mode))) return;
    let raw, tab = false;
    try { raw = sessionStorage.getItem(CLOUD_RECOVERY_KEY); tab = !!raw; } catch (e) {}
    if (!raw) {
      try { raw = localStorage.getItem(CLOUD_RECOVERY_KEY); }
      catch (e) { if (retryOwner) restoreMemoryOwner(); return; }
    }
    if (!raw) { if (retryOwner) restoreMemoryOwner(); return; }
    try {
      const decode = text => {
        if (!text || text.length > 2048) throw Error('size');
        const r = JSON.parse(text);
        if (r && r.version === 1 && r.pid === PID && r.cleared === true) return r;
        if (!r || r.version !== 1 || r.pid !== PID || !Number.isFinite(r.savedAt) || r.savedAt > Date.now() || Date.now() - r.savedAt >= 21600000 ||
            !/^[A-Z]{4}$/.test(r.code) || !['host', 'player'].includes(r.role) ||
            (r.secret != null && !okRS(r.secret)) || (r.role === 'host' && !okRS(r.secret)) || typeof r.noTv !== 'boolean' ||
            typeof r.name !== 'string' || !r.name.trim() || r.name.length > 12) throw Error('record');
        return r;
      };
      let r = decode(raw);
      const invitation = (location.hash || '').match(/^#([A-Za-z]{4})(?:-([A-Za-z0-9_-]{22}))?$/);
      const currentHash = invitation ? '#' + invitation[1].toUpperCase() + (invitation[2] ? '-' + invitation[2] : '') : location.hash;
      const matches = value => !value.cleared && currentHash === '#' + value.code + (value.secret ? '-' + value.secret : '') &&
        !(value.role === 'host' && !value.noTv);
      // A copied tab may inherit another room's sessionStorage. Only an exact
      // explicit invitation may select its matching shared fallback instead.
      if (r.cleared || (location.hash && !matches(r))) {
        if (r.cleared && !location.hash) cloudRecoveryDismissed = true;
        if (!tab || !location.hash) return;
        let other;
        try { other = decode(localStorage.getItem(CLOUD_RECOVERY_KEY)); } catch (_) { return; }
        if (!matches(other)) return;
        r = other;
      }
      // Only the failed confirmed owner may resume from its error screen.
      if (retryOwner && (r.role !== 'host' || r.code !== cloudRetry.code ||
          r.secret !== cloudRetry.secret || r.noTv !== cloudRetry.noTv)) return;
      connectCloud({ code: r.code, secret: r.secret, role: r.role, name: r.name }, r.noTv, true);
    } catch (e) {
      // Discard only the rejected source, never another tab's valid room.
      try {
        const storage = tab ? sessionStorage : localStorage;
        if (storage.getItem(CLOUD_RECOVERY_KEY) === raw) storage.removeItem(CLOUD_RECOVERY_KEY);
      } catch (_) {}
    }
  }
  function restoreMemoryOwner() {
    // Only a previously confirmed owner in this live tab may use this receipt.
    // Automatic recovery never falls through from malformed/different disk
    // data. The explicit retry button uses this tab's confirmed room directly.
    const r = cloudRetry;
    if (!r || !['host', 'hostform'].includes(mode) || !/^[A-Z]{4}$/.test(r.code) || !okRS(r.secret) ||
        typeof r.noTv !== 'boolean' || typeof r.name !== 'string' || !r.name.trim() || r.name.length > 12 ||
        !Number.isFinite(r.savedAt) || r.savedAt > Date.now() || Date.now() - r.savedAt >= 21600000) return;
    connectCloud({ code: r.code, secret: r.secret, role: 'host', name: r.name }, r.noTv, true);
  }
  function cloudRetryV() {
    if (!cloudRetry || !hostErr) return false;
    const retry = cloudRetry;
    $app.className = 'screen center';
    SCENE.swap('<div class="logo"><span class="lt">Trivia</span><span class="lt">Tavern</span></div>' +
      '<div class="p-title">Soba ' + esc(cloudRetry.code) + '</div><div class="err">' + esc(hostErr) + '</div>' +
      '<button class="btn" id="retryRoom">Pokušaj ponovno</button><button class="btn ghost" id="retryNew">Nova igra</button>', true, 'retry');
    // This explicit button names the confirmed room held by this tab. It must
    // not depend on a successful storage write or target another saved room.
    bind('retryRoom', () => { if (cloudRetry === retry) restoreMemoryOwner(); });
    bind('retryNew', () => {
      if (cloudRetry !== retry) return;
      const noTv = retry.noTv;
      clearCloudRecovery(retry); closeCloud(); hostErr = '';
      if (noTv) { mode = 'hostform'; render(); } else startHost();
    });
    return true;
  }
  function diagnostic(type) {
    if (typeof TAVERN_DIAGNOSTICS !== 'undefined') TAVERN_DIAGNOSTICS.add(type, S && S.ph);
  }
  function toolNotice(text) {
    const el = document.getElementById('diagNotice') || document.getElementById('shareNotice');
    if (el) el.textContent = text;
  }
  async function shareInvitation() {
    if (!game) return;
    const url = appUrl() + joinHash(game.view().code);
    if (ANDROID.command('share-invite', url)) return;
    try {
      if (navigator.share) { await navigator.share({ title: 'Trivia Tavern — pridruži se igri', url }); toolNotice('Pozivnica je podijeljena.'); }
      else if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(url); toolNotice('Poveznica je kopirana. Pošalji je prijateljima.'); }
      else {
        const field = document.getElementById('inviteLink');
        if (field) { field.hidden = false; field.value = url; field.focus(); field.select(); toolNotice('Kopiraj označenu poveznicu i pošalji je prijateljima.'); }
      }
    } catch (e) {
      if (e && e.name === 'AbortError') { toolNotice('Dijeljenje je otkazano.'); return; }
      const field = document.getElementById('inviteLink');
      if (field) { field.hidden = false; field.value = url; field.focus(); field.select(); toolNotice('Kopiraj označenu poveznicu i pošalji je prijateljima.'); }
      else toolNotice('Dijeljenje nije uspjelo. Pokušaj ponovno.');
    }
  }
  let diagnosticsReturnFocus = null;
  function closeDiagnostics() {
    const modal = document.getElementById('diagModal'); if (modal) modal.remove();
    if (diagnosticsReturnFocus && diagnosticsReturnFocus.isConnected) diagnosticsReturnFocus.focus();
    diagnosticsReturnFocus = null;
  }
  function openDiagnostics() {
    if (document.getElementById('diagModal')) return;
    diagnosticsReturnFocus = document.activeElement;
    const modal = document.createElement('div'); modal.id = 'diagModal'; modal.className = 'inv-modal';
    modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', 'Pomoć s vezom');
    modal.innerHTML = '<div class="inv-card diag-card"><h2>Pomoć s vezom</h2><p>Izvezi kratak izvještaj ako se igra ne povezuje ili zastane.</p><p>Bez imena, koda sobe, ključeva i odgovora. Ništa se ne šalje automatski.</p><button class="btn" id="diagExport">Izvezi izvještaj</button><span class="p-sub" role="status" id="diagNotice"></span><button class="btn ghost" id="diagClose">Zatvori</button></div>';
    document.body.appendChild(modal);
    modal.querySelector('#diagClose').onclick = closeDiagnostics;
    modal.onkeydown = (e) => {
      if (e.key === 'Escape') closeDiagnostics();
      if (e.key === 'Tab') { const first = modal.querySelector('#diagExport'), last = modal.querySelector('#diagClose'); if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
    };
    modal.querySelector('#diagExport').onclick = () => {
      if (typeof TAVERN_DIAGNOSTICS === 'undefined') { toolNotice('Izvještaj nije dostupan u ovoj verziji.'); return; }
      const report = TAVERN_DIAGNOSTICS.exportText();
      if (ANDROID.command('export-diagnostics', report)) return;
      const url = URL.createObjectURL(new Blob([report], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = 'trivia-tavern-dijagnostika.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      toolNotice('Izvještaj je pripremljen za preuzimanje.');
    };
    modal.querySelector('#diagExport').focus();
  }
  // Izbornik igre (dodir na svoje ime u zaglavlju): izlaz iz igre u bilo kojem trenutku. Prije je "Izađi" postojao samo u predvorju,
  // pa se pogrešno pridružena osoba (ili domaćin koji želi ispočetka) nije mogla maknuti iz igre u tijeku.
  function closeGameMenu() {
    const modal = document.getElementById('gameMenuModal'); if (!modal) return;
    const previous = modal.__returnFocus; modal.remove();
    if (previous && previous.isConnected) previous.focus();
  }
  function openGameMenu(direct) {
    direct = direct === true;
    if (document.getElementById('gameMenuModal') || mode === 'home' || mode === 'join') return;
    const host = mode === 'hostp' || mode === 'host';
    const lobby = !!(liveView() && liveView().ph === 'lobby');
    const modal = document.createElement('div'); modal.id = 'gameMenuModal'; modal.className = 'inv-modal';
    modal.__returnFocus = document.activeElement;
    modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', 'Izbornik igre');
    const menuHtml = '<div class="inv-card diag-card"><h2>Izbornik</h2><button class="btn" id="gmClose">Natrag u igru</button><button class="btn ghost" id="gmMusic" aria-pressed="' + (MUSIC.on ? 'true' : 'false') + '">Glazba: ' + (MUSIC.on ? 'uključena' : 'isključena') + '</button><button class="btn" id="gmLeave">' + (host ? 'Završi igru i izađi' : 'Izađi iz igre') + '</button></div>';
    const confirmHtml = '<div class="inv-card diag-card"><h2>' + (host ? (lobby ? 'Zatvoriti sobu za sve?' : 'Završiti igru za sve?') : 'Izaći iz igre?') + '</h2><p>' + (host ? (lobby ? 'Igrači u sobi bit će odspojeni, a soba se zatvara.' : 'Igra se prekida za sve igrače i ne može se nastaviti.') : 'Napuštaš ovu igru i vraćaš se na početni ekran. Na istu igru možeš se vratiti samo ponovnim pridruživanjem.') + '</p><button class="btn" id="gmNo">' + (lobby ? 'Ostani u sobi' : 'Ostani u igri') + '</button><button class="btn" id="gmYes">' + (host ? (lobby ? 'Zatvori sobu' : 'Završi igru') : 'Izađi') + '</button></div>';
    modal.innerHTML = direct ? confirmHtml : menuHtml;
    document.body.appendChild(modal);
    const wire = () => {
      const q = (id) => modal.querySelector(id);
      if (q('#gmClose')) q('#gmClose').onclick = closeGameMenu;
      if (q('#gmMusic')) q('#gmMusic').onclick = () => { MUSIC.toggle(); updMusic(); const m = q('#gmMusic'); m.textContent = 'Glazba: ' + (MUSIC.on ? 'uključena' : 'isključena'); m.setAttribute('aria-pressed', MUSIC.on ? 'true' : 'false'); };
      if (q('#gmLeave')) q('#gmLeave').onclick = () => { modal.innerHTML = confirmHtml; wire(); q('#gmNo').focus(); };
      if (q('#gmNo')) q('#gmNo').onclick = () => { if (direct) { closeGameMenu(); return; } modal.innerHTML = menuHtml; wire(); q('#gmClose').focus(); };
      if (q('#gmYes')) q('#gmYes').onclick = () => { modal.remove(); reset(); };
    };
    wire();
    modal.onkeydown = (e) => { if (e.key === 'Escape') closeGameMenu(); };
    // uobičajeno u igrama: dodir izvan prozora zatvara ga, a prva (i označena) je sigurna radnja; izlaz je zadnji
    modal.onclick = (e) => { if (e.target === modal) closeGameMenu(); };
    modal.querySelector(direct ? '#gmNo' : '#gmClose').focus();
  }
  // trenutno stanje igre (mobitel: S; domaćin na TV-u: game.view())
  function liveView() { if (S) return S; try { return game && game.view ? game.view() : null; } catch (e) { return null; } }
  // Izađi u predvorju: domaćin s igračima u sobi prvo potvrđuje (zatvara sobu za sve)
  function leaveLobby() { const v = liveView(); if ((mode === 'host' || mode === 'hostp') && v && v.ph === 'lobby' && v.P && v.P.length > 1) openGameMenu(true); else reset(); }
  // Tipka ili gesta „natrag” (Android, preglednik, instalirana aplikacija): kao u igrama, korak unatrag unutar igre umjesto
  // napuštanja stranice. Otvoren prozor se zatvara, u igri se otvara izbornik (s izlazom), podizbornik se vraća na početni ekran.
  // Jedan zapis u povijesti čuva stranicu; dodaje se nakon prvog dodira (preglednik inače preskače zapise bez dodira).
  const BACK = (() => {
    let armed = false, at = -1e9;
    // donji zapis (mzBase) i čuvar iznad njega (mzBack); povratak na njih je tipka „natrag”, a ne nova poveznica (#KOD)
    const arm = () => { if (armed) return; try { if (!(history.state && history.state.mzBack)) history.replaceState(Object.assign({}, history.state, { mzBase: 1 }), ''); history.pushState({ mzBack: 1 }, '', location.href); armed = true; } catch (e) {} };
    function step() {
      const ms = [...document.querySelectorAll('.inv-modal')].filter((m) => !m.closest('#modal-ghost, .scene-ghost-box'));
      const top = ms[ms.length - 1];
      if (top) {
        top.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        if (top.isConnected) top.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        return true;
      }
      const tap = (sel) => { const el = $app.querySelector(sel); if (el) el.click(); return !!el; };
      if (document.getElementById('legWrap') && tap('#legClose')) return true;
      if (mode === 'home') { if (homeMenu) { tap('#homeBack'); return true; } exitHint(); return 'hint'; }
      if (mode === 'join' || mode === 'hostform') { tap('#back'); return true; }
      if (mode === 'daily') { tap('[data-dl="back"]') || tap('[data-dl="home"]'); return true; }   // usred zadatka ostaje na zadatku
      openGameMenu();
      return true;
    }
    addEventListener('popstate', (e) => {
      const st = e.state || {};
      if (!st.mzBase && !st.mzBack) return;   // navigacija na fragment (pozivnica) ide svojim putem (hashchange)
      armed = false; at = performance.now();
      const r = step();
      if (r === 'hint') return;   // početni ekran: ostani na donjem zapisu bez čuvara, sljedeći „natrag” napušta igru
      if (r) arm(); else if (st.mzBase) history.back();
    });
    addEventListener('pointerdown', arm, { capture: true }); addEventListener('keydown', arm, { capture: true });
    // povratak na zapis sa starim fragmentom (#KOD, #krcma-…) nije nova pozivnica
    // Natrag na početnom ekranu: preglednik i instalirana aplikacija (PWA) ne smiju se zatvoriti iz koda, pa prozor „Izaći?” s
    // potvrdom ne bi mogao izaći (trebao bi još jedan „natrag”). Zato kao u Android aplikacijama: prvi „natrag” javi poruku i
    // ostavi stranicu na donjem zapisu bez čuvara, drugi „natrag” odmah izlazi. Nakon isteka poruke čuvar se vraća.
    // APK ima vlastitu potvrdu (MainActivity), koja izlazi odmah.
    let hintT = 0;
    const exitHint = () => {
      document.querySelectorAll('.exit-toast').forEach((t) => t.remove());
      const t = document.createElement('div'); t.className = 'exit-toast'; t.setAttribute('role', 'status'); t.textContent = 'Pritisni natrag još jednom za izlaz';
      document.body.appendChild(t); clearTimeout(hintT);
      hintT = setTimeout(() => { t.remove(); if (history.state && history.state.mzBase) arm(); }, 2600);
    };
    return { arm, recent: () => performance.now() - at < 800 };
  })();
  // domaćin usred igre: preglednik pita prije osvježavanja ili zatvaranja kartice (igra bi se prekinula za sve)
  addEventListener('beforeunload', (e) => { const v = liveView(); if ((mode === 'host' || mode === 'hostp') && v && v.ph !== 'lobby' && v.ph !== 'final') { e.preventDefault(); e.returnValue = ''; } });
  function closeSeasonSettings(restoreFocus = true) {
    const modal = document.getElementById('seasonModal');
    if (!modal) return;
    const previous = modal.__returnFocus; modal.remove();
    if (restoreFocus && previous && previous.isConnected) previous.focus();
  }
  function openSeasonSettings() {
    const SE = window.MZ_SEASON;
    if (!SE || document.getElementById('seasonModal')) return;
    const modal = document.createElement('div'); modal.id = 'seasonModal'; modal.className = 'inv-modal';
    modal.__returnFocus = document.activeElement;
    modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', 'Izgled igre');
    const items = SE.list();
    // kompaktno: zatvaranje gore desno, dva načina kao kartice, teme kao male pločice (sličica + ime)
    const mode = (value, label, extra) => '<button class="season-mode" type="button" data-season-pref="' + value + '" aria-pressed="false"><b>' + label + '</b>' + (extra || '') + '</button>';
    const tile = (i) => '<button class="season-tile" type="button" data-season-pref="' + i.key + '" aria-pressed="false"><span class="st-i" aria-hidden="true">' + i.icon + '</span><span class="st-l">' + esc(i.label) + '</span></button>';
    const group = (kind) => items.filter((i) => i.kind === kind).map(tile).join('');
    modal.innerHTML = '<div class="inv-card diag-card season-card"><div class="season-head"><h2>Izgled igre</h2><button class="season-x" type="button" id="seasonClose" aria-label="Zatvori">✕</button></div>' +
      '<div class="season-modes">' + mode('auto', 'Automatski', '<small id="seasonAutoNow"></small>') + mode('off', 'Običan', '<small>bez ukrasa</small>') + '</div>' +
      '<h3>Blagdani</h3><div class="season-tiles">' + group('holiday') + '</div><h3>Godišnja doba</h3><div class="season-tiles four">' + group('season') + '</div>' +
      '<p class="season-note">Vrijedi samo na ovom uređaju.</p></div>';
    document.body.appendChild(modal);
    const update = () => {
      const pref = SE.pref();
      modal.querySelectorAll('[data-season-pref]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.seasonPref === pref)));
      modal.querySelector('#seasonAutoNow').textContent = 'sada: ' + SE.autoLabel();
    };
    modal.querySelectorAll('[data-season-pref]').forEach((b) => { b.onclick = () => { SE.set(b.dataset.seasonPref); update(); }; });
    const close = () => closeSeasonSettings(true);
    modal.querySelector('#seasonClose').onclick = close;
    modal.onclick = (e) => { if (e.target === modal) close(); };
    modal.onkeydown = (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') {
        const buttons = [...modal.querySelectorAll('button:not(:disabled)')], first = buttons[0], last = buttons[buttons.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    update(); modal.querySelector('[data-season-pref="' + SE.pref() + '"]').focus({ preventScroll: true });
  }
  function closeHapticSettings(restoreFocus = true, expected = null) {
    const modal = document.getElementById('hapticModal');
    if (!modal || (expected && modal !== expected)) return;
    const previous = modal.__returnFocus; modal.remove();
    if (restoreFocus && previous && previous.isConnected) previous.focus();
  }
  // iOS nema ponudu instalacije (beforeinstallprompt): igra pokaže kako se dodaje na početni zaslon iz Safarija.
  function iosInstallable() {
    const ua = navigator.userAgent || '';
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    return ios && !navigator.standalone;
  }
  function closeIosInstall(restoreFocus = true) {
    const modal = document.getElementById('iosInstall');
    if (!modal) return;
    const previous = modal.__returnFocus; modal.remove();
    if (restoreFocus && previous && previous.isConnected) previous.focus();
  }
  function openIosInstall() {
    if (document.getElementById('iosInstall')) return;
    const modal = document.createElement('div'); modal.id = 'iosInstall'; modal.className = 'inv-modal';
    modal.__returnFocus = document.activeElement;
    modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', 'Instaliraj na iPhone');
    modal.innerHTML = '<div class="inv-card diag-card"><h2>Instaliraj na iPhone</h2>' +
      '<ol class="ios-steps"><li>Otvori igru u <b>Safariju</b>.</li><li>Dodirni <b>Dijeli</b> (kvadrat sa strelicom prema gore). Ako ga ne vidiš, prvo dodirni <b>⋯</b>.</li><li>Odaberi <b>Dodaj na početni zaslon</b>, pa <b>Dodaj</b>.</li></ol>' +
      '<p class="p-sub">Igra se zatim otvara s početnog zaslona preko cijelog ekrana, kao aplikacija.</p><button class="btn ghost" type="button" id="iosInstallClose">Zatvori</button></div>';
    document.body.appendChild(modal);
    const close = () => closeIosInstall(true);
    modal.querySelector('#iosInstallClose').onclick = close;
    modal.onclick = e => { if (e.target === modal) close(); };
    modal.onkeydown = e => { if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); if (e.key === 'Escape') close(); } };
    modal.querySelector('#iosInstallClose').focus();
  }
  function openHapticSettings() {
    if (document.getElementById('hapticModal')) return;
    const previous = document.activeElement;
    const modal = document.createElement('div'); modal.id = 'hapticModal'; modal.className = 'inv-modal';
    modal.__returnFocus = previous;
    modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', 'Vibracija');
    modal.innerHTML = '<div class="inv-card diag-card"><h2>Vibracija</h2><p>Odaberi koliko želiš osjetiti dodire i događaje u igri.</p><div class="haptic-options" role="group" aria-label="Jačina vibracije">' +
      [['off', 'Isključeno'], ['mild', 'Blago'], ['normal', 'Normalno']].map(([value, label]) => '<button class="btn ghost" type="button" data-haptic-level="' + value + '" aria-pressed="' + (HAPTIC.level === value) + '">' + label + '</button>').join('') +
      '</div><button class="btn" type="button" id="hapticTest">Isprobaj dodir</button><p class="p-sub" id="hapticNotice" role="status"></p><button class="btn ghost" type="button" id="hapticClose">Zatvori</button></div>';
    document.body.appendChild(modal);
    const notice = modal.querySelector('#hapticNotice');
    function update() {
      modal.querySelectorAll('[data-haptic-level]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.hapticLevel === HAPTIC.level)));
      modal.querySelector('#hapticTest').disabled = HAPTIC.level === 'off';
      notice.textContent = HAPTIC.level === 'off' ? 'Vibracija je isključena.' : !ANDROID.available && !navigator.vibrate ? 'Ovaj preglednik ne podržava vibraciju.' : 'Jačina ovisi i o postavkama vibracije na mobitelu.';
    }
    const close = () => closeHapticSettings(true, modal);
    modal.querySelectorAll('[data-haptic-level]').forEach(b => { b.onclick = () => { HAPTIC.setLevel(b.dataset.hapticLevel); update(); }; });
    modal.querySelector('#hapticTest').onclick = () => { HAPTIC.tap(); notice.textContent = 'Poslan je probni dodir. Ako ga ne osjetiš, provjeri vibraciju dodira u postavkama mobitela.'; };
    modal.querySelector('#hapticClose').onclick = close;
    modal.onclick = e => { if (e.target === modal) close(); };
    modal.onkeydown = e => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') {
        const buttons = [...modal.querySelectorAll('button:not(:disabled)')], first = buttons[0], last = buttons[buttons.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    update(); modal.querySelector('[data-haptic-level="' + HAPTIC.level + '"]').focus();
  }
  function answerReceipt(me) {
    if (me && me.ok) return 'Odgovor zaprimljen';
    return Date.now() - (L.sentAt || Date.now()) >= 3000 ? 'Odgovor još nije potvrđen.' : 'Šaljem odgovor…';
  }
  function receiptTick() {
    if (!S || !L.sent || !Number.isInteger(L.sent.c) || S.s !== L.s || !['question', 'fq'].includes(S.ph)) return;
    const me = meOf(S), el = document.getElementById('answerReceipt');
    const text = answerReceipt(me);
    if (el && el.textContent !== text) el.textContent = text;
    if ((mode === 'player' || (typeof cloudSession !== 'undefined' && cloudSession && mode === 'hostp')) && !(me && me.ok) && Date.now() - (L.lastRetryAt || L.sentAt || Date.now()) >= 3000 && (L.receiptRetries || 0) < 2) {
      L.lastRetryAt = Date.now(); L.receiptRetries = (L.receiptRetries || 0) + 1;
      netSend({ t: 'in', in: L.sent }); checkConnection();
    }
  }

  let L = freshLocal(-1);
  let clockEnds = 0, clockDur = 0;
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (mode === 'home') render(); });

  let PID = store.get('mz_pid');
  if (!PID) { PID = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); store.set('mz_pid', PID); }
  // Novi ključ: prethodni je mogao biti izložen preko javnog MQTT-a.
  let SK = store.get('mz_sk_v2');
  if (!SK || !/^[0-9a-f]{32}$/.test(SK)) {
    const a = new Uint8Array(16);
    try { crypto.getRandomValues(a); } catch (e) { for (let i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256); }
    SK = Array.from(a, (b) => b.toString(16).padStart(2, '0')).join(''); store.set('mz_sk_v2', SK);
  }
  let myAv = parseInt(store.get('mz_av'), 10);
  if (!(myAv >= 0 && myAv < AV.length)) myAv = Math.floor(Math.random() * AV.length);

  function freshLocal(s) {
    return { s, sent: null, pw: null, fxq: [], fx: null, fxTimer: null, bombRaf: 0, sortI: 0, sortR: [], linkI: 0, linkR: [], ulSel: [] };
  }

  // ---------- QR ----------
  function qrSvg(text) {
    try {
      if (typeof qrcode !== 'function') return '';
      const q = qrcode(0, 'M'); q.addData(text); q.make();
      const n = q.getModuleCount(); let d = '';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + 3) + ' ' + (r + 3) + 'h1v1h-1z';
      const sz = n + 6;
      return '<svg viewBox="0 0 ' + sz + ' ' + sz + '" shape-rendering="crispEdges" role="img" aria-label="QR kod za pridruživanje"><rect width="' + sz + '" height="' + sz + '" fill="#fff"/><path d="' + d + '" fill="#0a1433"/></svg>';
    } catch (e) { return ''; }
  }

  // ---------- ekran ne smije zaspati tijekom igre ----------
  let wake = null, wakePending = null, wakeEpoch = 0;
  const wakeWanted = () => document.visibilityState === 'visible' && ['host', 'hostp', 'player', 'demo'].includes(mode);
  function releaseWake() {
    wakeEpoch++; wakePending = null;
    const old = wake; wake = null;
    if (old) try { Promise.resolve(old.release()).catch(() => {}); } catch (e) {}
  }
  async function keepAwake() {
    if (!wakeWanted() || wake || wakePending || !navigator.wakeLock) return;
    const epoch = wakeEpoch;
    let pending;
    try {
      pending = navigator.wakeLock.request('screen'); wakePending = pending;
      const lock = await pending;
      if (epoch !== wakeEpoch || !wakeWanted()) {
        try { Promise.resolve(lock.release()).catch(() => {}); } catch (e) {}
        return;
      }
      wake = lock;
      lock.addEventListener('release', () => { if (wake === lock) wake = null; });
    } catch (e) {} finally { if (wakePending === pending) wakePending = null; }
  }
  document.addEventListener('visibilitychange', () => {
    if (wakeWanted()) keepAwake(); else releaseWake();
  });

  // ---------- navigacija ----------
  function reset() {
    clearInputBindings();
    closeDiagnostics(); closeGameMenu(); closeSeasonSettings(false);
    closeHapticSettings(false); closeIosInstall(false); mgOvClose(); catOvClose();
    clearCloudRecovery(); closeCloud();
    clearTimeout(characterReactionTimer); characterReactionTimer = null;
    clearNativeRecovery();
    if (game) game.stop();
    stopFxTimer(); cancelBombs();
    game = null; S = null; PV = null;
    hostErr = ''; perr = ''; netNote = ''; lastSig = ''; pcode = '';
    lastSort = null; lastLink = null; lastOrder = null; roulStep = -1; fsSoundKey = ''; wheelStep = -1;
    tvFirst = { s: -1, id: null }; lastTickSec = -1; qExtra = undimRv = finExtra = null;
    if (typeof LEGV !== 'undefined') { LEGV.open = -1; LEGV.done = -1; LEGV.png = null; LEGV.pngId = -1; LEGV.busy = false; LEGV.note = ''; }
    if (typeof toastSeen !== 'undefined') { toastSeen.clear(); toastHold = []; }
    L = freshLocal(-1);
    try { if (location.hash) history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    mode = 'home';
    lastLobbyFeedback = null; connectionWasLost = false;
    const notice = document.getElementById('connectionNotice'); if (notice) notice.remove();
    const moNotice = document.getElementById('moNotice'); if (moNotice) { clearTimeout(moNotice.timer); moNotice.remove(); }
    render();
  }

  // ---------- ključ sobe: dio pozivnice (#KOD-ključ) ----------
  let HOST_RS = null, PLAYER_RS = null;
  const okRS = (t) => typeof t === 'string' && /^[A-Za-z0-9_-]{22}$/.test(t);
  const joinHash = (code) => '#' + code + (HOST_RS ? '-' + HOST_RS : '');
  function rememberRS(code, rs) { try { if (okRS(rs)) sessionStorage.setItem('mz_rs_' + code, rs); } catch (e) {} }
  // jedino mjesto za slanje serveru (igra s više uređaja ide samo preko servera)
  function netSend(m) { if (cloudSession) cloudSession.send(m); }

  // ---------- domaćin (TV) ----------
  function startHost() {
    if (cloudEnabled()) return startCloudRoom(false, store.get('mz_name') || 'Domaćin');
    mode = 'host'; game = null; hostErr = 'Igra s više uređaja radi samo u online verziji igre.'; render();
  }
  // Pitanja (data/questions.js) postoje samo u lokalnom razvoju i testovima (lokalni demo); online ih ima samo server.
  let dataPromise = null;
  function ensureData() {
    if (typeof DATA !== 'undefined') return Promise.resolve();
    if (!dataPromise) dataPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'data/questions.js';
      s.onload = () => (typeof DATA !== 'undefined' ? resolve() : reject(new Error('Pitanja nisu učitana')));
      s.onerror = () => reject(new Error('Pitanja nisu učitana'));
      document.head.appendChild(s);
    }).catch((e) => { dataPromise = null; throw e; });
    return dataPromise;
  }
  // Android: obnova online sobe nakon što sustav zatvori aplikaciju (zapis je zapis online sobe).
  let nativeRecoveryEnabled = false;
  function clearNativeRecovery() { try { localStorage.removeItem('mz_native_resume_v1'); } catch (e) {} }
  function saveGuestRecovery() { if (typeof cloudSession !== 'undefined' && cloudSession) saveCloudRecovery(); }
  function nativeRecoveryPause() { saveGuestRecovery(); }
  function nativeRecoveryReady() {
    if (nativeRecoveryEnabled) return;
    nativeRecoveryEnabled = true;
    clearNativeRecovery();   // stari zapis izravnog (P2P) načina više se ne koristi
    if (typeof cloudEnabled === 'function' && cloudEnabled()) { saveCloudRecovery(); restoreCloudRecovery(); }
  }
  // Resume immediately checks a closed channel; no reload or new player identity.
  function resumeConnection() {
    if (document.hidden) return;
    // A suspended gesture can lose its up/cancel event. Rebind the same local
    // effect progress instead of leaving its old captured pointer in charge.
    clearInputBindings();
    if (S && phoneShown()) phoneRender(true);
    if (typeof cloudSession !== 'undefined' && cloudSession) { cloudSession.check(true); return; }
    if (cloudEnabled()) restoreCloudRecovery();
  }
  // Što je ova večer već igrala (ključevi sadržaja) pamti se na uređaju domaćina da se pitanja ne vrate sljedeće večeri.
  const PLAYED_KEY = 'mz_played_v1';
  function loadPlayed() { try { const a = JSON.parse(localStorage.getItem(PLAYED_KEY)); return Array.isArray(a) ? a.filter((x) => typeof x === 'string').slice(-3000) : []; } catch (e) { return []; } }
  function rememberKeys(fresh) {
    try {
      if (!Array.isArray(fresh) || !fresh.length) return;
      const set = new Set(fresh);
      localStorage.setItem(PLAYED_KEY, JSON.stringify(loadPlayed().filter((x) => !set.has(x)).concat(fresh).slice(-3000)));
    } catch (e) { /* bez pamćenja igra radi kao prije */ }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') { clearInputBindings(); return; }
    resumeConnection();
  });

  // ---------- igra bez TV-a: domaćin igra s mobitela ----------
  function hostFormV() {
    if (cloudRetryV()) return;
    $app.className = 'screen phone';
    const name = store.get('mz_name') || '';
    SCENE.swap('<div class="logo"><span class="lt">Trivia</span><span class="lt">Tavern</span></div>' +
      '<form class="form pform" id="hform" autocomplete="off"><div class="p-title form-tt">Nova igra</div>' + (hostErr ? '<div class="err">' + esc(hostErr) + '</div>' : '') +
      '<div class="p-sub">Otvaraš sobu i igraš s ostalima, svatko na svom mobitelu.</div>' +
      '<div><label for="hname">Tvoje ime</label><input id="hname" maxlength="12" value="' + esc(name) + '" placeholder="npr. Mateo" autocomplete="off"></div>' +
      '<button class="btn" type="submit">Otvori sobu</button><button class="home-link" type="button" id="back">Natrag</button></form>', true, 'hostform');
    document.getElementById('hform').onsubmit = (e) => {
      e.preventDefault();
      const n = document.getElementById('hname').value.trim();
      if (!n) { hostErr = 'Upiši svoje ime.'; return hostFormV(); }
      startHostPhone(n);
    };
    bind('back', () => { homeReturn = 'play'; reset(); });   // natrag u izbornik „Igraj”, ne na prvi ekran
  }
  function startHostPhone(name) {
    store.set('mz_name', name);
    if (cloudEnabled()) return startCloudRoom(true, name);
    hostErr = 'Igra s više uređaja radi samo u online verziji igre.'; mode = 'hostform'; render();
  }

  // ---------- demo: ti + botovi na jednom uređaju ----------
  function startDemo() {
    if (cloudEnabled()) return startCloudRoom(true, store.get('mz_name') || 'Ti', 3);
    clearCloudRecovery(); closeCloud();
    mode = 'demo'; demoView = 'phone'; S = null; lastSig = ''; L = freshLocal(-1);
    keepAwake();
    ensureData().then(startDemoNow, () => { if (mode === 'demo') { mode = 'home'; render(); } });
  }
  function startDemoNow() {
    if (mode !== 'demo') return;
    game = createGame({ code: 'DEMO', noTv: true, onChange: () => { applyState(Object.assign(game.view(), { pv: game.priv(PID) })); if (demoView === 'tv') render(); } });
    const name = store.get('mz_name') || 'Ti';
    game.addPlayer(PID, name, myAv, false);
    game.setBots(3);
    render();
  }

  // ---------- igrač (mobitel) ----------
  function joinGame(code, name) {
    if (cloudEnabled()) {
      // A typed code must not reuse an old invite secret when room codes recycle.
      // Only the current full invitation supplies a secret; recovery has its own record.
      const invite = (location.hash || '').match(/^#([A-Za-z]{4})-([A-Za-z0-9_-]{22})$/);
      const secret = invite && invite[1].toUpperCase() === code ? invite[2] : null;
      store.set('mz_name', name); S = null; PV = null; game = null; lastSig = ''; L = freshLocal(-1);
      diagnostic('join_started');
      return connectCloud({ code, secret, role: 'player', name }, true);
    }
    pcode = code; pname = name; perr = 'Igra s više uređaja radi samo u online verziji igre.'; mode = 'join'; render();
  }
  function failJoin(msg) {
    diagnostic('join_failed');
    clearNativeRecovery();
    perr = msg; mode = 'join';
    render();
  }

  function checkConnection() {
    if (typeof cloudSession !== 'undefined' && cloudSession && document.visibilityState === 'visible') cloudSession.check();
  }
  window.addEventListener('online', resumeConnection);
  window.addEventListener('offline', () => {
    if (!['player', 'hostp', 'host'].includes(mode)) return;
    diagnostic('connection_lost'); connectionWasLost = true;
    netNote = 'Nema internetske veze. Čekam povratak mreže…';
    if (phoneShown()) phoneRender(true); else render();
  });
  setInterval(checkConnection, 3000);

  window.addEventListener('pageshow', resumeConnection);
  window.addEventListener('pagehide', () => { clearInputBindings(); saveGuestRecovery(); });

  // keepDraw: ekran se ne crta ponovno (pozivatelj sam mijenja što treba na mjestu, npr. „Nastavi” na ploči bodova)
  let keepDraw = false;
  function sendInput(inp) {
    AUDIO.play('confirm');
    inp.s = L.s;
    L.sent = inp; L.sentAt = Date.now(); L.lastRetryAt = L.sentAt; L.receiptRetries = 0;
    if (Number.isInteger(inp.c)) diagnostic('answer_sent');
    if (isLocalHost()) game.setInput(PID, inp);
    else netSend({ t: 'in', in: inp });
    if (keepDraw && S) { lastSig = phoneSig(S); return; }
    phoneRender(true);
  }
  function pactSend(a) {
    if (isLocalHost()) { if (game) game.pactAction(PID, a); }
    else netSend({ t: 'pa', a });
  }
  function chooseAvatar(i) {
    myAv = i; store.set('mz_av', String(i));
    if (isLocalHost()) game.setAvatar(PID, i);
    else netSend({ t: 'av', av: i });
  }

  const meOf = (d) => d && d.P.find((p) => p.id === PID);
  const PW_SHORT = { led: 'Zaledi protivniku odgovore.', sluz: 'Zalij protivniku ekran sluzi.', grick: 'Protivniku pojede dio slova.', bomba: 'Dodir bombe zaklanja ekran na 2 s.', dupli: 'Točan odgovor vrijedi duplo.', pola: 'Makni dva netočna odgovora.', stit: 'Napad na tebe u ovom pitanju vraća se napadaču.', utjeha: 'Netočno: +350. Bez odgovora: +0.', oklada: 'Oboje točno: bonus kao taj igrač.', zrcalo: 'Okreće odgovore naopako.', ples: 'Odgovori mijenjaju mjesta.', sapat: 'Tajno vidiš odabir mete.' };
  const pwDesc = (k, d) => (d && d.fin && k === 'dupli' ? ('Točan odgovor: +2 stepenice.') : PW_SHORT[k] || POWERS[k].d);
  const isLocalHost = () => mode === 'demo' || (mode === 'hostp' && !cloudSession);
  const phoneShown = () => mode === 'player' || mode === 'hostp' || (mode === 'demo' && demoView === 'phone');
  // značke uz ime (niz, kockica, ulog…): u zasebnom redu ispod imena, sve iste visine
  // oznake data-xt/data-xs, ne data-t: [data-t] su tipke za odabir mete moći (sendInput)
  const pxBadge = (cls, ic, t, txt) => '<button class="betb sh pxb' + cls + '" type="button" aria-label="' + esc(t + ': ' + txt) + '" data-xt="' + esc(t) + '" data-xs="' + esc(txt) + '">' + ic + '</button>';
  document.addEventListener('click', (e) => { const b = e.target && e.target.closest && e.target.closest('.pxb'); if (!b) return; AUDIO.play('tap');
    let el = document.getElementById('moNotice');
    if (!el) { el = document.createElement('div'); el.id = 'moNotice'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.innerHTML = '<b>' + esc(b.dataset.xt || '') + '</b><span>' + esc(b.dataset.xs || '') + '</span>';
    el.onclick = () => el.remove(); clearTimeout(el.timer); el.timer = setTimeout(() => el.remove(), 4500); });
  const nmBadges = (h) => h ? '<span class="nm-bs">' + h + '</span>' : '';
  // medalja po mjestu, ne po retku: s jednakim bodovima dva igrača imaju isto mjesto
  const rkCls = (n) => n <= 3 ? ' rk-m rk' + n : '';
  const bodWord = (n) => { const k = Math.abs(Math.round(n || 0)) % 100, j = k % 10; return k >= 11 && k <= 14 ? 'bodova' : j === 1 ? 'bod' : j >= 2 && j <= 4 ? 'boda' : 'bodova'; };
  const prevScore = (d, p) => p.sc - (p.g || 0) - (p.ub || 0) - (p.br || 0) - (p.rx || 0) - (p.tb || 0) - (p.kb || 0) - (p.ob || 0) - (p.tp != null ? p.tp : (d.tws ? (p.id === d.tws.t ? d.tws.a : p.id === d.tws.f ? -d.tws.a : 0) : 0));
  function miniBoard(d, gain) {
    const mob = phoneShown() ? moBadge(d) : null;
    const r = d.P.slice().sort((a, b) => b.sc - a.sc);
    const before = gain ? d.P.slice().sort((a, b) => prevScore(d, b) - prevScore(d, a)).map((p) => p.id) : [];
    const rk = r.map((p) => 1 + r.filter((q) => q.sc > p.sc).length);   // jednaki bodovi dijele mjesto (i medalju)
    return '<div class="mboard' + (gain ? '' : ' wide') + '">' + r.map((p, i) => { const bh = (mob && mob.pids.includes(p.id) ? '<button class="betb mob" type="button" aria-label="' + esc(rivalWhy(d) ? rivalWhy(d).join(': ') : d.mo.t + ' — ' + (d.mo.s || '')) + '">' + mob.html + '</button>' : '')
          // značke za bodove koji nisu u dobitku ili trebaju objašnjenje (v210): samo ikona, dodir otvori objašnjenje
          + (gain && p.sb && !(mob && mob.pids.includes(p.id) && /^STREAK/.test(d.mo.k || '')) ? pxBadge('', '<span class="fire" aria-hidden="true">🔥</span>', 'Niz ×' + (p.sn || 3), p.n + ': ' + (p.sn || 3) + (p.sn === 4 ? ' točna' : p.sn > 4 ? ' točnih' : ' točna') + ' zaredom, bonus +' + fmtN(p.sb) + ' ' + bodWord(p.sb) + '.') : '')
          + (gain && p.tp ? pxBadge(p.tp < 0 ? ' neg' : ' won', icImg('mask'), 'Pljačka', p.tp > 0 ? p.n + ': najbrži točan odgovor, +' + fmtN(p.tp) + ' ' + bodWord(p.tp) + ' od vodećeg.' : p.n + ': vodeći je opljačkan, −' + fmtN(-p.tp) + ' ' + bodWord(p.tp) + '.') : '')
          + (gain && p.ub ? pxBadge('', ICON.utjeha, 'Novčić utjehe', p.n + ': netočan odgovor, a ipak +' + fmtN(p.ub) + ' ' + bodWord(p.ub) + '.') : '')
          + (gain && p.ob ? pxBadge(' krb', ICON.oklada, 'Oklada uspjela', p.n + ': pogođena oklada na točan odgovor: +' + fmtN(p.ob) + ' ' + bodWord(p.ob) + '.') : '')
          + (gain && p.oq < 0 ? pxBadge(' krb neg', ICON.oklada, 'Oklada nije uspjela', p.n + ': oklada ovaj put ne donosi bodove.') : '')
          + (gain && p.br ? pxBadge(p.br < 0 ? ' neg' : ' won', icImg('dice'), p.br > 0 ? 'Ulog dobiven' : 'Ulog izgubljen', p.n + ': ulog na ovo pitanje ' + (p.br > 0 ? '+' : '−') + fmtN(Math.abs(p.br)) + ' ' + bodWord(p.br) + '.') : ''); return '<div class="rank-row' + rkCls(rk[i]) + (p.id === PID ? ' me' : '') + '" data-id="' + esc(p.id) + '" data-prev="' + (gain ? before.indexOf(p.id) : i) + '"><span class="pos">' + rk[i] + '.</span><span class="mini">' + (gain ? characterFrame(d, p) : avSvg(p.a, 'idle')) + '</span><span class="nm">' + esc(p.n) + (p.id === PID ? '<span class="you">Ti</span>' : '') + (gain ? '' : nmBadges(bh)) + '</span>' +
      (gain ? '<span class="gain' + ((p.g || p.ub) ? '' : ' zero') + (bh ? ' has-b' : '') + '">+' + ((p.g || 0) + (p.ub || 0)) + nmBadges(bh) + '</span>' : '') + '<span class="sc"' + (gain ? ' data-ck="mb' + esc(p.id) + '" data-cu="' + prevScore(d, p) + '" data-to="' + p.sc + '" data-cud="' + (gain === true ? 450 : gain) + '" data-cdur="900"' : '') + '>' + p.sc + '</span></div>'; }).join('') + '</div>';
  }

  function applyState(d, resuming = false) {
    syncTitle();
    if (mode === 'player' && (!d || !Array.isArray(d.P) || !d.P.some(p => p.id === PID))) return;
    if (!S && mode === 'player') diagnostic('joined');
    if (connectionWasLost) { diagnostic('connection_restored'); connectionWasLost = false; netNote = ''; connectionNotice(); }
    if (L.sent && Number.isInteger(L.sent.c) && d.s === L.s && d.P.some(p => p.id === PID && p.ok) && !L.receiptConfirmed) { diagnostic('answer_confirmed'); L.receiptConfirmed = true; }
    lastStateAt = Date.now();
    if (d && 'pv' in d) PV = d.pv || null;
    if (mode === 'player' && (!d || !Array.isArray(d.P) || !d.P.some(p => p.id === PID))) return;
    const t = Date.now();
    if (resuming && S && d.s === L.s) {
      clockEnds = t + d.ms; clockDur = d.dur;
      L.expiredPresentation = false;
    }
    if (!S || d.s !== L.s) {
      clearInputBindings();
      stopFxTimer(); cancelBombs();
      L = freshLocal(d.s);
      restorePartialProgress(d);
      clockEnds = t + d.ms; clockDur = d.dur;
      L.start = t - (d.dur - d.ms);
      const me = meOf(d);
      if ((d.ph === 'question' || d.ph === 'fq') && me && me.fx) {
        L.fxq = me.fx.filter((k) => k === 'led' || k === 'sluz'); L.fx = makeFx(L.fxq[0]);
        L.eat = me.fx.filter((k) => k === 'grick').length;
        const nb = me.fx.filter((k) => k === 'bomba').length * 5;   // 5 velikih, brzih bombi preko odgovora
        L.bombs = Array.from({ length: nb }, (_, i) => ({ x: 12 + Math.random() * 76, y: 15 + Math.random() * 70, vx: (Math.random() < 0.5 ? -1 : 1) * (21 + Math.random() * 21), vy: (Math.random() < 0.5 ? -1 : 1) * (15 + Math.random() * 18), on: true }));
      }
    }
    S = d; saveGuestRecovery(false); document.documentElement.dataset.ph = d.ph;
    if (phoneShown()) {
      const sig = phoneSig(d);
      if (sig !== lastSig || resuming) { lastSig = sig; phoneRender(false); } else krLive(d);
    }
  }
  function restorePartialProgress(d) {
    const progress = PV && PV.progress;
    if (!progress || progress.s !== d.s || progress.ph !== d.ph || L.s !== d.s || L.sent || L.partial || L.progressRestored) return;
    const r = progress.r;
    if (!Array.isArray(r)) return;
    const binary = () => r.every(x => x === 0 || x === 1);
    if (d.ph === 'sort') {
      if (!d.so || r.length !== d.so.it.length || !r.every(x => x === -1 || x === 0 || x === 1)) return;
      L.sortP = r.slice(); L.srtH = []; L.srtLock = false; L.srtCool = 0;
    } else if (d.ph === 'link') {
      if (!d.li || r.length !== d.li.L.length || !r.every(x => Number.isInteger(x) && x >= -1 && x < d.li.R.length)) return;
      L.linkP = r.slice();
    } else if (d.ph === 'order') {
      if (r.length !== 4 || !r.every(x => Number.isInteger(x) && x >= -1 && x < 4)) return;
      const used = r.filter(x => x >= 0).sort((a, b) => a - b);
      if (!used.every((x, i) => x === i)) return;
      L.ord = used.map(x => r.indexOf(x));
    } else if (d.ph === 'num') {
      return;   // pokušaje i povratnu informaciju Krčmareve procjene mobitel uvijek čita iz PV.nmF
    } else if (['hilo', 'blitz', 'rope'].includes(d.ph)) {
      const kind = { hilo: 'hl', blitz: 'bz', rope: 'rp' }[d.ph], list = d[kind] && d[kind].list;
      if (!list || r.length > list.length || !binary()) return;
      const ok = r.filter((v, i) => v === (kind === 'hl' ? list[i].w : list[i][1])).length;
      L[kind] = { i: r.length, r: r.slice(), fb: '', ok: kind === 'hl' ? 1 : ok, bad: r.length - ok, last: 1 };
    } else return;
    L.progressRestored = true;
    return true;
  }
  function privateViewSig(pv) {
    // Accepted-input acknowledgements do not replace a card mid-animation.
    return JSON.stringify(pv, (k, v) => k === 'progress' ? undefined : k === 'ms' ? Math.ceil(v / 1000) : v);
  }
  function phoneSig(d) {
    // na ploči bodova potvrda „spreman” (me.ok) ne crta ekran ponovno: tipka i broj spremnih mijenjaju se na mjestu (krLive)
    const me0 = meOf(d) || null, me = me0 && d.ph === 'reveal' && d.rw ? Object.assign({}, me0, { ok: 0 }) : me0;
    const roster = (d.ph === 'lobby' || d.ph === 'power' || d.ph === 'final') ? d.P.map((p) => [p.id, p.n, p.a, p.c])
      : (d.ph === 'vote' || d.ph === 'voteResult') ? d.P.map((p) => [p.id, p.a, p.vt]) : ['question', 'fq', 'howto', 'fstart', 'tstart'].includes(d.ph) ? d.P.map((p) => [p.id, p.a, p.ok, p.c]) : null;
    return JSON.stringify([PV ? privateViewSig(PV) : 0, d.bt ? d.bt.id : 0, d.ph, d.s, me, d.cats, d.cw, d.q, d.so, d.li, d.cor, d.win, d.it, d.ev, roster, d.mo, d.du, d.ht, d.or, d.hl ? 1 : 0, d.bz ? 1 : 0, d.mj, d.ul, d.rw || 0, d.lc || 0, d.rp ? [d.rp.pa, d.rp.pb] : 0, d.readyIntro || false, d.opt || 0]);
  }

  // ---------- efekti moći ----------
  function makeFx(k) {
    if (!k) return null;
    if (k === 'led') return { k, hits: 0, need: 7 };
    if (k === 'sluz') return { k, cells: new Array(48).fill(1), left: 48 };
    if (k === 'grick') return { k, bugs: Array.from({ length: 5 }, () => ({ x: 10 + Math.random() * 80, y: 12 + Math.random() * 76, on: true })) };
    if (k === 'bomba') return { k, taps: 0, need: 4, ends: Date.now() + 5000, boom: false };
    return null;
  }
  function stopFxTimer() { if (L && L.fxTimer) { clearInterval(L.fxTimer); L.fxTimer = null; } }
  function cancelBombs() { if (L && L.bombRaf) { cancelAnimationFrame(L.bombRaf); L.bombRaf = 0; } }
  let fxCleanup = null;
  let gestureCleanup = null;
  let phoneInputEpoch = 0;
  function clearInputBindings() {
    phoneInputEpoch++;
    const cleanup = gestureCleanup; gestureCleanup = null;
    if (cleanup) cleanup();
    clearFxBinding();
  }
  function clearFxBinding() {
    const cleanup = fxCleanup; fxCleanup = null;
    if (cleanup) cleanup();
  }
  function questionExpired() {
    return S && ['question', 'fq'].includes(S.ph) && clockDur > 0 && Date.now() >= clockEnds;
  }
  function fxDone(expected = L.fx, local = L) {
    // Queued pointer events can outlive a replaced surface or even this round.
    if (!expected || L !== local || L.fx !== expected) return;
    clearFxBinding();
    stopFxTimer();
    L.fxq.shift();
    L.fx = makeFx(L.fxq[0]);
    HAPTIC.impact();
    // odgovori ostaju zaključani kratko vrijeme da se zadnji dodir ne pretvori u odgovor
    L.lockUntil = Date.now() + 400;
    const s0 = L.s;
    setTimeout(() => { if (L === local && L.s === s0) phoneRender(true); }, 420);
    phoneRender(true);
  }
  const FX_LABEL = { led: 'Zaleđen si! Tapkaj da razbiješ led', sluz: 'Sluz! Obriši je prstom' };
  // grickalice: dio slova u odgovorima je pojeden (isti za cijelo pitanje)
  function optText(o, i) {
    if (!L.eat) return esc(o);
    let seed = (L.s * 97 + i * 131 + 7) >>> 0;
    const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return (seed >>> 8) / 16777216; };
    const chars = Array.from(o), idx = chars.map((c, j) => (/\S/.test(c) ? j : -1)).filter((j) => j >= 0);
    const frac = Math.min(0.7, 0.4 + 0.15 * (L.eat - 1));
    const n = Math.max(1, Math.round(idx.length * frac));
    const gone = new Set();
    while (gone.size < Math.min(n, idx.length)) gone.add(idx[Math.floor(rnd() * idx.length)]);
    let k = 0;
    return chars.map((c, j) => (gone.has(j) ? '<span class="bite" style="animation-delay:calc(' + (150 + (k++) * 60) + 'ms - var(--pel, 0ms))">' + esc(c) + '</span>' : esc(c))).join('') +
      '<span class="eater" aria-hidden="true">' + bugSvg + '</span>';
  }
  function bombLayer() {
    if (!L.bombs || !L.bombs.some((b) => b.on) || L.fx) return '';
    return '<div class="bomb-layer" id="bombs">' + L.bombs.map((b, i) => (b.on ? '<button class="fly-bomb" data-bi="' + i + '" style="transform:translate(' + b.x + 'cqw,' + b.y + 'cqh)" aria-label="Bomba, ne diraj!">' + bombSvg + '</button>' : '')).join('') + '</div>';
  }
  function boomCover() { const left = (L.boomUntil || 0) - Date.now(); return left > 0 ? '<div class="boom-cover" style="--bel:' + Math.round(2000 - left) + 'ms"><b>BUM!</b></div>' : ''; }
  function bindBombs() {
    const layer = document.getElementById('bombs');
    if (!layer) return;
    const local = L;
    layer.querySelectorAll('[data-bi]').forEach((b) => {
      b.onpointerdown = (e) => {
        e.preventDefault(); e.stopPropagation();
        if (L !== local || questionExpired()) return;
        const bomb = local.bombs && local.bombs[+b.dataset.bi]; if (!bomb || !bomb.on) return;
        bomb.on = false; local.boomUntil = Date.now() + 2000;
        AUDIO.play('powerBomb'); HAPTIC.bomb();
        const s0 = local.s; setTimeout(() => { if (L === local && local.s === s0) phoneRender(true); }, 2050);
        phoneRender(true);
      };
    });
    if (local.bombRaf || isReducedMotion()) return;
    let last = performance.now();
    const step = (now) => {
      if (L !== local) { local.bombRaf = 0; return; }
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const lay = document.getElementById('bombs');
      if (!lay || !local.bombs) { local.bombRaf = 0; return; }
      for (const el of lay.querySelectorAll('[data-bi]')) {
        const b = local.bombs[+el.dataset.bi];
        if (!b) continue;
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.x < 8 || b.x > 92) { b.vx *= -1; b.x = Math.max(8, Math.min(92, b.x)); }
        if (b.y < 10 || b.y > 90) { b.vy *= -1; b.y = Math.max(10, Math.min(90, b.y)); }
        el.style.transform = 'translate(' + b.x.toFixed(2) + 'cqw,' + b.y.toFixed(2) + 'cqh)';
      }
      local.bombRaf = requestAnimationFrame(step);
    };
    local.bombRaf = requestAnimationFrame(step);
  }
  function fxHtml(fx) {
    if (!fx) return '';
    const label = '<div class="fx-label">' + FX_LABEL[fx.k] + '</div>';
    if (fx.k === 'led') {
      const crack = Math.min(1, fx.hits / fx.need);
      let lines = '';
      for (let i = 0; i < fx.hits; i++) {
        const x = 15 + ((i * 37) % 70), y = 20 + ((i * 53) % 60);
        lines += '<path' + (i === fx.hits - 1 ? ' class="new"' : '') + ' d="M' + x + ' ' + y + 'l' + (8 + i) + ' ' + (10 - i) + 'l-6 ' + (12 + i) + 'M' + x + ' ' + y + 'l-' + (10 + i) + ' 6" stroke="#fff" stroke-width="1.4" fill="none"/>';
      }
      return '<div class="fx fx-led' + (fx.hits ? '' : ' in') + '" id="fx" style="opacity:' + (1 - crack * 0.35) + '">' + label +
        '<svg class="cracks" viewBox="0 0 100 100" preserveAspectRatio="none">' + lines + '</svg><div class="ice-txt">' + (fx.need - fx.hits) + '</div></div>';
    }
    if (fx.k === 'sluz') {
      let cells = '';
      fx.cells.forEach((on) => { cells += '<div class="cell' + (on ? '' : ' gone') + '"></div>'; });
      return '<div class="fx fx-sluz" id="fx" style="grid-template-columns:repeat(6,1fr);grid-template-rows:repeat(8,1fr)">' + label + cells + '</div>';
    }
    if (fx.k === 'grick') {
      let bugs = '';
      fx.bugs.forEach((b, i) => { if (b.on) bugs += '<button class="bug" data-b="' + i + '" style="left:' + b.x + '%;top:' + b.y + '%" aria-label="Zgnječi bubicu">' + bugSvg + '</button>'; });
      return '<div class="fx fx-grick" id="fx">' + label + bugs + '</div>';
    }
    if (fx.k === 'bomba') {
      const left = Math.max(0, Math.ceil((fx.ends - Date.now()) / 1000));
      return '<div class="fx fx-bomba' + (fx.boom ? ' boom' : '') + '" id="fx">' + label +
        (fx.boom ? '' : '<button class="bomb-btn" id="bomb" aria-label="Odbaci bombu">' + bombSvg + '</button><div class="bomb-num" id="bombnum">' + left + '</div>') + '</div>';
    }
    return '';
  }
  function bindFx() {
    clearFxBinding();
    const el = document.getElementById('fx');
    const fx = L.fx;
    if (!el || !fx) return;
    const local = L;
    let disposed = false, pointerId = null;
    const active = () => !disposed && L === local && L.fx === fx && el.isConnected && !questionExpired();
    const release = () => {
      const id = pointerId; pointerId = null;
      if (id !== null) { try { if (el.hasPointerCapture(id)) el.releasePointerCapture(id); } catch (e) {} }
    };
    fxCleanup = () => {
      disposed = true;
      el.onpointerdown = el.onpointermove = el.onpointerup = el.onpointercancel = el.onlostpointercapture = null;
      el.querySelectorAll('button').forEach(b => { b.onpointerdown = null; });
      release();
    };
    if (fx.k === 'led') {
      el.onpointerdown = (e) => {
        if (!active()) return;
        e.preventDefault();
        fx.hits++;
        SFX.play('crack');
        HAPTIC.tap();
        if (fx.hits >= fx.need) return fxDone(fx, local);
        el.outerHTML = fxHtml(fx); bindFx();
        const n = document.getElementById('fx'); if (n) n.classList.add('shake');
      };
    } else if (fx.k === 'sluz') {
      const cells = el.querySelectorAll('.cell');
      let lx = null, ly = null;
      const hit = (px, py) => {
        const cx = Math.floor(px), cy = Math.floor(py);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          const x = cx + dx, y = cy + dy;
          if (x < 0 || x > 5 || y < 0 || y > 7) continue;
          const i = y * 6 + x;
          if (fx.cells[i]) { fx.cells[i] = 0; fx.left--; if (cells[i]) cells[i].classList.add('gone'); if (fx.left % 7 === 0) SFX.play('splat'); }
        }
      };
      const wipe = (e) => {
        if (!active()) return;
        const r = el.getBoundingClientRect();
        if (!(r.width > 0 && r.height > 0) || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
        const px = Math.max(0, Math.min(5.999, ((e.clientX - r.left) / r.width) * 6));
        const py = Math.max(0, Math.min(7.999, ((e.clientY - r.top) / r.height) * 8));
        if (!Number.isFinite(px) || !Number.isFinite(py)) return;
        if (lx === null) hit(px, py);
        else { const n = Math.min(32, Math.max(1, Math.ceil(Math.hypot(px - lx, py - ly) / 0.5))); for (let k = 1; k <= n; k++) hit(lx + (px - lx) * k / n, ly + (py - ly) * k / n); }
        lx = px; ly = py;
        if (fx.left <= 10) { fx.cells.fill(0); fx.left = 0; cells.forEach((c) => c.classList.add('gone')); fxDone(fx, local); }
      };
      el.onpointerdown = (e) => {
        if (!active() || e.button > 0) return;
        release();   // zaglavljen prst (izgubljen pointerup, npr. na iOS-u) ne smije zauvijek blokirati brisanje
        e.preventDefault(); pointerId = e.pointerId; lx = ly = null;
        try { el.setPointerCapture(pointerId); } catch (er) {}
        wipe(e);
      };
      el.onpointermove = (e) => { if (e.pointerId === pointerId) wipe(e); };
      const end = (e) => { if (e.pointerId === pointerId) { release(); lx = ly = null; } };
      el.onpointerup = el.onpointercancel = end;
      el.onlostpointercapture = (e) => { if (e.pointerId === pointerId) { pointerId = null; lx = ly = null; } };
    } else if (fx.k === 'grick') {
      el.querySelectorAll('.bug').forEach((b) => {
        b.onpointerdown = (e) => {
          if (!active()) return;
          e.preventDefault(); e.stopPropagation();
          fx.bugs[+b.dataset.b].on = false; b.remove(); SFX.play('squish');
          HAPTIC.confirm();
          if (!fx.bugs.some((x) => x.on)) fxDone(fx, local);
        };
      });
      el.onpointerdown = (e) => e.preventDefault();
      if (!L.fxTimer && !isReducedMotion()) L.fxTimer = setInterval(() => {
        const f = L.fx; if (!f || f.k !== 'grick') return stopFxTimer();
        $app.querySelectorAll('.bug').forEach((b) => {
          const bug = f.bugs[+b.dataset.b]; if (!bug) return;
          bug.x = Math.max(8, Math.min(92, bug.x + (Math.random() - 0.5) * 30));
          bug.y = Math.max(10, Math.min(90, bug.y + (Math.random() - 0.5) * 30));
          b.style.left = bug.x + '%'; b.style.top = bug.y + '%';
        });
      }, 700);
    } else if (fx.k === 'bomba') {
      el.onpointerdown = (e) => e.preventDefault();
      const btn = document.getElementById('bomb');
      if (btn) btn.onpointerdown = (e) => {
        if (!active()) return;
        e.preventDefault(); e.stopPropagation();
        fx.taps++;
        if (fx.taps >= fx.need) { fx.boom = false; return fxDone(fx, local); }
        btn.style.transform = 'scale(' + (1 - fx.taps * 0.12) + ') rotate(' + (fx.taps * 25) + 'deg)';
      };
      if (!L.fxTimer) L.fxTimer = setInterval(() => {
        const f = L.fx; if (!f || f.k !== 'bomba') return stopFxTimer();
        const left = f.ends - Date.now();
        const n = document.getElementById('bombnum');
        if (n) n.textContent = Math.max(0, Math.ceil(left / 1000));
        if (left <= 0 && !f.boom) {
          f.boom = true; stopFxTimer(); AUDIO.play('powerBomb');
          HAPTIC.bomb();
          phoneRender(true);
          setTimeout(() => { if (L.fx === f && L === local) fxDone(f, local); }, 900);
        }
      }, 150);
    }
  }

  // ---------- zajednički dijelovi ----------
  const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  const byScore = (P) => P.slice().sort((a, b) => b.sc - a.sc);
  const nameOf = (d, id) => { const p = d.P.find((x) => x.id === id); return p ? p.n : '?'; };
  const avOf = (d, id) => { const p = d.P.find((x) => x.id === id); return p ? p.a : 0; };
  function timerNow() { const ms = Math.max(0, clockEnds - Date.now()); return { ms, fr: clockDur ? Math.max(0, Math.min(1, ms / clockDur)) : 1 }; }
  function timerHtml(urgentAt) { const t = timerNow(), u = urgentAt || 3000; return '<div class="timer' + (clockDur && t.ms <= u ? ' urgent' : '') + '" id="timer" data-u="' + u + '"><div id="tbar" data-lv="' + (t.fr > 0.5 ? 'g' : t.fr > 0.2 ? 'a' : 'r') + '" style="width:' + (t.fr * 100).toFixed(2) + '%"></div></div>'; }
  // TV dok se čeka: koliko ih je odgovorilo, tko je bio prvi (kako je TV vidio) i na koga se još čeka. Ne otkriva ničiji odgovor.
  let tvFirst = { s: -1, id: null };
  function tvWait(d) {
    const ps = d.P.filter((p) => p.c), done = ps.filter((p) => p.ok), left = ps.filter((p) => !p.ok);
    if (tvFirst.s !== d.s) tvFirst = { s: d.s, id: null };
    if (!tvFirst.id && done.length === 1) tvFirst.id = done[0].id;
    if (ps.length < 2) return '<div class="tv-wait"></div>';
    const first = tvFirst.id && done.length < ps.length ? '<span class="tw-first">' + icImg('bolt') + ' Prvi: ' + esc(nameOf(d, tvFirst.id)) + '</span>' : '';
    const rest = !left.length ? '<span class="tw-all">Svi su odgovorili!</span>' : '';
    return '<div class="tv-wait" aria-live="polite"><span class="tw-count" data-bk="twc" data-bv="' + done.length + '">Odgovorilo ' + done.length + '/' + ps.length + '</span>' + first + rest + '</div>';
  }
  function lineup(d, opts) {
    opts = opts || {};
    return '<div class="lineup">' + d.P.map((p) => {
      let badge = '';
      if (opts.check && p.ok) badge = '<span class="badge" data-bk="ok' + esc(p.id) + '" data-bv="1">✓</span>';
      if (opts.gain && (p.g || p.ub)) badge = '<span class="badge gain">+' + ((p.g || 0) + (p.ub || 0)) + '</span>';
      const fx = opts.fx && p.fx ? p.fx.map((k) => ICON[k]).join('') : '';
      const extra = (opts.fx && p.sh ? '<img class="ic" src="ui/ic-shield.webp" alt="" draggable="false">' : '') + (opts.fx && p.d ? ICON.dupli : '') + (opts.fx && p.uc ? ICON.utjeha : '');
      const mood = opts.mood ? opts.mood(p) : (p.fx && opts.fx ? 'shocked' : '');
      return '<div class="who' + (p.c ? '' : ' off') + '">' + badge +
        '<div class="fxrow">' + fx + extra + '</div><div class="bob" style="width:100%">' + (opts.mood ? avSvg(p.a, mood) : characterFrame(d, p)) + '</div>' +
        '<div class="nm">' + esc(p.n) + '</div><div class="sc"' + (opts.gain && (p.g || p.ub) ? ' data-ck="lu' + esc(p.id) + '" data-cu="' + (p.sc - (p.g || 0) - (p.ub || 0)) + '" data-to="' + p.sc + '" data-cud="700" data-cdur="900"' : '') + '>' + p.sc + '</div></div>';
    }).join('') + '</div>';
  }
  function evHtml(d) {
    if (!d.ev || !d.ev.length) return '';
    return '<div class="events">' + d.ev.map((e) => {
      if (e.t) return '<span class="ev' + (e.b ? ' blocked' : '') + '"><span class="mini">' + avSvg(avOf(d, e.f), 'attack') + '</span>' + esc(nameOf(d, e.f)) + ' ' + ICON[e.p] + ' ' + esc(nameOf(d, e.t)) + (e.cap ? ' (limit napada)' : e.b ? ' <img class="ic" src="ui/ic-shield.webp" alt="" draggable="false">' + (e.rb && !e.fz ? ' ↩ ' + esc(nameOf(d, e.f)) : '') : '') + '</span>';
      return '<span class="ev buff"><span class="mini">' + avSvg(avOf(d, e.f)) + '</span>' + esc(nameOf(d, e.f)) + ' ' + ICON[e.p] + '</span>';
    }).join('') + '</div>';
  }

  // ---------- prikaz bacanja moći (između odabira moći i pitanja) ----------
  function castHtml(d) {
    const actors = d.P.map((p) => '<div class="cact" data-id="' + esc(p.id) + '"><div class="cfig idle">' + avSvg(p.a, 'idle') + '</div>' +
      '<div class="cshield"></div><div class="cbadges"></div><div class="cnm">' + esc(p.n) + '</div></div>').join('');
    return '<div class="cast" id="castStage"><canvas class="cast-cv"></canvas><div class="cast-banner" id="castBanner"></div>' +
      '<div class="cast-row" style="--n:' + d.P.length + ';--c:' + (d.P.length <= 3 ? d.P.length : Math.ceil(d.P.length / 2)) + '">' + actors + '</div></div>';
  }

  const CAST = (() => {
    let run = 0, fx = [], cv = null, ctx = null, stage = null, W = 1, H = 1, last = 0, looping = false, ro = null;
    const SND = { utjeha: 'correct', oklada: 'correct', copy: 'pop', led: 'freeze', sluz: 'splat', grick: 'squish', bomba: 'zap', dupli: 'correct', pola: 'pop', stit: 'step', zrcalo: 'pop', ples: 'whoosh', sapat: 'pop' };
    const COL = { utjeha: '#f0c66a', oklada: '#f0c66a', copy: '#c8a8f0', led: '#bcdbe6', sluz: '#a8c46a', grick: '#e0b07a', bomba: '#e8a55a', dupli: '#f0c66a', pola: '#f1dcb0', stit: '#9cc7a4', zrcalo: '#a8d4e8', ples: '#e06c65', sapat: '#b9d0d8' };
    const S = () => W / 960;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    function fit() {
      if (!stage || !cv) return;
      const r = stage.getBoundingClientRect(), dp = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      cv.width = W * dp; cv.height = H * dp; ctx.setTransform(dp, 0, 0, dp, 0, 0);
    }
    function loop(now) {
      if (!stage || !document.body.contains(stage)) { if (ro) { ro.disconnect(); ro = null; } looping = false; fx = []; return; }
      const dt = Math.min(50, now - last); last = now;
      ctx.clearRect(0, 0, W, H);
      fx = fx.filter((e) => {
        try { e.step(dt); if (!e.dead) e.draw(ctx); } catch (err) { e.dead = 1; }
        return !e.dead;
      });
      requestAnimationFrame(loop);
    }
    function pt(el, fx_, fy) { const s = stage.getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: r.left - s.left + r.width * fx_, y: r.top - s.top + r.height * fy }; }

    // ----- čestice -----
    function particle(o) {
      const p = Object.assign({ vx: 0, vy: 0, g: 0, life: 600, t: 0, size: 4, color: '#fff', shape: 'dot', rot: 0, vr: 0 }, o);
      p.step = function (dt) { this.t += dt; this.x += this.vx * dt / 16; this.y += this.vy * dt / 16; this.vy += this.g * dt / 16; this.rot += this.vr * dt / 16; if (this.t > this.life) this.dead = 1; };
      p.draw = function (c) {
        const k = 1 - this.t / this.life, s = this.size * S();
        c.save(); c.globalAlpha = Math.max(0, k); c.translate(this.x, this.y); c.rotate(this.rot);
        c.fillStyle = this.color; c.strokeStyle = this.color;
        if (this.shape === 'flake') { c.lineWidth = 1.6 * S(); for (let i = 0; i < 3; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(-s, 0); c.lineTo(s, 0); c.stroke(); } }
        else if (this.shape === 'shard') { c.beginPath(); c.moveTo(s * 1.6, 0); c.lineTo(0, s * 0.5); c.lineTo(-s, 0); c.lineTo(0, -s * 0.5); c.fill(); }
        else if (this.shape === 'spark') c.fillRect(-s * 1.8, -s * 0.25, s * 3.6, s * 0.5);
        else if (this.shape === 'star') { c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.45 : s * 1.2, a = i * Math.PI / 5; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); }
        else { c.beginPath(); c.arc(0, 0, s * (0.4 + 0.6 * k), 0, 7); c.fill(); }
        c.restore();
      };
      fx.push(p);
    }
    function burst(x, y, n, opt) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 7, v = (opt.v || 6) * (0.4 + Math.random());
        particle(Object.assign({ x, y, vx: Math.cos(a) * v * S(), vy: Math.sin(a) * v * S() - (opt.up || 0) * S(), rot: a, vr: (Math.random() - 0.5) * 0.3, life: 400 + Math.random() * 500, size: 3 + Math.random() * 5 }, opt));
      }
    }

    // ----- crtanje projektila -----
    function drawShard(c, x, y, ang) {
      const s = 24 * S(); c.save(); c.translate(x, y); c.rotate(ang); c.shadowColor = '#9fe7ff'; c.shadowBlur = 22;
      const g = c.createLinearGradient(-s, 0, s * 1.4, 0); g.addColorStop(0, '#2f8fd8'); g.addColorStop(0.6, '#9fe7ff'); g.addColorStop(1, '#fff');
      c.fillStyle = g; c.beginPath(); c.moveTo(s * 1.5, 0); c.lineTo(s * 0.3, s * 0.45); c.lineTo(-s, s * 0.25); c.lineTo(-s * 0.7, 0); c.lineTo(-s, -s * 0.25); c.lineTo(s * 0.3, -s * 0.45); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.moveTo(s * 1.3, 0); c.lineTo(s * 0.2, -s * 0.3); c.lineTo(-s * 0.4, -s * 0.05); c.fill(); c.restore();
    }
    function drawBlob(c, x, y, ang, k) {
      const s = 22 * S(), wob = Math.sin(k * 30) * 0.12; c.save(); c.translate(x, y); c.rotate(ang); c.scale(1.15 + wob, 0.9 - wob);
      c.shadowColor = '#8be04a'; c.shadowBlur = 18;
      const g = c.createRadialGradient(-s * 0.3, -s * 0.35, s * 0.1, 0, 0, s); g.addColorStop(0, '#e2ffb0'); g.addColorStop(0.5, '#7ed63b'); g.addColorStop(1, '#2f8a0c');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, s, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-s * 0.35, -s * 0.35, s * 0.25, s * 0.15, -0.5, 0, 7); c.fill(); c.restore();
    }
    function drawBug(c, x, y, ang, sc) {
      const s = 9 * S() * (sc || 1); c.save(); c.translate(x, y); c.rotate(ang);
      c.strokeStyle = '#3a2008'; c.lineWidth = 1.6 * S();
      const leg = Math.sin(performance.now() / 40) * 0.25;
      for (const sy of [-1, 1]) for (const lx of [-0.5, 0, 0.5]) { c.beginPath(); c.moveTo(lx * s, 0); c.lineTo(lx * s + leg * s, sy * s * 1.1); c.stroke(); }
      c.fillStyle = 'rgba(220,240,255,.55)';
      const fl = Math.abs(Math.sin(performance.now() / 25));
      c.beginPath(); c.ellipse(-s * 0.1, -s * 0.6, s * 0.7, s * 0.35 * fl + 1, -0.4, 0, 7); c.fill();
      c.beginPath(); c.ellipse(-s * 0.1, s * 0.6, s * 0.7, s * 0.35 * fl + 1, 0.4, 0, 7); c.fill();
      c.fillStyle = '#8a5424'; c.beginPath(); c.ellipse(-s * 0.2, 0, s * 0.85, s * 0.6, 0, 0, 7); c.fill();
      c.fillStyle = '#4a2b10'; c.beginPath(); c.arc(s * 0.7, 0, s * 0.45, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(s * 0.85, -s * 0.18, s * 0.16, 0, 7); c.arc(s * 0.85, s * 0.18, s * 0.16, 0, 7); c.fill();
      c.restore();
    }
    function drawSwarm(c, x, y, ang, k) {
      for (let i = 0; i < 7; i++) {
        const ph = i * 0.9, r = (10 + i * 3) * S();
        drawBug(c, x + Math.cos(k * 18 + ph) * r - Math.cos(ang) * i * 7 * S(), y + Math.sin(k * 22 + ph) * r - Math.sin(ang) * i * 7 * S(), ang + Math.sin(k * 20 + i) * 0.6, 0.8 + (i % 3) * 0.15);
      }
    }
    function drawBomb(c, x, y, ang, k) {
      const s = 22 * S(); c.save(); c.translate(x, y); c.rotate(k * 9);
      const g = c.createRadialGradient(-s * 0.35, -s * 0.35, s * 0.1, 0, 0, s); g.addColorStop(0, '#70708c'); g.addColorStop(0.55, '#23232f'); g.addColorStop(1, '#08080d');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, s, 0, 7); c.fill();
      c.fillStyle = '#555'; c.fillRect(s * 0.45, -s * 1.05, s * 0.5, s * 0.45);
      c.strokeStyle = '#d99a35'; c.lineWidth = 2.5 * S(); c.beginPath(); c.moveTo(s * 0.7, -s * 1.05); c.quadraticCurveTo(s * 1.1, -s * 1.6, s * 1.4, -s * 1.3); c.stroke();
      c.restore();
      const a = k * 9, fxp = x + Math.cos(a) * s * 1.4 - Math.sin(a) * -s * 1.3, fyp = y + Math.sin(a) * s * 1.4 + Math.cos(a) * -s * 1.3;
      particle({ x: fxp, y: fyp, vx: (Math.random() - 0.5) * 3 * S(), vy: (Math.random() - 0.5) * 3 * S(), life: 300, size: 2.5, color: Math.random() < 0.5 ? '#ffcf4a' : '#ff7a2e' });
    }
    function drawMirror(c, x, y, ang, k) {
      const s = 22 * S(); c.save(); c.translate(x, y); c.rotate(ang + k * Math.PI * 2);
      c.shadowColor = '#a8d4e8'; c.shadowBlur = 20;
      const g = c.createLinearGradient(-s, -s, s, s); g.addColorStop(0, '#eef9ff'); g.addColorStop(0.45, '#a8d4e8'); g.addColorStop(1, '#4c7e96');
      c.fillStyle = g; c.strokeStyle = '#ffffff'; c.lineWidth = 2 * S();
      c.beginPath(); c.moveTo(0, -s * 1.15); c.lineTo(s * 0.8, 0); c.lineTo(0, s * 1.15); c.lineTo(-s * 0.8, 0); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.moveTo(-s * 0.35, -s * 0.25); c.lineTo(0, -s * 0.85); c.lineTo(s * 0.2, -s * 0.25); c.closePath(); c.fill();
      c.restore();
    }
    function drawPles(c, x, y, ang, k) {
      const s = 21 * S(); c.save(); c.translate(x, y); c.rotate(k * Math.PI * 5);
      c.shadowColor = '#e06c65'; c.shadowBlur = 18;
      c.strokeStyle = '#ffd36a'; c.fillStyle = '#e06c65'; c.lineWidth = 3 * S(); c.lineCap = 'round';
      for (let i = 0; i < 2; i++) {
        c.save(); c.rotate(i * Math.PI);
        c.beginPath(); c.arc(0, 0, s * 0.72, -0.3, Math.PI * 0.82); c.stroke();
        c.beginPath(); c.moveTo(-s * 0.92, s * 0.38); c.lineTo(-s * 0.42, s * 0.08); c.lineTo(-s * 0.32, s * 0.66); c.closePath(); c.fill();
        c.restore();
      }
      c.restore();
    }
    const TRAIL = {
      led: (x, y) => particle({ x, y, vx: (Math.random() - 0.5) * S(), vy: (Math.random() - 0.5) * S(), life: 450, size: 2 + Math.random() * 3, color: Math.random() < 0.5 ? '#fff' : '#9fe7ff', shape: Math.random() < 0.3 ? 'flake' : 'dot' }),
      sluz: (x, y) => { if (Math.random() < 0.6) particle({ x, y, vx: (Math.random() - 0.5) * S(), vy: 0, g: 0.35 * S(), life: 500, size: 2 + Math.random() * 3, color: Math.random() < 0.5 ? '#7ed63b' : '#b6f070' }); },
      grick: () => {},
      bomba: () => {},
      zrcalo: (x, y) => { if (Math.random() < 0.7) particle({ x, y, vx: (Math.random() - 0.5) * S(), vy: (Math.random() - 0.5) * S(), life: 420, size: 2.5 + Math.random() * 2.5, color: Math.random() < 0.5 ? '#eef9ff' : '#a8d4e8', shape: 'shard' }); },
      ples: (x, y) => { if (Math.random() < 0.75) particle({ x, y, vx: (Math.random() - 0.5) * 1.4 * S(), vy: (Math.random() - 0.5) * 1.4 * S(), life: 420, size: 2.5 + Math.random() * 2.5, color: Math.random() < 0.5 ? '#e06c65' : '#ffd36a', shape: 'star' }); },
    };
    const DRAW = { led: drawShard, sluz: drawBlob, grick: drawSwarm, bomba: drawBomb, zrcalo: drawMirror, ples: drawPles };
    const ARC = { led: 70, sluz: 110, grick: 40, bomba: 190, zrcalo: 85, ples: 120 };

    function fly(a, b, ms, k, my) {
      return new Promise((res) => {
        let t = 0;
        fx.push({
          step(dt) { t += dt / ms; if (t >= 1 || my !== run) { this.dead = 1; res(); } },
          draw(c) {
            const q = Math.min(1, t), e = q * q * (3 - 2 * q) * 0.35 + q * 0.65, arc = (ARC[k] != null ? ARC[k] : 80) * S();
            const x = a.x + (b.x - a.x) * e, y = a.y + (b.y - a.y) * e - arc * 4 * e * (1 - e);
            const ang = Math.atan2((b.y - a.y) - arc * 4 * (1 - 2 * e), b.x - a.x);
            if (TRAIL[k]) TRAIL[k](x, y);
            if (DRAW[k]) DRAW[k](c, x, y, ang, q);
          },
        });
      });
    }
    function flyAway(a, dir, k) {
      let t = 0; const b = { x: a.x - dir * 260 * S(), y: -40 };
      fx.push({
        step(dt) { t += dt / 600; if (t >= 1) this.dead = 1; },
        draw(c) { if (!DRAW[k]) return; const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t - 60 * S() * 4 * t * (1 - t); c.save(); c.globalAlpha = 1 - t; DRAW[k](c, x, y, Math.PI + t * 6, t); c.restore(); },
      });
    }
    function charge(p, color, ms, my) {
      return new Promise((res) => {
        let t = 0;
        fx.push({
          step(dt) {
            t += dt; if (t > ms || my !== run) { this.dead = 1; res(); }
            if (Math.random() < 0.6) { const a = Math.random() * 7, dd = 46 * S(); particle({ x: p.x + Math.cos(a) * dd, y: p.y + Math.sin(a) * dd, vx: -Math.cos(a) * 2.5 * S(), vy: -Math.sin(a) * 2.5 * S(), life: 300, size: 3, color }); }
          },
          draw(c) { const k = t / ms; c.save(); c.globalAlpha = 0.8; c.fillStyle = color; c.shadowColor = color; c.shadowBlur = 26; c.beginPath(); c.arc(p.x, p.y, (5 + 13 * k) * S(), 0, 7); c.fill(); c.restore(); },
        });
      });
    }

    // ----- trajni učinci na meti -----
    function persist(el, kind) {
      const rnd = (n, f) => Array.from({ length: n }, f);
      const items = kind === 'led' ? rnd(12, () => ({ fx: 0.15 + Math.random() * 0.7, fy: 0.5 + Math.random() * 0.5, h: 0.12 + Math.random() * 0.22, w: 0.04 + Math.random() * 0.05, tilt: (Math.random() - 0.5) * 0.9 }))
        : kind === 'sluz' ? rnd(7, () => ({ fx: 0.2 + Math.random() * 0.6, fy: 0.15 + Math.random() * 0.4, r: 0.05 + Math.random() * 0.06, len: 0.1 + Math.random() * 0.3, sp: 0.6 + Math.random() }))
        : rnd(5, (_, i) => ({ ph: i * 1.26, r: 0.32 + Math.random() * 0.12, sp: 0.0016 + Math.random() * 0.001, fy: 0.35 + Math.random() * 0.3 }));
      let t = 0;
      fx.push({
        step(dt) { t += dt; if (!document.body.contains(el)) this.dead = 1; },
        draw(c) {
          const s = stage.getBoundingClientRect(), r = el.getBoundingClientRect(), ox = r.left - s.left, oy = r.top - s.top, grow = Math.min(1, t / 300);
          c.save();
          if (kind === 'led') {
            c.globalAlpha = 0.85; c.shadowColor = '#9fe7ff'; c.shadowBlur = 10;
            for (const k of items) {
              const h = r.height * k.h * grow, w = r.width * k.w;
              c.save(); c.translate(ox + r.width * k.fx, oy + r.height * k.fy); c.rotate(k.tilt);
              const g = c.createLinearGradient(0, 0, 0, -h); g.addColorStop(0, 'rgba(120,200,255,.75)'); g.addColorStop(1, 'rgba(240,252,255,.95)');
              c.fillStyle = g; c.beginPath(); c.moveTo(-w, 0); c.lineTo(0, -h); c.lineTo(w, 0); c.closePath(); c.fill(); c.restore();
            }
          } else if (kind === 'sluz') {
            c.globalAlpha = 0.88; c.fillStyle = '#6cc72f'; c.shadowColor = '#8be04a'; c.shadowBlur = 8;
            for (const k of items) {
              const x = ox + r.width * k.fx, y = oy + r.height * k.fy, rr = r.width * k.r * grow, len = r.height * k.len * Math.min(1, t * k.sp / 1500);
              c.beginPath(); c.arc(x, y, rr, 0, 7); c.fill();
              c.fillRect(x - rr * 0.35, y, rr * 0.7, len); c.beginPath(); c.arc(x, y + len, rr * 0.45, 0, 7); c.fill();
            }
            c.fillStyle = 'rgba(255,255,255,.45)'; for (const k of items) { c.beginPath(); c.arc(ox + r.width * k.fx - r.width * k.r * 0.3, oy + r.height * k.fy - r.width * k.r * 0.3, r.width * k.r * 0.25 * grow, 0, 7); c.fill(); }
          } else {
            for (const k of items) {
              const a = k.ph + t * k.sp * 6, cx = ox + r.width * 0.5, cy = oy + r.height * k.fy;
              const x = cx + Math.cos(a) * r.width * k.r, y = cy + Math.sin(a) * r.width * k.r * 0.45;
              drawBug(c, x, y, a + Math.PI / 2, 0.9 * grow);
            }
          }
          c.restore();
        },
      });
    }
    function badge(act, html, cls) { const b = act.querySelector('.cbadges'); b.insertAdjacentHTML('beforeend', '<span class="cbadge ' + (cls || '') + '">' + html + '</span>'); }

    // ----- likovi -----
    function pose(act, a, p, anim, dir) {
      const fig = act.querySelector('.cfig');
      fig.innerHTML = avSvg(a, p); fig.className = 'cfig'; void fig.offsetWidth; fig.className = 'cfig ' + (anim || 'idle');
      if (dir) fig.style.setProperty('--dir', dir);
    }
    function banner(html) { const b = stage.querySelector('#castBanner'); if (!b) return; b.classList.remove('on'); void b.offsetWidth; b.innerHTML = html; if (html) b.classList.add('on'); }
    function shake() { stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake'); }

    async function play(d, sound, my) {
      const acts = {}; stage.querySelectorAll('.cact').forEach((el) => { acts[el.dataset.id] = el; });
      const P = {}; d.P.forEach((p) => { P[p.id] = p; });
      const evW = (e) => (e.b && !e.cap && e.rb && !e.fz ? 1.34 : e.t ? 1.0 : 0.9);
      const totalW = d.ev.reduce((a, e) => a + evW(e), 0);
      const per = Math.max(520, Math.min(1250, (d.ms - 500) / Math.max(1, totalW)));
      const snd = (k) => { if (sound) SFX.play(k); };
      await sleep(250); if (my !== run) return;
      for (const e of d.ev) {
        const fa = acts[e.f], fp = P[e.f]; if (!fa || !fp) continue;
        const nm = '<b class="pw-' + e.p + '">' + POWERS[e.p].n + '</b>';
        if (!e.t) {
          // pomoć za sebe
          banner(esc(fp.n) + ' <span class="cico">' + ICON[e.p] + '</span> ' + nm);
          pose(fa, fp.a, 'happy', 'cheer');
          const core = pt(fa, 0.5, 0.55);
          await charge(core, COL[e.p], per * 0.35, my); if (my !== run) return;
          snd(SND[e.p]);
          if (e.p === 'stit') { fa.querySelector('.cshield').classList.add('on'); burst(core.x, core.y, 20, { color: COL.stit, v: 6, shape: 'spark' }); }
          if (e.p === 'dupli') { fa.classList.add('gold'); burst(core.x, core.y - 20 * S(), 26, { color: '#ffd23c', v: 6, up: 3, g: 0.12, shape: 'star' }); badge(fa, '×2', 'b-dupli'); }
          if (e.p === 'utjeha') { burst(core.x, core.y - 20 * S(), 18, { color: '#ffd36a', v: 5, up: 2, g: 0.12, shape: 'star' }); badge(fa, 'UTJEHA', 'b-dupli'); fa.insertAdjacentHTML('beforeend', '<img class="ccoin" src="ui/pwm-utjeha.webp" alt="" aria-hidden="true" draggable="false">'); const cc = fa.querySelector('.ccoin:last-of-type'); cc.addEventListener('animationend', () => cc.remove()); }
          if (e.p === 'oklada' || e.p === 'copy' || e.p === 'sapat') {   // pomoći s metom: meta se ne otkriva, ali se vidi da je moć bačena
            const ok = e.p === 'oklada';
            burst(core.x, core.y - 20 * S(), ok ? 22 : 16, ok ? { color: '#ffd36a', v: 5, up: 2, g: 0.12, shape: 'star' } : { color: e.p === 'sapat' ? '#b9d0d8' : '#c8a8f0', v: 5, up: 1, shape: 'spark' });
            badge(fa, POWERS[e.p].n.toUpperCase(), ok ? 'b-dupli' : 'b-copy');
            fa.insertAdjacentHTML('beforeend', '<img class="ccoin" src="ui/pwm-' + e.p + '.webp" alt="" aria-hidden="true" draggable="false">'); const cc = fa.querySelector('.ccoin:last-of-type'); cc.addEventListener('animationend', () => cc.remove());
          }
          if (e.p === 'pola') { burst(core.x, core.y - 30 * S(), 18, { color: '#f1dcb0', v: 5, shape: 'spark' }); badge(fa, '50:50', 'b-pola'); fa.insertAdjacentHTML('beforeend', '<span class="csplit"><i></i><i></i></span>'); }
          await sleep(per * 0.55); if (my !== run) return;
          pose(fa, fp.a, 'idle');
          continue;
        }
        const ta = acts[e.t], tp = P[e.t]; if (!ta || !tp) continue;
        banner(esc(fp.n) + ' <span class="cico">' + ICON[e.p] + '</span> ' + nm + ' <span class="carr">→</span> ' + esc(tp.n));
        const dir = ta.getBoundingClientRect().left >= fa.getBoundingClientRect().left ? 1 : -1;
        pose(fa, fp.a, 'attack', 'lunge', dir);
        const hand = pt(fa, 0.5 + 0.22 * dir, 0.42);
        await charge(hand, COL[e.p], per * 0.2, my); if (my !== run) return;
        snd('whoosh');
        const end = e.b ? pt(ta, 0.5 - 0.5 * dir, 0.45) : pt(ta, 0.5, e.p === 'bomba' ? 0.88 : 0.5);
        await fly(hand, end, per * 0.38, e.p, my); if (my !== run) return;
        if (e.b) {
          if (e.cap) {
            burst(end.x, end.y, 14, { color: '#d8c39a', v: 4, shape: 'spark' });
            snd('pop');
            banner('<b>Limit (2)</b> · ' + esc(tp.n) + ' već ima 2 napada');
            pose(fa, fp.a, 'idle');
          } else {
            const sh = ta.querySelector('.cshield'); sh.classList.remove('hit'); void sh.offsetWidth; sh.classList.add('hit');
            burst(end.x, end.y, 20, { color: '#fff', shape: 'spark', v: 8 }); burst(end.x, end.y, 10, { color: COL.stit, v: 5 });
            // odbijanac: napad se vraća napadaču (ako on ima štit ili već dosta napada, raspline se)
            if (e.rb && !e.fz) {
              snd('step'); banner('<b class="pw-stit">Odbijanac!</b> ' + esc(tp.n) + ' vraća napad');
              pose(ta, tp.a, 'victory', 'cheer');
              const back = pt(fa, 0.5, e.p === 'bomba' ? 0.88 : 0.5);
              await fly(end, back, per * 0.34, e.p, my); if (my !== run) return;
              hitFx(fa, fp, e.p, back, snd);
              banner('<b class="pw-stit">Odbijanac!</b> ' + esc(fp.n) + ' dobiva vlastiti napad');
            } else if (e.rb && e.fz) {
              burst(end.x, end.y, 14, { color: '#d8c39a', v: 4, shape: 'spark' });
              snd('pop');
              banner('<b class="pw-stit">' + esc(tp.n) + ' odbija</b> · napad se rasplinuo');
              pose(fa, fp.a, 'idle'); pose(ta, tp.a, 'victory', 'cheer');
            } else {
              flyAway(end, dir, e.p); snd('step');
              banner('<b class="pw-stit">' + esc(tp.n) + ' ima štit!</b>');
              pose(fa, fp.a, 'shocked', 'jolt'); pose(ta, tp.a, 'victory', 'cheer');
            }
          }
        } else {
          hitFx(ta, tp, e.p, end, snd);
          pose(fa, fp.a, 'happy', 'cheer');
        }
        await sleep(per * 0.42); if (my !== run) return;
        pose(fa, fp.a, 'idle');
      }
      banner('Slijedi pitanje!');
    }

    // pogodak napada na lik (i odbijeni napad na napadača)
    function hitFx(ta, tp, k, end, snd) {
      snd(SND[k]); shake();
      if (k === 'led') { burst(end.x, end.y, 22, { color: '#dff7ff', shape: 'shard', v: 7, g: 0.25 }); burst(end.x, end.y, 10, { color: '#9fe7ff', shape: 'flake', v: 4 }); ta.classList.add('frozen'); persist(ta, 'led'); }
      if (k === 'sluz') { burst(end.x, end.y, 26, { color: '#7ed63b', v: 7, g: 0.35 }); ta.classList.add('slimed'); persist(ta, 'sluz'); }
      if (k === 'grick') { burst(end.x, end.y, 10, { color: '#e0a86a', v: 4 }); persist(ta, 'grick'); }
      if (k === 'bomba') { burst(end.x, end.y, 16, { color: '#c9b9a0', v: 4, up: 2, g: 0.2 }); ta.insertAdjacentHTML('beforeend', '<span class="cbomb">' + bombSvg + '</span>'); }
      if (k === 'zrcalo') { burst(end.x, end.y, 18, { color: '#a8d4e8', shape: 'shard', v: 6 }); badge(ta, 'ZRCALO', 'b-pola'); }
      if (k === 'ples') { burst(end.x, end.y, 18, { color: '#e06c65', shape: 'star', v: 5 }); badge(ta, 'PLESAČ', 'b-copy'); }
      pose(ta, tp.a, 'shocked', 'jolt');
    }
    function start(el, d, sound) {
      if (!el || !d.ev) return;
      if (ro) { ro.disconnect(); ro = null; }
      const my = ++run;
      stage = el; cv = el.querySelector('canvas'); ctx = cv.getContext('2d'); fx = [];
      if (isReducedMotion()) {
        el.querySelectorAll('.cact').forEach(act => {
          const player = d.P.find(p => p.id === act.dataset.id);
          if (!player) return;
          const hit = d.ev.find(e => (e.t === player.id && !e.b) || (e.f === player.id && e.rb && !e.fz));
          const attack = d.ev.some(e => e.f === player.id);
          pose(act, player.a, hit ? 'shocked' : attack ? 'attack' : 'idle');
        });
        const b = el.querySelector('#castBanner'); if (b) b.textContent = 'Slijedi pitanje!';
        return;
      }
      fit();
      if (window.ResizeObserver) { ro = new ResizeObserver(fit); ro.observe(el); }
      last = performance.now();
      if (!looping) { looping = true; requestAnimationFrame(loop); }
      requestAnimationFrame(() => { fit(); play(d, sound, my); });
    }
    return { start };
  })();

  function flipBoards() {
    document.querySelectorAll('.mboard:not([data-flipped])').forEach((b) => {
      b.dataset.flipped = '1';
      const rows = [...b.querySelectorAll('.rank-row[data-prev]')]; if (!rows.length || isReducedMotion()) return;
      const h = rows[0].getBoundingClientRect().height, dl = b.dataset.delay !== undefined ? +b.dataset.delay : 350;
      if (b.dataset.delay === 'x' || isNaN(dl)) return;
      rows.forEach((r, i) => {
        const dy = (+r.dataset.prev - i) * h; if (!dy) return;
        r.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 600, delay: dl, easing: 'cubic-bezier(.3,.9,.3,1)', fill: 'backwards' });
      });
    });
  }
  function fitQuestions() {
    flipBoards();
    drawLinks();
    document.querySelectorAll('.door .dn, .door-btn .dname').forEach((el) => {
      el.style.fontSize = '';
      const inner = el.firstElementChild || el, base = parseFloat(getComputedStyle(el).fontSize), lh = 1.08;
      let f = base;
      const tooBig = () => inner.scrollWidth > el.clientWidth + 1 || inner.offsetHeight > el.clientHeight + 1 || inner.offsetHeight > f * lh * 3 + 2;
      while (tooBig() && f > base * 0.55) { f -= 1; el.style.fontSize = f + 'px'; }
    });
    document.querySelectorAll('.p-q, .q-text').forEach((el) => {
      el.style.fontSize = '';
      const base = parseFloat(getComputedStyle(el).fontSize), min = base * 0.68;
      let f = base;
      while (el.scrollHeight > el.clientHeight + 1 && f > min) { f -= 1; el.style.fontSize = f + 'px'; }
    });
  }
  (function () {
    const app = document.getElementById('app');
    if (app && window.MutationObserver) new MutationObserver(() => requestAnimationFrame(fitQuestions)).observe(app, { childList: true });
    addEventListener('resize', () => requestAnimationFrame(fitQuestions));
  })();

  // ---------- glavni prikaz ----------
  // naslov kartice: kod sobe ispred naziva, da se kartica s igrom lako nađe među ostalima
  function syncTitle() {
    let code = '';
    try { if (mode === 'host' || mode === 'hostp') code = game ? game.view().code : ''; else if (mode === 'player') code = (S && S.code) || pcode || ''; } catch (e) {}
    const want = (/^[A-Z]{4}$/.test(code) ? code + ' · ' : '') + 'Trivia Tavern';
    if (document.title !== want) document.title = want;
  }
  function render() {
    clearInputBindings();
    if (!wakeWanted()) releaseWake();
    syncTitle();
    try {
      if (mode === 'superseded') return supersededV();
      if (mode === 'home') { tvStep = -1; phoneStep = -1; return homeV(); }
      if (mode === 'join') return joinV();
      if (mode === 'daily') return dailyV();
      if (mode === 'player') return phoneRender(true);
      if (mode === 'demo') return demoView === 'tv' ? tvV(game.view()) : phoneRender(true);
      if (mode === 'hostp') return phoneRender(true);
      if (mode === 'hostform') return hostFormV();
      return hostV();
    } catch (e) { crash(e); }
  }
  function supersededV() {
    $app.className = 'screen center';
    SCENE.swap('<div class="logo"><span class="lt">Trivia</span><span class="lt">Tavern</span></div>' +
      '<div class="p-title">Igra je otvorena u drugoj kartici.</div><div class="p-sub">Ondje možeš nastaviti igrati ili prebaciti igru ovamo.</div>' +
      '<button class="btn" id="resumeHere">Nastavi ovdje</button>', true, 'superseded');
    bind('resumeHere', () => { const retry = cloudTakeover; if (retry) connectCloud(retry.credentials, retry.noTv, true); });
  }
  function crash(e) {
    $app.className = 'screen center';
    SCENE.swap('<div class="err">Nešto je pošlo po krivu: ' + esc(e && e.message) + '</div><button class="btn" id="home">Početna</button>', true, 'crash');
    bind('home', reset);
  }

  // Dnevna tura (daily.js): zaseban način rada bez sobe i bez veze; povratak ide na početni ekran
  function dailyV() {
    if (!window.MZ_DAILY) { mode = 'home'; return homeV(); }
    MZ_DAILY.render($app, { home: () => { MZ_DAILY.leave(); mode = 'home'; render(); }, sfx: (n) => AUDIO.play(n), url: () => appUrl() });
  }
  function dailyBtn() {
    if (!window.MZ_DAILY) return '';
    let i; try { i = MZ_DAILY.homeInfo(); } catch (e) { return ''; }
    // podnaslov objašnjava što je tura: isti zadaci za sve, jednom dnevno
    const days = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? ' dan' : ' dana');
    const sub = i.played ? 'Danas ' + i.won + '/5 točno · nova za ' + i.next
      : i.inProgress ? 'Nastavi današnju turu' : i.streak ? 'Niz: ' + days(i.streak) + ' · današnji zadaci te čekaju' : '5 dnevnih zadataka, isti za sve';
    // jednako velika kao „Igraj s društvom”: dnevna tura je ravnopravan način igre
    return '<div class="home-daily"><button class="btn home-cta dl-home' + (i.played ? ' done' : '') + '" id="daily"><span class="hb-t"><img class="ic" src="ui/ic-calendar.webp" alt="" draggable="false"> Dnevna tura #' + i.n + '</span><span class="hb-s">' + esc(sub) + '</span></button></div>';
  }
  let homeSeen = false, homeMenu = '', homeReturn = '', lobSetSc = 0, homeAnimNext = false;
  function homeV() {
    delete $app.dataset.fk; phaseFit = null; // ključ ekrana dnevne ture ne smije ostati na početnom ekranu
    // ulazna koreografija samo pri prvom prikazu; kasnija iscrtavanja (npr. ponuda instalacije) ne ponavljaju je
    const wasHome = $app.classList.contains('home-screen');
    const homeSeenBefore = homeSeen;
    $app.className = 'screen center home-screen' + (homeSeen ? '' : ' home-in');
    // mjerilo prethodnog ekrana (npr. dnevne ture) ne smije ostati ni jednu sličicu na početnom ekranu
    if (!homeSeen) { homeSeen = true; setTimeout(() => { if ($app.classList.contains('home-screen')) $app.classList.remove('home-in'); }, 2600); }
    const standalone = !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    // TV prikaz otvara se na TV-u ili računalu; na mobitelu (dodirni zaslon, uski prikaz) tipke nema
    const phoneScreen = !!(window.matchMedia && window.matchMedia('(pointer: coarse) and (max-width: 700px)').matches);
    const install = standalone || (!installEvt && !iosInstallable()) ? '' : '<button class="home-link" id="install">Instaliraj kao aplikaciju</button>';
    // Tri izbora: Igraj (otvara podizbornik: soba, pridruživanje, solo, TV), Dnevna tura, Postavke.
    // Podizbornik ostaje otvoren dok je igrač na početnom ekranu (npr. ispod dijaloga), a povratak s drugog ekrana ga zatvara.
    if (!wasHome) homeMenu = homeReturn; homeReturn = '';
    // povratak (Natrag iz podizbornika ili s drugog ekrana) ima isti kratki ulazak kao otvaranje podizbornika
    const animIn = homeSeenBefore && (!wasHome || homeAnimNext); homeAnimNext = false;
    let menu;
    if (homeMenu === 'play') menu =
      '<div class="home-sub" role="group" aria-labelledby="homeSubT"><div class="home-sub-t" id="homeSubT">Igraj</div>' +
        '<button class="btn home-cta" id="hostp"><span class="hb-t">Otvori sobu</span></button>' +
        '<div class="home-sec"><button class="btn ghost" id="join">Pridruži se igri</button>' + (cloudEnabled() ? '' : '<button class="btn ghost home-two" id="demo"><span class="hb-t">Igraj sam</span><span class="hb-s">Protiv računala</span></button>') + '</div>' +
        '<div class="home-try">' + (phoneScreen ? '' : '<button class="home-link" id="host">Prikaži igru na TV-u</button>') + '<button class="home-link" id="homeBack">Natrag</button></div></div>';
    else if (homeMenu === 'set') menu =
      '<div class="home-sub" role="group" aria-labelledby="homeSubT"><div class="home-sub-t" id="homeSubT">Postavke</div>' +
        '<div class="home-sec">' + (window.MZ_SEASON ? '<button class="btn ghost" id="homeSeason">Tema</button>' : '') + '<button class="btn ghost" id="homeHaptics">Vibracija</button><button class="btn ghost" id="homeDiagnostics">Pomoć s vezom</button></div>' +
        '<div class="home-try"><button class="home-link" id="homeBack">Natrag</button></div></div>';
    else menu =
      '<button class="btn home-cta" id="play"><span class="hb-t">Igraj s društvom</span></button>' +
      dailyBtn() + '<div class="home-try home-low">' + install + '<button class="home-link" id="settings">Postavke</button></div>';
    SCENE.swap('<div class="home">' +
        '<div class="home-logo"><div class="logo"><span class="lt">Trivia</span><span class="lt">Tavern</span></div></div>' +
        '<div class="home-actions' + (homeMenu ? ' sub' : '') + (animIn && !homeMenu ? ' home-anim' : '') + '">' + menu + '</div>' +
        '<div class="home-foot"><span class="home-ver">v235</span></div>' +
      '</div>', true, 'home:' + homeMenu);
    // mjerilo prethodnog ekrana skida se tek nakon zamjene, da duh stare scene zadrži svoj izgled
    $app.style.zoom = ''; $app.style.removeProperty('--fitz'); $app.style.width = ''; $app.style.maxWidth = ''; $app.style.height = ''; $app.style.overflowY = '';
    const goMenu = (m, focus) => { homeMenu = m; homeAnimNext = true; homeV(); const el = document.getElementById(focus); if (el && keyNav) el.focus({ preventScroll: true }); };
    bind('play', () => goMenu('play', 'hostp'));
    bind('settings', () => goMenu('set', 'homeSeason'));
    bind('homeBack', () => goMenu('', homeMenu === 'set' ? 'settings' : 'play'));
    bind('homeDiagnostics', openDiagnostics);
    bind('homeHaptics', openHapticSettings);
    bind('homeSeason', openSeasonSettings);
    bind('host', startHost); bind('join', () => { mode = 'join'; render(); }); bind('demo', startDemo);
    bind('daily', () => { mode = 'daily'; render(); });
    bind('hostp', () => { hostErr = ''; mode = 'hostform'; render(); });
    bind('install', async () => {
      if (!installEvt) { if (iosInstallable()) openIosInstall(); return; }
      installEvt.prompt();
      try { await installEvt.userChoice; } catch (e) {}
      installEvt = null; render();
    });
  }

  function joinV() {
    $app.className = 'screen phone';
    const m = (location.hash || '').match(/^#?([A-Za-z]{4})(?:-[A-Za-z0-9_-]{22})?$/);
    const code = pcode || (m ? m[1].toUpperCase() : '');
    const name = pname || store.get('mz_name') || '';
    SCENE.swap('<div class="logo"><span class="lt">Trivia</span><span class="lt">Tavern</span></div>' +
      '<form class="form pform" id="form" autocomplete="off"><div class="p-title form-tt">Pridruži se igri</div>' + (perr ? '<div class="err">' + esc(perr) + '</div>' : '') +
      '<div><label for="code">Kod sobe</label><input id="code" class="code" maxlength="4" value="' + esc(code) + '" autocapitalize="characters" autocomplete="off"></div>' +
      '<div><label for="name">Tvoje ime</label><input id="name" maxlength="12" value="' + esc(name) + '" placeholder="npr. Mateo" autocomplete="off"></div>' +
      '<button class="btn" type="submit">Uđi u igru</button><button class="home-link" type="button" id="back">Natrag</button></form>', true, 'join');
    document.getElementById('form').onsubmit = (e) => {
      e.preventDefault();
      const c = document.getElementById('code').value.trim().toUpperCase();
      const n = document.getElementById('name').value.trim();
      if (!/^[A-Z]{4}$/.test(c) || !n) { perr = 'Upiši četveroslovni kod sobe i svoje ime.'; pcode = c; pname = n; return joinV(); }
      joinGame(c, n);
    };
    bind('back', () => { clearCloudRecovery(); clearNativeRecovery(); perr = ''; pcode = ''; homeReturn = 'play'; mode = 'home'; render(); });
    if (code && !name) { const el = document.getElementById('name'); if (el) el.focus(); }
  }

  function hostV() {
    if (cloudRetryV()) return;
    if (hostErr) {
      $app.className = 'screen center';
      SCENE.swap('<div class="err">' + esc(hostErr) + '</div><button class="home-link" id="home">Natrag</button>', true, 'hosterr');
      return bind('home', reset);
    }
    if (!game) { $app.className = 'screen center'; SCENE.swap('<div class="logo"><span class="lt">Trivia</span><span class="lt">Tavern</span></div><div class="note">Otvaram sobu…</div>', true, 'opening'); return; }
    tvV(game.view());
  }

  // ---------- prijelazi scena ----------
  // Jedan sustav za sve faze: kad se faza promijeni, stari sadržaj se premjesti u sloj koji izblijedi (150 ms),
  // a novi se iscrta odmah (nema praznog ekrana ni čekanja). --pel = ms od početka faze, za jednokratne animacije.
  const MOTION = (() => {
    let ph0 = '', prev = new Map(), starts = new Map(), done = new Set(), live = new Map(), raf = 0;
    const ease = (x) => 1 - Math.pow(1 - x, 3);
    function tick() {
      raf = 0; const now = performance.now(); let more = false;
      document.querySelectorAll('#app [data-cu]').forEach((e) => {
        const key = e.dataset.ck, st = starts.get(key); if (st === undefined) return;
        const to = +e.dataset.to, from = +e.dataset.cu, dur = +(e.dataset.cdur || 800);
        const x = Math.max(0, Math.min(1, (now - st) / dur));
        e.textContent = (e.dataset.pre || '') + Math.round(from + (to - from) * (e.dataset.ce === 'lin' ? x : ease(x))) + (e.dataset.suf || '');
        if (x < 1) more = true;
        else if (!done.has(key)) { done.add(key); e.dataset.cdone = '1'; e.classList.add('bump'); }
        else e.dataset.cdone = '1';
      });
      if (more && !raf) raf = requestAnimationFrame(tick);
    }
    function after(ph) {
      const now = performance.now(), same = ph === ph0;
      if (!same) { starts = new Map(); done = new Set(); live = new Map(); }
      // brojanje: početak se pamti po fazi i ključu, pa novo iscrtavanje nastavlja gdje je stalo
      document.querySelectorAll('#app [data-cu]').forEach((e, k) => {
        const key = e.dataset.ck || (e.dataset.ck = 'c' + k);
        // mjesto za najdulji broj rezervirano je odmah: brojanje ne smije širiti stupac ni gurati susjede
        if (!e.style.minWidth) { const n = Math.max(String(Math.round(+e.dataset.cu)).length, String(Math.round(+e.dataset.to)).length) + (e.dataset.pre || '').length + (e.dataset.suf || '').length; const cm = getComputedStyle(e).minWidth; e.style.minWidth = /^[1-9][\d.]*px$/.test(cm) ? 'max(' + n + 'ch, ' + cm + ')' : n + 'ch'; e.style.fontVariantNumeric = 'tabular-nums'; if (getComputedStyle(e).display === 'inline') e.style.display = 'inline-block'; }
        if (isReducedMotion() || +e.dataset.cu === +e.dataset.to) { starts.delete(key); return; }
        if (!starts.has(key)) starts.set(key, now + (+(e.dataset.cud || 0)));
      });
      if (starts.size) tick();
      // poskok: vrijednost se promijenila (ili se element pojavio) unutar iste faze
      const cur = new Map();
      document.querySelectorAll('#app [data-bk]').forEach((e) => {
        const k = e.dataset.bk, v = e.dataset.bv !== undefined ? e.dataset.bv : e.textContent;
        cur.set(k, v);
        if (isReducedMotion()) return;
        if (same && ph0 && prev.has(k) && prev.get(k) !== v || same && ph0 && !prev.has(k) && !e.dataset.ba) live.set(k, { c: e.dataset.ba || 'bump', t: now, v });
        const a = live.get(k);
        if (a && (a.v !== v || now - a.t > 600)) { live.delete(k); return; }
        if (a) {
          // animacija traje dalje i kad se ekran u međuvremenu ponovno iscrta
          const tg = e.dataset.bt === 'app' ? [...$app.children].filter((x) => !/\b(demo-bar|p-top|bar-row)\b/.test(x.className) && x.tagName !== 'I') : [e];
          tg.forEach((x) => { x.classList.add(a.c); x.style.animationDelay = -(now - a.t) + 'ms'; });
        }
      });
      prev = cur; ph0 = ph;
    }
    return { after };
  })();
  let PV = null;
  // PV = privatno stanje ovog igrača (šalje ga samo domaćin, samo njemu). Javno stanje (d) nikad ne sadrži tuđe privatne podatke.
  const fmtN = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  // ===================== TESTNI NAČIN S BOTOVIMA: skriveni razvojni izbornik =====================
  const SF = { scn: false };
  const SCN = [['challenge', 'Krčmar me pita da izazovem vođu']];
  // 5 dodira na gumb s botom ili #dev u adresi (samo lokalni domaćin u testnom načinu s botovima)
  const sfDev = () => { if (SF.dev) return true; try { return /dev/.test(location.hash) || sessionStorage.getItem('mz_dev') === '1'; } catch (e) { return false; } };
  function sfScn(d) {
    if (!PV || !PV.bs || !game || !game.sfScenario || mode === 'player' || !sfDev()) return '';
    return '<div class="sf-sec sf-scn"><button class="pk-b" data-sfscnopen="1"><img class="tavern-bot" src="ui/bot-medal.webp" alt="" aria-hidden="true"> Testni scenariji ' + (SF.scn ? '▴' : '▾') + '</button>' +
      (SF.scn ? '<div class="sf-scn-l">' + SCN.map(([k, t]) => '<button class="pk-cand" data-scn="' + k + '">' + t + '</button>').join('') + '</div>' : '') + '</div>';
  }
  function bindDev() {
    const q = (s) => document.querySelectorAll('#app ' + s);
    q('[data-sfdev]').forEach((b) => { b.onclick = () => { SF.devN = (SF.devN || 0) + 1; if (SF.devN >= 5) { SF.dev = true; try { sessionStorage.setItem('mz_dev', '1'); } catch (e) {} phoneRender(true); } }; });
    q('[data-sfscnopen]').forEach((b) => { b.onclick = () => { SF.scn = !SF.scn; phoneRender(true); }; });
    q('[data-scn]').forEach((b) => { b.onclick = () => { if (!game || !game.sfScenario) return; const r = game.sfScenario(PID, b.dataset.scn); toastHold.push([(r.ok ? '🤖 ' : '⚠️ ') + r.msg, r.ok ? 'ok' : 'no']); AUDIO.play(r.ok ? 'confirm' : 'tap'); SF.scn = false; phoneRender(true); showToasts(S); }; });
  }
  // samo na TV-u domaćina: u igri bez TV-a opcije nema (d.opt.tvq === -1), a igrači je ne mogu mijenjati
  function tvqToggle(d) {
    if (!d.opt || d.opt.tvq === undefined || d.opt.tvq < 0) return '';
    if (!game) return d.opt.tvq === 1 ? '<div class="lob-info">Pitanje samo na TV-u je uključeno</div>' : '';
    return '<div class="lob-opt"><span class="lob-opt-l">Pitanje samo na TV-u<small>Mobiteli prikazuju samo odgovore</small></span>' + tglBtn(d.opt.tvq, 'tvqopt') + '</div>';
  }
  // jednak prekidač za sve postavke (stanje čitaču zaslona kroz role=switch)
  function tglBtn(on, k) { return '<button class="tgl' + (on ? '' : ' off') + '" role="switch" aria-checked="' + !!on + '" data-' + k + '="' + (on ? 0 : 1) + '"><span class="tgl-k"></span><span class="sr">' + (on ? 'Uključeno' : 'Isključeno') + '</span></button>'; }
  function bsToggle(d) {
    if (!d.opt) return '';
    if (!game) return d.opt.bs ? '<div class="lob-info"><img class="tavern-bot" src="ui/bot-medal.webp" alt="" aria-hidden="true"> Testiranje društvenih mehanika s botovima je uključeno</div>' : '';
    return '<div class="lob-opt"><span class="lob-opt-l"><img class="tavern-bot" src="ui/bot-medal.webp" alt="" aria-hidden="true"> Testni način s botovima</span>' + tglBtn(d.opt.bs, 'bsopt') + '</div>';
  }
  // slanje akcija domaćinu (web: pactSend iz mrežnog sloja; samostalni demo: izravno u igru)
  const krSend = (a) => (typeof pactSend === 'function' ? pactSend(a) : game && game.pactAction(PID, a));
  // ===================== KRČMAR 2.0: sučelje ploče bodova =====================
  // Ispod poretka: privatni dio (samo ovaj igrač) i „Nastavi”. Igra ide dalje kad svi potvrde (domaćin odlučuje).
  // Power Pick (i bota): zvuk i ulazna animacija oznake samo prvi put; isti odabir ostaje vidljiv i na rezultatu glasanja (nova faza),
  // gdje se prije sve ponovilo. Ključ je igrač i ponuđene kategorije (jedno glasanje), ne broj faze.
  function ppSeen(d, ppBy) {
    if (!ppBy) return false;
    const k = ppBy.id + ':' + (d.cats || []).join('|'), w = window.__ppS;
    if (!w || w.k !== k) { window.__ppS = { k, s: d.s }; AUDIO.play('pick'); return false; }
    return w.s !== d.s;
  }
  function krReadyCount(d) { const ps = d.P.filter((p) => p.c && !p.b); return [ps.filter((p) => p.ok).length, ps.length]; }
  // ishod Oklade vidi se kao značka u retku ploče (🎲 +bodovi ili 🎲 promašaj), bez posebne obavijesti ispod
  function krBox(d, me) {
    if (!d.rw || !me) return '';
    const [r, n] = krReadyCount(d), mine = me.ok || (L && L.sent);
    const ph0 = '', block = !!(d.lc && d.lc.st === 'o' && d.lc.a === me.id);   // tko odlučuje o izazovu, prvo odlučuje
    // nakon potvrde tipka ostaje na istom mjestu (samo zatamnjena), da se ekran ne pomakne ni ne promijeni veličinu.
    // Dok izazivač odlučuje, Nastavi nema: gumbi izazova stoje na njegovu mjestu, a nakon odluke kartica se skrati
    // za redak gumba otprilike koliko Nastavi doda, pa ploča ostaje gotovo iste visine.
    const go = block ? '' : (mine ? '<button class="btn win-cta kr-go" id="krok" disabled>Čekamo ostale…</button>' : '<button class="btn win-cta kr-go" id="krok">Nastavi</button>') + (n > 1 ? '<div class="kr-wait">Spremno <b class="kr-cnt">' + r + '/' + n + '</b></div>' : '');
    const dev = PV && PV.bs && game && mode !== 'player' ? (sfDev() ? sfScn(d) : '<button class="kr-dev" data-sfdev="1" aria-label="Testni način"><img class="tavern-bot" src="ui/bot-medal.webp" alt="" aria-hidden="true"></button>') : '';
    return '<div class="kr-box">' + krChallenge(d, me) + ph0 + go + dev + '</div>';
  }
  function krTv(d) {
    if (!d.rw) return '';
    const [r, n] = krReadyCount(d);
    return krChallenge(d, null) + (n ? '<div class="kr-wait tv" data-bk="krr" data-bv="' + r + '">Spremno <b>' + r + '/' + n + '</b></div>' : '');
  }
  function bindKr(d) {
    // bez ponovnog crtanja ekrana: tipka se samo zatamni na istom mjestu (crtanje ispočetka na mobitelu trepne slikama)
    bind('krok', () => { if (L.sent) return; const b = document.getElementById('krok'); L.sent = { ok: 1 }; keepDraw = !!b; try { sendInput({ ok: 1 }); } finally { keepDraw = false; } if (b) { b.disabled = true; b.textContent = 'Čekamo ostale…'; } else phoneRender(false); });
  }
  // ----- izazov vođi: javni prijedlog na ploči -----
  function krChallenge(d, me) {
    const o = d.lc; if (!o) return '';
    const A = pById(d, o.a), B = pById(d, o.b), mine = me && me.id === o.a;
    // kratko: tko koga izaziva i što se dobiva ili gubi (pravila konopa objašnjava najava dvoboja)
    const st = mine ? [['Pobjeda', '+' + fmtN(o.sb), 'w'], ['Poraz', '−' + fmtN(o.sa), 'l']]
      : [['Izazivač', '+' + fmtN(o.sb), 'w'], ['Vođa', '+' + fmtN(o.sa + o.g), 'w']];
    const head = '<div class="pk-inv kr-card kr-ch"><div class="pk-inv-h"><span class="mini">' + (A ? avSvg(A.a, 'attack') : '') + '</span><span class="kr-tt"><b><img class="ic" src="ui/ic-swords.webp" alt="" draggable="false"> Izazov vođi</b>' +
      '<span class="kr-who">' + esc(A ? A.n : '?') + ' → ' + esc(B ? B.n : '?') + '</span></span></div>' +
      '<div class="kr-st">' + st.map(([t, v, c]) => '<span class="kr-' + c + '">' + t + ' <b>do ' + v + '</b></span>').join('') + '</div>';
    // gumbi samo dok izazivač odlučuje; nakon odluke ostaje poruka, a ispod kartice dolazi Nastavi
    const row = () => '<div class="pk-row"><button class="btn pk-acc" data-krc="1">Izazovi</button><button class="btn ghost pk-dec" data-krc="0">Ne ovaj put</button></div>';
    const note = o.st === 'o' ? (mine ? '' : '<div class="kr-note">' + esc(A ? A.n : '?') + ' odlučuje…</div>')
      : o.st === 'y' ? '<div class="kr-note"><img class="ic" src="ui/ic-swords.webp" alt="" draggable="false"> Izazov prihvaćen!</div>'
      : '<div class="kr-note"><img class="ic" src="ui/ic-crowd.webp" alt="" draggable="false"> Možda drugi put…</div>';
    return head + '<div class="kr-act">' + (mine && o.st === 'o' ? row() : '') + note + '</div></div>';
  }
  // ----- nadvlačenje konopa -----
  function ropeBar(d) {
    const r = d.rp || { pa: 0, pb: 0, m: 7 }, du = d.du, A = pById(d, du.a), B = pById(d, du.b);
    const x = Math.max(-1, Math.min(1, (r.pa - r.pb) / r.m));
    return '<div class="rope"><span class="rope-p a"><span class="mini">' + (A ? avSvg(A.a, x > 0 ? 'happy' : 'attack') : '') + '</span><b>' + esc(A ? A.n : '') + '</b><i>' + r.pa + '</i></span>' +
      '<span class="rope-t"><span class="rope-line"></span><span class="rope-k" style="--x:' + (-x * 50).toFixed(1) + '%"></span><span class="rope-mid"></span></span>' +
      '<span class="rope-p b"><i>' + r.pb + '</i><b>' + esc(B ? B.n : '') + '</b><span class="mini">' + (B ? avSvg(B.a, x < 0 ? 'happy' : 'attack') : '') + '</span></span></div>';
  }
  function ropePhone(d, me) {
    const du = d.du, mine = me && (me.id === du.a || me.id === du.b);
    if (!mine) return timerHtml() + '<div class="du-k"><img class="ic" src="ui/ic-swords.webp" alt="" draggable="false"> Nadvlačenje konopa</div>' + ropeBar(d) + crowdLine(d, me) + '<div class="waiting">Gledaš dvoboj. Točno vuče, netočno vraća!</div>';
    const list = d.rp.list, st = L.rp || (L.rp = { i: 0, r: [], fb: '', last: 1 });
    const fb = st.fb ? '<div class="mg-fb ' + (st.last ? 'ok' : 'bad') + ' pop">' + esc(st.fb) + '</div>' : '<div class="mg-fb"></div>';
    if (st.i >= list.length) return timerHtml() + '<div class="du-k"><img class="ic" src="ui/ic-swords.webp" alt="" draggable="false"> Nadvlačenje konopa</div>' + ropeBar(d) + '<div class="waiting">Nema više tvrdnji — čekamo kraj!</div>';
    return timerHtml() + '<div class="du-k"><img class="ic" src="ui/ic-swords.webp" alt="" draggable="false"> Nadvlačenje konopa</div>' + ropeBar(d) + '<div class="mg rope-mg"><div class="mg-q">' + esc(list[st.i][0]) + '</div><div class="mg-tf"><button class="p-opt o3" data-rpv="1"><span class="otxt">Točno</span></button><button class="p-opt o0" data-rpv="0"><span class="otxt">Netočno</span></button></div>' + fb + '</div>';
  }
  function ropeTv(d) { return '<div class="tv-mid du-tvw"><div class="du-tvp"><div class="du-k"><img class="ic" src="ui/ic-swords.webp" alt="" draggable="false"> Nadvlačenje konopa</div>' + ropeBar(d) + crowdLine(d) + '<div class="du-note">Točan odgovor vuče konop, netočan ga vraća.</div></div></div>'; }
  const signed = (n) => (n < 0 ? '−' + Math.abs(n) : String(n));
  function ropeResult(d) {
    const du = d.du, rr = du.rr || {}, W = du.w ? pById(d, du.w) : null;
    const pose = (id) => (!du.w ? 'idle' : id === du.w ? 'victory' : 'sad');
    const res = !W ? 'Neriješeno — nitko ne gubi bodove.' : du.w === du.a ? '<img class="ic" src="ui/ic-trophy.webp" alt="" draggable="false"> <b>' + esc(W.n) + '</b> ruši vođu! +' + rr.t : '<img class="ic" src="ui/ic-shield.webp" alt="" draggable="false"> <b>' + esc(W.n) + '</b> brani krunu! +' + rr.t + ' · obrana krune +' + rr.g;
    return '<div class="du-k"><img class="ic" src="ui/ic-swords.webp" alt="" draggable="false"> Nadvlačenje konopa</div>' + duelVs(d, pose) + '<div class="du-res">' + res + '</div><div class="du-ms">Snaga vuče: ' + esc((pById(d, du.a) || {}).n || '') + ' <b>' + signed(rr.pa || 0) + '</b> · ' + esc((pById(d, du.b) || {}).n || '') + ' <b>' + signed(rr.pb || 0) + '</b></div>' + (du.o ? '<div class="du-note">' + esc(du.o) + '</div>' : '');
  }
  // ----- oklada publike u izazovu vođi: ostali biraju pobjednika (besplatno), pogodak donosi d.du.bet bodova -----
  function crowdLine(d, me) {
    const du = d.du; if (!du || !du.bet) return '';
    const n = (id) => esc((pById(d, id) || {}).n || ''), fa = du.fa || [], fb = du.fb || [];
    const mine = me ? (fa.includes(me.id) ? du.a : fb.includes(me.id) ? du.b : null) : null;
    return '<div class="du-crowd"><img class="ic" src="ui/ic-crowd.webp" alt="" draggable="false"> Navijači: ' + n(du.a) + ' <b>' + fa.length + '</b> · ' + n(du.b) + ' <b>' + fb.length + '</b>' +
      (mine ? '<small>Tvoja oklada: ' + n(mine) + '</small>' : '') + '</div>';
  }
  function duelBetPhone(d, me) {
    const du = d.du; if (!du || !du.bet || !me) return '';
    if (me.id === du.a || me.id === du.b) return crowdLine(d);
    const fa = du.fa || [], fb = du.fb || [], n = (id) => esc((pById(d, id) || {}).n || '');
    const mine = fa.includes(me.id) ? du.a : fb.includes(me.id) ? du.b : (L.sent && L.sent.o) || null;
    if (mine) return '<div class="du-bet done"><div class="du-bet-t">Tvoja oklada: <b>' + n(mine) + '</b></div><div class="du-bet-s">Ako pobijedi, dobivaš +' + du.bet + '</div></div>' + crowdLine(d);
    const opt = (id) => '<button class="p-opt o3 du-bet-o" data-dbet="' + esc(id) + '"><span class="otx">' + n(id) + '</span></button>';
    return '<div class="du-bet"><div class="du-bet-t">Tko će pobijediti?</div><div class="du-bet-s">Besplatna oklada · pogodak +' + du.bet + '</div><div class="du-bet-b">' + opt(du.a) + opt(du.b) + '</div></div>';
  }
  function crowdRes(d, me) {
    const du = d.du; if (!du || !du.bet) return '';
    const cw = du.cw || [], all = (du.fa || []).length + (du.fb || []).length;
    if (!all) return '';
    const mine = me && ((du.fa || []).includes(me.id) || (du.fb || []).includes(me.id));
    const meLine = !mine ? '' : cw.includes(me.id) ? '<small class="ok">Tvoja oklada: +' + du.bet + '</small>' : '<small>Tvoja oklada nije prošla</small>';
    const t = !du.w ? 'Neriješeno: oklade ne donose bodove' : cw.length ? 'Oklada pogođena: ' + cw.map((id) => esc((pById(d, id) || {}).n || '')).join(', ') + ' +' + du.bet : 'Nitko iz publike nije pogodio';
    return '<div class="du-crowd res">' + t + meLine + '</div>';
  }
  function bindRope(d) {
    document.querySelectorAll('#app [data-dbet]').forEach((b) => { b.onclick = () => { if (!d.du || L.sent) return; sendInput({ o: b.dataset.dbet }); }; });
    const challengeId = d.lc && d.lc.id;
    document.querySelectorAll('#app [data-krc]').forEach((b) => { b.onclick = () => { if (!Number.isSafeInteger(challengeId)) return; AUDIO.play(b.dataset.krc === '1' ? 'confirm' : 'tap'); krSend({ k: 'krCh', id: challengeId, yes: b.dataset.krc === '1' }); }; });
    document.querySelectorAll('#app [data-rpv]').forEach((b) => { b.onclick = () => {
      const st = L.rp, list = d.rp && d.rp.list; if (!st || !list || st.i >= list.length) return;
      const v = +b.dataset.rpv, ok = v === list[st.i][1];
      st.r.push(v); st.i++; st.last = ok ? 1 : 0; st.fb = ok ? '✓ Vuci!' : '✗ Konop klizi';
      AUDIO.play(ok ? 'tap' : 'wrong'); sendPartial({ r: st.r.slice() }); phoneRender(true);
    }; });
  }
  // broj spremnih mijenja se bez ponovnog crtanja ploče (da se ne ponavljaju animacije bodova)
  function krLive(d) {
    if (!d || !d.rw) return;
    const [r, n] = krReadyCount(d), t = r + '/' + n;
    document.querySelectorAll('#app .kr-cnt').forEach((e) => { if (e.textContent !== t) e.textContent = t; });
  }
  function bindSocial(d) {
    bindDev();
    bindKr(d);
    bindRope(d);
  }
  // obavijesti: privatne poruke domaćina (samo ja) i testni scenariji; ne blokiraju ništa
  const toastSeen = new Set(); let toastHold = [];
  function showToasts(d) {
    const out = [];
    // tijekom pitanja ništa ne smije prekriti odgovore: obavijesti čekaju kraj pitanja
    const busy = d.ph === 'question' || d.ph === 'fq' || d.ph === 'rope' || d.ph === 'order' || d.ph === 'hilo' || d.ph === 'num' || d.ph === 'svitak' || d.ph === 'blitz' || d.ph === 'sort' || d.ph === 'link' || d.ph === 'maj' || d.ph === 'uljez' || d.ph === 'uljezVote';
    if (PV && PV.note && !toastSeen.has('p' + PV.note.id)) { toastSeen.add('p' + PV.note.id); out.push([PV.note.t, PV.note.k || '']); }
    if (busy) { toastHold.push(...out); return; }
    out.unshift(...toastHold.splice(0));
    for (const [t, k] of out) {
      let box = document.getElementById('ptoasts');
      if (!box) { box = document.createElement('div'); box.id = 'ptoasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
      const e = document.createElement('div'); e.className = 'ptoast ' + k; e.textContent = t; box.appendChild(e);
      if (k === 'ok') AUDIO.play('correct');
      setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 400); }, 3600);
    }
  }
  // ===================== PIRAMIDA: prikaz =====================
  // početni raspored je izračunat na domaćinu; ovdje se samo otkriva: bodovi rastu od nule, završavaju redom (najmanje prvi), lik se zatim penje
  function fsEnd(d, p) {
    const order = d.P.slice().sort((a, b) => (a.fsc || 0) - (b.fsc || 0) || (a.n < b.n ? -1 : 1));
    return 1100 + order.findIndex((x) => x.id === p.id) * 650;
  }
  const fsLabel = (p) => (p.st ? p.st + '. stepenica' : 'podnožje');
  function pyramidRule(d) {
    return 'Točno +1 stepenica · dupli +2 · netočno ostaješ';
  }
  function pyramidIntro(d) {
    return 'Različiti bodovi daju različite početne stepenice. Točno +1, dupli +2; netočno ostaješ. Na vrhu čeka pitanje za krunu.';
  }
  function fsRows(d) {
    const el = Math.max(0, d.dur - d.ms);
    return '<div class="fs-rows" style="--el:' + el + 'ms">' + d.P.slice().sort((a, b) => (b.fsc || 0) - (a.fsc || 0) || (a.n < b.n ? -1 : 1)).map((p) => {
      const end = fsEnd(d, p);
      return '<div class="fs-row' + (p.id === PID ? ' me' : '') + '" style="--fe:' + end + 'ms"><span class="mini">' + avSvg(p.a, 'idle') + '</span><span class="nm">' + esc(p.n) + '</span>' +
        '<span class="fs-sc" data-ck="fs' + esc(p.id) + '" data-cu="0" data-to="' + (p.fsc || 0) + '" data-cud="' + Math.round(150 - el) + '" data-cdur="' + (end - 150) + '">' + (p.fsc || 0) + '</span><span class="fs-go" aria-label="Početak: ' + esc(fsLabel(p)) + '">→ ' + esc((p.st || 0) + '.') + '</span></div>';
    }).join('') + '</div>';
  }
  let fsSoundKey = '';
  function fstartSound(d) {
    if (fsSoundKey === d.s) return; fsSoundKey = d.s;
    const s0 = d.s, live = () => { const v = S || (game && game.view()); return v && v.s === s0 && v.ph === 'fstart'; };
    const el = Math.max(0, d.dur - d.ms), ends = d.P.map((p) => fsEnd(d, p)), last = Math.max(...ends);
    for (let t = 200; t < last; t += 170) if (t > el) setTimeout(() => { if (live()) AUDIO.play('tick'); }, t - el);
    ends.forEach((t) => { if (t > el) setTimeout(() => { if (live()) AUDIO.play('step'); }, t - el); });
    if (last + 900 > el) setTimeout(() => { if (live()) AUDIO.play('stingUp'); }, last + 900 - el);
  }
  // napredak za igrača: jasna jedna rečenica
  function progTxt(d, me) {
    if (me.st >= d.steps) return '👑 Kruna je tvoja!';
    if (me.top) return '👑 Na vrhu si! Točan odgovor na pitanje za krunu = pobjeda.';
    return 'Stepenica ' + (me.st || 0) + '/' + (d.steps - 1) + ' · točno +' + (me.d ? 2 : 1);
  }
  function progMeter(d, me) {
    const steps = d.steps - 1; let bars = '';
    for (let s = 1; s <= steps; s++) bars += '<i class="' + ((me.st || 0) >= s ? 'on' : '') + '" style="width:' + (40 + (steps - s) * 18) + 'px"></i>';
    return '<div class="step-meter" aria-label="Stepenica ' + (me.st || 0) + ' od ' + steps + '"><i class="crown' + (me.st >= d.steps ? ' on' : '') + '"><img class="ic" src="ui/ic-crown.webp" alt="" draggable="false"></i>' + bars + '</div>' + (me.top && me.st < d.steps ? '<div class="p-sub">' + icx(esc(progTxt(d, me))) + '</div>' : '');
  }
  // ===================== LEGENDE OVE KRČME: prikaz =====================
  // Pregled je osobni (svaki uređaj ga sam otvara i zatvara) i ne blokira domaćina; sadržaj dolazi gotov od domaćina (d.lg).
  const LEGV = { open: -1, done: -1, png: null, pngId: -1, busy: false, note: '' };
  const legP = (d, id) => d.P.find((p) => p.id === id);
  function legRank(d) {
    const ids = d.P.map((p) => p.id), rank = d.rank;
    if (Array.isArray(rank) && rank.length === ids.length && new Set(rank).size === ids.length && rank.every((id) => ids.includes(id))) {
      const byId = new Map(d.P.map((p) => [p.id, p]));
      return rank.map((id) => byId.get(id));
    }
    return d.P.slice().sort((a, b) => (b.id === d.win) - (a.id === d.win) || (d.th ? b.sc - a.sc : (b.st || 0) - (a.st || 0) || (b.fu || 0) - (a.fu || 0) || b.sc - a.sc));
  }
  const finalPosition = (d, p) => d.th ? fmtN(p.sc) + ' b' : (p.st || 0) >= d.steps ? 'Kruna' : 'step. ' + (p.st || 0) + '/' + (d.steps - 1);
  function legFig(d, id, pose) {
    const p = legP(d, id); if (!p) return '';
    return '<span class="lg-fig"><span class="mini">' + avSvg(p.a, pose || 'happy') + '</span>' + (p.b ? '<span class="lg-bot">BOT</span>' : '') + '</span>';
  }
  function legNames(d, who) { return who.map((id) => esc((legP(d, id) || {}).n || '?')).join(who.length === 2 ? ' i ' : ', '); }
  function legHtml(d, tv) {
    const L0 = d.lg, w = L0.w && legP(d, L0.w.pid);
    const instant = LEGV.done === L0.id ? ' lg-instant' : '';
    const crown = w ? '<div class="lg-card lg-crown" style="--i:0"><div class="lg-k"><span class="lg-ic"><img class="ic" src="ui/ic-trophy.webp" alt="" draggable="false"></span>' + (d.th ? 'Prijestolje krčme' : 'Kruna krčme') + '</div>' +
      '<div class="lg-who">' + legFig(d, w.id, 'victory') + '<span class="lg-nm">' + esc(w.n) + '</span></div><div class="lg-line">' + esc(L0.w.line) + '</div>' + (L0.w.num ? '<div class="lg-num">' + esc(L0.w.num) + '</div>' : '') + '</div>' : '';
    const cards = L0.aw.map((x, i) => '<div class="lg-card lg-' + esc(x.k) + '" style="--i:' + (i + 1) + '"><div class="lg-k"><span class="lg-ic">' + icx(esc(x.ic), 'trophy') + '</span>' + esc(x.t) + '</div>' +
      '<div class="lg-who">' + x.who.map((id) => legFig(d, id, x.k === 'vic' ? 'sad' : x.k === 'rv' || x.k === 'dbl' ? 'attack' : 'happy')).join('') + '<span class="lg-nm">' + legNames(d, x.who) + '</span></div>' +
      '<div class="lg-line">' + esc(x.line) + '</div>' + (x.num ? '<div class="lg-num">' + esc(x.num) + '</div>' : '') + '</div>').join('');
    const share = '<button class="btn win-cta" id="legSave"' + (LEGV.busy ? ' disabled' : '') + '>Spremi legendu</button>';
    return '<div class="lg-wrap' + (tv ? ' tv-lg' : '') + instant + '" id="legWrap" role="dialog" aria-modal="true" aria-label="Legende ove krčme"><div class="lg-sticky"><button class="btn ghost" id="legClose">Natrag na poredak</button></div><div class="lg-book" id="legBook">' +
      '<div class="lg-head"><div class="lg-t"><img class="ic" src="ui/ic-scroll.webp" alt="" draggable="false"> Legende ove krčme</div></div>' +
      '<div class="lg-story">' + esc(L0.story || '') + '</div>' +
      '<div class="lg-list">' + crown + cards + '</div>' +
      '<div class="lg-act">' + share + '<div class="lg-note" role="status">' + esc(LEGV.note) + '</div></div>' +
      '</div></div>';
  }
  const curView = () => (phoneShown() ? S : (game && game.view ? game.view() : S));
  function legRerender() { const v = curView(); if (!v) return; if (phoneShown()) phoneRender(false); else tvV(v); }
  function bindLeg(d) {
    if (!d || d.ph !== 'final' || !d.lg) return;
    bind('legOpen', () => { AUDIO.play('whoosh'); LEGV.open = d.lg.id; LEGV.note = ''; legRerender(); legPrep(d); });
    bind('legClose', () => { AUDIO.play('tap'); LEGV.open = -1; LEGV.done = d.lg.id; legRerender(); });
    // dodir na knjigu: odmah prikaži sve (bez čekanja animacija)
    const bk = document.getElementById('legBook');
    if (bk) bk.addEventListener('click', (e) => { if (e.target.closest('button')) return; const wr = document.getElementById('legWrap'); if (wr && !wr.classList.contains('lg-instant')) { wr.classList.add('lg-instant'); LEGV.done = d.lg.id; } });
    if (LEGV.open === d.lg.id) setTimeout(() => { LEGV.done = d.lg.id; }, 2200);
    bind('legSave', () => legSave(d));
  }

  // ---------- kartica za dijeljenje (9:16, crta se lokalno na canvasu, samo javni podaci) ----------
  const legImg = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  function legWrap(c, text, x, y, maxW, lh, maxLines) {
    const words = String(text).split(/\s+/); let line = '', n = 0;
    for (let i = 0; i < words.length; i++) {
      const t = line ? line + ' ' + words[i] : words[i];
      if (c.measureText(t).width > maxW && line) {
        if (maxLines && n === maxLines - 1) { while (c.measureText(line + '…').width > maxW && line) line = line.slice(0, -1); c.fillText(line + '…', x, y + n * lh); return n + 1; }
        c.fillText(line, x, y + n * lh); n++; line = words[i];
      } else line = t;
    }
    if (line) { c.fillText(line, x, y + n * lh); n++; }
    return n;
  }
  function legPanel(c, x, y, w, h, gold) {
    const r = 28;
    c.save(); c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h);
    c.fillStyle = 'rgba(42, 23, 11, 0.9)'; c.fill();
    c.lineWidth = gold ? 6 : 4; c.strokeStyle = gold ? 'rgba(255, 204, 110, 0.95)' : 'rgba(176, 122, 58, 0.9)'; c.stroke();
    c.beginPath(); c.roundRect ? c.roundRect(x + 10, y + 10, w - 20, h - 20, r - 8) : c.rect(x + 10, y + 10, w - 20, h - 20);
    c.lineWidth = 2; c.strokeStyle = 'rgba(232, 170, 80, 0.45)'; c.stroke(); c.restore();
  }
  async function legCard(d) {
    const L0 = d.lg, W = 1080, H = 1920;
    try { if (document.fonts) { await Promise.race([Promise.all([document.fonts.load('800 80px Cinzel'), document.fonts.load('900 40px Nunito'), document.fonts.ready]), new Promise((r) => setTimeout(r, 1500))]); } } catch (e) {}
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const DISP = '"Cinzel", Georgia, serif', BODY = 'Nunito, system-ui, sans-serif';
    const spr = (p, pose) => p && AV[p.a] && AV[p.a].spr ? 'chars/' + AV[p.a].spr + '/' + pose + '.webp' : null;
    const rank = legRank(d), w = L0.w && legP(d, L0.w.pid);
    const aws = L0.aw.slice(0, 3);
    const srcs = ['ui/bg-p.webp', spr(w, 'victory')].concat(rank.slice(0, 6).map((p) => spr(p, 'idle')), aws.map((x) => spr(legP(d, x.who[0]), 'happy')));
    const imgs = await Promise.all(srcs.map((s) => (s ? legImg(s) : Promise.resolve(null))));
    // pozadina krčme + topli sloj
    c.fillStyle = '#2a170b'; c.fillRect(0, 0, W, H);
    const bg = imgs[0];
    if (bg) { const k = Math.max(W / bg.width, H / bg.height), bw = bg.width * k, bh = bg.height * k; c.drawImage(bg, (W - bw) / 2, (H - bh) / 2, bw, bh); }
    const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(20, 10, 4, 0.55)'); gr.addColorStop(0.5, 'rgba(20, 10, 4, 0.35)'); gr.addColorStop(1, 'rgba(20, 10, 4, 0.75)');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    // naslov
    c.fillStyle = '#ffe2a6'; c.font = '900 40px ' + BODY; c.fillText('🍻 TRIVIA TAVERN', W / 2, 110);
    c.font = '800 84px ' + DISP; c.lineWidth = 10; c.strokeStyle = 'rgba(70, 36, 10, 0.95)'; c.strokeText('LEGENDE VEČERI', W / 2, 205);
    c.fillStyle = '#ffcf6e'; c.fillText('LEGENDE VEČERI', W / 2, 205);
    // pobjednik
    let y = 250;
    legPanel(c, 70, y, W - 140, 430, true);
    if (imgs[1]) { const s = 300; c.drawImage(imgs[1], W / 2 - s / 2, y + 20, s, s); }
    c.fillStyle = '#ffe2a0'; c.font = '800 64px ' + DISP; c.fillText('👑 ' + (w ? w.n : ''), W / 2, y + 372, W - 200);
    c.fillStyle = '#f6ead0'; c.font = '800 34px ' + BODY; legWrap(c, L0.w ? L0.w.line : '', W / 2, y + 412, W - 220, 40, 1);
    // konačni poredak
    y += 460;
    const rows = rank.slice(0, 6), rh = 64;
    legPanel(c, 70, y, W - 140, 40 + rows.length * rh, false);
    rows.forEach((p, i) => {
      const ry = y + 26 + i * rh;
      c.textAlign = 'left'; c.fillStyle = i === 0 ? '#ffcf6e' : '#e2b764'; c.font = '900 36px ' + BODY; c.fillText((i + 1) + '.', 110, ry + 44);
      const im = imgs[2 + i]; if (im) c.drawImage(im, 170, ry + 2, 56, 56);
      c.fillStyle = '#f6ead0'; c.font = '800 36px ' + BODY; legWrap(c, p.n + (p.b ? ' (bot)' : ''), 245, ry + 44, 520, 40, 1);
      c.textAlign = 'right'; c.fillStyle = '#ffe2a6'; c.font = '900 36px ' + BODY; c.fillText(finalPosition(d, p), W - 110, ry + 44);
    });
    c.textAlign = 'center';
    y += 40 + rows.length * rh + 30;
    // 2–3 najvažnija događaja
    const ah = 150;
    aws.forEach((x, i) => {
      const ay = y + i * (ah + 18);
      if (ay + ah > H - 260) return;
      legPanel(c, 70, ay, W - 140, ah, false);
      const im = imgs[2 + rows.length + i]; if (im) c.drawImage(im, 100, ay + 20, 110, 110);
      c.textAlign = 'left'; c.fillStyle = '#ffcf6e'; c.font = '800 44px ' + DISP; legWrap(c, x.ic + ' ' + x.t, 235, ay + 62, W - 360, 46, 1);
      c.fillStyle = '#f6ead0'; c.font = '800 32px ' + BODY; legWrap(c, x.who.map((id) => (legP(d, id) || {}).n || '?').join(' i ') + ' — ' + x.line, 235, ay + 108, W - 360, 36, 1);
      c.textAlign = 'center';
    });
    // završna poruka (kraj priče)
    const end = (((L0.story || '').match(/[^.!?]+[.!?]+/g) || []).pop() || '').trim();
    c.fillStyle = '#ffe2a6'; c.font = 'italic 800 36px ' + BODY; legWrap(c, end, W / 2, H - 170, W - 200, 44, 2);
    c.fillStyle = 'rgba(246, 234, 208, 0.7)'; c.font = '900 28px ' + BODY; c.fillText('Trivia Tavern · krčma koja pamti', W / 2, H - 70);
    return new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
  }
  // pripremi sliku čim se legende otvore (dijeljenje mora krenuti odmah na dodir)
  function legPrep(d) {
    if (LEGV.pngId === d.lg.id && LEGV.png) return Promise.resolve(LEGV.png);
    const id = d.lg.id;
    return legCard(d).then((b) => { const v = curView(); if (b && id === (v && v.lg && v.lg.id)) { LEGV.png = b; LEGV.pngId = id; } return b; }).catch(() => null);
  }
  async function legSave(d) {
    if (LEGV.busy) return;
    AUDIO.play('tap');
    const setNote = (t) => { LEGV.note = t; const n = document.querySelector('.lg-note'); if (n) n.textContent = t; };
    try {
      let blob = LEGV.pngId === d.lg.id ? LEGV.png : null;
      if (!blob) { LEGV.busy = true; setNote('Pripremam sliku…'); blob = await legPrep(d); LEGV.busy = false; }
      if (!blob) { setNote('Slika se nije mogla napraviti. Pokušaj ponovno.'); return; }
      const file = typeof File === 'function' ? new File([blob], 'trivia-tavern-legende.png', { type: 'image/png' }) : null;
      if (file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Trivia Tavern — Legende večeri' }); setNote('Legenda je podijeljena! 🍻'); return; }
        catch (e) { if (e && e.name === 'AbortError') { setNote(''); return; } }
      }
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = 'trivia-tavern-legende.png'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setNote('Slika je spremljena (trivia-tavern-legende.png).');
    } catch (e) { LEGV.busy = false; setNote('Spremanje nije uspjelo. Pokušaj ponovno.'); }
  }
  // Nastavak bez prijelaza (bez duha i bez ulaznih animacija): isti raspored na oba ekrana. Pitanje → otkrivanje na mobitelu (v212):
  // pitanje i odgovori ostaju na mjestu, dolaze samo hod likova i oznake; na tabletu (.up) i u dva stupca raspored nije provjeren.
  const flat = (cls) => !/(^|\s)(up|two-col)(\s|$)/.test(cls);
  const CONT = { 't:vote>t:voteResult': 1, 'p:vote>p:voteResult': 1, 'p:question>p:reveal': flat, 'p:fq>p:fr': flat, 'p:maj>p:majReveal': (cls, html) => flat(cls) && html.indexOf('mj-same') >= 0 };
  // ---------- KEEP: isti ekran iscrtan ponovno -> animacije se nastavljaju gdje su stale ----------
  // (bez ovoga svako osvježavanje unutar iste faze ponovno pokrene ulazne animacije pa elementi "zatitraju")
  const KEEP = (() => {
    let saved = null, t0 = 0;
    const IDS = ['bk', 'v', 'c', 't', 'p', 'av'];
    function idOf(e) {
      let s = e.id ? '#' + e.id : '';
      if (e.getAttribute && e.getAttribute('title')) s += '[t=' + e.getAttribute('title') + ']';
      for (const k of IDS) if (e.dataset && e.dataset[k] !== undefined) s += '[' + k + '=' + e.dataset[k] + ']';
      return s;
    }
    function hash(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return h; }
    function keyOf(e) {
      const own = idOf(e);
      let k = e.tagName + '.' + (e.classList[0] || '') + own + (own ? '' : ':' + hash(e.innerHTML));
      for (let p = e.parentElement; p && p !== $app; p = p.parentElement) k = (p.tagName + '.' + (p.classList[0] || '') + idOf(p)) + '>' + k;
      return k;
    }
    function list() {
      const out = [], seen = new Map();
      let anims = [];
      try { anims = $app.getAnimations({ subtree: true }); } catch (e) { return out; }
      for (const a of anims) {
        const el = a.effect && a.effect.target;
        if (!el || !a.animationName || !el.isConnected) continue;
        let k = keyOf(el) + '|' + a.animationName;
        const n = seen.get(k) || 0; seen.set(k, n + 1); k += '#' + n;
        out.push([k, a]);
      }
      return out;
    }
    function grab(fresh) {
      saved = null;
      if (fresh || isReducedMotion() || !$app.firstElementChild) return;
      saved = new Map();
      t0 = performance.now();
      for (const [k, a] of list()) {
        const ct = a.currentTime;
        if (ct === null) continue;
        saved.set(k, { ct, fin: a.playState === 'finished', dl: a.effect && a.effect.getTiming ? +a.effect.getTiming().delay || 0 : 0 });
      }
    }
    function put() {
      if (!saved || !saved.size) { saved = null; return; }
      const dt = performance.now() - t0;
      for (const [k, a] of list()) {
        const o = saved.get(k); if (!o) continue;
        try {
          if (o.fin) a.finish();
          else {
            const dn = a.effect && a.effect.getTiming ? +a.effect.getTiming().delay || 0 : 0, pg = o.ct - o.dl;
            if (dn === o.dl) a.currentTime = o.ct + dt;
            else if (pg >= 0) a.currentTime = dn + pg + dt;   // već pokrenuta: isti napredak
            // još u odgodi: nova odgoda (iz --pel) već uključuje proteklo vrijeme, ništa se ne mijenja
          }
        } catch (e) {}
      }
      saved = null;
    }
    return { grab, put };
  })();
  const SCENE = (() => {
    // Prijelaz scena: stara scena ostaje iznad nove kao „duh” (isti izgled i mjerilo) i izblijedi, a nova se ispod nje
    // pojavi. Blijeđenje je WAAPI animacija, čije vrijeme kreće tek s prvom nacrtanom sličicom (prvo iscrtavanje teške scene
    // zna trajati i 200 ms; CSS animacija duha ranije se za to vrijeme potrošila pa se vidio samo skok). Dijelovi koji su isti na oba ekrana
    // (logo, ploča, HUD) ne trepnu: nova scena brzo dođe do pune vidljivosti dok je duh još gotovo neproziran.
    const OUT = 170, IN = 120;   // v211: brže (bilo 220/150)
    let ph0 = null, t0 = 0, tIn = -1e9, cls0 = '', hold = false, ghostCss = false, keep = [], curBox = null;
    // pravila „#app …” vrijede i za duha (inače bi stara scena u prijelazu izgubila dio izgleda)
    function cloneCss() {
      ghostCss = true;
      const out = [];
      // dio selektora: „#app …” na početku → duh; ostale oznake (#back …) → kopije oznaka u duhu (g-…); #app negdje u sredini (body:has(#app…)) ne
      const part = (sel) => {
        if (/#app[^\s,]*\s*[+~]/.test(sel)) return null;
        let o = sel;
        if (/^([^:(]*\s)?#app(?![\w-])/.test(o)) o = o.replace(/#app(?![\w-])/, ':is(#scene-ghost,#modal-ghost)');
        else if (/#app(?![\w-])/.test(o)) return null;
        o = o.replace(/#(?!app(?![\w-]))([A-Za-z][\w-]*)/g, (m, id) => (id === 'scene-ghost' || id === 'modal-ghost' ? m : '#g-' + id));
        return o === sel ? null : o;
      };
      const walk = (rules, wrap) => {
        for (const r of rules) {
          if (r.cssRules && !r.selectorText) { if (/^@(media|supports|container|layer)/.test(r.cssText)) { const c = r.cssText.slice(0, r.cssText.indexOf('{')); walk(r.cssRules, (t) => wrap(c + '{' + t + '}')); } continue; }
          if (!r.selectorText || r.selectorText.indexOf('#') < 0) continue;
          const sels = r.selectorText.split(/,(?![^(]*\))/).map((x) => part(x.trim())).filter(Boolean);
          if (sels.length) out.push(wrap(sels.join(',') + '{' + r.style.cssText + '}'));
        }
      };
      for (const sh of document.styleSheets) { try { walk(sh.cssRules, (t) => t); } catch (e) {} }
      const st = document.createElement('style'); st.id = 'ghost-css'; st.textContent = out.join('\n'); document.head.appendChild(st);
    }
    function start(box) {
      if (!hold || box !== curBox) return;
      if (window.__sceneFreeze) { setTimeout(() => start(box), 100); return; }   // samo alat tools/scene-ghost.cjs
      hold = false; $app.classList.remove('scene-frz');
      // CSS animacija. Nova scena se ne skriva dok duh čeka: WebKit je i sa skrivanjem (opacity, pauzirane animacije) zaglavljivao dnevnu turu
      box.classList.add('go'); if (box._bg) box._bg.classList.add('go');
      setTimeout(() => { box.remove(); if (box._bg) box._bg.remove(); }, OUT + 60);
    }
    function swap(html, fresh, ph) {
      const now = performance.now();
      const cf = CONT[ph0 + '>' + ph], cont = fresh && ph0 !== null && !!(typeof cf === 'function' ? cf(cls0, html) : cf);
      const changed = !cont && !isReducedMotion() && fresh && ph0 !== null && ph !== ph0 && !!$app.firstElementChild;
      if (fresh) t0 = now;
      if (changed) {
        if (!ghostCss) cloneCss();
        // prethodni duh koji još čeka (dva prijelaza zaredom) brzo izblijedi; onaj koji već blijedi završi sam
        if (hold && curBox) { const o = curBox, ob = o._bg; o.classList.add('go', 'quick'); if (ob) ob.classList.add('go', 'quick'); setTimeout(() => { o.remove(); if (ob) ob.remove(); }, 200); }
        // mjeri staru scenu s njezinom klasom (pozivatelj je već postavio klasu nove scene)
        const cur = $app.className; $app.className = cls0;
        const r = $app.getBoundingClientRect(), bs = getComputedStyle(document.body), bg0 = [bs.backgroundColor, bs.backgroundImage, bs.backgroundSize, bs.backgroundPosition, bs.backgroundRepeat];
        $app.className = cur;
        // pozadina stranice ovisi o vrsti ekrana (npr. stol ↔ krčma za TV): i ona se pretapa
        let bgBox = null;
        if (bs.backgroundImage !== bg0[1] || bs.backgroundColor !== bg0[0]) {
          bgBox = document.createElement('div'); bgBox.className = 'scene-bg-ghost'; bgBox.setAttribute('aria-hidden', 'true');
          bgBox.style.cssText = 'position:fixed;inset:0;z-index:-1;pointer-events:none;background-color:' + bg0[0] + ';background-image:' + bg0[1] + ';background-size:' + bg0[2] + ';background-position:' + bg0[3] + ';background-repeat:' + bg0[4];
          document.body.insertBefore(bgBox, document.body.firstChild);
        }
        const box = document.createElement('div');
        box.className = 'scene-ghost-box'; box.setAttribute('aria-hidden', 'true'); box.inert = true;
        box.style.cssText = 'position:fixed;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;margin:0;z-index:5;pointer-events:none';
        const g = document.createElement('div');
        g.id = 'scene-ghost';
        g.className = cls0.replace(/\bscene-frz\b/g, '') + ' scene-ghost';
        g.style.cssText = $app.style.cssText; g.style.margin = '0';
        // premještanje u duha pokrenulo bi CSS animacije ispočetka (ulazne kreću od nevidljivog): zapamti gdje su stale
        const frozen = new Map();
        try { for (const a of document.getAnimations()) { const t = a.effect && a.effect.target; if (a.animationName && t && $app.contains(t)) frozen.set(t, (frozen.get(t) || []).concat([[a.effect.pseudoElement || '', a.animationName, a.currentTime || 0]])); } } catch (e) {}
        while ($app.firstChild) g.appendChild($app.firstChild);
        g.querySelectorAll('[id]').forEach((e) => { e.id = 'g-' + e.id; });   // pravila po oznaci vrijede i za duha (cloneCss)
        // traka na vrhu (HUD, demo) ostaje mirna: ne blijedi ako postoji i u novoj sceni
        // traka na vrhu (HUD, demo) ostaje mirna ako je ima i stara i nova scena; inače se pretapa s ostatkom
        keep = ['demo-bar', 'p-top'].filter((c) => html.indexOf('class="' + c) >= 0 && g.querySelector(':scope > .' + c));
        keep.forEach((c) => g.querySelectorAll(':scope > .' + c).forEach((e) => { e.style.visibility = 'hidden'; }));
        box.appendChild(g); document.body.appendChild(box); curBox = box; box._bg = bgBox;
        try {
          for (const a of document.getAnimations()) {
            const t = a.effect && a.effect.target; if (!a.animationName || !t || !g.contains(t)) continue;
            const f = (frozen.get(t) || []).find((x) => x[0] === (a.effect.pseudoElement || '') && x[1] === a.animationName);
            a.currentTime = f ? f[2] : 1e7; a.pause();
          }
        } catch (e) {}
        hold = true; tIn = now;
        // blijeđenje kreće u sljedećem zadatku, nakon što preglednik nacrta novu scenu (prvo iscrtavanje zna trajati i 200 ms;
        // CSS animacija pokrenuta odmah potrošila bi se za to vrijeme pa bi se vidio samo skok)
        // tek kad je nova scena nacrtana (dvije sličice): prvo iscrtavanje pitanja zna zastati i 170 ms, a animacije bi se za to vrijeme potrošile
        { const bx = box; let ok = false; const go = () => { if (!ok) { ok = true; start(bx); } }; requestAnimationFrame(() => requestAnimationFrame(go)); setTimeout(go, 300); }
      }
      $app.innerHTML = html;
      if (cont) $app.classList.remove('fresh');
      $app.style.setProperty('--pel', Math.round(now - t0) + 'ms');
      // ponovno iscrtavanje tijekom prijelaza nastavlja isti ulazak (pozivatelj je možda zamijenio klase)
      if (hold || now - tIn < IN + 60) keep.forEach((c) => $app.querySelectorAll(':scope > .' + c).forEach((e) => e.classList.add('scene-keep')));
      // nova scena odmah počinje ulazak ispod duha; ponovni crtež tijekom prijelaza nastavlja gdje je stao
      if (now - tIn < IN + 60) { $app.classList.add('scene-in'); if (!(hold && window.__sceneFreeze)) $app.style.setProperty('--sid', -Math.round(now - tIn) + 'ms'); }
      else $app.classList.remove('scene-in');
      if (hold && window.__sceneFreeze) $app.classList.add('scene-frz');   // samo alat tools/scene-ghost.cjs: i ulazak nove scene stoji
      ph0 = ph; cls0 = $app.className;
      PRELOAD.on(ph);
      return cont;
    }
    function reset() { ph0 = null; }
    function sync() { if (ph0 !== null) cls0 = $app.className; }
    // zatvoreni prozor (.inv-modal) ne nestaje odjednom: kratko izblijedi
    new MutationObserver((recs) => {
      for (const rec of recs) for (const n0 of rec.removedNodes) {
        if (n0.nodeType !== 1 || n0.isConnected || n0.id === 'modal-ghost' || n0.classList.contains('scene-ghost-box')) continue;
        const n = n0.classList.contains('inv-modal') ? n0 : n0.querySelector('.inv-modal');
        if (!n || (n.id && document.getElementById(n.id))) continue;
        if (document.getElementById('modal-ghost') || matchMedia('(prefers-reduced-motion: reduce)').matches) continue;
        const w = document.createElement('div');
        w.id = 'modal-ghost'; w.inert = true; w.className = (rec.target === $app || $app.contains(rec.target) ? cls0.replace(/\b(fresh|scene-in|scene-frz)\b/g, '') : '') + ' modal-ghost';
        w.setAttribute('aria-hidden', 'true'); w.style.cssText = 'position:fixed;inset:0;margin:0;padding:0;width:auto;height:auto;min-height:0;z-index:80;pointer-events:none;overflow:visible';
        n.querySelectorAll('[id]').forEach((e) => { e.id = 'g-' + e.id; }); if (n.id) n.id = 'g-' + n.id;
        n.style.animation = 'none'; w.appendChild(n); document.body.appendChild(w);
        const rm = () => w.remove();
        // premješteni prozor ne smije ponoviti svoj ulazak: CSS animacije u njemu stoje na kraju
        try { for (const a of document.getAnimations()) { const t = a.effect && a.effect.target; if (a.animationName && t && n.contains(t)) { a.currentTime = 1e7; a.pause(); } } } catch (e) {}
        n.style.animation = ''; n.classList.add('modal-out');
        if (window.__sceneFreeze) { w.classList.add('frozen'); const iv = setInterval(() => { if (!window.__sceneFreeze) { clearInterval(iv); w.classList.remove('frozen'); setTimeout(rm, 200); } }, 100); }   // samo alat tools/scene-ghost.cjs
        else setTimeout(rm, 200);
      }
    }).observe(document.body, { childList: true, subtree: true });
    return { swap, reset, sync };
  })();

  // ---------- TV ----------
  function tvTop(d, label) {
    const ring = INPUT_PHASES[d.ph]
      ? '<span class="ring" id="tring"><svg viewBox="0 0 100 100"><circle class="rbg" cx="50" cy="50" r="42"/><circle class="rfg" id="tarc" cx="50" cy="50" r="42" stroke-dasharray="263.9" stroke-dashoffset="' + (clockDur ? (263.9 * (1 - timerNow().fr)).toFixed(1) : 0) + '"/></svg><b id="tnum">' + (clockDur ? Math.ceil(timerNow().ms / 1000) : '') + '</b></span>'
      : '<span class="ring empty"></span>';
    return '<div class="tv-top"><span class="rl" id="meMenu" role="button" tabindex="0" aria-haspopup="dialog" aria-label="Izbornik igre: završi igru">' + esc(hudRound(d.rl, d.nr)) + '<span class="me-dots" aria-hidden="true">⋯</span></span><span class="tv-sub" style="flex:1">' + (label || '') + '</span>' + ring + '</div>';
  }
  function tvV(d) {
    clockEnds = Date.now() + d.ms; clockDur = d.dur;
    if (d.ph === 'cast' && d.s === tvStep && document.getElementById('castStage')) return;
    const fresh = d.s !== tvStep;
    if (fresh) { tvStep = d.s; lastTickSec = -1; tvSound(d); }
    $app.className = 'screen tv' + (fresh ? ' fresh' : '');
    let h = '';
    const demoBar = mode === 'demo' && /demotv/.test(location.search) ? '<div class="demo-bar"><button class="btn ghost" id="toPhone">Mobitel</button></div>' : '';
    switch (d.ph) {
      case 'lobby': return tvLobby(d, demoBar, fresh);
      case 'intro':
        h = annHtml(d);
        break;
      case 'vote': case 'voteResult': {
        const counts = d.cats.map((_, i) => d.P.filter((p) => p.vt === i).length);
        const max = Math.max(0, ...counts);
        const rl = roulette(d), ppBy = d.P.find((p) => p.pk);
        const ppOld = ppSeen(d, ppBy);
        const doors = d.cats.map((c, i) => {
          const voters = voterFaces(d.P.filter((p) => p.vt === i), 5);
          const cls = d.ph === 'voteResult' ? (i === d.cw ? ' win' : ' lose') : (max > 0 && counts[i] === max ? ' lead' : '');
          const ppT = ppBy && ppBy.vt === i ? '<span class="pp-tag' + (ppOld ? ' pp-old' : '') + '"><span class="pp-av">' + avSvg(ppBy.a, 'happy') + '</span><span class="pp-tx">' + esc(ppBy.n) + '</span><span class="pp-lb"> Power pick</span></span>' : '';
          return '<div class="door o' + i + cls + (ppT ? ' pp-on' : '') + '"' + (rl ? ' style="--rd:' + rl.R + 'ms"' : '') + '>' + (rl ? rl.spot(i) : '') + ppT + '<span class="vcount' + (counts[i] ? '' : ' zero') + '" data-bk="vc' + i + '">' + counts[i] + '</span>' + catIll(c) + '<div class="dn"><span>' + esc(c) + '</span></div><div class="voters">' + voters + '</div><span class="knob"></span></div>';
        }).join('');
        const voted = d.P.filter((p) => p.c && p.vt !== undefined).length;
        const label = d.ph === 'vote' ? (d.ir ? 'Pitanje sa slikom! ' : '') + 'Glasajte za kategoriju! Glasalo ' + voted + ' od ' + d.P.filter((p) => p.c).length
          : rl ? '<span class="rl-pre" style="--rd:' + rl.R + 'ms">Neriješeno! Ždrijeb bira kategoriju…</span><span class="rl-post" style="--rd:' + rl.R + 'ms">Kategorija: ' + esc(d.cats[d.cw]) + '</span>' : 'Kategorija: ' + esc(d.cats[d.cw]);
        h = (rl ? '<style>' + rl.css + '</style>' : '') + tvTop(d, label) + (d.ph === 'vote' ? timerHtml() : '<div class="timer spent" aria-hidden="true"><div></div></div>') +
          '<div class="tv-mid"><div class="doors">' + doors + '</div>' +
          (d.ph === 'voteResult' && d.tie ? '<div class="tie-note' + (rl ? ' rl-post' : '') + '"' + (rl ? ' style="--rd:' + rl.R + 'ms"' : '') + '>' + (voted ? 'Neriješeno! Kategoriju je odabrao ždrijeb.' : 'Nitko nije glasao, kategoriju je odabrao ždrijeb.') + '</div>' : '') +
          '</div>' + lineup(d, { check: d.ph === 'vote' });
        break;
      }
      case 'howto': h = tvTop(d, 'Kako se igra') + howtoHtml(d, true) + '<div class="actions"><button class="btn ghost" id="skip">Dalje ▶︎</button></div>'; break;
      case 'order': h = tvTop(d, 'Poredajte na mobitelu!') + timerHtml() + '<div class="tv-mid"><div class="mg"><div class="mg-t">' + esc(d.or.t) + '</div><div class="mg-s">od <b>' + esc(d.or.lo) + '</b> do <b>' + esc(d.or.hi) + '</b></div><div class="chips">' + d.or.it.map((x) => '<span class="chip">' + esc(x) + '</span>').join('') + '</div></div></div>' + lineup(d, { check: true }); break;
      case 'orderReveal': h = tvTop(d, 'Točan poredak') + '<div class="tv-mid"><div class="mg"><div class="mg-t">' + esc(d.or.t) + '</div>' + orderSolution(d) + tdLine(d) + '</div></div>' + lineup(d, { gain: true }) + '<div class="actions"><button class="btn ghost" id="skip">Dalje ▶︎</button></div>'; break;
      case 'hilo': h = tvTop(d, 'Igrajte na mobitelu!') + timerHtml() + '<div class="tv-mid"><div class="mg"><div class="mg-t">Više ili manje</div><div class="mg-s">Svatko ima 3 života. Tko će imati najviše točnih?</div></div></div>' + lineup(d, { check: true }); break;
      case 'hiloReveal': h = tvTop(d, 'Rezultati') + '<div class="tv-mid"><div class="mg"><div class="mg-t">Više ili manje</div><div class="mg-list">' + d.hl.list.slice(0, 4).map((x) => '<div class="mg-q">' + esc(x.q) + ' <b>' + esc(x.a[x.w]) + '</b>' + (x.v ? ' (' + esc(x.v[x.w]) + ')' : '') + '</div>').join('') + '</div>' + tdLine(d) + '</div></div>' + lineup(d, { gain: true }) + '<div class="actions"><button class="btn ghost" id="skip">Dalje ▶︎</button></div>'; break;
      case 'num': h = tvTop(d, 'Upišite na mobitelu!') + timerHtml() + '<div class="tv-mid"><div class="mg"><div class="mg-t">' + esc(d.nm.n) + '</div><div class="mg-s">' + 'Jedan odgovor na mobitelu · ' + NUM_RANK_TXT + '</div><div class="mg-list">' + d.nm.list.map((x, i) => '<div class="mg-btn"><span class="n">' + (i + 1) + '</span>' + esc(x.q) + '</div>').join('') + '</div></div></div>' + lineup(d, { check: true }); break;
      case 'svitak': h = tvTop(d, 'Odgovarajte na mobitelu!') + timerHtml() + '<div class="tv-mid"><div class="mg mg-sv"><div class="mg-t">' + esc(d.sv.n) + '</div><div class="mg-s">Tri pečata, iznutra prema van: svaki odgovor otvara dio pitanja. +100 / +150 / +250, sva tri još +100</div><div class="mg-q sv-scroll"><div class="sv-txt">' + svHtml(d.sv.t) + '</div></div></div></div>' + lineup(d, { check: true }); break;
      case 'svitakReveal': h = tvTop(d, 'Svitak je otvoren') + '<div class="tv-mid"><div class="mg mg-sv"><div class="mg-t">' + esc(d.sv.n) + '</div>' + svSolution(d, null) + tdLine(d) + '</div></div>' + lineup(d, { gain: true }) + '<div class="actions"><button class="btn ghost" id="skip">Dalje ▶︎</button></div>'; break;
      case 'numReveal': h = tvTop(d, 'Točni odgovori') + '<div class="tv-mid"><div class="mg"><div class="mg-t">' + esc(d.nm.n) + '</div>' + numSolution(d, null) + tdLine(d) + '</div></div>' + lineup(d, { gain: true }) + '<div class="actions"><button class="btn ghost" id="skip">Dalje ▶︎</button></div>'; break;
      case 'blitz': h = tvTop(d, 'Igrajte na mobitelu!') + timerHtml() + '<div class="tv-mid"><div class="mg"><div class="mg-t">Munjeviti krug</div><div class="mg-s">Točno ili netočno – što brže! Točno +100, netočno −50.</div></div></div>' + lineup(d, { check: true }); break;
      case 'blitzReveal': h = tvTop(d, 'Rezultati') + '<div class="tv-mid"><div class="mg"><div class="mg-t">Munjeviti krug</div>' + tdLine(d) + '</div></div>' + lineup(d, { gain: true }) + '<div class="actions"><button class="btn ghost" id="skip">Dalje ▶︎</button></div>'; break;
      case 'maj': h = tvTop(d, 'Glasajte na mobitelu!') + timerHtml() + '<div class="tv-mid"><div class="mg"><div class="mg-t">Što misli većina?</div><div class="mg-q">' + esc(d.mj.q.q) + '</div><div class="mg-list">' + d.mj.q.o.map((o, i) => '<div class="mg-btn"><span class="n">' + String.fromCharCode(65 + i) + '</span>' + esc(o) + '</div>').join('') + '</div></div></div>' + lineup(d, { check: true }); break;
      case 'majReveal': h = tvTop(d, 'Što misli većina?') + '<div class="tv-mid"><div class="mg"><div class="mg-q">' + esc(d.mj.q.q) + '</div>' + majBars(d, -1) + (d.mj.last ? tdLine(d) : '') + '</div></div>' + lineup(d, d.mj.last ? { gain: true } : {}) + '<div class="actions"><button class="btn ghost" id="skip">Dalje ▶︎</button></div>'; break;
      case 'uljez': h = tvTop(d, 'Birajte na mobitelu!') + timerHtml() + '<div class="tv-mid"><div class="mg"><div class="mg-t">Uljez u krčmi</div><div class="mg-s">Jedna osoba ne zna temu. Svi biraju dva pojma koji najbolje pašu uz temu.</div><div class="ul-grid">' + d.ul.t.map((w) => '<div class="ul-t">' + esc(w) + '</div>').join('') + '</div></div></div>' + lineup(d, { check: true }); break;
      case 'uljezVote': h = tvTop(d, 'Glasajte na mobitelu!') + timerHtml() + '<div class="tv-mid"><div class="mg"><div class="mg-t">Tko je uljez?</div>' + ulRows(d, false) + '</div></div>' + lineup(d, { check: true }); break;
      case 'uljezReveal': h = tvTop(d, 'Uljez u krčmi') + '<div class="tv-mid"><div class="mg">' + ulReveal(d) + tdLine(d) + '</div></div>' + lineup(d, { gain: true }) + '<div class="actions"><button class="btn ghost" id="skip">Dalje ▶︎</button></div>'; break;
      case 'duelIntro': h = tvTop(d, d.du.bet ? 'Navijajte na mobitelu!' : '') + '<div class="tv-mid du-tvw"><div class="du-tvp">' + momentHtml(d, duelIntroMo(d)) + crowdLine(d) + '</div></div>'; break;
      case 'rope': h = tvTop(d, 'Izazov vođi') + timerHtml() + ropeTv(d); break;
      case 'duelResult': h = tvTop(d, 'Izazov vođi') + '<div class="tv-mid du-tvw"><div class="du-tvp">' + ropeResult(d) + crowdRes(d) + '</div></div>'; break;
      case 'cast':
        h = tvTop(d, 'Bacanje moći!') + '<div class="tv-mid cast-mid">' + castHtml(d) + '</div>';
        break;
      case 'power': {
        const py = !!(d.fin && !d.th), fin = !!(d.fin || d.th);
        const legend = Object.keys(POWERS).filter((k) => (!d.pb || d.pb.includes(k)) && !(fin && (k === 'utjeha' || k === 'copy' || k === 'oklada' || k === 'ples' || k === 'sapat')) && !(py && (k === 'pola' || k === 'grick' || k === 'stit'))).map((k) => '<div class="pw-mini ' + (POWERS[k].atk ? 'atk' : 'buff') + '"><span class="pw-ico">' + ICON[k] + '</span><div><b>' + POWERS[k].n + '</b><span>' + pwDesc(k, d) + '</span></div></div>').join('');
        if (d.fin) {
          h = tvTop(d, 'Odaberite moć na mobitelu') + timerHtml() +
            '<div class="finale-q"><div class="tv-mid" style="justify-content:center"><div class="powers-legend">' + legend + '</div>' + lineup(d, { check: true }) + '</div>' + pyramidHtml(d, false) + '</div>';
          break;
        }
        h = tvTop(d, 'Odaberite moć na mobitelu') + timerHtml() +
          '<div class="tv-mid"><div class="powers-legend">' + legend + '</div></div>' + lineup(d, { check: true });
        break;
      }
      case 'question': case 'reveal': {
        const rev = d.ph === 'reveal';
        const opts = d.q.o.map((o, i) => '<div class="opt o' + i + (rev ? (i === d.cor ? ' correct' : ' dim') : '') + '"><span class="shape">' + SHAPES[i] + '</span><span class="txt">' + esc(o) + '</span>' + (rev && d.cnt ? '<span class="cnt">' + d.cnt[i] + '</span>' : '') + '</div>').join('');
        if (rev) {
          const el = Math.max(0, d.dur - d.ms), b = revBoard(d, el);
          h = '<style>' + wheel(d).css + '</style>' + tvTop(d, '<span class="pill">' + esc(d.q.c) + '</span>') + '<div class="tv-mid"><div class="rv wheel" style="--el:' + el + 'ms;--rvo:' + whT(d).end + 'ms;--rvw:' + whT(d).walk + 'ms">' +
            '<div class="rv-a">' + qTextHtml(d, true) + revOpts(d, -1, true) + '</div>' +
            '<div class="rv-b"><div class="rv-title">Poredak</div>' + b.html + (d.tws ? '<div class="rv-lead">Pljačka: ' + esc(nameOf(d, d.tws.t)) + ' +' + d.tws.a + ' · ' + esc(nameOf(d, d.tws.f)) + ' −' + d.tws.a + '</div>' : '') + (d.mo ? tdLine(d) : b.lead ? '<div class="rv-lead">Novo vodstvo: ' + esc(b.lead.n) + '!</div>' : '') + krTv(d) + '</div></div></div>';
          h += '<div class="actions"><button class="btn ghost" id="skip">Dalje ▶︎</button></div>';
          break;
        }
        h = tvTop(d, '<span class="pill">' + esc(d.q.c) + '</span>') + timerHtml() +
          '<div class="tv-mid">' + qTextHtml(d, true) + '<div class="opts">' + opts + '</div>' + tvWait(d) + '</div>' +
          lineup(d, { check: true, fx: true });
        break;
      }
      case 'sort': case 'sortReveal': {
        const rev = d.ph === 'sortReveal';
        const col = (side) => d.so.it.map((x, i) => (rev ? (d.so.key[i] === side ? '<span class="chip">' + esc(x) + '</span>' : '') : '')).join('');
        h = tvTop(d, rev ? 'Rješenje' : 'Razvrstajte pojmove na mobitelu!') + (rev ? '' : timerHtml()) +
          '<div class="tv-mid"><div class="tv-title">Razvrstavanje</div><div class="sort-cols">' +
          '<div class="sort-col a"><h3>' + esc(d.so.a) + '</h3><div class="chips">' + col(0) + '</div></div>' +
          '<div class="sort-col b"><h3>' + esc(d.so.b) + '</h3><div class="chips">' + col(1) + '</div></div></div>' +
          (rev ? '' : '<div class="chips">' + d.so.it.map((x) => '<span class="chip">' + esc(x) + '</span>').join('') + '</div>') + '</div>' +
          lineup(d, rev ? { gain: true } : { check: true }) + (rev ? tdLine(d) : '');
        if (rev) h += '<div class="actions"><button class="btn ghost" id="skip">Dalje ▶︎</button></div>';
        break;
      }
      case 'link': case 'linkReveal': {
        const rev = d.ph === 'linkReveal';
        const pairs = d.li.L.map((l, i) => '<div class="pair"><span>' + esc(l) + '</span><span class="arrow">→</span><span>' + (rev ? esc(d.li.R[d.li.key[i]]) : '?') + '</span></div>').join('');
        h = tvTop(d, rev ? 'Rješenje' : 'Spojite parove na mobitelu!') + (rev ? '' : timerHtml()) +
          '<div class="tv-mid"><div class="tv-title">' + esc(d.li.t) + '</div><div class="pairs card">' + pairs + '</div>' +
          (rev ? '' : '<div class="chips">' + d.li.R.map((x) => '<span class="chip">' + esc(x) + '</span>').join('') + '</div>') + '</div>' +
          lineup(d, rev ? { gain: true } : { check: true }) + (rev ? tdLine(d) : '');
        if (rev) h += '<div class="actions"><button class="btn ghost" id="skip">Dalje ▶︎</button></div>';
        break;
      }
      case 'tstart': h = tvTop(d, 'Cilj: najviše bodova nakon ' + ((d.th && d.th.n) || 5) + ' pitanja') + '<div class="tv-mid" style="justify-content:center"><div class="tv-title">Krčmarovo prijestolje</div>' + throneHtml(d) + (d.readyIntro ? howtoReady(d) : '<div class="actions"><button class="btn ghost" id="skip">Dalje ▶︎</button></div>') + '</div>'; break;
      case 'tbet': h = tvTop(d, 'Tajni ulog · do ' + Math.round(((d.th && d.th.cap) || 0.5) * 100) + ' % bodova') + timerHtml() + stakeTv(d); break;
      case 'fstart': {
        h = tvTop(d, 'Bodovi iz kviza određuju početak') +
          '<div class="finale-q"><div class="tv-mid" style="justify-content:center"><div class="tv-title">Tko kreće odakle?</div>' + fsRows(d) +
          '<div class="tie-note">' + esc(pyramidIntro(d)) + '</div>' +
          (d.readyIntro ? howtoReady(d) : '<div class="actions"><button class="btn ghost" id="skip">Dalje ▶︎</button></div>') + '</div>' + pyramidHtml(d, false) + '</div>';
        break;
      }
      case 'fq': case 'fr': {
        const rev = d.ph === 'fr';
        const cr = !!d.crown;
        const tf = d.q.o.map((o, i) => '<div class="opt o' + (cr ? i : i === 0 ? 3 : 0) + (rev ? (i === d.cor ? ' correct' : ' dim') : '') + '"' + (cr ? '' : ' style="justify-content:center"') + '>' + (cr ? '<span class="shape">' + SHAPES[i] + '</span>' : '') + '<span class="txt"' + (cr ? '' : ' style="text-align:center"') + '>' + esc(o) + '</span></div>').join('');
        const tops = d.P.filter((p) => p.top).map((p) => p.n);
        const crownTitle = tops.length > 1 ? '<img class="ic" src="ui/ic-crown.webp" alt="" draggable="false"> Kruna · točan i brži pobjeđuje' : '<img class="ic" src="ui/ic-crown.webp" alt="" draggable="false"> Kruna · točan odgovor donosi pobjedu';
        h = tvTop(d, cr ? crownTitle : pyramidRule(d)) + (rev ? '' : timerHtml(3000)) +
          '<div class="finale-q' + (cr ? ' crownq' : '') + '"><div class="tv-mid" style="justify-content:center">' + (cr ? '<div class="crown-k">' + esc(d.q.c) + '</div>' : '') + '<div class="q-text">' + esc(d.q.t) + '</div><div class="' + (cr ? 'opts' : 'tf-row') + '">' + tf + '</div>' + (rev ? tdLine(d) : '') + '</div>' +
          pyramidHtml(d, rev, { delay: 1000 }) + '</div>';
        break;
      }
      case 'final':
        h = winHtml(d, true);
        break;
    }
    KEEP.grab(fresh);
    SCENE.swap(demoBar + h, fresh, 't:' + d.ph);
    fitScreen();
    lobbyFeedback(d);
    showToasts(d);
    MOTION.after('t:' + d.ph + ':' + d.s);
    KEEP.put();
    syncCharacterReactions(d);
    if (d.ph === 'cast') CAST.start(document.getElementById('castStage'), d, true);
    bind('skip', () => game.skip());
    bind('again', () => { game.restart(); });
    bindLeg(d);
    bind('quit', reset);
    bind('meMenu', openGameMenu);
    { const m = document.getElementById('meMenu'); if (m) m.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openGameMenu(); } }; }
    bind('toPhone', () => { demoView = 'phone'; lastSig = ''; render(); });
    tick();
  }

  function pyramidHtml(d, rev, o) {
    o = o || {};
    const el = Math.max(0, d.dur - d.ms), base = o.delay || 0, intro = d.ph === 'fstart';
    const BN = { d: '✖︎2' };
    let rows = '', idx = 0;
    // uvod: svaki lik ima svoju stazu (od najmanje do najviše bodova), pa se u podnožju ne preklapaju
    const lane = intro ? d.P.slice().sort((a, b) => (a.fsc || 0) - (b.fsc || 0) || (a.n < b.n ? -1 : 1)).map((p) => p.id) : null;
    for (let s = d.steps; s >= 0; s--) {
      const w = s === 0 ? 100 : 100 - (s - 1) * ((d.steps > 8 ? 39 : 59) / Math.max(1, d.steps - 1));
      const here = d.P.filter((p) => (p.st || 0) === s).map((p) => {
        // uvod: svi kreću iz podnožja i penju se stepenicu po stepenicu kad im završi brojanje bodova
        const mv = intro ? (p.st || 0) : (p.mv || 0), go = (rev || intro) && mv > 0;
        // ishod pitanja piramide: uspon, kruna izmiče, netočno
        const ok = rev && p.ch === d.cor, ug = rev ? (p.ug || 0) : 0;
        const kind = !rev || intro ? '' : p.st >= d.steps && mv ? 'win' : d.crown && p.top && !mv ? 'cmiss' : ok && ug > 0 && mv > 0 ? 'lvl' : 'miss';
        const cd = intro ? fsEnd(d, p) : rev ? base + (idx++) * 90 : 0;
        const mood = intro ? (el > fsEnd(d, p) + 300 && p.st ? 'happy' : 'idle') : rev ? (kind === 'win' ? 'victory' : kind === 'lvl' ? 'happy' : 'sad') : p.top ? 'victory' : '';
        const bn = rev && p.fb ? '<span class="bn">' + p.fb.split('').map((c) => BN[c] || '').join('') + '</span>' : '';
        const badge = !kind ? '' : kind === 'win' ? '<span class="pb pb-win"><img class="ic" src="ui/ic-crown.webp" alt="" draggable="false"></span>' : kind === 'lvl' ? '<span class="pb pb-lvl">+' + ug + '<i>⬆︎</i>' + bn + '</span>'
          : kind === 'cmiss' ? '<span class="pb pb-cmiss"><img class="ic" src="ui/ic-crown.webp" alt="" draggable="false">✗</span>' : '<span class="pb pb-miss">✗</span>';
        const cls = 'climber' + (go ? ' go' + (intro ? ' walk' : mv > 1 ? ' multi m' + Math.min(mv, 8) : '') : '') + (kind ? ' k-' + kind : '') + (p.top ? ' ontop' : '') + (p.id === PID ? ' me' : '');
        const lx = lane ? 10 + lane.indexOf(p.id) * 80 / Math.max(1, lane.length - 1) : 0;
        return '<span class="' + cls + '" data-player-id="' + esc(p.id) + '" style="--mv:' + (mv || 0) + ';--cd:' + cd + 'ms;--el:' + (rev || intro ? el : 0) + 'ms' + (lane ? ';--lx:' + ((lx - (100 - w) / 2) / w * 100).toFixed(1) + '%' : '') + '">' +
          badge + (o.you && p.id === PID && !kind ? '<span class="tag-you">Ti</span>' : '') +
          avSvg(p.a, mood) + '<span class="cn">' + esc(p.n) + '</span>' +
          // uvod: bodovi pod likom odbrojavaju do nule; tko prvi dođe do nule, prvi skoči na svoju stepenicu
          (intro ? '<span class="fs-pt"><span data-ck="fp' + esc(p.id) + '" data-cu="' + (p.fsc || 0) + '" data-to="0" data-ce="lin" data-cud="' + Math.round(150 - el) + '" data-cdur="' + Math.max(1, cd - 150) + '">' + (p.fsc || 0) + '</span></span>' : '') + '</span>';
      }).join('');
      rows += '<div class="pstep' + (s === 0 ? ' base' : '') + (s === d.steps ? ' top crown' : '') + (s === d.steps - 1 ? ' summit' : '') + '" data-level="' + s + '" style="width:' + w.toFixed(1) + '%"><span class="lv">' + (s === d.steps ? '<img class="ic" src="ui/ic-crown.webp" alt="" draggable="false">' : s) + '</span><span class="here">' + here + '</span></div>';
    }
    return '<div class="pyramid' + (d.steps > 8 ? ' expanded' : '') + (intro ? ' intro' : '') + (rev && !intro ? ' res' : '') + '" style="--levels:' + (d.steps + 1) + '">' + rows + '</div>';
  }

  let lastLobbyFeedback = null;
  function feedbackPulse(el, entering) {
    if (!el || !el.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.animate(entering ? [{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }] :
      [{ filter: 'brightness(1.5)' }, { filter: 'brightness(1)' }], { duration: entering ? 230 : 260, easing: 'ease-out' });
  }
  function lobbyFeedback(d) {
    if (!d || d.ph !== 'lobby') { lastLobbyFeedback = null; return; }
    const next = { key: d.code + ':' + mode, ids: new Set(d.P.map(p => p.id)), bots: d.P.filter(p => p.b).length, len: d.len || (d.opt && d.opt.len) };
    const prev = lastLobbyFeedback; lastLobbyFeedback = next;
    if (!prev || prev.key !== next.key) return;
    $app.querySelectorAll('[data-player-id]').forEach(el => { if (!prev.ids.has(el.dataset.playerId)) feedbackPulse(el, true); });
    if (prev.bots !== next.bots) feedbackPulse($app.querySelector('.lob-bots-c b'), false);
    if (prev.len !== next.len) feedbackPulse($app.querySelector('.len-c.on, .len-info'), false);
  }
  function connectionNotice() {
    let el = document.getElementById('connectionNotice');
    if (!el) { el = document.createElement('div'); el.id = 'connectionNotice'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = '✓ Veza obnovljena'; feedbackPulse(el, true);
    clearTimeout(connectionNotice.timer); connectionNotice.timer = setTimeout(() => el.remove(), 2600);
  }

  // Animiraj samo izričitu radnju, ne svako mrežno osvježavanje predvorja.
  function lobbyChange(buttonId, update, panelSelector) {
    const focused = document.activeElement && document.activeElement.id === buttonId;
    update();
    const button = document.getElementById(buttonId);
    if (focused && button) button.focus({ preventScroll: true });
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (button && button.animate) button.animate([
      { transform: 'scale(.96)' }, { transform: 'scale(1.025)', offset: .65 }, { transform: 'none' }
    ], { duration: 190, easing: 'ease-out' });
    const panel = $app.querySelector(panelSelector);
    if (panel && panel.animate) panel.animate([
      { opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }
    ], { duration: 180, easing: 'ease-out' });
  }

  function tvLobby(d, demoBar, fresh) {
    const addr = esc(location.host + location.pathname.replace(/index\.html$/, ''));
    const svg = mode === 'demo' ? '' : qrSvg(appUrl() + joinHash(d.code));
    const inv = mode === 'demo'
      ? '<div class="tvlob-inv"><span class="lob-code-l">Demo</span><span class="lob-addr">Botovi igraju s tobom. U pravoj igri ovdje su kod sobe i QR kod.</span></div>'
      : '<div class="tvlob-inv"><span class="lob-code-l">Pozovi igrače</span><span class="lob-code">' + esc(d.code) + '</span>' + (svg ? '<div class="lob-qr">' + svg + '</div>' : '') +
        '<span class="lob-addr">Skeniraj QR kod ili otvori <b>' + addr + '</b> i upiši kod sobe.</span>' + (netNote ? '<span class="lob-addr net-reconnecting" role="status" style="color:#f0b070">' + esc(netNote) + '</span>' : '') + '</div>';
    const on = d.P.filter((p) => p.c && !p.b).length;
    let slots = d.P.map((p) => '<div class="tvlob-slot' + (p.c ? '' : ' off') + '" data-player-id="' + esc(p.id) + '" data-a="' + p.a + '"' + (p.b ? ' data-bot="1"' : '') + '><span class="pick-img">' + avSvg(p.a, 'idle') + '</span><span class="pick-nm">' + esc(p.n) + '</span>' + (p.b ? '<span class="pick-bot">BOT</span>' : '') + '</div>').join('');
    for (let k = d.P.length; k < d.max; k++) slots += '<div class="tvlob-slot empty"><span class="pick-img"><span class="tvlob-free">Slobodno mjesto</span></span><span class="pick-nm" aria-hidden="true">&nbsp;</span></div>';
    const fsBtn = mode !== 'demo' && document.fullscreenEnabled && !document.fullscreenElement ? '<button class="btn ghost" id="fs">Cijeli zaslon</button>' : '';
    SCENE.swap(demoBar +
      '<div class="tvlob"><div class="tvlob-side">' + inv + (game ? '<button class="btn ghost" id="tvSettings" aria-expanded="' + !!L.tvSettings + '">Postavke igre</button>' + (L.tvSettings ? lobSec('Partija') + botStepper(d) + lenPick(d) + endPick(d) + tvqToggle(d) + lobSec('Pitanja') + catPick(d) + mgPick(d) + cmToggle(d) + twistsToggle(d) + rushToggle(d) + lobDev(d, 1) : '') : '') + '</div>' + '<div class="tvlob-cast"><h2>Odaberite likove na mobitelima<span>' + d.P.length + '/' + d.max + '</span></h2>' +
      '<div class="tvlob-grid">' + slots + '</div>' +
      '<div class="tvlob-act"><button class="btn lob-cta" id="start"' + (on < 1 || catFew(d) ? ' disabled' : '') + '>Započni igru</button>' + fsBtn + '<button class="home-link" id="quit">Odustani</button></div></div></div>', fresh, 't:lobby');
    bind('tvSettings', () => lobbyChange('tvSettings', () => { L.tvSettings = !L.tvSettings; render(); }, L.tvSettings ? '.tvlob-act' : '.tvlob-side'));
    bind('lobDev', () => lobbyChange('lobDev', () => { L.lobDev = !L.lobDev; render(); }, '.tvlob-side'));
    bind('start', () => game.start());
    if (game) { bindBots(d); bindOpt(); }
    bind('quit', reset);
    bind('toPhone', () => { demoView = 'phone'; lastSig = ''; render(); });
    bind('fs', () => { try { const p = document.documentElement.requestFullscreen(); if (p && p.then) p.then(render, () => {}); } catch (e) {} });
  }

  // ---------- mobitel ----------
  function phoneRender(force) {
    try {
      if (!phoneShown()) return;
      if (force && S) lastSig = phoneSig(S);
      phoneV();
    } catch (e) { crash(e); }
  }
  function phoneV() {
    const d = S && typeof S.ms === 'number' && lastStateAt ? Object.assign({}, S, { ms: Math.max(0, S.ms - (Date.now() - lastStateAt)) }) : S;
    const freshP = !!d && L.s !== phoneStep;
    if (d && d.ph === 'cast' && d.ntv && !freshP && document.getElementById('castStage')) return;
    clearInputBindings();
    $app.className = 'screen phone' + (freshP ? ' fresh' : '');
    if (!d) { $app.className = 'screen phone center'; SCENE.swap('<div class="logo" style="font-size:2.4rem"><span class="lt">Trivia</span><span class="lt">Tavern</span></div><div class="p-title">Spajam se…</div><div class="p-sub">Soba ' + esc(pcode) + '</div><button class="btn ghost" id="leave" style="margin-top:18px">Odustani i vrati se na početnu</button><button class="home-link" id="connectionDiagnostics">Pomoć s vezom</button>', true, 'connecting'); bind('leave', reset); bind('connectionDiagnostics', openDiagnostics); return; }
    const me = meOf(d);
    const demoBar = (mode === 'demo' && /demotv/.test(location.search) ? '<div class="demo-bar"><button class="btn ghost" id="toTv">TV</button></div>' : '') +
      (netNote ? '<div class="err net-reconnecting" role="status" style="display:flex;justify-content:space-between;align-items:center;gap:8px">' + esc(netNote) + '<button class="home-link" id="connectionDiagnostics">Pomoć</button><button class="btn ghost" id="leave2">Izađi</button></div>' : '');
    const head = (me ? '<div class="p-top"><span class="p-me" id="meMenu" role="button" tabindex="0" aria-haspopup="dialog" aria-label="Izbornik igre: izađi iz igre, pomoć s vezom"><span class="mini">' + characterFrame(d, me) + '</span><span>Ti</span><span class="me-dots" aria-hidden="true">⋯</span></span><span>' + esc(d.ph === 'fstart' || d.ph === 'tstart' ? 'Veliko finale' : hudRound(d.rl, d.nr)) + '</span><span data-bk="hud"' + (d.ph === 'reveal' && ((me.g || 0) + (me.ub || 0) + (me.br || 0) + (me.ob || 0) + (me.tp || 0)) !== 0 ? ' data-ck="hud" data-cu="' + (me.sc - (me.g || 0) - (me.ub || 0) - (me.br || 0) - (me.ob || 0) - (me.tp || 0)) + '" data-to="' + me.sc + '" data-suf=" b" data-cud="' + Math.max(0, Math.round(2150 + whT(d).end - Math.max(0, d.dur - d.ms))) + '" data-cdur="500"' : '') + '>' + (d.ph === 'fstart' || d.ph === 'tstart' ? '' : d.fin ? (me.st >= d.steps ? icImg('crown') + ' Kruna' : me.top ? icImg('crown') + ' Vrh' : 'Stepenica ' + (me.st || 0) + '/' + (d.steps - 1)) : me.sc + ' b') + '</span></div>' : '');
    const center = (inner) => { $app.className = 'screen phone center' + (freshP ? ' fresh' : ''); return inner; };
    let h = '';
    if (!me) {
      h = center(d.ph === 'lobby' ? '<div class="p-title">Prijavljujem te…</div>' : '<div class="p-title">Igra je u tijeku</div><div class="p-sub">Pričekaj kraj pa uđi u sljedeću igru.</div>');
    } else switch (d.ph) {
      case 'lobby': {
        const taken = {}; d.P.forEach((p) => { if (p.id !== PID && !p.b) taken[p.a] = p.n; });
        const grid = PICK_ORDER.map((i) => { const a = AV[i], tk = taken[i] !== undefined;
          return '<button class="av-pick' + (me.a === i ? ' me' : '') + (L.popAv === i ? ' pop' : '') + '" data-av="' + i + '"' + (tk ? ' disabled' : '') + ' aria-label="' + esc(a.n) + (tk ? ', zauzeto' : '') + '">' +
            '<span class="pick-img">' + avSvg(i, me.a === i ? 'happy' : 'idle') + '</span><span class="pick-nm">' + esc(a.n) + '</span>' + (tk ? '<span class="pick-tk">Zauzeto</span>' : '') + '</button>'; }).join('');
        L.popAv = null;
        const hostId = d.ntv && d.P.length ? d.P[0].id : null;
        const rows = d.P.map((p) => '<div class="lob-row" data-player-id="' + esc(p.id) + '" data-a="' + p.a + '"' + (p.b ? ' data-bot="1"' : '') + '><span class="mini">' + avSvg(p.a, 'idle') + '</span><span class="nm">' + esc(p.n) + (p.id === hostId ? '<span class="crown" title="Domaćin">' + icImg('crown') + '</span>' : '') + (p.id === PID ? '<span class="you">Ti</span>' : '') + '</span>' +
          (p.b ? '<span class="st bot"><img class="tavern-bot" src="ui/bot-medal.webp" alt="" aria-hidden="true"> Bot</span></div>' : '<span class="st' + (p.c ? '' : ' off') + '">' + (p.c ? '<i class="ck">✓ </i>U sobi' : 'Nije povezan') + '</span></div>')).join('');
        let invite = '', cta = '';
        if (mode === 'hostp') {
          const open = !!L.inv, qr = open ? qrSvg(appUrl() + joinHash(d.code)) : '';
          invite = '<button class="btn ghost lob-toggle" id="lobInv" aria-haspopup="dialog" aria-expanded="' + open + '">Pozovi igrače <span class="lob-chip">Kod <b class="lob-code">' + esc(d.code) + '</b></span></button>' +
            (open ? '<div class="inv-modal" id="invModal" role="dialog" aria-modal="true" aria-label="Pozivnica"><div class="inv-card"><span class="inv-tt">Pozovi igrače</span><span class="lob-code-l">Kod sobe</span><span class="inv-code">' + esc(d.code) + '</span>' + (qr ? '<div class="lob-qr inv-qr">' + qr + '</div>' : '') +
              '<span class="lob-addr">Skeniraj QR ili otvori ' + esc(location.host + location.pathname.replace(/index\.html$/, '')) + ' i upiši kod.</span><button class="btn" id="shareInvite">Podijeli pozivnicu</button><input id="inviteLink" class="invite-link" readonly hidden aria-label="Poveznica za pridruživanje"><span class="p-sub" id="shareNotice" role="status"></span><button class="btn lob-cta" id="invClose">Zatvori</button></div></div>' : '');
          cta = setTop(d, true) + setLen(d) + setEnd(d) + catPick(d) + mgPick(d) + cmToggle(d) + twistsToggle(d) + rushToggle(d) + lobDev(d) + '<button class="btn lob-cta" id="dstart"' + (d.P.length < 2 || catFew(d) ? ' disabled' : '') + '>Započni igru</button>' + (catFew(d) ? '<div class="lob-wait">Uključi barem 4 kategorije.</div>' : d.P.length < 2 ? '<div class="lob-wait">Nema nikoga? <button class="btn ghost lob-addbots" data-botsset="3"><img class="tavern-bot" src="ui/bot-medal.webp" alt="" aria-hidden="true"> Igraj s 3 bota</button></div>' : '');
        } else if (mode === 'demo') {
          const nb = d.P.filter((p) => p.b).length;
          cta = setTop(d, true) + setLen(d) + setEnd(d) + catPick(d) + mgPick(d) + cmToggle(d) + twistsToggle(d) + rushToggle(d) + lobDev(d) + '<button class="btn lob-cta" id="dstart"' + (nb < 1 || catFew(d) ? ' disabled' : '') + '>Započni igru</button><div class="lob-wait">' + (catFew(d) ? 'Uključi barem 4 kategorije.' : nb < 1 ? 'Dodaj barem jednog bota.' : 'Igraš protiv ' + botWord(nb) + '. Bacat će moći i na tebe!') + '</div>';
        } else {
          cta = setTop(d, false) + setLen(d) + setEnd(d) + catPick(d) + mgPick(d) + cmToggle(d) + twistsToggle(d) + rushToggle(d) + lobDev(d) + '<div class="lob-wait">Igra počinje kad domaćin pritisne „Započni igru“.</div><div class="lob-codepl">Kod sobe: <b>' + esc(d.code) + '</b></div>';
        }
        const startAt = cta.indexOf('<button class="btn lob-cta"');
        const settingsAt = startAt >= 0 ? startAt : cta.indexOf('<div class="lob-wait"');
        const settings = settingsAt >= 0 ? cta.slice(0, settingsAt) : cta;
        const actions = settingsAt >= 0 ? cta.slice(settingsAt) : '';
        h = '<div class="lob waiting-room' + (L.lobPanel === 'settings' ? ' set-open' : '') + '"><div class="p-title lob-title"><span class="lob-tt">Igrači u sobi <span class="lob-count">' + d.P.length + '/' + d.max + '</span></span></div>' +
          '<div class="lob-players" aria-label="Igrači u sobi">' + rows + '</div>' + invite +
          '<div class="lob-tools"><button class="btn ghost" id="lobAvatar" aria-expanded="' + (L.lobPanel === 'avatar') + '">Promijeni lika</button>' +
          (settings ? '<button class="btn ghost" id="lobSettings" aria-expanded="' + (L.lobPanel === 'settings') + '">Postavke igre</button>' : '') + '</div>' +
          (L.lobPanel === 'avatar' ? '<div class="av-grid">' + grid + '</div>' : '') +
          (L.lobPanel === 'settings' ? '<div class="lob-set-ov inv-modal' + (document.getElementById('lobSetOv') ? ' again' : '') + '" id="lobSetOv" role="dialog" aria-modal="true" aria-label="Postavke igre"><div class="inv-card cat-card lob-set-card"><div class="lob-set-t">Postavke igre</div><div class="lob-settings">' + settings + (mode === 'demo' ? '' : '<div class="lob-links"><button class="home-link" id="lobbyDiagnostics">Pomoć s vezom</button></div>') + '</div><button class="btn lob-cta" id="lobSetDone">Gotovo</button></div></div>' : '') +
          actions + '<button class="home-link" id="leave">Izađi</button></div>';
        break;
      }
      case 'intro':
        h = annHtml(d);
        break;
      case 'vote': case 'voteResult': {
        const res = d.ph === 'voteResult', rl = roulette(d);
        const mine = L.sent ? L.sent.v : (me.vt !== undefined ? me.vt : (me.ok ? -2 : -1));
        const ppBy = d.P.find((p) => p.pk), ppMe = d.P.find((p) => p.id === PID), ppAvail = !res && !ppBy && mine === -1 && ppMe && ppMe.pa !== 0 && !d.fin, ppShow = !!ppMe && !d.fin;
        const ppOld = ppSeen(d, ppBy);
        // gumb je uvijek na istom mjestu (ekran se ne pomiče); kad se ne može iskoristiti, siv je i kaže zašto
        const ppWhy = ppAvail ? (L.ppOn ? 'Sad dodirni vrata koja želiš' : 'Ti biraš kategoriju, bez glasanja · jednom po igri') : ppMe && ppMe.pa === 0 ? 'Već iskorišten u ovoj igri' : ppBy ? 'U ovoj rundi: ' + esc(ppBy.n) : res ? 'Dostupan u sljedećem glasanju' : 'Glas je predan';
        const ppBar = ppShow ? (ppAvail ? '<button class="pp-bar' + (L.ppOn ? ' on' : '') + '" id="ppBtn" aria-pressed="' + (L.ppOn ? 'true' : 'false') + '">'
          : '<div class="pp-bar off" aria-disabled="true"' + (res && ppBy ? ' style="visibility:hidden"' : '') + '>') + '<span class="pp-med" aria-hidden="true"></span><span class="pp-txt"><b>POWER PICK</b><small>' + ppWhy + '</small></span>' + (ppAvail ? '</button>' : '</div>') : '';
        const doorBtns = d.cats.map((c, i) => {
          const who = d.P.filter((p) => p.vt === i);
          const faces = voterFaces(who, 4);
          const cls = res ? (i === d.cw ? ' win' : ' lose') : (mine === i ? ' picked' : '');
          const dst = !res && mine !== -1 ? (mine === i ? 'picked' : 'dim') : '';
          const ppT = ppBy && ppBy.vt === i ? '<span class="pp-tag' + (ppOld ? ' pp-old' : '') + '"><span class="pp-av">' + avSvg(ppBy.a, 'happy') + '</span><span class="pp-tx">' + esc(ppBy.n) + '</span><span class="pp-lb"> Power pick</span></span>' : '';
          return '<button class="door-btn o' + i + cls + (ppT ? ' pp-on' : '') + (L.ppOn && !res && mine === -1 ? ' pp-arm' : '') + '" data-v="' + i + '" data-bk="dv' + i + '" data-bv="' + dst + '"' + (dst ? ' data-ba="' + (dst === 'picked' ? 'pickIn' : 'dimIn') + '"' : '') + (rl ? ' style="--rd:' + rl.R + 'ms"' : '') + (res || mine !== -1 || ppBy ? ' disabled' : '') + '>' + (rl ? rl.spot(i) : '') + ppT + catIll(c) + '<span class="dname"><span>' + esc(c) + '</span></span>' +
            '<span class="dvoters">' + faces + '</span>' + '</button>';
        }).join('');
        const cwN = d.cats[d.cw] || '', resT = '<span class="vc' + (cwN.length > 18 ? ' long' : '') + '" style="color:var(--gold)">' + arcText(cwN) + '</span>';
        h = (rl ? '<style>' + rl.css + '</style>' : '') + head + (res ? '<div class="timer spent" aria-hidden="true"><div></div></div>' : timerHtml()) + '<div class="vote-head"><div class="p-title">' + (res ? (rl ? '<span class="rl-pre" style="--rd:' + rl.R + 'ms">' + arcText('Ždrijeb bira…') + '</span><span class="rl-post" style="--rd:' + rl.R + 'ms">' + resT + '</span>' : resT) : arcText(d.ir ? 'Pitanje sa slikom' : 'Odaberi kategoriju')) + '</div>' +
          '<div class="p-sub" data-bk="vwait" data-ba="subIn">' + (res ? (d.tie ? '<span' + (rl ? ' class="rl-post" style="--rd:' + rl.R + 'ms"' : '') + '>' + arcText('Neriješeno! Odlučio je ždrijeb.', 0.6) + '</span>' : ppBy ? '<img class="ic" src="ui/pp-medal.webp" alt="" draggable="false"> Power pick: ' + esc(ppBy.n) : arcText(d.tw ? 'Obrat: ' + d.tw.n + '!' : d.nextPw ? 'Slijede moći…' : 'Kreće pitanje…', 0.6)) : '<span class="vh-hold" aria-hidden="true">' + arcText(d.tw ? 'Obrat: ' + d.tw.n + '!' : d.nextPw ? 'Slijede moći…' : 'Kreće pitanje…', 0.6) + '</span>') + '</div></div>' +
          '<div class="door-btns">' + doorBtns + '</div>' + ppBar +

          '';
        break;
      }
      case 'cast': {
        if (d.ntv) { h = head + '<div class="p-title">Bacanje moći!</div>' + castHtml(d); break; }
        const hits = (d.ev || []).filter((e) => e.t === PID || (e.f === PID && (e.rb || e.cap)));
        const hitLine = (e) => e.f === PID
          ? (e.cap ? esc(nameOf(d, e.t)) + ': meta je već na limitu napada.' : e.fz ? esc(nameOf(d, e.t)) + ': napad se rasplinuo na štitu.' : esc(nameOf(d, e.t)) + ' odbija tvoj napad štitom: dobivaš ' + POWERS[e.p].n)
          : esc(nameOf(d, e.f)) + ' ti šalje: ' + POWERS[e.p].n + (e.cap ? ' (dosegnut limit napada)' : e.b ? ' (štit ga odbija)' : '');
        h = center(head + '<div class="p-title" style="color:var(--gold)">Gledaj TV!</div><div class="p-cast-me bob">' + avSvg(me.a, hits.some((e) => (e.t === PID && !e.b) || (e.f === PID && e.rb && !e.fz)) ? 'shocked' : 'idle') + '</div>' +
          (hits.length ? '<div class="p-sub">' + hits.map(hitLine).join('<br>') + '</div>' : '<div class="p-sub">' + (d.ev && d.ev.length ? 'Moći lete po pozornici…' : 'Svi su odabrali!') + '</div>'));
        break;
      }
      case 'howto': h = center(head + howtoHtml(d)); break;
      case 'order': h = head + timerHtml() + orderPhone(d, me); break;
      case 'hilo': h = head + timerHtml() + hiloPhone(d, me); break;
      case 'num': h = head + timerHtml() + numPhone(d, me); break;
      case 'svitak': h = head + timerHtml() + svPhone(d, me); break;
      case 'svitakReveal': h = head + chalReveal(d, me, esc(d.sv.n), svSolution(d, me), me.g ? 'Osvojeni bodovi' : 'Pečati su ostali zatvoreni', (me.sp && me.sp.length ? me.sp.join(' + ') + (me.k === 3 ? ' + 100' : '') : '0')); break;
      case 'numReveal': h = head + chalReveal(d, me, esc(d.nm.n), numSolution(d, me), me.g ? ((me.nr || [])[0] === 1 ? 'Najbliži odgovor!' : 'Dobar pogodak') : 'Drugi su bili bliže', (me.np && me.np.length ? me.np.join(' + ') : '0'), true); break;
      case 'blitz': h = head + timerHtml() + blitzPhone(d, me); break;
      case 'maj': h = head + timerHtml() + majPhone(d, me); break;
      case 'orderReveal': h = head + chalReveal(d, me, 'Točan poredak', '<div class="mg-s">' + esc(d.or.t) + '</div>' + orderSolution(d, lastOrder && lastOrder.k === d.or.it.join('|') ? lastOrder.r : (L.sent && L.sent.r)), 'Točno ' + (me.k || 0) + ' od 4', (me.k || 0) + ' × 150' + (me.k === 4 ? ' + 200 bonus' : '')); break;
      case 'hiloReveal': h = head + chalReveal(d, me, 'Više ili manje', '', 'Točnih: ' + (me.k || 0), (me.k || 0) + ' × 120' + (d.hl && me.k === d.hl.list.length && me.k > 0 ? ' + 200 bonus' : '')); break;
      case 'blitzReveal': h = head + chalReveal(d, me, 'Munjeviti krug', '', mkImg(1) + ' ' + (me.k || 0) + ' · ' + mkImg(0) + ' ' + (me.x || 0), (me.k || 0) + ' × 100 − ' + (me.x || 0) + ' × 50' + ((me.k || 0) * 100 - (me.x || 0) * 50 < 0 ? ' · najmanje 0' : '')); break;
      case 'majReveal': {
        const inW = d.mj.win.includes(me.mv), none = !d.mj.win.length;
        const fb = '<div class="mg-fb ' + (inW ? 'ok' : 'bad') + '">' + (none ? 'Nema većine – svatko je za sebe!' : inW ? 'S većinom si!' : me.mv >= 0 ? 'Ovaj put nisi s većinom.' : 'Nisi glasao.') + '</div>';
        // v213: prije zadnjeg pitanja isti raspored kao glasanje (naslov, podnaslov, pitanje, odgovori na mjestu; dolaze broj glasova i oznake)
        if (!d.mj.last && phoneShown()) { const m = d.mj;
          h = head + '<div class="timer spent" aria-hidden="true"><div style="width:0"></div></div><div class="mg mg-maj mj-same"><div class="mg-t">Što misli većina?</div><div class="mg-s">Pitanje ' + (m.i + 1) + '/' + m.n + ' · pogodi što će većina izabrati</div><div class="mg-q">' + esc(m.q.q) + '</div><div class="p-opts mj-opts">' +
            m.q.o.map((o, i) => '<div class="p-opt o' + i + (m.win.includes(i) ? ' rv-ok' : m.win.length ? ' rv-dim' : '') + (me.mv === i ? ' mine' : '') + '"><span class="otxt">' + String.fromCharCode(65 + i) + ') ' + esc(o) + '</span><b class="cnt">' + m.cnt[i] + '</b></div>').join('') + '</div>' + fb + '</div>';
          break; }
        h = head + '<div class="mg mg-maj' + (d.mj.last ? ' last' : '') + '"><div class="mg-t">Što misli većina?</div><div class="mg-q">' + esc(d.mj.q.q) + '</div>' + majBars(d, me.mv) + fb +
          '</div>' +
          (d.mj.last ? (d.ntv ? '<div class="rv-b mg-b">' + miniBoard(d, true) + '</div>' : rankStat(d, me)) + tdLine(d) : '');
        break;
      }
      case 'uljez': h = head + timerHtml() + ulPick(d, me); break;
      case 'uljezVote': h = head + timerHtml() + ulVote(d, me); break;
      case 'uljezReveal': {
        const u = d.ul, iAm = u.imp === PID, voted = (u.vt || {})[PID];
        const res = iAm ? (u.caught ? 'Ostali su te prozreli' : 'Prošlo je neopaženo!') : voted === u.imp ? 'Pogodak! Uljez je prepoznat' : voted ? 'Ovaj put promašaj' : 'Bez glasa';
        h = head + chalReveal(d, me, 'Uljez u krčmi', ulReveal(d), res, iAm ? (u.caught ? '0' : '400') : voted === u.imp ? '250' : '0'); break;
      }
      case 'duelIntro': h = center(head + momentHtml(d, duelIntroMo(d)) + duelBetPhone(d, me)); break;
      case 'rope': h = head + ropePhone(d, me); break;
      case 'duelResult': h = head + ropeResult(d) + crowdRes(d, me); break;
      case 'power': h = head + timerHtml() + powerPhone(d, me); break;
      case 'question': h = head + questionPhone(d, me); break;
      case 'reveal': h = head + revealPhone(d, me); break;
      case 'sort': h = head + timerHtml() + sortPhone(d, me); break;
      case 'link': h = head + timerHtml() + linkPhone(d, me); break;
      case 'sortReveal': case 'linkReveal': {
        const tot = d.ph === 'sortReveal' ? d.so.it.length : d.li.L.length;
        let sol = '', personal = false;
        if (d.ph === 'sortReveal') sol = lastSort && lastSort.k === d.so.it.join('|') ? sortMissHtml(d, lastSort.p) : sortKeyHtml(d);
        if (d.ph === 'linkReveal' && lastLink && lastLink.k === d.li.L.join('|') + '#' + d.li.R.join('|')) sol = '<div class="lnk rev pairs">' + lnkHtml(d, lastLink.p, d.li.key, true) + '</div>';
        if (d.ph === 'linkReveal' && sol) personal = true;
        if (!sol && d.ph === 'linkReveal') sol = '<div class="pairs" style="width:100%">' + d.li.L.map((l, i) => '<div class="pair" style="font-size:1rem"><span>' + esc(l) + '</span><span class="arrow">→</span><span>' + esc(d.li.R[d.li.key[i]]) + '</span></div>').join('') + '</div>';
        if (d.ntv) {   // v214: rješenje preko cijelog ekrana, zatim rezultat i ploča (mgSplit)
          const t = '<div class="mg-t">' + (d.ph === 'sortReveal' ? 'Razvrstaj pojmove' : 'Spoji parove') + '</div>', res = 'Točno ' + (me.k || 0) + ' od ' + tot;
          const mySort = d.ph === 'sortReveal' && lastSort && lastSort.k === d.so.it.join('|');
          const full = d.ph === 'sortReveal' ? (sol || (mySort ? '<div class="mg-s srt-all">Sve kartice su u pravoj košari!</div>' : sortKeyHtml(d))) : (personal ? '' : '<div class="score-detail">Točno rješenje</div>') + sol;
          h = head + mgSplit(d, '<div class="mg">' + t + full + mgSum(res, me) + '</div>',
            '<div class="mg">' + t + '<div class="score-detail">' + (me.k || 0) + ' × ' + (d.ph === 'sortReveal' ? 150 : 200) + ' bodova</div></div>');
          break;
        }
        h = head + '<div class="result ' + (me.k ? 'ok' : 'none') + '"><div class="p-title">Točno ' + (me.k || 0) + ' od ' + tot + '</div><div class="pts">+' + (me.g || 0) + '</div><div class="score-detail">' + (me.k || 0) + ' × ' + (d.ph === 'sortReveal' ? 150 : 200) + ' bodova</div></div>' +
          (d.ph === 'linkReveal' && !personal ? '<div class="score-detail">Točno rješenje</div>' : '') + sol + (d.ntv ? '<div class="rv-b mg-b">' + miniBoard(d, true) + '</div>' : rankStat(d, me)) + tdLine(d);
        if (!d.ntv) h = center(h);
        break;
      }
      case 'tstart': h = head + '<div class="th-intro"><div class="p-title">Krčmarovo prijestolje</div><div class="th-rules"><ol class="th-steps"><li>' + ((d.th && d.th.n) || 5) + ' pitanja. Prije svakog vidiš samo temu.</li><li>Tajno odabereš koliko bodova ulažeš.</li><li>Točno: ulog dobivaš. Netočno: ulog gubiš.</li><li>Tko je na kraju prvi, sjeda na prijestolje.</li></ol></div>' + throneHtml(d) + (d.readyIntro ? howtoReady(d) : '') + '</div>'; break;
      case 'tbet': h = head + stakePhone(d, me); break;
      case 'fstart': {
        const el = Math.max(0, d.dur - d.ms);
        h = head + '<div class="fs" style="--el:' + el + 'ms;--fe:' + fsEnd(d, me) + 'ms"><div class="p-title">Piramida</div>' +
          '<div class="fs-me">Krećeš s: <b>' + esc(fsLabel(me)) + '</b></div><div class="p-sub fs-rule">' + 'Točno +1, dupli +2, netočno 0. Na vrhu: pitanje za krunu.' + '</div><div class="phone-pyr big">' + pyramidHtml(d, false, { you: true }) + '</div>' + (d.readyIntro ? howtoReady(d) : '') + '</div>';
        break;
      }
      case 'fq': h = head + finalePhone(d, me); break;
      case 'fr': {
        const ok = me.ch === d.cor;
        const el = Math.max(0, d.dur - d.ms), mine = me.ch;
        const wasTop = d.crown && (me.top || me.st >= d.steps);
        const note = me.st >= d.steps ? '<img class="ic" src="ui/ic-crown.webp" alt="" draggable="false"> KRUNA JE TVOJA!' : wasTop ? (mine >= 0 ? 'Kruna izmiče! Ostaješ na vrhu — nova prilika u sljedećem pitanju.' : 'Vrijeme je isteklo · ostaješ na vrhu') :
          ok ? 'Točno! +' + (me.ug || 1) + ((me.ug || 1) === 1 ? ' stepenica' : ' stepenice') + (me.fb === 'd' ? ' · dupli' : '') + (me.top ? ' · <img class="ic" src="ui/ic-crown.webp" alt="" draggable="false"> na vrhu!' : ' · sada ' + me.st + '. stepenica')
          : mine >= 0 ? 'Netočno · ostaješ na ' + me.st + '. stepenici' : icImg('hourglass') + ' Vrijeme je isteklo · ostaješ na ' + me.st + '. stepenici';
        // v213: isti raspored kao pitanje (fq): vrh, pitanje i odgovori ostaju na mjestu, mijenjaju se samo oznake i poruka ispod
        const same = finExtra && finExtra.k === d.q.t;
        const top = same ? finExtra.top.replace('class="crown-k"', 'class="crown-k still"') : (d.crown ? '' : '<div class="fin-prog">' + icx(esc(progTxt(d, me))) + '</div>') + phoneQ(d, '<div class="p-q" style="' + (d.crown ? '' : 'font-size:1.6rem;') + 'text-align:center">' + esc(d.q.t) + '</div>');
        const fo = '<div class="q-area"><div class="p-opts rv-opts' + (d.crown ? '' : ' two fin2') + '">' + d.q.o.map((o, i) => '<div class="p-opt o' + (d.crown ? i : i === 0 ? 3 : 0) + (i === d.cor ? ' rv-ok' + (mine === i ? ' mine' : '') : mine === i ? ' rv-bad' : ' rv-dim') + '">' + (d.crown ? '<span class="shape">' + SHAPES[i] + '</span>' : '') + '<span class="otxt">' + optText(o, i) + '</span></div>').join('') + '</div></div>';
        h = head + '<div class="timer spent" aria-hidden="true"><div style="width:0"></div></div><div class="rv fin-rv" style="--el:' + el + 'ms"><div class="rv-a">' + top + fo + '<div class="fin-note' + (ok ? '' : ' zero') + '">' + note + '</div></div>' +
          '<div class="rv-b">' + (d.ntv ? '<div class="phone-pyr big">' + pyramidHtml(d, true, { delay: 2000, you: true }) + '</div>' + (me.top && me.st < d.steps ? '<div class="p-sub">' + icx(esc(progTxt(d, me))) + '</div>' : '') : progMeter(d, me)) + tdLine(d) + '</div></div>';
        break;
      }
      case 'final':
        h = winHtml(d, false);
        break;
    }
    if (freshP && me) { phoneStep = L.s; phoneSound(d, me); }
    if (me && (!d.ntv || (d.ph !== 'fq' && d.ph !== 'fr')) && (d.ph === 'question' || d.ph === 'reveal' || d.ph === 'fq' || d.ph === 'fr')) h += barRow(d); // odabir moći i mete: bez police s likovima (tu nemaju ulogu)
    KEEP.grab(freshP);
    const z0 = parseFloat($app.style.zoom || '1') || 1;
    const contP = SCENE.swap(demoBar + h, freshP, 'p:' + d.ph);
    // v213: nastavak bez novog ekrana zadržava mjerilo prethodnog ekrana (smije se samo smanjiti, ako sadržaj stvarno ne stane)
    if (contP) contZoom = { k: d.s + ':' + d.ph, z: z0 };
    $app.classList.toggle('lobfit', !!d && d.ph === 'lobby');
    $app.classList.toggle('final-question', !!d && d.ph === 'fq');
    fitScreen();
    // v212: pitanje → otkrivanje bez novog ekrana (CONT): neodabrani odgovori bili su zatamnjeni, a moj zlatno obrubljen; to se glatko vraća,
    // a ne naglo (WAAPI je iznad CSS animacija otkrivanja, kraj prelazi u njihovu vrijednost)
    // imena na postoljima pobjednika: dulje ime se smanji da stane (prije „MAR…” već za pet slova na bočnom postolju)
    $app.querySelectorAll('.wp-n span').forEach(shrinkFit);
    if (contP && d.ph === 'reveal' && me && me.ch >= 0 && !isReducedMotion()) undimRv = { s: d.s, ch: me.ch, t0: performance.now() };
    // ponovni crtež tijekom otkrivanja stvara nove elemente: animacija se nastavlja gdje je stala
    if (undimRv && undimRv.s === d.s && d.ph === 'reveal') {
      const dt = performance.now() - undimRv.t0;
      if (dt < 420) $app.querySelectorAll('.rv-opts > .p-opt').forEach((e, i) => { try {
        const a = e.animate(i === undimRv.ch ? [{ boxShadow: 'inset 0 0 0 3px rgba(232, 170, 80, 0.95), inset 0 0 18px rgba(232, 170, 80, 0.28)' }, {}] : [{ opacity: 0.6 }, {}], { duration: 420, easing: 'ease-out' });
        a.currentTime = dt;
      } catch (x) {} });
    }
    if (d.ph === 'fq') {
      const area = $app.querySelector('.q-area');
      if (area) {
        const hint = () => {
          const scrollable = /^(auto|scroll)$/.test(getComputedStyle(area).overflowY) && area.scrollHeight > area.clientHeight + 1;
          const bottom = area.getBoundingClientRect().bottom;
          // Efekti, sjene i animacije mogu povećati scrollHeight i kada su svi odgovori vidljivi.
          const hiddenAnswer = [...area.querySelectorAll('.p-opts .p-opt')].some((answer) => {
            const text = answer.querySelector('.otxt') || answer;
            return text.getBoundingClientRect().bottom > bottom + 2;
          });
          area.classList.toggle('more-answers', scrollable && hiddenAnswer);
        };
        area.addEventListener('scroll', hint, { passive: true });
        area.addEventListener('animationend', hint);
        hint();
      }
    }
    syncCharacterReactions(d);
    walkFromRow();
    lobbyFeedback(d);
    MOTION.after('p:' + d.ph + ':' + d.s);
    KEEP.put();
    if (freshP && !contP) $app.classList.add('fresh');
    if (d.ph === 'cast' && d.ntv) CAST.start(document.getElementById('castStage'), d, true);
    bindPhone(d, me);
    if (freshP && me && d.ph === 'reveal' && ((me.g || 0) + (me.ub || 0)) > 0) flyPoints(L.s, (me.g || 0) + (me.ub || 0), d);
    tick();
  }

  function barRow(d) {
    // otkrivanje: prazna polica nestane zajedno s odgovorima, kad dođe ploča bodova (isto vrijeme kao .rv-a)
    const rv = d.ph === 'reveal' ? ' style="--el:' + Math.max(0, d.dur - d.ms) + 'ms;--rvo:' + whT(d).end + 'ms"' : '';
    return '<div class="bar-row' + (d.ph === 'reveal' ? ' rv-hold' : '') + '"' + rv + '>' + d.P.map((p) => '<div class="bw' + (p.id === PID ? ' me' : '') + '" data-pid="' + esc(p.id) + '" title="' + esc(p.n) + '" aria-label="' + esc(p.n) + '"><span class="glow"></span>' + characterFrame(d, p) + (p.ok ? '<span class="ok" data-bk="bw' + esc(p.id) + '" data-bv="1">✓</span>' : '') + '</div>').join('') + '</div>';
  }
  // tekst savijen po luku drvene ploče: svako slovo malo spušteno i zakrenuto prema krajevima (čitači ekrana čuju cijeli tekst)
  function arcText(t, k) {
    const ch = [...t], n = ch.length, h = (n - 1) / 2 || 1;
    const ak = ((k || 1) * Math.min(1, n / 18)).toFixed(2);
    return '<span class="arc" aria-label="' + esc(t) + '" style="--ak:' + ak + '">' + ch.map((c, i) => '<span aria-hidden="true" style="--t:' + ((i - h) / h).toFixed(3) + '">' + (c === ' ' ? '&nbsp;' : esc(c)) + '</span>').join('') + '</span>';
  }
  function hudRound(rl, nr) { const m = /^Runda (\d+)(?: ·|$)/.exec(rl || ''); return m ? 'Runda ' + m[1] + '/' + (nr || 3) : (rl || ''); }
  const ANN_SUB = { 'Runda 1': 'Brži točan odgovor donosi više bodova.', 'Runda 2': 'Vrijeme je za novu rundu.', 'Runda 3': 'Još samo jedna runda.', 'Veliko finale': 'Sve se odlučuje sada.' };
  function annHtml(d) {
    const t = d.it.t || '', fin = /finale|prijestolje/i.test(t);
    return '<div class="ann' + (fin ? ' fin' : '') + '" style="--dur:' + Math.max(800, d.dur) + 'ms;--el:' + Math.max(0, d.dur - d.ms) + 'ms"><div class="ann-t" style="--n:' + Math.max(4, t.length) + '">' + esc(t) + '</div><div class="ann-s">' + esc((/^Runda \d+$/.test(t) && t !== 'Runda 1' ? (t === 'Runda ' + (d.nr || 3) ? 'Još samo jedna runda.' : 'Vrijeme je za novu rundu.') : ANN_SUB[t]) || d.it.sub || '') + '</div></div>';
  }
  // ilustracije kategorija na vratima (ui/cat/<naziv>.webp); kategorija bez slike ima prazna vrata
  const CAT_ILL = new Set(['kemija', 'kuhinje-svijeta', 'moda', 'videoigre', 'geografija', 'povijest', 'znanost', 'sport', 'film-i-tv', 'glazba', 'hrana-i-pice', 'zivotinje', 'hrvatska', 'opcenito', 'svemir', 'ljudsko-tijelo', 'matematika-i-brojevi', 'knjizevnost', 'umjetnost', 'mitologija', 'jezici-i-rijeci', 'drevne-civilizacije', 'nogomet', 'olimpijske-igre', 'automobili-i-promet', 'crtani-filmovi', 'superjunaci-i-stripovi', 'tehnologija-i-internet', 'hrvatski-gradovi-i-otoci', 'hrvatski-obicaji-i-bastina', 'europa', 'zastave-i-glavni-gradovi', 'serije', 'prijatelji', 'bajke-i-djecje-price', 'drustvene-igre-i-igracke', 'vrijeme-i-klima', 'more-i-oceani', 'biljke-i-priroda', 'rekordi-i-superlativi', 'izumi-i-otkrica', 'brendovi-i-logotipi', 'eurosong', 'dinosauri-i-prapovijest', 'reklame-i-slogani', 'internet-i-memovi', 'bozic-i-blagdani', 'slavni-parovi-i-obitelji', 'anime', 'estrada-i-slavne-osobe']);
  function catSlug(c) { return String(c).toLowerCase().replace(/[čć]/g, 'c').replace(/đ/g, 'd').replace(/š/g, 's').replace(/ž/g, 'z').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function avStrip(el) {
    const mine = el.querySelector('.av-pick.me');
    if (mine && mine.offsetLeft + mine.offsetWidth > el.clientWidth) el.scrollLeft = mine.offsetLeft - 6;
    el.onscroll = () => { el.classList.toggle('more-l', el.scrollLeft > 2); el.classList.toggle('more-r', el.scrollLeft + el.clientWidth < el.scrollWidth - 2); };
    el.onscroll();
  }
  function catIll(c) { const k = catSlug(c); return CAT_ILL.has(k) ? '<img class="dill" src="ui/cat/' + (CAT_FILE[k] || k) + '.webp" alt="" draggable="false">' : ''; }
  // zamijenjene slike dobivaju novo ime datoteke, da service worker ne posluži staru iz predmemorije
  const CAT_FILE = { anime: 'anime-v2' };
  function voterFaces(list, maxN) {
    const show = list.length > maxN ? list.slice(0, maxN - 1) : list;
    return show.map((p) => '<span class="vface" title="' + esc(p.n) + '">' + avSvg(p.a, 'idle') + '</span>').join('') + (list.length > show.length ? '<span class="vface more">+' + (list.length - show.length) + '</span>' : '');
  }
  function winHtml(d, tv) {
    const legBtn = d.lg ? '<button class="btn lg-open" id="legOpen"><img class="ic" src="ui/ic-scroll.webp" alt="" draggable="false"> Legende ove krčme</button>' : '';
    const ranked = legRank(d);
    const w = d.P.find((p) => p.id === d.win) || ranked[0];
    const act = tv ? '<div class="win-act">' + legBtn + '<button class="btn win-cta" id="again">Igraj ponovno</button><button class="btn ghost" id="quit">Početni ekran</button></div>'
      // mobitel: sve tipke u jednom redu (glavna šira), da likovi i cijeli poredak stanu
      : '<div class="win-act win-row">' +
        (d.lg ? '<button class="btn ghost lg-open" id="legOpen"><img class="ic" src="ui/ic-scroll.webp" alt="" draggable="false"> Legende</button>' : '') + '<button class="btn win-cta" id="leave">Početna</button></div>';
    if (!w) return '<div class="winscr"><div class="win-t">Kraj igre</div>' + act + '</div>';
    const others = ranked.filter((p) => p !== w);
    const fig = (p, cls, pose, lab) => p ? '<div class="win-fig ' + cls + '" data-pose="' + pose + '"><span class="pic">' + avSvg(p.a, pose) + '</span>' + (lab ? '<span class="pl">' + lab + '</span>' : '') + '</div>' : '<div class="win-fig ' + cls + '"></div>';
    const hero = '<div class="win-hero">' + fig(others[0], 'side', 'idle', others[0] ? '2. ' + esc(others[0].n) : '') + fig(w, 'main', 'victory', '') + fig(others[1], 'side', 'idle', others[1] ? '3. ' + esc(others[1].n) : '') + '</div>';
    const me = d.P.find((p) => p.id === PID);
    const sub = !tv && me ? (w.id === PID ? 'Tvoja je kruna! Vladar Trivia Taverna!' : 'Vladar Trivia Taverna!') : 'Vladar Trivia Taverna!';
    // pobjednik je uvijek prvi (i kad je ždrijeb ili prijestolje odlučio); ostali s istim rezultatom dijele mjesto
    const rk = []; ranked.forEach((p, i) => { rk.push(i > 1 && finalPosition(d, p) === finalPosition(d, ranked[i - 1]) ? rk[i - 1] : i + 1); });
    const board = '<div class="mboard wide">' + ranked.map((p, i) => '<div class="rank-row' + rkCls(rk[i]) + (p.id === PID ? ' me' : '') + '"><span class="pos">' + rk[i] + '.</span><span class="mini">' + avSvg(p.a) + '</span><span class="nm">' + esc(p.n) + (!tv && p.id === PID ? '<span class="you">Ti</span>' : '') + '</span><span class="sc">' + esc(finalPosition(d, p)) + '</span></div>').join('') + '</div>';
    const name = '<div class="win-name">' + esc(w.n) + '</div><div class="win-sub">' + sub + '</div>';
    const lgo = d.lg && LEGV.open === d.lg.id ? legHtml(d, tv) : '';
    const klh = tv && d.lg && d.lg.kl ? '<div class="win-kl"><img class="ic" src="ui/ic-crowd.webp" alt="" draggable="false"> ' + esc(d.lg.kl) + '</div>' : '';
    if (tv) return '<div class="winscr"><div class="win-t">Pobjednik!</div><div class="win-left">' + hero + name + '</div><div class="win-right">' + klh + board + '</div>' + act + '</div>' + lgo;
    // mobitel (mockup Pobjednik!): likovi na postolju s tri stupnja, imena na pločicama, podnaslov na vrpci
    const pf = (p, c, pose) => p ? '<div class="win-fig wp-f ' + c + '" data-pose="' + pose + '"><span class="pic">' + avSvg(p.a, pose) + '</span></div>' : '';
    const pn = (p, c) => p ? '<div class="wp-n ' + c + '"><span>' + esc(p.n) + '<small class="wp-sc">' + esc(finalPosition(d, p)) + '</small></span></div>' : '';
    const psub = !tv && me && w.id === PID ? 'Tvoja je kruna!' : 'Vladar Trivia Taverna!';
    const rest = ranked.slice(3);
    const phoneBoard = rest.length ? '<div class="mboard wide">' + rest.map((p, j) => { const i = j + 3; return '<div class="rank-row' + rkCls(rk[i]) + (p.id === PID ? ' me' : '') + '"><span class="pos">' + rk[i] + '.</span><span class="mini">' + avSvg(p.a) + '</span><span class="nm">' + esc(p.n) + (p.id === PID ? '<span class="you">Ti</span>' : '') + '</span><span class="sc">' + esc(finalPosition(d, p)) + '</span></div>'; }).join('') + '</div>' : '';
    const pod = '<div class="win-pod"><div class="wp-stage">' + pf(others[0], 'p2', 'idle') + pf(others[1], 'p3', 'idle') + pf(w, 'p1', 'victory') +
      pn(w, 'n1') + pn(others[0], 'n2') + pn(others[1], 'n3') + '<div class="wp-sub"><span>' + psub + '</span></div></div></div>';
    return '<div class="winscr wsv2"><div class="win-t"><span>Pobjednik!</span></div>' + pod + klh + phoneBoard + act + '</div>' + lgo;
  }
  // ---------- Tavern Director ----------
  const pById = (d, id) => d.P.find((p) => p.id === id);
  function tmFig(d, id, pose, cls) {
    const p = pById(d, id); if (!p) return '';
    return '<div class="tm-fig' + (cls || '') + '"><div class="pic">' + avSvg(p.a, pose || 'idle') + '</div><span class="tm-nm">' + esc(p.n) + '</span></div>';
  }
  function momentHtml(d, m) {
    const ids = m.a || [], poses = m.pose || [];
    const figs = ids.length === 2 && m.vs ? tmFig(d, ids[0], poses[0]) + '<span class="tm-vs">VS</span>' + tmFig(d, ids[1], poses[1]) : ids.map((id, i) => tmFig(d, id, poses[i])).join('');
    const mem = m.t === 'Krčma pamti';
    return '<div class="tm' + (mem ? ' mem' : '') + '" style="--dur:' + Math.max(800, d.dur) + 'ms;--el:' + Math.max(0, d.dur - d.ms) + 'ms"><div class="tm-figs">' + figs + '</div><div class="tm-t">' + icx(esc(m.t)) + '</div><div class="tm-s">' + esc(m.s || '') + '</div></div>';
  }
  // Na mobitelu krčmarov komentar je mala značka u retku igrača na ploči (dodir pokaže cijelu rečenicu);
  // velika kartica ostaje na TV-u i za komentare bez igrača.
  const MO_BADGE = { NEW_LEADER: 'Novi vođa', LEAD_HABIT: 'Opet na vrhu', THRONE: 'Ruši vladara', RIVAL_LEAD: 'Rivali', RIVAL_SWAP: 'Rivali', RIVALRY: 'Rivali', RIVAL_AGAIN: 'Stari računi', RIVAL_FIRST: 'Prva krv',
    REPEAT_TARGET: 'Ista meta', REVENGE: 'Osveta', POWER_REVENGE: 'Uzvrat', CB_RISE: 'Povratak', COMEBACK: 'Povratak', COMEBACK_BIG: 'S dna na vrh', STREAK3: '3 zaredom', STREAK5: '5 zaredom',
    STREAK_BROKEN: 'Kraj niza', WRONG3: '3 promašaja', BET_WIN: 'Ulog uspio', PJ_LEAD: 'Prednost', PJ_UP: 'Penje se', PJ_TIE: 'Izjednačeno', THRONE_TAKE: 'Na prijestolju', THRONE_TIE: 'Pobjeda', CLOSE_RACE: 'Tijesno',
    POWER_HABIT: 'Voli moći', MOST_TARGETED: 'Meta večeri', CATEGORY_HABIT: 'Stručnjak', FINAL_CALL: 'Posljednji poziv' };
  const MO_PAIR = new Set(['RIVAL_LEAD', 'RIVAL_SWAP', 'RIVALRY', 'RIVAL_AGAIN', 'RIVAL_FIRST', 'PJ_TIE', 'CLOSE_RACE']);
  // rivalstvo vide samo dvoje rivala (na svom mobitelu); ostali igrači i TV ga ne vide na mobitelu
  const MO_RIVAL = new Set(['RIVAL_LEAD', 'RIVAL_SWAP', 'RIVALRY', 'RIVAL_AGAIN', 'RIVAL_FIRST']);
  const moHidden = (d) => !!(d && d.mo && MO_RIVAL.has(d.mo.k) && phoneShown() && !(d.mo.a || []).includes(PID));
  const MO_SKIP = new Set(['THRONE_TAKE', 'THRONE_TIE', 'FINAL_CALL']);
  function moBadge(d) {
    // tko je na prijestolju vidi se na samom prijestolju iznad ploče: bez ponovljene značke
    const m = d && d.mo; if (!m || moHidden(d) || MO_SKIP.has(m.k) || !Array.isArray(m.a) || !m.a.length || !d.P.some((p) => p.id === m.a[0])) return null;
    const label = MO_BADGE[m.k] || (m.k ? String(m.t || '').replace(/^\S+\s+/, '').replace(/!$/, '').slice(0, 20) : 'Na vrhu');
    if (!label) return null;
    // trenuci između dvoje (rivali, izjednačeno, tijesno): značka u retku oba igrača, da se vidi na koga se odnosi
    const pids = MO_PAIR.has(m.k) ? m.a.filter((id) => d.P.some((p) => p.id === id)) : [m.a[0]];
    // rival: samo mačevi, i to samo kod drugog igrača (tko ti je rival); dodir kaže zašto
    if (MO_RIVAL.has(m.k) && m.a.includes(PID)) { const o = m.a.find((id) => id !== PID && d.P.some((p) => p.id === id)); return o ? { pid: o, pids: [o], html: icx('⚔️') } : null; }
    // niz točnih: kratka vatrica (🔥×3); dodir pokaže cijelu rečenicu
    const streak = { STREAK3: 3, STREAK5: 5 }[m.k];
    if (streak) return { pid: m.a[0], pids, html: '<span class="fire" aria-hidden="true">🔥</span>×' + streak };
    // ostali trenuci (novi vođa, odbijanac…) bez značke na ploči (v210): na mobitelu se nisu vidjeli cijeli i nisu nužni
    return null;
  }
  // rivalstvo iz moje perspektive: tko mi je rival i zašto
  function rivalWhy(d) {
    const m = d.mo; if (!m || !MO_RIVAL.has(m.k) || !(m.a || []).includes(PID)) return null;
    const oid = m.a.find((id) => id !== PID), o = d.P.find((p) => p.id === oid); if (!o) return null;
    const me1 = m.a[0] === PID, n = o.n;
    const why = {
      RIVAL_LEAD: 'Ti i ' + n + ' izmjenjujete se u vodstvu.',
      RIVAL_SWAP: 'Ti i ' + n + ' stalno mijenjate mjesta na ljestvici.',
      RIVALRY: 'Ti i ' + n + ' cijelu ste večer blizu i ciljate jedno drugo.',
      RIVAL_FIRST: me1 ? 'Prvi put ciljaš: ' + n + '.' : n + ' te prvi put cilja.',
      RIVAL_AGAIN: me1 ? 'Opet ciljaš: ' + n + '.' : n + ' te opet cilja.'
    }[m.k];
    return [n + ' ti je rival', why || ''];
  }
  document.addEventListener('click', (e) => { const b = e.target && e.target.closest && e.target.closest('.mob'); if (!b || !S || !S.mo) return; AUDIO.play('tap');
    let el = document.getElementById('moNotice');
    if (!el) { el = document.createElement('div'); el.id = 'moNotice'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    const rv = rivalWhy(S);
    const sk = { STREAK3: 3, STREAK5: 5 }[S.mo.k], who = sk && S.P.find((p) => p.id === (S.mo.a || [])[0]);
    el.innerHTML = rv ? '<b>' + icx('⚔️') + ' ' + esc(rv[0]) + '</b><span>' + esc(rv[1]) + '</span>' : sk ? '<b><span class="fire" aria-hidden="true">🔥</span>×' + sk + '</b><span>' + esc(who ? who.n : 'Igrač') + ': ' + (sk === 5 ? '5 točnih odgovora zaredom' : sk + ' točna odgovora zaredom') + (who && who.sb ? ', bonus +' + fmtN(who.sb) : '') + '</span>' : '<b>' + icx(esc(S.mo.t)) + '</b><span>' + esc(S.mo.s || '') + '</span>'; feedbackPulse(el, true);
    el.onclick = () => el.remove(); clearTimeout(el.timer); el.timer = setTimeout(() => el.remove(), 4500); });
  // trenutak ispod poretka (ne poseban ekran); el = ms od početka faze
  function tdLine(d) {
    // mobitel: komentar je samo značka u retku ploče (dodir pokaže cijelu rečenicu); bez značke se ne prikazuje
    const m = d.mo; if (!m || moHidden(d) || phoneShown()) return '';
    const el = Math.max(0, d.dur - d.ms), ids = m.a || [], poses = m.pose || [];
    const figs = ids.map((id, i) => { const p = pById(d, id); return p ? '<span class="mini">' + avSvg(p.a, poses[i] || 'idle') + '</span>' : ''; }).join('');
    const lv = m.lv === 3 ? ' lv3' : m.lv === 2 ? ' lv2' : '';
    return '<div class="tdl' + (m.t === 'Krčma pamti' ? ' mem' : '') + lv + '" data-mo="' + (+m.id || 0) + '" style="--el:' + el + 'ms"><span class="figs">' + figs + '</span><span class="tx"><b>' + icx(esc(m.t)) + '</b><span>' + esc(m.s || '') + '</span></span></div>';
  }
  function tdSting(d) { if (!d.mo || moHidden(d)) return; const split = d.ntv && /^(sort|link|order|num|svitak|uljez)Reveal$/.test(d.ph), at = 2700 + (d.ph === 'reveal' ? whT(d).end : split ? MG_RVO : 0), el0 = Math.max(0, d.dur - d.ms); if (el0 > at + 800) return; const s0 = d.s, wait = Math.max(0, at - el0); setTimeout(() => { const v = S || (game && game.view()); if (v && v.s === s0) AUDIO.play(d.mo.snd || 'stingSmall'); }, wait); }
  function duelIntroMo(d) { return { t: '⚔️ Izazov vođi!', s: 'Točno vuče konop, netočno ga vraća. Ulog: ' + d.du.sa + ' protiv ' + d.du.sb, a: [d.du.a, d.du.b], pose: ['attack', 'attack'], vs: 1 }; }
  function duelVs(d, pose) {
    const du = d.du;
    return '<div class="du-vs">' + tmFig(d, du.a, pose ? pose(du.a) : 'idle', '') + '<span class="tm-vs">VS</span>' + tmFig(d, du.b, pose ? pose(du.b) : 'idle', '') + '</div>';
  }
  // ---------- mini-igre ----------
  // Pitanje samo na TV-u (odluka domaćina na TV-u): mobitel umjesto teksta pitanja pokazuje kratku uputu, a odgovori ostaju.
  const tvqNote = () => '<div class="tvq-note">Pitanje je na TV-u</div>';
  const phoneQ = (d, html) => (d && d.tvq ? tvqNote() : html);
  // Slika uz pitanje: Wikimedia Commons (cm: 'a/ab/Datoteka.jpg', s autorom i licencom koje CC BY traži)
  // ili kadar iz službenog YouTube videa (v, f). Bez playera i bez čekanja.
  // hq* su 480x360 (mutno); sd* 640x480 (~35 KB) i maxres* 1280x720 (~70 KB) su oštri automatski kadrovi iz videa
  const IMG_FRAMES = ['hqdefault', 'hq1', 'hq2', 'hq3', 'sd1', 'sd2', 'sd3', 'maxres1', 'maxres2', 'maxres3'];
  // Širina sličice: mobitel 500 px (~50 KB po slici), TV 960 px (~180 KB). Obje su standardne Commonsove veličine.
  function qImgSrc(m, tv) {
    const c = typeof m.cm === 'string' && m.cm.match(/^([0-9a-f])\/([0-9a-f]{2})\/([^/]+\.(?:jpe?g|png|svg))$/i);
    // SVG (npr. zastave) Commons sam pretvara u PNG: ime sličice je datoteka + '.png'
    if (c) { const n = encodeURIComponent(c[3]); return 'https://thumb.wikimedia.org/wikipedia/commons/thumb/' + c[1] + '/' + c[2] + '/' + n + '/' + (tv ? 960 : 500) + 'px-' + n + (/\.svg$/i.test(c[3]) ? '.png' : ''); }
    if (/^[A-Za-z0-9_-]{11}$/.test(m.v) && IMG_FRAMES.indexOf(m.f) >= 0) return 'https://i.ytimg.com/vi/' + m.v + '/' + m.f + '.jpg';
    return '';
  }
  // z: povećanje kadra iz videa (1-1.4) koje skriva crne trake širokog filma ili starog spota 4:3
  function zoomStyle(m) { return m.v && typeof m.z === 'number' && m.z > 1 && m.z <= 1.4 ? ' style="transform:scale(' + m.z + ')"' : ''; }
  function qImgHtml(q, tv) {
    const m = q.img, src = m && qImgSrc(m, tv);
    if (!src) return '';
    // Potpis samo tamo gdje ga licenca traži (CC BY); javna domena i CC0 ne traže autora.
    const cr = m.cm && m.by && /^CC BY/.test(m.lic || '') ? '<span class="q-img-cr">' + esc(m.by) + ' · ' + esc(m.lic) + '</span>' : '';
    // fit: 'contain' (zastave): cijela slika bez rezanja, okvir 3:2; 'logo': isto, na svijetloj podlozi (crni logotipi)
    return '<div class="q-img' + (tv ? ' tv' : '') + (m.fit === 'contain' ? ' contain' : m.fit === 'logo' ? ' contain logo' : '') + '"><img src="' + src + '" alt="Slika uz pitanje" decoding="async" referrerpolicy="no-referrer"' + zoomStyle(m) + '>' + cr + '</div>';
  }
  function qTextHtml(d, tv) {
    const q = d.q;
    if (!tv && d.tvq) return tvqNote();
    if (q.k === 'who') {
      const step = Math.round(d.dur / 5), all = d.ph !== 'question';
      return '<div class="whoq' + (all ? ' all' : '') + '"><div class="whoq-k">' + esc(q.t) + '</div><ol>' +
        (q.cl || []).map((t, i) => '<li style="--cd:' + (i * step) + 'ms"><i>' + (i + 1) + '.</i>' + esc(t) + '</li>').join('') + '</ol></div>';
    }
    if (q.k === 'emoji') return '<div class="emo">' + esc(q.t) + '</div>';
    const twH = d.tw ? '<div class="tw-badge"><b>' + esc(d.tw.n) + '</b> · ' + esc(d.tw.d) + '</div>' : '';
    return twH + qImgHtml(q, tv) + '<div class="' + (tv ? 'q-text' : 'p-q') + '">' + esc(q.t) + '</div>';
  }
  const HT_KICK = { fast: 'Vrijeme je da vidimo tko najbrže razmišlja!', social: 'Koliko se zapravo poznajete?', logic: 'Malo logike — bez žurbe, ali i bez greške!', assoc: 'Tko će prvi prepoznati?', know: 'Ne mora biti točno, ali mora biti blizu!', svitak: 'Otvaraj pečate iznutra prema van!' };
  // Primjer uz upute: konkretan, animiran prikaz zadatka (podaci su iz same igre) da se vidi što se točno radi.
  const HT_DEMO = (() => {
    const chip = (t, extra, k) => '<span class="ht-chip' + (extra ? ' ' + extra : '') + '"' + (k !== undefined ? ' style="--k:' + k + '"' : '') + '>' + esc(t) + '</span>';
    const step = (n, html) => '<div class="ht-st" style="--k:' + n + '">' + html + '</div>';
    return {
      order: () => ['Planeti: od <b>najmanjeg</b> do <b>najvećeg</b>', '<div class="ht-chips">' + [['Zemlja', 3], ['Merkur', 1], ['Jupiter', 4], ['Mars', 2]].map(([w, n]) => '<span class="ht-chip tap" style="--k:' + n + '"><i>' + n + '</i>' + esc(w) + '</span>').join('') + '</div>', 'Dodiruješ redom: Merkur, Mars, Zemlja, Jupiter.'],
      sort: () => ['Voće ili povrće?', step(1, chip('Jabuka') + '<em>➜</em>' + chip('Voće', 'ok')) + step(2, chip('Mrkva') + '<em>➜</em>' + chip('Povrće', 'ok')), 'Svaku karticu staviš u košaru kojoj pripada.'],
      link: () => ['Država i glavni grad', step(1, chip('Francuska') + '<em>＋</em>' + chip('Pariz', 'ok') + '<u><img class="ic" src="ui/ic-check.webp" alt="" draggable="false"></u>') + step(2, chip('Španjolska') + '<em>＋</em>' + chip('Madrid', 'ok') + '<u><img class="ic" src="ui/ic-check.webp" alt="" draggable="false"></u>'), 'Dodirneš jedan pojam, pa onaj koji mu pripada.'],
      hilo: () => ['Koji grad ima više stanovnika?', '<div class="ht-two">' + chip('Split', 'ok tap', 1) + chip('Rijeka', '', 1) + '</div>', 'Svaki točan odgovor donosi bodove. Imaš 3 života: treća greška završava igru.'],
      blitz: () => ['„Mjesec nema vlastitu svjetlost.”', '<div class="ht-two">' + chip('Točno  +100', 'ok tap', 1) + chip('Netočno  −50', '', 1) + '</div>', 'Što više tvrdnji u 30 sekundi.'],
      maj: () => ['Bolji doručak?', '<div class="ht-chips">' + chip('Palačinke  ●●●', 'ok tap', 1) + chip('Burek  ●') + chip('Žitarice  ●') + '</div>', 'Većina je izabrala palačinke: bodove dobivaju oni koji su izabrali isto.'],
      who: () => ['Tko sam ja?', step(1, chip('Rođen sam 1856. u Lici.')) + step(2, chip('Razvio sam izmjeničnu struju.')) + step(3, chip('Nikola Tesla', 'ok') + '<u><img class="ic" src="ui/ic-check.webp" alt="" draggable="false"></u>'), 'Tragovi stižu jedan po jedan; što ranije pogodiš, više bodova.'],
      emoji: () => ['Koji je film?', '<div class="ht-big">🦁👑</div><div class="ht-two">' + chip('Kralj lavova', 'ok tap', 1) + chip('Madagaskar', '', 1) + '</div>', 'Emojiji opisuju naslov.'],
      est: () => ['Koliko je visok Eiffelov toranj?', '<div class="ht-two">' + chip('Tvoj odgovor: 300 m', 'tap', 1) + chip('Točno: 330 m', 'ok', 2) + '</div>', 'Najbliži +300, drugi +200, treći +100.'],
      god: () => ['Pad Berlinskog zida', '<div class="ht-two">' + chip('Tvoj odgovor: 1991.', 'tap', 1) + chip('Točno: 1989.', 'ok', 2) + '</div>', 'Najbliži +300, drugi +200, treći +100.'],
      svitak: () => ['Pečati iznutra prema van', step(1, chip('[glavni grad [države s Eiffelovim tornjem]]') + '<em>➜</em>' + chip('Francuske', 'ok')) + step(2, chip('[glavni grad Francuske]') + '<em>➜</em>' + chip('Pariz', 'ok')) +
        step(3, chip('Koja rijeka teče kroz Pariz?') + '<em>➜</em>' + chip('Seina', 'ok') + '<u><img class="ic" src="ui/ic-check.webp" alt="" draggable="false"></u>'), 'Svaki odgovor otvara dio pitanja; zadnje je cijelo pitanje.'],
      uljez: () => ['Tema: voće', '<div class="ht-two">' + chip('Znaš temu: jabuka', 'ok') + chip('Uljez ne zna temu', '') + '</div>', 'Uljez nagađa i pokušava se uklopiti; ostali ga traže.']
    };
  })();
  function htDemoHtml(h) {
    const f = HT_DEMO[h.k];
    if (!f) return '';
    const [title, body] = f();
    return '<div class="ht-demo" role="group" aria-label="Primjer"><div class="ht-demo-t">' + title + '</div><div class="ht-demo-b">' + body + '</div></div>';
  }
  const HT_IC = { svitak: 'seal', est: 'ladder', god: 'calendar', who: 'mask', uljez: 'mask', emoji: 'scroll', sort: 'scales', hilo: 'dice', link: 'chain', order: 'ladder', blitz: 'bolt', maj: 'crowd' };
  function htMedal(h) {
    const n = HT_IC[h.k];
    if (!n) return '<div class="ht-i"><img src="ui/challenge-medal.webp" alt="" aria-hidden="true"></div>';
    return '<div class="ht-i ht-med" aria-hidden="true"><img class="ht-mb" src="ui/mg-medal.webp" alt=""><img class="ht-mi" src="ui/ic-' + n + '.webp" alt=""></div>';
  }
  function howtoHtml(d, tv) {
    const h = d.ht;
    return '<div class="ht">' + htMedal(h) + (tv && h.chal ? '' : '<div class="ht-k">' + (h.chal ? 'Izazov' : 'Posebna bitka') + '</div>') + '<div class="ht-t">' + esc(h.n) + '</div>' +
      ((HT_KICK[h.k] || HT_KICK[h.kd]) && !(h.first || L.htFull) ? '<div class="ht-kick">' + (HT_KICK[h.k] || HT_KICK[h.kd]) + '</div>' : '') +
      (h.first || L.htFull ? '<ol>' + h.r.map((r, i) => '<li style="--cd:' + (h.first ? 350 + i * 500 : 0) + 'ms">' + (h.r.length > 1 ? '<b>' + (i + 1) + '</b>' : '') + esc(r) + '</li>').join('') + '</ol>' + htDemoHtml(h) : '<div class="mg-s">Podsjetnik: ' + esc(h.r[0]) + '</div>' + (phoneShown() ? '<button class="pk-b ht-full" id="htfull"><img class="ic" src="ui/ic-scroll.webp" alt="" draggable="false"> Cijele upute</button>' : '')) +
      howtoReady(d) + '</div>';
  }
  // tko je pročitao: mobitel ima tipku, TV i svi vide koliko je spremno
  function howtoReady(d) {
    const ps = d.P.filter((p) => p.c), ready = ps.filter((p) => p.ok).length;
    const me = phoneShown() ? meOf(d) : null, mine = me && (me.ok || (L && L.sent));
    const count = '<div class="ht-ready" data-bk="htr" data-bv="' + ready + '">Spremno: <b>' + ready + '/' + ps.length + '</b></div>';
    if (me && !mine) return '<button class="btn win-cta ht-ok" id="htok"><img class="ic" src="ui/ic-check.webp" alt="" draggable="false"> Razumijem, idemo!</button>' + count;
    if (!me) return '<div class="ht-ready" data-bk="htr" data-bv="' + ready + '">Spremno: <b>' + ready + '/' + ps.length + '</b> · igra kreće kad svi potvrde</div>';
    return '<div class="ht-go">Čekamo ostale…</div>' + count;
  }
  function sendPartial(inp) {
    inp.s = L.s;
    L.partial = inp;
    if (isLocalHost()) game.setInput(PID, inp);
    else netSend({ t: 'in', in: inp });
  }
  function orderRanks(o) { return [0, 1, 2, 3].map((r) => o.key.indexOf(r)); }
  function orderPhone(d, me) {
    const o = d.or, sent = !!(L.sent || me.ok), picks = L.ord || [];
    const btn = (x, i) => {
      const pos = L.sent && L.sent.r ? L.sent.r[i] : picks.indexOf(i);
      return '<button class="mg-btn' + (pos >= 0 ? ' set' : '') + '" data-or="' + i + '"' + (sent || pos >= 0 ? ' disabled' : '') + '><span class="n">' + (pos >= 0 ? pos + 1 : '') + '</span>' + esc(x) + '</button>';
    };
    return '<div class="mg"><div class="mg-t">' + esc(o.t) + '</div><div class="mg-s">Dodiruj redom: <b>1 = ' + esc(o.lo) + '</b> … <b>4 = ' + esc(o.hi) + '</b></div><div class="mg-list">' + o.it.map(btn).join('') + '</div>' +
      (sent ? '<div class="waiting">Poslano <img class="ic" src="ui/ic-check.webp" alt="" draggable="false"> Čekamo ostale…</div>' : '<div class="mg-row"><button class="btn ghost" id="ordUndo"' + (picks.length ? '' : ' disabled') + '>Poništi</button></div>') + '</div>';
  }
  // mine: igračev poredak (mine[stavka] = mjesto); uz njega svaki redak pokazuje je li stavka na pravom mjestu
  function orderSolution(d, mine) {
    const o = d.or, has = Array.isArray(mine) && mine.length === 4;
    return '<div class="mg-list' + (has ? ' or-mine' : '') + '">' + orderRanks(o).map((i, r) => {
      const ok = has && mine[i] === r;
      return '<div class="mg-btn set' + (has ? (ok ? ' ok' : ' bad') : '') + '"><span class="n">' + (r + 1) + '</span>' + esc(o.it[i]) +
        (o.v ? '<span class="val">' + esc(o.v[i]) + '</span>' : '') + (has ? '<span class="or-mk" aria-label="' + (ok ? 'točno' : 'netočno') + '">' + mkImg(ok) + '</span>' : '') + '</div>';
    }).join('') + '</div>';
  }
  // Više ili manje: 3 života (isto pravilo kao HILO_LIVES/hiloCount u engine.js)
  const HILO_LIVES = 3;
  function hiloCount(a, list) { let ok = 0, miss = 0; for (let i = 0; i < a.length && i < list.length && miss < HILO_LIVES; i++) { if (a[i] === list[i].w) ok++; else miss++; } return { ok, miss }; }
  function hiloPhone(d, me) {
    const list = d.hl.list, st = L.hl || (L.hl = { i: 0, r: [], fb: '', ok: 1 });
    const fb = st.fb ? '<div class="mg-fb ' + (st.ok ? 'ok' : 'bad') + ' pop">' + esc(st.fb) + '</div>' : '<div class="mg-fb"></div>';
    const c = hiloCount(st.r, list), n = c.ok, lives = '<span class="hl-lives" aria-label="Životi: ' + (HILO_LIVES - c.miss) + ' od ' + HILO_LIVES + '">' + Array.from({ length: HILO_LIVES }, (_, i) => (i < HILO_LIVES - c.miss ? '❤️' : '🖤')).join('') + '</span>';
    if (L.sent || me.ok || st.i >= list.length || c.miss >= HILO_LIVES) {
      return '<div class="mg"><div class="mg-t">Više ili manje</div>' + fb + '<div class="mg-big">' + n + '</div><div class="mg-s">' + (n === list.length ? 'Savršeno! Bonus +200' : c.miss >= HILO_LIVES ? 'točnih · tri greške, kraj' : 'točnih') + '</div><div class="waiting">Čekamo ostale…</div></div>';
    }
    const x = list[st.i];
    return '<div class="mg"><div class="mg-t">Više ili manje</div><div class="mg-s">Točnih: <b>' + n + '</b> · ' + lives + ' · ' + (st.i + 1) + '/' + list.length + '</div><div class="mg-q">' + esc(x.q) + '</div>' +
      '<div class="mg-two">' + x.a.map((a, k) => '<button class="mg-btn" data-hl="' + k + '">' + esc(a) + '</button>').join('') + '</div>' + fb + '</div>';
  }
  // Procjena / Koje godine?: vlastita brojčana tipkovnica (nema skakanja sustavne tipkovnice ni decimalnih znakova)
  function numFmt(n, k) { return n === null || n === undefined ? '—' : k === 'god' ? n + '.' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); }
  function numUnit(x, k) { return k === 'god' || !x.u ? '' : ' ' + esc(x.u); }
  // Krčmareva procjena: moj odgovor dolazi sa servera (PV.nmF); točan broj i tuđi odgovori tek na otkrivanju
  // obična partija: jedan odgovor po zadatku (tri pokušaja s ⬆️⬇️ ostaju u dnevnoj turi, daily.js)
  const numRowDone = (r) => r.length >= 1;
  const NUM_RANK_TXT = 'Najbliži +300 · drugi +200 · treći +100';
  function numPhone(d, me) {
    const nm = d.nm, list = nm.list, st = L.nm || (L.nm = { buf: '', wait: null, seen: [] });
    const F = (PV && Array.isArray(PV.nmF) && PV.nmF.length === list.length) ? PV.nmF : list.map(() => []);
    if (st.wait && ((F[st.wait.i] || []).length > st.wait.n || Date.now() - st.wait.t > 4000)) st.wait = null;
    const cur = F.findIndex((r) => !numRowDone(r));
    // tek završen zadatak: kratka poruka iznad sljedećeg
    for (let i = 0; i < list.length; i++) if (numRowDone(F[i]) && !st.seen[i]) { st.seen[i] = 1; st.fl = { t: Date.now(), txt: 'Odgovor zapisan ✓' }; }
    if (me.ok || cur < 0) {
      return '<div class="mg mg-num"><div class="mg-t">' + esc(nm.n) + '</div><div class="mg-list">' + list.map((x, i) => '<div class="mg-btn set"><span class="nm-q">' + esc(x.q) + '</span><span class="val">' + (F[i] && F[i].length ? esc(numFmt(F[i][0][0], nm.k)) + '<small class="nm-u">' + numUnit(x, nm.k) + '</small>' : '—') + '</span></div>').join('') + '</div>' +
        '<div class="waiting">Odgovor zapisan <img class="ic" src="ui/ic-check.webp" alt="" draggable="false"> Krčmar otkriva na kraju…</div></div>';
    }
    const x = list[cur], rows = F[cur], keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', nm.k === 'god' ? '' : '000', '0', 'b'];
    const key = (k) => k === 'b' ? '<button class="nm-k nm-del" data-nk="b" aria-label="Obriši"><span>⌫</span></button>' : !k ? '<span class="nm-k nm-gap" aria-hidden="true"></span>' : '<button class="nm-k" data-nk="' + k + '">' + k + '</button>';
    const ago = st.fl ? Date.now() - st.fl.t : 1e9;
    const tries = '<div class="nm-tries" aria-live="polite"><div class="nm-cap">' + (st.wait ? 'Zapisujem…' : NUM_RANK_TXT) + '</div></div>';
    return '<div class="mg mg-num"><div class="mg-t"><span class="mg-tt">' + arcText(nm.n, 2.2) + '</span></div>' + (ago < 1800 ? '<div class="nm-qbox nm-next" style="--ago:' + ago + 'ms"><div class="nm-saved" role="status">' + esc(st.fl.txt) + '</div>' : '<div class="nm-qbox">') + (list.length > 1 ? '<span class="nm-tab">Pitanje ' + (cur + 1) + '/' + list.length + '</span>' : '') + '<div class="mg-q">' + esc(x.q) + '</div>' +
      '<div class="nm-disp" aria-live="polite">' + numDisp(st.buf, x, nm.k) + '</div></div>' + tries + '<div class="nm-pad">' + keys.map(key).join('') + '</div>' +
      '<button class="p-opt o3 nm-ok" data-nk="ok"' + (st.buf && !st.wait ? '' : ' disabled') + '><span class="otxt">Zaključaj odgovor</span></button></div>';
  }
  function numDisp(buf, x, k) {
    return buf ? '<b>' + (k === 'god' ? buf + '.' : numFmt(+buf, k)) + '</b>' + (k !== 'god' && x.u ? '<small>' + esc(x.u) + '</small>' : '') : '<i>' + (k === 'god' ? 'upiši godinu' : 'upiši broj') + '</i>';
  }
  // otkrivanje: točan broj i svi odgovori po blizini (najbliži prvi), uz mjesto i bodove
  function numSolution(d, me) {
    const nm = d.nm;
    return '<div class="mg-list nm-sol">' + nm.list.map((x, i) => {
      const all = d.P.map((p) => ({ p, g: p.na && p.na[i] && p.na[i].length ? p.na[i][0] : null, r: (p.nr || [])[i] || 0, pts: (p.np || [])[i] || 0 })).filter((y) => y.g !== null).sort((a, b) => a.r - b.r);
      // na mobitelu najviše tri retka s bodovima i moj redak; na TV-u svi
      const mi = me ? all.findIndex((y) => y.p.id === me.id) : -1;
      const show = !me ? all : all.filter((y, j) => j < 3 || j === mi);
      const row = (y) => '<div class="nm-row' + (y.r >= 1 && y.r <= 3 ? ' r' + y.r : '') + (me && y.p.id === me.id ? ' me' : '') + '"><i class="nm-pos">' + (y.r ? y.r + '.' : '–') + '</i><span class="mini">' + avSvg(y.p.a, 'idle') + '</span><span class="nm-n">' + esc(y.p.n) + (me && y.p.id === me.id ? '<span class="you">Ti</span>' : '') + '</span><span class="nm-v">' + esc(numFmt(y.g, nm.k)) + (nm.k !== 'god' && x.u ? ' ' + esc(x.u) : '') + '</span><b class="nm-p' + (y.pts ? '' : ' zero') + '">+' + y.pts + '</b></div>';
      const rows = all.length ? show.map((y, j) => (all.indexOf(y) !== j ? '<div class="nm-gap">⋯</div>' : '') + row(y)).join('') : '<div class="nm-row none"><span class="nm-n">Nitko nije odgovorio</span></div>';
      const mine = me && mi < 0 ? '<div class="nm-row none me"><span class="nm-n">Ti: bez odgovora</span></div>' : '';
      return '<div class="mg-btn set"><span class="nm-q">' + esc(x.q) + '</span><span class="val">' + numFmt(x.a, nm.k) + '<small class="nm-u">' + numUnit(x, nm.k) + '</small></span></div><div class="nm-rank" style="--nr:' + Math.max(1, Math.ceil(show.length / 2)) + '">' + rows + mine + '</div>';
    }).join('') + '</div>';
  }
  // Zapečaćeni svitak: zatvoreni dio u [ ], otvoreni (točan odgovor) u { }; najdublja zagrada je pečat koji se sada lomi
  function svHtml(t, fresh) {
    const h = esc(t).replace(/\{([^{}]*)\}/g, (_, x) => '<span class="sv-open' + (fresh ? ' fresh' : '') + '">' + x + '</span>')
      .replace(/\[([^[\]]*)\]/, (_, x) => { const k = x.indexOf(' ') < 0 ? x.length : x.indexOf(' '); return '<span class="sv-seal"><span class="sv-nb"><i class="sv-wax" aria-hidden="true"></i>' + x.slice(0, k) + '</span>' + x.slice(k) + '</span>'; });
    return h.replace(/\[/g, '<span class="sv-out">').replace(/\]/g, '</span>');
  }
  // tekst sloja j: sadržaj najdublje zagrade (zadnji sloj je cijelo pitanje)
  function svClue(sv, j) { const t = svStage(sv.t, sv.l, j), m = t.match(/\[([^[\]]*)\]/); return (m ? m[1] : t).replace(/[{}]/g, ''); }
  // tri voštana pečata: zatvoren (crven), trenutni (svijetli), otvoren točno (slomljen + kvačica) ili promašen (slomljen, siv + križić)
  function svDots(h, i) { return '<div class="sv-dots" aria-hidden="true">' + [0, 1, 2].map((j) => '<span class="sv-dot' + (j < h.length ? (h[j][1] ? ' ok' : ' bad') : j === i ? ' cur' : '') + '"></span>').join('') + '</div>'; }
  function svPhone(d, me) {
    const st = L.sv || (L.sv = { wait: null, fl: null }), f = PV && PV.svF;
    if (!f) return '<div class="mg mg-sv"><div class="mg-t">' + esc(d.sv.n) + '</div><div class="mg-q sv-scroll"><div class="sv-txt">' + svHtml(d.sv.t) + '</div></div><div class="waiting">Svitak se otvara…</div></div>';
    if (st.wait && (f.i > st.wait.i || Date.now() - st.wait.t > 4000)) {
      const x = f.h[st.wait.i]; st.wait = null;
      if (x) { st.fl = { t: Date.now(), ok: x[1], w: x[2] }; if (x[1]) { AUDIO.play('crack'); HAPTIC.impact(); } else { AUDIO.play('wrong'); HAPTIC.error(); } }
    }
    const ago = st.fl ? Date.now() - st.fl.t : 1e9, fresh = ago < 1600;
    const fb = st.fl && ago < 6000 ? '<div class="sv-fb ' + (st.fl.ok ? 'ok' : 'bad') + (fresh ? ' pop' : '') + '" role="status">' + (st.fl.ok ? '✓ Točno! Pečat je otvoren.' : '✗ Točno je: ' + esc(st.fl.w)) + '</div>' : '';
    const scroll = '<div class="mg-q sv-scroll' + (fresh ? ' sv-new' : '') + '"><div class="sv-txt">' + svHtml(f.t, fresh) + '</div></div>';
    if (me.ok || !f.o) {
      return '<div class="mg mg-sv" style="--ago:' + Math.min(ago, 9999) + 'ms"><div class="mg-t">' + esc(d.sv.n) + '</div>' + svDots(f.h, 3) + scroll + fb +
        '<div class="waiting">Gotovo <img class="ic" src="ui/ic-check.webp" alt="" draggable="false"> Krčmar čeka ostale…</div></div>';
    }
    const ask = f.i < 2 ? 'Pečat ' + (f.i + 1) + '/3: što se krije pod crvenim pečatom?' : 'Svi pečati su otvoreni: odgovori na pitanje!';
    return '<div class="mg mg-sv" style="--ago:' + Math.min(ago, 9999) + 'ms"><div class="mg-t"><span class="mg-tt">' + arcText(d.sv.n, 2.2) + '</span></div>' + svDots(f.h, f.i) + scroll + fb +
      '<div class="sv-ask">' + ask + '</div><div class="p-opts">' + f.o.map((o, k) => '<button class="p-opt o' + k + (st.wait ? ' dim' : '') + '" data-svc="' + k + '"' + (st.wait ? ' disabled' : '') + '><span class="otxt">' + String.fromCharCode(65 + k) + ') ' + esc(o) + '</span></button>').join('') + '</div></div>';
  }
  // otkrivanje: za svaki pečat trag i točan odgovor; na mobitelu moj odabir, na TV-u tko je pogodio
  function svSolution(d, me) {
    const sv = d.sv;
    // redak sloja: broj, točan odgovor (veliko) i trag (sitno, jedan redak); desno moj ishod (mobitel) ili tko je pogodio (TV)
    return '<div class="mg-q sv-scroll"><div class="sv-txt">' + svHtml(svStage(sv.t, sv.l, 3)) + '</div></div><div class="mg-list nm-sol sv-sol">' + sv.l.map((x, j) => {
      const clue = j === sv.l.length - 1 ? 'cijelo pitanje' : svClue(sv, j);
      let side, cls = '';
      if (me) { const c = me.sa ? me.sa[j] : undefined; cls = c === undefined ? ' none' : c === x.a ? ' ok' : ' bad';
        side = '<span class="sv-me">' + (c === undefined ? '–' : c === x.a ? '✓' + (me.sp && me.sp[j] ? ' +' + me.sp[j] : '') : '✗') + '</span>'; }
      else { const ok = d.P.filter((p) => p.sa && p.sa[j] === x.a).map((p) => esc(p.n)); side = '<span class="sv-who">' + (ok.length ? '✓ ' + ok.join(', ') : 'Nitko') + '</span>'; }
      return '<div class="mg-btn sv-row' + cls + (!me || (me.sa && me.sa[j] === x.a) ? ' set' : '') + '"><span class="n">' + (j + 1) + '</span><span class="nm-q"><b class="sv-a">' + esc(x.o[x.a]) + '</b><small>' + esc(clue) + '</small></span>' + side + '</div>';
    }).join('') + '</div>';
  }
  function blitzPhone(d, me) {
    const list = d.bz.list, st = L.bz || (L.bz = { i: 0, r: [], ok: 0, bad: 0, fb: '', last: 1 });
    const fb = st.fb ? '<div class="mg-fb ' + (st.last ? 'ok' : 'bad') + ' pop">' + esc(st.fb) + '</div>' : '<div class="mg-fb"></div>';
    const cnt = '<div class="mg-s">' + mkImg(1) + ' <b>' + st.ok + '</b> · ' + mkImg(0) + ' <b>' + st.bad + '</b> · bodovi <b>' + Math.max(0, st.ok * 100 - st.bad * 50) + '</b></div>';
    if (L.sent || me.ok || st.i >= list.length) return '<div class="mg"><div class="mg-t">Munjeviti krug</div>' + cnt + '<div class="waiting">Gotovo! Čekamo kraj kruga…</div></div>';
    return '<div class="mg"><div class="mg-t">Munjeviti krug</div>' + cnt + '<div class="mg-q">' + esc(list[st.i][0]) + '</div><div class="mg-tf"><button class="p-opt o3" data-bz="1"><span class="otxt">Točno</span></button><button class="p-opt o0" data-bz="0"><span class="otxt">Netočno</span></button></div>' + fb + '</div>';
  }
  function ulRole() {
    const u = PV && PV.ul;
    if (!u) return '';
    return u.imp ? '<div class="ul-role imp"><img class="ic" src="ui/ic-mask.webp" alt="" draggable="false"> Tvoja uloga: uljez</div>' : '<div class="ul-role"><small>Tema</small><b>' + esc(u.th) + '</b></div>';
  }
  function ulPick(d, me) {
    const sent = !!(L.sent || me.ok), sel = L.ulSel || [];
    return '<div class="mg"><div class="mg-t">Uljez u krčmi</div><div class="mg-s">' + (PV && PV.ul && PV.ul.imp ? 'Ne znaš temu. Odaberi dva pojma da te ne otkriju.' : 'Odaberi dva pojma uz temu. Ostali će vidjeti tvoj izbor.') + '</div>' + ulRole() +
      '<div class="ul-grid">' + d.ul.t.map((w, i) => '<button class="ul-t' + (sel.includes(i) ? ' on' : '') + '" data-ul="' + i + '"' + (sent ? ' disabled' : '') + '>' + esc(w) + '</button>').join('') + '</div>' +
      (sent ? '<div class="waiting">Izbor poslan <img class="ic" src="ui/ic-check.webp" alt="" draggable="false"></div>' : '<button class="btn" id="ulOk"' + (sel.length === 2 ? '' : ' disabled') + '>Potvrdi izbor (' + sel.length + '/2)</button>') + '</div>';
  }
  function ulChips(u, pk, mark) {
    if (!pk || !pk.length) return '<span class="ul-chip none">bez izbora</span>';
    return pk.map((i) => '<span class="ul-chip' + (mark ? (u.ok[i] ? ' ok' : ' bad') : '') + '">' + esc(u.t[i]) + '</span>').join('');
  }
  function ulRows(d, vote) {
    const u = d.ul;
    return '<div class="ul-rows">' + d.P.filter((p) => p.c && !(vote && p.id === PID)).map((p) => {
      const inner = '<span class="mini">' + avSvg(p.a) + '</span><span class="ul-nm">' + esc(p.n) + '</span><span class="ul-ch">' + ulChips(u, (u.pk || {})[p.id], false) + '</span>';
      return vote ? '<button class="ul-row' + (L.sent && L.sent.v === p.id ? ' set' : '') + '" data-ulv="' + esc(p.id) + '"' + (L.sent || (meOf(d) || {}).ok ? ' disabled' : '') + '>' + inner + '</button>' : '<div class="ul-row">' + inner + '</div>';
    }).join('') + '</div>';
  }
  function ulVote(d, me) {
    const sent = !!(L.sent || me.ok), mine = (d.ul.pk || {})[PID];
    return '<div class="mg"><div class="mg-t">Tko je uljez?</div><div class="mg-s">' + (PV && PV.ul && PV.ul.imp ? 'Skreni sumnju na drugoga. Neotkriven: +400.' : 'Tko nije znao temu? Točan glas: +250.') + '</div>' + (PV && PV.ul && PV.ul.imp ? '' : ulRole()) +
      (mine ? '<div class="mg-s">Tvoj izbor: ' + ulChips(d.ul, mine, false) + '</div>' : '') + ulRows(d, true) + (sent ? '<div class="waiting">Glas poslan <img class="ic" src="ui/ic-check.webp" alt="" draggable="false"></div>' : '') + '</div>';
  }
  function ulReveal(d) {
    const u = d.ul, im = d.P.find((p) => p.id === u.imp);
    return '<div class="ul-theme">Tema: <b>' + esc(u.th) + '</b></div><div class="ul-who">Uljez: <b>' + esc(im ? im.n : '?') + '</b> · ' + (u.caught ? 'razotkriven' : 'neotkriven') + '</div><div class="ul-rows">' +
      d.P.map((p) => '<div class="ul-row' + (p.id === u.imp ? ' imp' : '') + '"><span class="mini">' + avSvg(p.a) + '</span><span class="ul-nm">' + esc(p.n) + (p.id === u.imp ? ' <img class="ic" src="ui/ic-mask.webp" alt="" draggable="false">' : '') + '</span><span class="ul-ch">' + ulChips(u, (u.pk || {})[p.id], true) + '</span><b class="ul-v" title="glasova">' + ((u.cnt || {})[p.id] || 0) + '</b></div>').join('') + '</div>';
  }
  function majPhone(d, me) {
    const m = d.mj, sent = !!(L.sent || me.ok);
    const mine = L.sent ? L.sent.v : null;
    return '<div class="mg mg-maj"><div class="mg-t">Što misli većina?</div><div class="mg-s">Pitanje ' + (m.i + 1) + '/' + m.n + ' · pogodi što će većina izabrati</div><div class="mg-q">' + esc(m.q.q) + '</div><div class="p-opts">' +
      m.q.o.map((o, i) => '<button class="p-opt o' + i + (sent ? (mine === i ? ' picked' : ' dim') : '') + '" data-mj="' + i + '"' + (sent ? ' disabled' : '') + '><span class="otxt">' + String.fromCharCode(65 + i) + ') ' + esc(o) + '</span></button>').join('') + '</div>' +
      (sent ? '<div class="waiting">Glas poslan <img class="ic" src="ui/ic-check.webp" alt="" draggable="false"></div>' : '') + '</div>';
  }
  function majBars(d, meV) {
    const m = d.mj, tot = m.cnt.reduce((a, b) => a + b, 0) || 1;
    if (phoneShown()) return '<div class="rv-opts mj-rv">' + m.q.o.map((o, i) => '<div class="p-opt o' + i + (m.win.includes(i) ? ' rv-ok' : m.win.length ? ' rv-dim' : '') + (meV === i ? ' mine' : '') + '"><span class="otxt">' + esc(o) + (meV === i ? ' <span class="you">ti</span>' : '') + '</span><b class="cnt">' + m.cnt[i] + '</b></div>').join('') + '</div>';
    return '<div class="mj-bars">' + m.q.o.map((o, i) => '<div class="mj-bar' + (m.win.includes(i) ? ' win' : '') + (meV === i ? ' me' : '') + '" style="--w:' + Math.round((m.cnt[i] / tot) * 100) + '%"><i></i><span>' + esc(o) + '</span><b>' + m.cnt[i] + '</b></div>').join('') + '</div>';
  }
  // v214: na mobitelu bez TV-a rješenje mini igre dobije cijeli ekran (kao odgovori nakon pitanja),
  // a nakon MG_RVO ms zamijeni ga rezultat s pločom bodova (.rv: rv-a -> rv-b, isti --el kao otkrivanje pitanja)
  const MG_RVO = 2200;
  function mgSplit(d, a, b) {
    const el = Math.max(0, d.dur - d.ms);
    return '<div class="rv mg-rv" style="--el:' + el + 'ms;--rvo:' + MG_RVO + 'ms"><div class="rv-a">' + a + '</div><div class="rv-b">' + b + revBoard(d, el, MG_RVO).html + tdLine(d) + '</div></div>';
  }
  const mgSum = (res, me) => '<div class="rv-sum mg-sum">' + res + ' · <b>+' + (me.g || 0) + '</b></div>';
  function chalReveal(d, me, title, sol, res, detail, omitSum) {
    const det = detail + (/bonus$/.test(detail) ? '' : ' bodova');
    if (d.ntv && sol) {
      const t = '<div class="mg-t">' + title + '</div>';
      return mgSplit(d, '<div class="mg">' + t + sol + (omitSum ? '' : mgSum(res, me)) + '</div>',
        '<div class="mg">' + t + '<div class="score-detail">' + det + '</div></div>');
    }
    if (d.ntv && !sol) {
      return '<div class="mg"><div class="mg-t">' + title + '</div><div class="rv-sum mg-sum">' + res + ' · <b>+' + (me.g || 0) + '</b></div><div class="score-detail">' + det + '</div></div><div class="rv-b mg-b">' + miniBoard(d, true) + '</div>' + tdLine(d);
    }
    return '<div class="mg"><div class="mg-t">' + title + '</div>' + (sol || '') + '<div class="result ' + (me.g ? 'ok' : 'none') + '"><div class="p-title">' + res + '</div><div class="pts">+' + (me.g || 0) + '</div><div class="score-detail">' + det + '</div></div></div>' +
      (d.ntv ? '<div class="rv-b mg-b">' + miniBoard(d, true) + '</div>' : rankStat(d, me)) + tdLine(d);
  }
  function botWord(n) { return n + (n < 5 ? ' bota' : ' botova'); }
  // samo domaćin (igra je lokalna): − broj +
  const LEN_UI = { brza: ['<img class="ic" src="ui/ic-bolt.webp" alt="" draggable="false">', 'Brza', '8–10 min', 2], std: ['<img class="ic" src="ui/ic-swords.webp" alt="" draggable="false">', 'Standardna', '13–17 min', 3], duga: ['<img class="ic" src="ui/ic-crown.webp" alt="" draggable="false">', 'Duga', '20–25 min', 4] };
  const rundeW = (n) => n + (n === 1 ? ' runda' : n < 5 ? ' runde' : ' rundi');
  // ===================== KRČMAROVO PRIJESTOLJE: prikaz =====================
  // dvorana: vođa sjedi na prijestolju (CSS: naslon od baršuna u zlatnom okviru, sjedalo, kruna), izazivači stoje oko njega
  function throneHtml(d, o) {
    o = o || {};
    const th = d.th || {}, ps = d.P.slice().sort((a, b) => b.sc - a.sc), leadId = th.lead || (ps[0] && ps[0].sc > 0 ? ps[0].id : null);
    const king = d.P.find((p) => p.id === leadId), court = ps.filter((p) => p !== king);
    const chg = th.ch && th.ch.to === leadId && (d.ph === 'reveal');
    const chk = (p) => o.check && p && p.ok ? '<span class="badge th-ok" data-bk="ok' + esc(p.id) + '" data-bv="1">✓</span>' : '';
    const kingH = king ? '<div class="th-king' + (chg ? ' th-new' : '') + (king.id === PID ? ' me' : '') + '">' + chk(king) + avSvg(king.a, d.ph === 'final' || chg ? 'victory' : 'happy') + '</div>' : '<div class="th-king th-empty"></div>';
    const nm = king ? '<div class="th-name"><b>' + esc(king.n) + '</b>' + (o.mini ? '' : '<span>' + fmtN(king.sc) + '</span>') + '</div>' : '<div class="th-name"><b>Prijestolje čeka</b></div>';
    const courtH = '<div class="th-court">' + court.map((p, i) => '<div class="th-ch' + (p.id === PID ? ' me' : '') + (chg && th.ch.from === p.id ? ' th-old' : '') + '" style="--i:' + i + '"><span class="th-av">' + chk(p) + avSvg(p.a, chg && th.ch.from === p.id ? 'sad' : 'idle') + '</span><b>' + esc(p.n) + '</b><span>' + fmtN(p.sc) + '</span></div>').join('') + '</div>';
    const left = th.n ? Math.max(0, th.n - (th.q || 0)) : 0;
    const qH = o.noq ? '' : '<div class="th-q">' + (th.tie ? 'Izjednačenje!' : d.ph === 'final' ? 'Kraj' : (th.q || 0) === 0 ? 'Sad na prijestolju' : left === 1 ? 'Zadnje pitanje!' : 'Pitanje ' + th.q + '/' + th.n) + '</div>';
    return '<div class="throne-hall' + (o.mini ? ' mini' : '') + '"><div class="th-stage"><div class="th-glow"></div><div class="th-seat"><img class="th-img" src="ui/throne.webp" alt="" draggable="false">' +
      '<div class="th-crown' + (chg ? ' th-drop' : '') + '"><img src="ui/ic-crown.webp" alt="" draggable="false"></div>' + kingH + '</div>' + nm + '</div>' + qH + (o.mini ? '' : courtH) + '</div>';
  }
  // odabir završetka u postavkama predvorja (samo domaćin; ostali vide odabrani)
  const END_UI = { pyr: ['<img class="ic" src="ui/ic-pyramid.webp" alt="" draggable="false">', 'Piramida', 'Utrka do vrha'], throne: ['<img class="ic" src="ui/ic-crown.webp" alt="" draggable="false">', 'Krčmarovo prijestolje', 'Pet pitanja i tajni ulog'] };
  function endPick(d) {
    const cur = (d.opt && d.opt.end) || 'throne', U = END_UI[cur] || END_UI.pyr;
    if (!game) return '<div class="len-info">' + U[0] + ' Završetak: ' + U[1] + '</div>';
    return '<div class="lob-end" role="radiogroup" aria-label="Završetak igre">' + ['pyr', 'throne'].map((k) => { const u = END_UI[k];
      return '<button class="end-c' + (k === cur ? ' on' : '') + '" data-end="' + k + '" role="radio" aria-checked="' + (k === cur) + '"><span class="end-n"><span aria-hidden="true">' + u[0] + '</span> ' + u[1] + '</span><span class="end-s">' + u[2] + '</span></button>'; }).join('') + '</div>';
  }
  document.addEventListener('click', (e) => { const b = e.target && e.target.closest && e.target.closest('[data-end]'); if (!b || !game) return; AUDIO.play('tap'); game.setOpt('end', b.dataset.end); });
  // ulog prije svakog pitanja u prijestolju: tema je poznata, pitanje još nije; odabir je tajan do otkrivanja
  const STAKE_UI = [['<img class="ic" src="ui/ic-shield.webp" alt="" draggable="false">', 'Sigurno'], ['<img class="ic" src="ui/ic-crowd.webp" alt="" draggable="false">', 'Oprezno'], ['<img class="ic" src="ui/ic-swords.webp" alt="" draggable="false">', 'Hrabro'], ['<img class="ic" src="ui/ic-dice.webp" alt="" draggable="false">', 'Smjelo']];
  const stakeAmt = (sc, pct) => Math.min(sc || 0, Math.round((sc || 0) * pct / 10) * 10);
  function stakePhone(d, me) {
    const th = d.th || {}, R = th.stk || [0, 0.1, 0.25, 0.5], cap = th.cap == null ? 0.5 : th.cap, mine = L.sent ? L.sent.r : PV && PV.trk != null && me.ok ? PV.trk : null, done = !!(L.sent || me.ok);
    const cards = R.map((pct, i) => { const u = STAKE_UI[i] || STAKE_UI[0], amt = stakeAmt(me.sc, pct), broke = i > 0 && amt <= 0, locked = pct > cap || broke;
      return '<button class="risk-c r' + i + (mine === i ? ' on' : '') + (done && mine !== i ? ' dim' : '') + '" data-trk="' + i + '"' + (done || locked ? ' disabled' : '') + '><span class="risk-i" aria-hidden="true">' + u[0] + '</span><span class="risk-t"><b>' + u[1] + '</b><small>' +
        (i === 0 ? 'Bez uloga' : pct > cap ? 'Dostupno u kasnijim pitanjima' : broke ? 'Premalo bodova za ' + Math.round(pct * 100) + ' %' : 'Ulog ' + fmtN(amt) + ' · ' + Math.round(pct * 100) + ' % bodova') + '</small></span></button>'; }).join('');
    return '<div class="risk"><div class="risk-theme"><small>Tema ' + (th.q || 1) + '. pitanja od ' + (th.n || 5) + '</small><div class="risk-cat"><span>' + esc(th.cat || '') + '</span></div></div><div class="risk-box"><div class="p-sub">' + (R.some((pct, i) => i > 0 && pct <= cap && stakeAmt(me.sc, pct) > 0) ? ((th.q || 1) > 1 ? 'Pitanje ' + th.q + '/' + (th.n || 5) + ' · odaberi tajni ulog' : 'Odaberi tajni ulog: točno ga dobivaš, netočno ga gubiš.') : 'Još nemaš dovoljno bodova, pa ovaj put igraš sigurno. Ulog dolazi s bodovima.') + '</div>' + timerHtml() +
      '<div class="risk-list">' + cards + '</div></div>' + (done ? '<div class="waiting">Odluka zaključana <img class="ic" src="ui/ic-check.webp" alt="" draggable="false"> Čekamo ostale…</div>' : '') + '</div>';
  }
  function stakeTv(d) {
    const th = d.th || {};
    return '<div class="tv-mid" style="justify-content:center"><div class="tv-title">' + esc(th.cat || '') + '</div>' + throneHtml(d, { noq: 1, check: 1 }) + '</div>';
  }
  function bindStake() { document.querySelectorAll('#app [data-trk]').forEach((b) => { b.onclick = () => { if (L.sent) return; AUDIO.play('tap'); sendInput({ r: +b.dataset.trk }); }; }); }
  // ---------- odabir kategorija ----------
  function catFew(d) { return !!(game && d.opt && d.opt.all && d.opt.all.length - (d.opt.off || []).length < 4); }
  let catGame = null, catTimer = 0;
  function catSave(off) { try { localStorage.setItem('tt_cats_off', JSON.stringify(off)); } catch (e) {} }
  function catLoad() { try { const v = JSON.parse(localStorage.getItem('tt_cats_off') || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch (e) { return []; } }
  function catPick(d) {
    if (!d.opt || !d.opt.all) return '';
    const all = d.opt.all, off = d.opt.off || [], n = all.length - off.length;
    if (!game) return off.length ? '<div class="len-info">Kategorije: ' + n + ' od ' + all.length + '</div>' : '';
    if (catGame !== game) { // zapamćeni odabir s prošle igre primijeni jednom po sobi
      catGame = game; const g = game, saved = catLoad();
      if (saved.length) setTimeout(() => { if (game === g && g.view().ph === 'lobby') g.setOpt('cats', saved); }, 0);
    }
    return '<button class="lob-opt lob-nav cat-open' + (n < 4 ? ' cat-bad' : '') + '" id="catOpen" aria-haspopup="dialog"><span class="lob-opt-l">Kategorije' + (n < 4 ? '<small>Uključi barem 4</small>' : '') + '</span><span class="lob-val">' + n + ' od ' + all.length + '</span></button>';
  }
  // ---------- odabir mini-igara ----------
  let mgGame = null, mgTimer = 0;
  function mgSave(off) { try { localStorage.setItem('tt_mg_off', JSON.stringify(off)); } catch (e) {} }
  function mgLoad() { try { const v = JSON.parse(localStorage.getItem('tt_mg_off') || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch (e) { return []; } }
  function mgPick(d) {
    if (!d.opt || !d.opt.mg) return '';
    const all = d.opt.mg, off = d.opt.mgOff || [], n = all.length - off.length;
    if (!game) return off.length ? '<div class="len-info">Mini igre: ' + n + ' od ' + all.length + '</div>' : '';
    if (mgGame !== game) {
      mgGame = game; const g = game, saved = mgLoad();
      if (saved.length) setTimeout(() => { if (game === g && g.view().ph === 'lobby') g.setOpt('mg', saved); }, 0);
    }
    return '<button class="lob-opt lob-nav cat-open" id="mgOpen" aria-haspopup="dialog"><span class="lob-opt-l">Mini igre</span><span class="lob-val">' + n + ' od ' + all.length + '</span></button>';
  }
  function mgOvClose() { const ov = document.getElementById('mgOv'); if (ov) ov.remove(); clearInterval(mgTimer); mgTimer = 0; }
  function mgOvSync() {
    const ov = document.getElementById('mgOv'); if (!ov) return;
    if (!game || game.view().ph !== 'lobby') return mgOvClose();
    const o = game.view().opt, off = o.mgOff || [], n = o.mg.length - off.length;
    ov.querySelectorAll('[data-mg]').forEach((b) => { const on = off.indexOf(b.dataset.mg) < 0; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    ov.querySelector('.cat-cnt').textContent = n + ' od ' + o.mg.length + ' uključeno';
  }
  function mgOvOpen() {
    if (!game || document.getElementById('mgOv')) return;
    const o = game.view().opt; if (!o || !o.mg) return;
    const chip = (m) => '<button class="cat-chip" data-mg="' + esc(m[0]) + '" aria-pressed="true">' + (HT_IC[m[0]] ? icImg(HT_IC[m[0]]) : m[1]) + ' ' + esc(m[2]) + '</button>';
    const ov = document.createElement('div'); ov.id = 'mgOv'; ov.className = 'inv-modal cat-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Odabir mini igara');
    ov.innerHTML = '<div class="inv-card cat-card"><div class="cat-top"><b>Mini igre</b><span class="cat-cnt"></span></div>' +
      '<div class="cat-bulk"><button class="btn ghost" data-mgall="1">Sve</button></div>' +
      '<div class="cat-grid">' + o.mg.filter((m) => m[3]).map(chip).join('') + '</div>' +
      '<div class="cat-note">Uljez i Što misli većina igraju se tek s 4 ili više igrača (botovi se ne broje).</div>' +
      '<div class="cat-top"><b>Posebna pitanja</b></div><div class="cat-grid mg-var">' + o.mg.filter((m) => !m[3]).map(chip).join('') + '</div>' +
      '<div class="cat-hint" role="status"></div><button class="btn lob-cta" id="mgDone">Gotovo</button></div>';
    document.body.appendChild(ov); mgOvSync();
    mgTimer = setInterval(mgOvSync, 1000);
  }
  document.addEventListener('click', (e) => {
    const t = e.target && e.target.closest ? e.target : null; if (!t || !game) return;
    if (t.closest('#mgOpen')) { AUDIO.play('tap'); return mgOvOpen(); }
    if (t.closest('#mgDone')) { AUDIO.play('tap'); return mgOvClose(); }
    if (t.closest('[data-mgall]')) { AUDIO.play('tap'); game.setOpt('mg', []); mgSave([]); const h = document.querySelector('#mgOv .cat-hint'); if (h) h.textContent = ''; return mgOvSync(); }
    const b = t.closest('#mgOv [data-mg]');
    if (b) {
      AUDIO.play('tap'); const o = game.view().opt, off = (o.mgOff || []).slice(), i = off.indexOf(b.dataset.mg);
      if (i >= 0) off.splice(i, 1);
      else {
        const left = o.mg.filter((m) => m[3] && off.indexOf(m[0]) < 0 && m[0] !== b.dataset.mg).length;
        const isCh = o.mg.some((m) => m[0] === b.dataset.mg && m[3]);
        if (isCh && !left) { const h = document.querySelector('#mgOv .cat-hint'); if (h) h.textContent = 'Barem jedna mini igra mora ostati uključena.'; return; }
        off.push(b.dataset.mg);
      }
      game.setOpt('mg', off); mgSave(off); const h = document.querySelector('#mgOv .cat-hint'); if (h) h.textContent = ''; mgOvSync();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.getElementById('mgOv')) mgOvClose();
    else if (e.key === 'Escape' && document.getElementById('legWrap')) { const cl = document.getElementById('legClose'); if (cl) cl.click(); }
  });
  // Procjena / Koje godine? na računalu: znamenke, Backspace i Enter s tipkovnice pritišću iste tipke kao dodir
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const k = /^[0-9]$/.test(e.key) ? e.key : e.key === 'Backspace' ? 'b' : e.key === 'Enter' ? 'ok' : '';
    const b = k && $app.querySelector('.mg-num [data-nk="' + k + '"]');
    if (!b || b.disabled) return;
    e.preventDefault(); b.click();
  });
  function catOvClose() { const ov = document.getElementById('catOv'); if (ov) ov.remove(); clearInterval(catTimer); catTimer = 0; }
  function catOvSync() {
    const ov = document.getElementById('catOv'); if (!ov) return;
    if (!game || game.view().ph !== 'lobby') return catOvClose();
    const o = game.view().opt, off = o.off || [], n = o.all.length - off.length;
    ov.querySelectorAll('[data-cat]').forEach((b) => { const on = off.indexOf(b.dataset.cat) < 0; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    ov.querySelector('.cat-cnt').textContent = n + ' od ' + o.all.length + ' uključeno';
    ov.querySelector('.cat-hint').textContent = n < 4 ? 'Uključi barem 4 kategorije da bi igra mogla početi.' : '';
    ov.querySelector('#catDone').disabled = n < 4;
  }
  function catOvOpen() {
    if (!game || document.getElementById('catOv')) return;
    const o = game.view().opt; if (!o || !o.all) return;
    const ov = document.createElement('div'); ov.id = 'catOv'; ov.className = 'inv-modal cat-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Odabir kategorija');
    ov.innerHTML = '<div class="inv-card cat-card"><div class="cat-top"><b>Kategorije</b><span class="cat-cnt"></span></div>' +
      '<div class="cat-bulk"><button class="btn ghost" data-catall="1">Sve</button><button class="btn ghost" data-catall="0">Nijedna</button></div>' +
      '<div class="cat-grid">' + o.all.map((c) => '<button class="cat-chip" data-cat="' + esc(c) + '" aria-pressed="true">' + esc(c) + '</button>').join('') + '</div>' +
      '<div class="cat-hint" role="status"></div><button class="btn lob-cta" id="catDone">Gotovo</button></div>';
    document.body.appendChild(ov); catOvSync();
    catTimer = setInterval(catOvSync, 1000);
  }
  document.addEventListener('click', (e) => {
    const t = e.target && e.target.closest ? e.target : null; if (!t || !game) return;
    if (t.closest('#catOpen')) { AUDIO.play('tap'); return catOvOpen(); }
    if (t.closest('#catDone')) { AUDIO.play('tap'); return catOvClose(); }
    const all = t.closest('[data-catall]');
    if (all) { AUDIO.play('tap'); const o = game.view().opt; const off = all.dataset.catall === '1' ? [] : o.all.slice(); game.setOpt('cats', off); catSave(off); return catOvSync(); }
    const b = t.closest('#catOv [data-cat]');
    if (b) { AUDIO.play('tap'); const o = game.view().opt, off = (o.off || []).slice(), i = off.indexOf(b.dataset.cat); if (i >= 0) off.splice(i, 1); else off.push(b.dataset.cat); game.setOpt('cats', off); catSave(off); catOvSync(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.getElementById('catOv') && game && game.view().opt && game.view().opt.all.length - (game.view().opt.off || []).length >= 4) catOvClose(); });
  function lenPick(d) {
    const cur = (d.opt && d.opt.len) || 'std', U = LEN_UI[cur] || LEN_UI.std;
    if (!game) return '<div class="len-info">' + U[0] + ' ' + U[1] + ' partija · ' + U[2] + ' · ' + rundeW(U[3]) + '</div>';
    return '<div class="lob-len" role="radiogroup" aria-label="Trajanje partije">' + ['brza', 'std', 'duga'].map((k) => { const u = LEN_UI[k];
      return '<button class="len-c' + (k === cur ? ' on' : '') + '" data-len="' + k + '" role="radio" aria-checked="' + (k === cur) + '"><span class="len-n"><span aria-hidden="true">' + u[0] + '</span><span class="len-label">' + u[1] + '</span></span><span class="len-m">' + u[2] + '</span></button>'; }).join('') + '</div>';
  }
  document.addEventListener('click', (e) => { const b = e.target && e.target.closest && e.target.closest('[data-len]'); if (!b || !game) return; AUDIO.play('tap'); game.setOpt('len', b.dataset.len); });
  function clipsToggle(d) {
    if (!d.opt) return '';
    if (!game) return d.opt.clips ? '<div class="lob-info">Samo slike je uključeno (test)</div>' : '';
    return '<div class="lob-opt"><span class="lob-opt-l">Samo slike<small>Samo pitanja sa slikom</small></span>' + tglBtn(d.opt.clips, 'clipsopt') + '</div>';
  }
  function cmToggle(d) {
    if (!d.opt) return '';
    if (!game) return d.opt.cm ? '<div class="lob-info">Povezane kategorije su uključene</div>' : '';
    return '<div class="lob-opt"><span class="lob-opt-l">Povezane kategorije<small>Srodne teme dolaze češće</small></span>' + tglBtn(d.opt.cm, 'cmopt') + '</div>';
  }
  function twistsToggle(d) {
    if (!d.opt) return '';
    const on = d.opt.twists !== 0;
    if (!game) return on ? '<div class="lob-info">Krčmarevi obrati su uključeni</div>' : '';
    return '<div class="lob-opt"><span class="lob-opt-l">Krčmarevi obrati<small>Munja, Pljačka i Čisto znanje</small></span>' + tglBtn(on, 'twistsopt') + '</div>';
  }
  function rushToggle(d) {
    if (!d.opt) return '';
    const on = d.opt.rush !== 0;
    if (!game) return on ? '<div class="lob-info">Ubrzanje rundi je uključeno</div>' : '';
    return '<div class="lob-opt"><span class="lob-opt-l">Ubrzanje rundi<small>Kraći sat u kasnijim rundama (20→16→13 s)</small></span>' + tglBtn(on, 'rushopt') + '</div>';
  }
  function bindOpt() { document.querySelectorAll('#app [data-clipsopt]').forEach((b) => { b.onclick = () => { if (game) { AUDIO.play('tap'); game.setOpt('clips', b.dataset.clipsopt === '1'); } }; }); document.querySelectorAll('#app [data-cmopt]').forEach((b) => { b.onclick = () => { if (game) { AUDIO.play('tap'); game.setOpt('cm', b.dataset.cmopt === '1'); } }; });
    document.querySelectorAll('#app [data-twistsopt]').forEach((b) => { b.onclick = () => { if (game) { AUDIO.play('tap'); game.setOpt('twists', b.dataset.twistsopt === '1'); } }; });
    document.querySelectorAll('#app [data-rushopt]').forEach((b) => { b.onclick = () => { if (game) { AUDIO.play('tap'); game.setOpt('rush', b.dataset.rushopt === '1'); } }; });
    document.querySelectorAll('#app [data-rcopt]').forEach((b) => { b.onclick = () => { if (game) { AUDIO.play('tap'); game.setOpt('rc', b.dataset.rcopt === '1'); } }; });
    document.querySelectorAll('#app [data-tvqopt]').forEach((b) => { b.onclick = () => { if (game) { AUDIO.play('tap'); game.setOpt('tvq', b.dataset.tvqopt === '1'); } }; });
    document.querySelectorAll('#app [data-bsopt]').forEach((b) => { b.onclick = () => { if (game) { AUDIO.play('tap'); game.setOpt('bs', b.dataset.bsopt === '1'); } }; });
    document.querySelectorAll('#app [data-tkopt]').forEach((b) => { b.onclick = () => { if (game) { AUDIO.play('tap'); game.setOpt('tk', b.dataset.tkopt === '1'); } }; }); }
  // naslov skupine postavki; igrač bez kontrola vidi samo sažetak, bez naslova
  function lobSec(t) { return game ? '<div class="lob-sec">' + t + '</div>' : ''; }
  // postavke za testiranje su skrivene iza jedne tipke da ne zatrpavaju sobu
  function lobDev(d, tv) {
    if (!game) return clipsToggle(d) + bsToggle(d);
    const on = d.opt && (d.opt.clips || d.opt.bs);
    const btn = '<button class="lob-dev-b" id="lobDev" aria-expanded="' + !!L.lobDev + '">Za testiranje' + (on ? ' · uključeno' : '') + '</button>';
    if (!L.lobDev) return btn;
    const bs = bsToggle(d);
    return btn + clipsToggle(d) + (tv ? bs.replace('class="lob-opt"', 'class="lob-opt bs-tv"') : bs);
  }
  // postavke sobe na mobitelu: ploča Botovi s medaljonima, uže i vrpca Pravila igre (izgled po mockupu)
  const SET_IC = (f) => '<img class="ic" src="ui/' + f + '.webp" alt="" draggable="false">';
  const SET_LEN = { brza: 'ic-bolt2', std: 'ic-xswords', duga: 'ic-hourglass' }, SET_END = { pyr: 'ic-pyramid', throne: 'ic-crown2' };
  function setBots(d) {
    const nb = d.P.filter((p) => p.b).length, room = d.max - d.P.length, cap = nb + room;
    return '<div class="lob-bots set-bots"><span class="lob-bots-l set-sign"><img class="tavern-bot" src="ui/bot-gold.webp" alt="" aria-hidden="true"> Botovi</span>' +
      '<span class="lob-bots-c"><button class="bstep" data-bots="-1" aria-label="Manje botova"' + (nb < 1 ? ' disabled' : '') + '>−</button>' +
      '<b class="set-cnt"><img src="ui/bot-gold.webp" alt="" aria-hidden="true">' + nb + '<i>/' + cap + '</i></b><button class="bstep" data-bots="1" aria-label="Više botova"' + (room < 1 ? ' disabled' : '') + '>+</button></span></div>';
  }
  function setTop(d, bots) { return (bots && game ? setBots(d) + '<div class="set-rope" aria-hidden="true"></div>' : '') + '<div class="set-hd"><span>Pravila igre</span></div>'; }
  function setLen(d) {
    if (!game) return lenPick(d).replace(/<img[^>]*>/, SET_IC(SET_LEN[(d.opt && d.opt.len) || 'std'] || SET_LEN.std));
    const cur = (d.opt && d.opt.len) || 'std';
    return '<div class="lob-len set-len" role="radiogroup" aria-label="Trajanje partije">' + ['brza', 'std', 'duga'].map((k) => { const u = LEN_UI[k];
      return '<button class="len-c' + (k === cur ? ' on' : '') + '" data-len="' + k + '" role="radio" aria-checked="' + (k === cur) + '"><span class="len-n">' + SET_IC(SET_LEN[k]) + '<span class="len-label">' + u[1] + '</span></span><span class="len-m">' + u[2] + '</span></button>'; }).join('') + '</div>';
  }
  function setEnd(d) {
    const cur = (d.opt && d.opt.end) || 'throne';
    if (!game) return endPick(d).replace(/<img[^>]*>/, SET_IC(SET_END[cur] || SET_END.pyr));
    return '<div class="lob-end set-end" role="radiogroup" aria-label="Završetak igre">' + ['pyr', 'throne'].map((k) => { const u = END_UI[k];
      return '<button class="end-c' + (k === cur ? ' on' : '') + '" data-end="' + k + '" role="radio" aria-checked="' + (k === cur) + '"><span class="end-n">' + SET_IC(SET_END[k]) + '<span>' + u[1] + '</span></span><span class="end-s">' + u[2] + '</span></button>'; }).join('') + '</div>';
  }
  function botStepper(d) {
    const nb = d.P.filter((p) => p.b).length, room = d.max - d.P.length;
    return '<div class="lob-bots"><span class="lob-bots-l"><img class="tavern-bot" src="ui/bot-medal.webp" alt="" aria-hidden="true"> Botovi</span>' +
      '<span class="lob-bots-c"><button class="bstep" data-bots="-1" aria-label="Manje botova"' + (nb < 1 ? ' disabled' : '') + '>−</button>' +
      '<b>' + nb + '</b><button class="bstep" data-bots="1" aria-label="Više botova"' + (room < 1 ? ' disabled' : '') + '>+</button></span></div>';
  }
  function bindBots(d) {
    document.querySelectorAll('#app [data-botsset]').forEach((b) => { b.onclick = () => { if (!game) return; AUDIO.play('tap'); game.setBots(+b.dataset.botsset); }; });
    document.querySelectorAll('#app [data-bots]').forEach((b) => { b.onclick = () => {
      if (!game) return; const nb = d.P.filter((p) => p.b).length;
      AUDIO.play('tap'); game.setBots(nb + +b.dataset.bots);
    }; });
  }
  // ruleta: svjetlo prelazi preko izjednačenih vrata i usporava dok ne stane na odabranima
  function roulette(d) {
    if (d.ph !== 'voteResult' || !d.tb || d.tb.length < 2) return null;
    const R = d.rd || 2600, D = R + 700, steps = [];
    for (let t = 0, gap = 75; t < R - 120; t += gap, gap = Math.min(430, gap * 1.17)) steps.push(t);
    const n = steps.length, tb = d.tb, ci = Math.max(0, tb.indexOf(d.cw));
    const at = (k) => tb[(((ci - (n - 1 - k)) % tb.length) + tb.length) % tb.length];
    const pc = (ms) => (Math.max(0, Math.min(D, ms)) / D * 100).toFixed(2) + '%';
    let css = '';
    for (const j of tb) {
      let kf = '0%{opacity:0}';
      steps.forEach((st, k) => {
        if (at(k) !== j) return;
        const e = k + 1 < n ? steps[k + 1] : R;
        kf += pc(st - 30) + '{opacity:0}' + pc(st) + '{opacity:1}';
        kf += k + 1 < n ? pc(e + 90) + '{opacity:0}' : pc(R + 250) + '{opacity:1}' + '100%{opacity:0}';
      });
      if (!/100%/.test(kf)) kf += '100%{opacity:0}';
      css += '@keyframes rl' + d.s + 'x' + j + '{' + kf + '}';
    }
    return { R, D, steps, css, has: (i) => tb.includes(i), spot: (i) => tb.includes(i) ? '<i class="spot" style="animation:rl' + d.s + 'x' + i + ' ' + D + 'ms linear both;animation-delay:calc(-1 * var(--pel, 0ms))"></i>' : '' };
  }
  let roulStep = -1;
  function rouletteSound(d) {
    const r = roulette(d); if (!r || roulStep === d.s) return; roulStep = d.s;
    const s0 = d.s, el = Math.max(0, d.dur - d.ms), live = () => { const v = S || (game && game.view()); return v && v.s === s0 && v.ph === 'voteResult'; };
    if (isReducedMotion()) { if (live()) AUDIO.play('step'); return; }
    r.steps.forEach((t, k) => { const dt = t + (k ? 0 : 10) - el; if (dt >= 0) setTimeout(() => { if (live()) AUDIO.play('tap'); }, dt); });
    const endDt = r.R + 40 - el;
    if (endDt >= 0) setTimeout(() => { if (live()) AUDIO.play('step'); }, endDt);
  }
  let questionFit = null, phaseFit = null, contZoom = null;
  // hodači u otkrivanju: početak = položaj istog lika u (nevidljivom) redu likova
  function walkFromRow() {
    const ws = $app.querySelectorAll('.walker[data-pid]'); if (!ws.length) return;
    const z = parseFloat($app.style.zoom || '1') || 1;
    const items = [];
    ws.forEach((w) => {
      const b = $app.querySelector('.bar-row .bw[data-pid="' + (window.CSS && CSS.escape ? CSS.escape(w.dataset.pid) : w.dataset.pid) + '"]'); if (!b) return;
      items.push({ w, an: w.style.animation, img: b.querySelector('.av, svg') || b, wi: w.querySelector('.av, svg') });
    });
    if (!items.length) return;
    items.forEach((it) => { it.w.style.animation = 'none'; });
    items.forEach((it) => { it.wr = it.w.getBoundingClientRect(); it.br = it.img.getBoundingClientRect(); it.wir = it.wi ? it.wi.getBoundingClientRect() : null; });
    items.forEach((it) => {
      it.w.style.animation = it.an;
      const dx = (it.br.left + it.br.width / 2 - (it.wr.left + it.wr.width / 2)) / z, dy = (it.br.bottom - it.wr.bottom) / z;
      it.w.style.setProperty('--wx', Math.round(dx) + 'px'); it.w.style.setProperty('--wy', Math.round(dy) + 'px'); it.w.style.setProperty('--wo', '1');
      if (it.wir && it.wir.height > 0) it.w.style.setProperty('--ws', (it.br.height / it.wir.height).toFixed(3));
    });
  }
  // Mjeri puni sadržaj prije prilagodbe; kontrole zvuka imaju vlastiti prostor.
  let fitRetryT = 0, fitRetryN = 0;
  function fitScreen() {
    const A = $app;
    if (!A || !A.firstElementChild) return;
    // Safari changes the visible viewport independently of the layout viewport.
    // Do not fit an intermediate keyboard/pinch frame into a lasting game scale.
    const viewport = window.visualViewport;
    const focused = document.activeElement;
    if (document.hidden || (viewport && Math.abs(viewport.scale - 1) > 0.01) ||
        (focused && (focused.isContentEditable || focused.matches('input, textarea, select')))) return;

    A.style.zoom = ''; A.style.removeProperty('--fitz'); A.style.removeProperty('--side'); A.classList.remove('mid-shelf');
    A.style.width = '';
    A.style.maxWidth = '';
    A.style.height = ''; A.style.minHeight = ''; A.style.overflowY = ''; A.classList.remove('land-scroll');
    const phone = A.classList.contains('phone');
    if (!phone && !A.classList.contains('tv')) return;
    // Tablet i računalo: zaglavlje, odbrojavanje, polica i tipke mijenjaju veličinu zajedno s ekranom (bez protu-zooma s mobitela),
    // a daska zaglavlja ide od ruba do ruba prozora (--side: koliko je prozor širi od stupca, u pikselima stupca)
    const wide = phone && innerWidth >= 700 && innerHeight >= 600;
    A.classList.toggle('up', wide);
    // prazna polica na otkrivanju (likovi su sišli na odgovore) stoji na dnu i ostaje vidljiva; skrije se samo kad bi daska bila preko
    // tipke (npr. Nastavi ispod ljestvice prijestolja na niskom ekranu)
    const shelfClear = (sc) => {
      const hold = A.querySelector(':scope > .bar-row.rv-hold'); if (!hold) return;
      hold.classList.remove('shelf-off');
      const top = hold.getBoundingClientRect().bottom - 24 * sc - 2;
      for (const b of A.querySelectorAll('.kr-go, .win-cta, .kr-wait, .actions .btn')) {
        if (b.closest('.bar-row, .scene-ghost-box')) continue;
        const r = b.getBoundingClientRect(); if (r.height && r.bottom > top) { hold.classList.add('shelf-off'); return; }
      }
    };
    // v215: „Odgovor zaprimljen” stoji ispod odgovora; kad je pitanje visoko (npr. sa slikom), padne na glave likova na polici.
    // Tada postaje tamna pločica na donjem rubu zadnjeg odgovora (.qw-pill), izvan likova.
    const qwFit = () => {
      A.classList.remove('qw-pill', 'qw-hide');
      const w = phone && A.querySelector(':scope .q-area > .waiting[data-bk="qwait"]'); if (!w) return;
      const wr = w.getBoundingClientRect(); if (!wr.height) return;
      // vrh lika: okvir ima prozirni rub, najviši lik (kapa) počinje ~17 % visine okvira niže
      let top = Infinity, head = Infinity; for (const f of A.querySelectorAll(':scope > .bar-row .character-frame')) { const r = f.getBoundingClientRect(); if (r.height && r.top < innerHeight) { top = Math.min(top, r.top); head = Math.min(head, r.top + r.height * 0.17); } }
      if (wr.bottom <= top + 2) return;
      // pločica sjedi na donjem rubu zadnjeg odgovora (.q-area zna biti viša od samih odgovora)
      const qa = w.parentElement.getBoundingClientRect(), opts = w.parentElement.querySelectorAll('.p-opt'), last = opts[opts.length - 1], z = parseFloat(A.style.zoom || '1') || 1;
      A.style.setProperty('--qwup', Math.max(0, last ? (qa.bottom - last.getBoundingClientRect().bottom) / z : 0) + 'px');
      A.classList.add('qw-pill');
      // ni pločica ne stane (odgovori sjede na glavama likova): potvrdu odgovora ionako pokazuje kvačica ispod mog lika
      if (w.id === 'answerReceipt' && w.getBoundingClientRect().bottom > head) A.classList.add('qw-hide');
    };
    const setSide = (sc) => { if (!wide) return; const r = A.getBoundingClientRect(); A.style.setProperty('--side', Math.max(0, Math.floor(Math.min(r.left, innerWidth - r.right) / sc)) + 'px'); };
    const bodyStyle = getComputedStyle(document.body);
    // iPhone (osobito aplikacija s početnog zaslona pri povratku iz pozadine) zna kratko javiti premalu širinu prikaza; tada se
    // stupac zaključao na ~150 px i sav tekst se lomio po riječ. Širinu daje raspored stranice, a sumnjivo mala vrijednost se zanemari
    // i mjerenje ponovi malo kasnije.
    const layoutWidth = document.documentElement.clientWidth || innerWidth;
    let visibleWidth = viewport && viewport.width > 0 ? Math.min(layoutWidth, innerWidth, viewport.width) : Math.min(layoutWidth, innerWidth);
    // Isto za visinu: bez otvorene tipkovnice (polje u fokusu već je izašlo gore) vidljiva visina ne može biti puno manja od prozora;
    // inače bi se cijeli ekran smanjio u sitno mjerilo i tako ostao.
    const layoutHeight = innerHeight || document.documentElement.clientHeight;
    const oddW = visibleWidth < layoutWidth * 0.8 || visibleWidth < 240, oddH = !!(viewport && viewport.height > 0 && viewport.height < layoutHeight * 0.6);
    if (oddW) visibleWidth = Math.max(layoutWidth, Math.min(320, screen.width || 320));
    if (oddW || oddH) { clearTimeout(fitRetryT); if (fitRetryN++ < 8) fitRetryT = setTimeout(scheduleFit, 700); } else fitRetryN = 0;
    const width = visibleWidth - parseFloat(bodyStyle.paddingLeft) - parseFloat(bodyStyle.paddingRight);
    // Položeni tablet i računalo: ekran pitanja u dva stupca (pitanje lijevo, odgovori desno), ako ga je questionPhone tako složio
    const twoCol = phone && wideQ() && !!A.querySelector(':scope > .q-main');
    A.classList.toggle('two-col', twoCol);
    // Polica podignuta iznad svijeća donjeg ukrasa i u sredini, na svakom mobitelu (v211; prije samo od 720 px). Ne ovisi o sadržaju, pa se postavlja prije mjerenja visine (v219).
    A.classList.toggle('shelf-up', phone && !wide && !twoCol);
    const colW = phone ? (twoCol ? 1040 : 520) : 1600;
    A.style.width = Math.min(colW, width) + 'px';
    const top = A.getBoundingClientRect().top;
    const muteEl = document.querySelector('#mute');
    const controls = muteEl ? muteEl.getBoundingClientRect() : { top: layoutHeight };
    const visibleBottom = viewport && viewport.height > 0 && !oddH ? viewport.offsetTop + viewport.height : layoutHeight;
    const music = document.querySelector('#music'), mr = music ? music.getBoundingClientRect() : null;
    const ctop = mr && mr.height > 0 ? Math.min(controls.top, mr.top) : controls.top;
    const available = Math.max(1, Math.min(ctop, visibleBottom) - top - 8);
    const targetWidth = Math.min(colW, width);
    A.style.maxWidth = 'none';
    const measure = (scale) => {
      A.style.zoom = scale.toFixed(4); A.style.setProperty('--fitz', scale.toFixed(4));
      A.style.width = (targetWidth / scale) + 'px';
      // Izvanjski likovi i animacijske putanje ne mijenjaju veličinu rasporeda.
      return A.getBoundingClientRect().height;
    };
    const geometry = [innerWidth, innerHeight, Math.round(width), Math.round(available)].join(':');
    const key = phone && S && S.q ? [S.code, S.q.n, geometry].join(':') : null;
    // dnevna tura nema stanje igre: faza je njezin ekran (MZ_UI.swap ključ, npr. d:task:3). Bez toga bi u Safariju, gdje dodir na gumb
    // ne daje focusout pa se phaseFit ne poništi, najmanje mjerilo (npr. 0,44 s povratne informacije) ostalo na svim sljedećim ekranima.
    const pk = S ? [S.s, S.ph, S.ph === 'power' ? (L.pw || '') : S.ph === 'lobby' ? (L.lobPanel || '') : '', geometry].join(':') : $app.dataset.fk ? $app.dataset.fk + ':' + geometry : null;
    const finish = (scale) => {
      // Mobitel u pejzažu (visina oko 340 px): ekran se ne smije smanjiti do nečitljivosti (gumbi odgovora bili su visoki 9 px); ispod praga se ekran pomiče.
      let floored = false;
      if (phone && innerWidth > innerHeight && scale < 0.72) { scale = 0.72; floored = true; }
      // ista faza: ne raste natrag, a sitna razlika (do 3 %) ne mijenja mjerilo; jače smanjenje samo ako sadržaj stvarno ne stane
      if (phaseFit && pk !== null && phaseFit.key === pk) scale = scale >= phaseFit.scale * 0.97 ? phaseFit.scale : scale;
      // isto pitanje (i dok je otvoreno: nestane natpis ili polica, likovi odu na odgovore) zadržava mjerilo; smije se samo smanjiti
      if (phone && S && contZoom && contZoom.k === S.s + ':' + S.ph) scale = scale >= contZoom.z * 0.98 ? contZoom.z : Math.min(scale, contZoom.z);
      if (phone && S && /^(question|reveal|fq|fr)$/.test(S.ph) && questionFit && questionFit.key === key) scale = scale >= questionFit.scale * 0.98 ? questionFit.scale : Math.min(scale, questionFit.scale);
      measure(scale);
      if (floored) { A.style.height = Math.floor(available / scale) + 'px'; A.style.overflowY = 'auto'; A.classList.add('land-scroll'); }
      // ekran igre seže do donjih kontrola: polica s likovima je na istom mjestu na svim ekranima (i dok likovi stoje na odgovorima)
      else if (phone && A.querySelector(':scope > .bar-row')) A.style.minHeight = Math.floor(available / scale) + 'px';
      // TV: ekran seže do dna, pa je polica s likovima uvijek dolje, a sadržaj između zaglavlja i police u sredini
      else if (!phone) A.style.minHeight = Math.floor(available / scale) + 'px';
      if (phone && S && (S.ph === 'question' || S.ph === 'fq') && !(questionFit && questionFit.key === key && questionFit.scale <= scale)) questionFit = { key, scale };
      phaseFit = { key: pk, scale };
      setSide(scale); shelfClear(scale); qwFit();
      SCENE.sync();   // v212: kopija stare scene (prijelaz) dobiva klase koje je postavio fitScreen (shelf-up, shelf-off …)
    };
    if (phone) {
      if (S && ['sortReveal', 'linkReveal', 'orderReveal'].includes(S.ph)) {
        const solution = A.querySelector(S.ph === 'orderReveal' ? '.mg-list' : S.ph === 'linkReveal' ? '.pairs' : '.sort-cols');
        const sa = solution && solution.closest('.rv-a'), sb = sa && sa.parentElement.querySelector(':scope > .rv-b');
        if (solution && !(sb && sb.scrollHeight >= sa.scrollHeight)) {
          solution.style.maxHeight = ''; solution.classList.remove('solution-scroll');
          const over = measure(1) - available;
          if (over > 1) {
            solution.style.maxHeight = Math.max(88, Math.floor(solution.getBoundingClientRect().height - over - 4)) + 'px';
            solution.classList.add('solution-scroll');
            solution.setAttribute('aria-label', 'Rješenje, pomakni za pregled');
          }
        }
      }
      if (S && S.ph === 'lobby') {
        const players = A.querySelector('.waiting-room .lob-players');
        const panel = A.querySelector('.waiting-room .lob-settings, .waiting-room .av-grid');
        for (const [el, minH, cls] of [[players, 60, 'lob-scroll'], [panel, 96, 'lob-panel-scroll']]) {
          if (!el) continue;
          el.style.maxHeight = ''; el.classList.remove(cls);
          // likovi koji ne stanu: jedan red koji se vuče vodoravno, a sljedeći lik viri s desne strane
          if (el !== players && el.classList.contains('av-grid')) {
            el.classList.remove('av-strip', 'more-l', 'more-r'); el.onscroll = null;
            if (measure(1) - available > 1) { el.classList.add('av-strip'); avStrip(el); }
          }
          const over = measure(1) - available;
          if (over > 1) {
            // okvir igrača uvijek pokazuje barem jedan cijeli red kartica
            const r0 = el === players && innerHeight >= 700 && el.firstElementChild, eb = el.getBoundingClientRect(), cs = getComputedStyle(el);
            const minFit = r0 ? Math.ceil(r0.getBoundingClientRect().bottom - eb.top + parseFloat(cs.paddingBottom) + parseFloat(cs.borderBottomWidth) + 2) : minH;
            el.style.maxHeight = Math.max(minH, minFit, Math.floor(eb.height - over - 4)) + 'px';
            el.classList.add(cls);
          }
        }
        if (players && players.onscroll) players.onscroll();
      }
      // Finalno pitanje: kad je pitanje dulje (širi font), odgovori se skrolaju unutar svog područja umjesto da se smanji cijeli ekran.
      const fqArea = S && S.ph === 'fq' && A.classList.contains('final-question') ? A.querySelector(':scope > .q-area') : null;
      if (fqArea) {
        fqArea.style.maxHeight = '';
        const over = measure(1) - available;
        if (over > 1) fqArea.style.maxHeight = Math.max(112, Math.floor(fqArea.getBoundingClientRect().height - over - 4)) + 'px';
      }
      // Početak finala: popis igrača se skrola unutar sebe prije nego što se smanji cijeli ekran (naslov u dva retka na uskim mobitelima).
      const fsRows = A.querySelector('.fs .fs-rows');
      if (fsRows) {
        fsRows.style.maxHeight = '';
        const over = measure(1) - available;
        if (over > 1) fsRows.style.maxHeight = Math.max(A.querySelector('.pyramid.expanded') ? 38 : 58, Math.floor(fsRows.getBoundingClientRect().height - over - 4)) + 'px';
      }
      // Dugačak izbor moći ili igrača skrola se unutar popisa, umjesto da smanji cijeli ekran.
      const choices = S && S.ph === 'power' && A.querySelector(L.pw ? '.targets' : '.pw-cards');
      if (choices) {
        choices.style.maxHeight = ''; choices.classList.remove('fit-scroll');
        const over = measure(1) - available;
        if (over > 1) {
          const minH = L.pw ? 140 : 150;
          const height = Math.max(minH, Math.floor(choices.getBoundingClientRect().height - over - 4));
          choices.style.maxHeight = height + 'px'; choices.classList.add('fit-scroll');
        }
      }
      const mb = A.querySelector('.mboard');
      if (mb) {
        mb.style.maxHeight = ''; mb.classList.remove('mb-scroll');
        const over = measure(1) - available;
        // malo prekoračenje (do 6 %): ekran se malo smanji, a ploča ostaje cijela. Popis se skraćuje na cijele retke,
        // pa je i manjak od nekoliko piksela sakrivao cijeli redak (npr. vođu nakon Krčmareve procjene, v212)
        if (over > 1 && over > available * 0.06) {
          const row = mb.querySelector('.rank-row'), minH = row ? row.getBoundingClientRect().height * (A.querySelector('.kr-card') ? 1.3 : 2.6) : 100;
          let mh = mb.getBoundingClientRect().height - over - 4;
          for (let k = 0; k < 3; k++) {   // visina popisa tako da sve ostalo stane bez smanjivanja
            mh = Math.max(minH, Math.floor(mh)); mb.style.maxHeight = mh + 'px'; mb.classList.add('mb-scroll');
            const o2 = measure(1) - available; if (o2 <= 0 || mh <= minH) break; mh -= o2 + 2;
          }
          // Ako skraćivanje popisa ne oslobađa visinu (npr. visinu određuje lice s pitanjem na istoj kartici), popis ostaje cijel:
          // inače bi većina igrača bila skrivena bez ikakve koristi, a ekran bi se svejedno smanjio.
          const helped = over - (measure(1) - available) >= 4;
          if (!helped) { mb.style.maxHeight = ''; mb.classList.remove('mb-scroll'); }
          // samo cijeli retci: visina popisa zaokruži se na cijeli broj redaka (inače vrh ploče pokaže pola retka)
          const rr = mb.querySelectorAll('.rank-row'), z0 = parseFloat(A.style.zoom || '1') || 1;
          if (helped && rr.length > 1) {
            const top = mb.getBoundingClientRect().top, t0 = (rr[0].getBoundingClientRect().top - top) / z0 + mb.scrollTop;
            const pitch = (rr[1].getBoundingClientRect().top - rr[0].getBoundingClientRect().top) / z0, rh = rr[0].getBoundingClientRect().height / z0;
            const k = Math.max(1, Math.floor((mb.clientHeight - 2 * t0 - rh) / pitch) + 1);
            mb.style.maxHeight = Math.ceil(2 * t0 + rh + (k - 1) * pitch + (mb.offsetHeight - mb.clientHeight)) + 'px'; mb.__pitch = pitch; mb.__t0 = t0;
          }
          // moj red ostaje vidljiv (dok igrač sam ne pomakne popis)
          if (helped && !mb.__user) { mb.onscroll = () => { if (mb.__auto) { mb.__auto = 0; return; } mb.__user = 1; };
            // poredak se presloži animacijom: moj red (prema stvarnom, vidljivom položaju) ostaje u vidu
            const keep = () => { if (mb.__user || !mb.isConnected) return false; const me = mb.querySelector('.rank-row.me'); if (!me) return false;
              const z = parseFloat(A.style.zoom || '1') || 1, a = mb.getBoundingClientRect(), c = me.getBoundingClientRect();
              let st = Math.max(0, Math.min(mb.scrollHeight - mb.clientHeight, mb.scrollTop + ((c.top + c.height / 2) - (a.top + a.height / 2)) / z));
              if (mb.__pitch && st > 0 && st < mb.scrollHeight - mb.clientHeight) st = Math.round(st / mb.__pitch) * mb.__pitch;   // poravnato na redak
              if (Math.abs(mb.scrollTop - st) > 2) { mb.__auto = 1; mb.scrollTop = st; } return true; };
            keep(); clearInterval(mb.__kt); let n = 0; mb.__kt = setInterval(() => { if (!keep() || ++n > 30) clearInterval(mb.__kt); }, 300); }
        }
      }
    }
    // Dnevna tura na računalu: ekran mobitela se poveća koliko stane (najviše 1,45×), da ne bude sitan na velikom zaslonu
    if (phone && A.classList.contains('daily-screen') && innerWidth >= 900 && innerHeight >= 600) {
      const up = (sc) => { A.style.zoom = sc.toFixed(4); A.style.setProperty('--fitz', sc.toFixed(4)); A.style.width = Math.min(targetWidth, width / sc) + 'px'; return A.getBoundingClientRect().height; };
      if (up(1) <= available) {
        let lo = 1, hi = 1.45;
        if (up(hi) <= available) lo = hi; else for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; if (up(mid) <= available) lo = mid; else hi = mid; }
        up(lo); setSide(lo); SCENE.sync(); phaseFit = null; return;
      }
    } else if (wide) {
      // Tablet i računalo: ekran mobitela poveća se koliko stane po visini i širini (najviše 1,7×, u dva stupca 1,35×). Zaglavlje,
      // odbrojavanje i polica tada rastu zajedno s ekranom (.up), umjesto da zadrže veličinu s mobitela.
      const up = (sc) => { A.style.zoom = sc.toFixed(4); A.style.setProperty('--fitz', sc.toFixed(4)); A.style.width = Math.min(targetWidth, width / sc) + 'px'; return A.getBoundingClientRect().height; };
      if (up(1) <= available) {
        let lo = 1, hi = Math.max(1, twoCol ? Math.min(1.35, (width - 24) / 1040) : Math.min(1.7, (width - 24) / 600));
        if (up(hi) <= available) lo = hi; else for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; if (up(mid) <= available) lo = mid; else hi = mid; }
        up(lo);
        if (A.querySelector(':scope > .bar-row')) A.style.minHeight = Math.floor(available / lo) + 'px';
        // polica u sredini kad sa strane ima mjesta za tipke zvuka (na mobitelu je pomaknuta ulijevo zbog njih)
        const r = A.getBoundingClientRect();
        A.classList.toggle('mid-shelf', innerWidth - r.right >= 110);
        setSide(lo); shelfClear(lo); qwFit(); SCENE.sync();
        phaseFit = null; return;
      }
    }
    // Isti ekran kao prije (npr. novi trag, onemogućene tipke, svaka promjena tijekom pitanja): ako sadržaj i dalje stane
    // u već odabrano mjerilo, finish ga ionako zadrži (ne raste natrag u istoj fazi), pa nema potrebe za ponovnom potragom
    // od desetak punih mjerenja rasporeda (na sporijem Androidu i do pola sekunde zastoja). Pejzaž (donja granica 0,72) ide punim putem.
    if (phaseFit && pk !== null && phaseFit.key === pk && phaseFit.scale < 1 && !(phone && innerWidth > innerHeight) && measure(phaseFit.scale) <= available) { finish(phaseFit.scale); return; }
    if (measure(1) <= available) { finish(1); return; }
    let low = 0.1, high = 1;
    for (let i = 0; i < 10; i++) {
      const mid = (low + high) / 2;
      if (measure(mid) <= available) low = mid; else high = mid;
    }
    finish(low);
  }
  let fitT = 0, fitSettleT = 0;
  function scheduleFit() {
    const fit = () => { fitScreen(); const area = $app.querySelector('.final-question .q-area'); if (area) area.dispatchEvent(new Event('scroll')); };
    clearTimeout(fitT); clearTimeout(fitSettleT);
    fitT = setTimeout(fit, 120);
    // Keyboard and toolbar closing can finish after the first resize/focusout.
    fitSettleT = setTimeout(fit, 480);
  }
  function resetViewportFit() { questionFit = phaseFit = contZoom = null; scheduleFit(); }
  addEventListener('resize', scheduleFit);
  // promjena veličine stranice bez događaja resize (iOS pri povratku aplikacije iz pozadine): ponovno mjerenje
  if (window.ResizeObserver) { let rw = 0; new ResizeObserver((es) => { const w = Math.round(es[0].contentRect.width); if (w && w !== rw) { const first = !rw; rw = w; if (!first) resetViewportFit(); } }).observe(document.documentElement); }
  addEventListener('orientationchange', resetViewportFit);
  addEventListener('pageshow', resetViewportFit);
  // samo nakon polja za unos (zatvaranje tipkovnice): tipka koja se onemogući nakon dodira (npr. Nastavi na ploči) također gubi
  // fokus, a novo mjerenje od nule tada je ploču usred ekrana povećalo
  document.addEventListener('focusout', (e) => { const t = e.target; if (t && t.matches && t.matches('input, textarea, select, [contenteditable]')) resetViewportFit(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resetViewportFit(); });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleFit);
    window.visualViewport.addEventListener('scroll', scheduleFit);
  }
  // kolo sreće za otkrivanje odgovora: vrijeme šetnje, okretanja i otkrivanja (ms od početka faze)
  const WH = { walk: 1300, spin: 2300 };
  WH.end = WH.walk + WH.spin;
  // vremenska crta otkrivanja za ovu fazu (domaćin određuje tempo: obično / napeto / dramatično)
  function whT(d) { const t = d && d.ph === 'reveal' && d.tl; return t ? { walk: +t[0], spin: +t[1], end: +t[0] + +t[1] } : WH; }
  function wheel(d) {
    const T = whT(d), n = d.q.o.length, R = T.spin, D = R + 600, steps = [];
    // dulje kolo = sporije zaustavljanje (veći zadnji razmaci), kraće kolo = brži prolaz kroz početak
    const cap = Math.max(320, Math.min(600, R * 0.17));
    for (let t = 60, gap = 70; t < R - 100; t += gap, gap = Math.min(cap, gap * 1.13)) steps.push(t);
    const k0 = steps.length, at = (k) => ((((d.cor - (k0 - 1 - k)) % n) + n) % n);
    const pc = (ms) => (Math.max(0, Math.min(D, ms)) / D * 100).toFixed(2) + '%';
    let css = '';
    for (let j = 0; j < n; j++) {
      let kf = '0%{opacity:0}';
      steps.forEach((st, k) => {
        if (at(k) !== j) return;
        const e = k + 1 < k0 ? steps[k + 1] : R;
        kf += pc(st - 25) + '{opacity:0}' + pc(st) + '{opacity:1}' + (k + 1 < k0 ? pc(e + 80) + '{opacity:0}' : pc(R + 350) + '{opacity:1}100%{opacity:0}');
      });
      if (!/100%/.test(kf)) kf += '100%{opacity:0}';
      css += '@keyframes wh' + d.s + 'x' + j + '{' + kf + '}';
    }
    return { css, steps, D, spot: (i) => '<i class="spot whs" style="animation:wh' + d.s + 'x' + i + ' ' + D + 'ms linear both;animation-delay:calc(' + T.walk + 'ms - var(--el, 0ms))"></i>' };
  }
  // hod sa police mjeri se od prvog prikaza otkrivanja na ovom uređaju (kašnjenje mreže ne preskače hod);
  // stvarno kasni ulazak (ponovno učitavanje usred otkrivanja) i dalje preskače na kraj
  const walkT0 = new Map();
  function walkEl(d) {
    const key = d.s + '|' + (d.q && d.q.t), now = performance.now();
    if (!walkT0.has(key)) { if (walkT0.size > 30) walkT0.clear(); const el = Math.max(0, d.dur - d.ms); walkT0.set(key, now - (el > 900 ? el : 0)); }
    return Math.round(now - walkT0.get(key));
  }
  function walkers(d, i, tv) {
    const who = d.P.filter((p) => p.ch === i);
    if (!who.length) return '';
    return '<span class="rv-who">' + who.map((p) => {
      const k = d.P.indexOf(p), wx = Math.round((k - (d.P.length - 1) / 2) * (tv ? 140 : 60));
      return '<span class="walker' + (p.id === PID ? ' me' : '') + '" data-pid="' + esc(p.id) + '" title="' + esc(p.n) + '" style="--wx:' + wx + 'px;--wd:' + (k * 60) + 'ms;--wel:' + walkEl(d) + 'ms"><span class="wbob">' + characterFrame(d, p) + '</span></span>';
    }).join('') + '</span>';
  }
  let wheelStep = -1;
  function wheelSound(d, fin) {
    if (wheelStep === d.s) return; wheelStep = d.s;
    const el = Math.max(0, d.dur - d.ms), w = wheel(d), T = whT(d);
    const active = () => { const state = mode === 'host' ? game && game.view() : S; return wheelStep === d.s && state && state.s === d.s && state.ph === 'reveal'; };
    if (isReducedMotion()) { if (active()) fin(); return; }
    if (el < 300) AUDIO.play('whoosh');
    w.steps.forEach((t) => { const at = T.walk + t - el; if (at > 0) setTimeout(() => { if (active()) AUDIO.play('tap'); }, at); });
    const end = T.end - el; setTimeout(() => { if (active()) fin(); }, Math.max(0, end + 40));
  }
  function rankStat(d, me) {
    const pos = 1 + d.P.filter((p) => p.sc > me.sc).length;
    return '<div class="statline"><div class="stat"><b data-bk="pos" data-bv="' + pos + '">' + pos + '.</b><span>mjesto</span></div></div>';
  }

  const PLES_MS = 2400;   // Plesač: koliko dugo odgovori stoje prije nego zamijene mjesta (v232, prije 1800)
  const PW_ON = { stit: 'Štit aktivan', dupli: 'Dupli bodovi aktivni', pola: 'Pola-pola aktivan', utjeha: 'Novčić utjehe aktivan' };
  function powerPhone(d, me) {
    const offers = (PV && PV.of) || me.of || [];
    const card = (k, cls, tag) => '<' + tag + ' class="pw-card ' + (POWERS[k].atk ? 'atk' : 'buff') + (cls || '') + '" data-bk="pw' + k + '" data-bv="' + (cls || '') + '"' + (/sel/.test(cls || '') ? ' data-ba="pickIn"' : /dim/.test(cls || '') ? ' data-ba="dimIn"' : '') + (tag === 'button' ? ' data-p="' + k + '"' : '') + '><span class="pw-ico">' + ICON[k] + '</span><span><b>' + POWERS[k].n + '</b><span>' + pwDesc(k, d) + '<small class="pw-action"' + (tag === 'button' ? '' : ' aria-hidden="true" style="visibility:hidden"') + '>' + (POWERS[k].atk || POWERS[k].tg ? 'Zatim odaberi igrača' : 'Aktiviraj za sebe') + '</small>' + '</span></span></' + tag + '>';
    // bez izblijeđivanja cijelog ekrana pri promjeni naslova (odabir moći, mete, natrag): to je izgledalo kao osvježavanje stranice
    const headH = (t, sub) => '<div class="pw-head"><div class="p-title">' + t + '</div>' + (sub ? '<div class="p-sub">' + sub + '</div>' : '') + '</div>';
    if (L.sent || me.ok) {
      const k = L.sent && L.sent.p;
      const note = !L.sent ? 'Odabir zaprimljen · čekamo ostale…' : !k ? 'Bez moći u ovom pitanju · čekamo ostale…'
        : L.sent.t ? '<b>' + POWERS[k].n + '</b> → ' + esc(nameOf(d, L.sent.t)) + ' · čekamo ostale…'
        : '<b>' + (PW_ON[k] || (POWERS[k].n + ' aktivan')) + '</b> · čekamo ostale…';
      return headH('Moć odabrana', '') + '<div class="pw-cards">' + offers.map((o) => card(o, !L.sent ? '' : o === k ? ' sel' : ' dim', 'div')).join('') + '</div><div class="pw-note">' + note + '</div>';
    }
    if (L.pw) {
      const others = d.P.filter((p) => p.id !== PID && p.c);
      const tTitle = L.pw === 'oklada' ? 'Na koga se kladiš?' : L.pw === 'copy' ? 'Koga kopiraš?' : L.pw === 'sapat' ? 'Koga osluškuješ?' : 'Odaberi metu';
      const tSub = L.pw === 'oklada' ? 'On ništa ne gubi.' : L.pw === 'copy' ? 'Preuzimaš njegov odgovor. Ako ne odgovori, +0.' : L.pw === 'sapat' ? 'Tajno vidiš njegov zaključani odgovor.' : '';
      return headH(tTitle, tSub) + '<div class="pw-step pw-picked"><span class="pw-ico">' + ICON[L.pw] + '</span><b>' + POWERS[L.pw].n + '</b></div>' +
        '<div class="targets pw-step" style="--n:' + Math.min(3, others.length) + '">' + others.map((p) => '<button class="target" data-t="' + esc(p.id) + '"><span class="mini">' + avSvg(p.a, 'idle') + '</span><span class="nm">' + esc(p.n) + '</span><span class="sc">' + p.sc + ' b</span></button>').join('') + '</div>' +
        '<button class="home-link" id="pwback">Natrag</button>';
    }
    return headH('Odaberi jednu moć', '') + '<div class="pw-cards">' + offers.map((k) => card(k, '', 'button')).join('') + '</div><button class="btn ghost" id="nopw">Preskoči</button>';
  }

  // Položeni tablet ili računalo dovoljno velik za dva stupca na ekranu pitanja (fitScreen to provjerava i dodaje .two-col)
  function wideQ() { return innerWidth >= 1000 && innerHeight >= 600 && innerWidth > innerHeight * 1.2; }
  function questionPhone(d, me) {
    if (d.th && d.th.tie && !d.th.tie.includes(me.id)) {
      const who = d.th.tie.map((id) => nameOf(d, id)).join(' i ');
      return timerHtml() + '<div class="p-top"><span class="pill">' + esc(d.q.c) + '</span><span id="tnum">' + (clockDur ? Math.ceil(timerNow().ms / 1000) : '') + '</span></div>' + qTextHtml(d, false) +
        '<div class="copy-box"><b>Izjednačenje za prijestolje</b><span>Za pobjedu se bore: <b>' + esc(who) + '</b></span></div><div class="waiting" data-bk="qwait" data-ba="subIn">Čekamo ishod…</div>';
    }
    if (me.cp) {
      // Copy: igrač ne odgovara, odgovor se tajno preuzima na kraju pitanja
      L.expiredPresentation = d.ms <= 0;
      return timerHtml() + '<div class="p-top"><span class="pill">' + esc(d.q.c) + '</span><span id="tnum">' + (clockDur ? Math.ceil(timerNow().ms / 1000) : '') + '</span></div>' + qTextHtml(d, false) +
        '<div class="copy-box"><span class="pw-ico">' + ICON.copy + '</span><b>Copy je aktivan</b><span>Ne odgovaraš sam. Na kraju pitanja preuzimaš odgovor igrača: <b>' + esc(PV && PV.cps ? nameOf(d, PV.cps) : '?') + '</b></span></div><div class="waiting" data-bk="qwait" data-ba="subIn">Čekamo ostale…</div>';
    }
    const answered = L.sent || me.ok;
    const fxArr = me.fx || [];
    const hasZrcalo = fxArr.includes('zrcalo');
    const hasPles = fxArr.includes('ples');
    const expired = d.ms <= 0;
    L.expiredPresentation = expired;
    const mine = L.sent ? L.sent.c : -1;
    const hide = (PV && PV.hide) || me.h || [];
    const locked = !answered && !L.fx && Date.now() < (L.lockUntil || 0);
    const sapCh = PV && PV.sap && PV.sap.ch >= 0 ? PV.sap.ch : -1;
    const buffs = (d.th && PV && PV.tst > 0 && !d.th.tie ? '<span class="tag"><img class="ic" src="ui/ic-crowd.webp" alt="" draggable="false"> Ulog ' + fmtN(PV.tst) + '</span>' : '') + (me.uc ? '<span class="tag">' + ICON.utjeha + ' Novčić utjehe</span>' : '') + (me.d ? '<span class="tag">' + ICON.dupli + ' Dupli bodovi</span>' : '') + (me.sh ? '<span class="tag"><img class="ic" src="ui/ic-shield.webp" alt="" draggable="false"> Štit</span>' : '') + (hide.length ? '<span class="tag">' + ICON.pola + ' Pola-pola</span>' : '') + (me.bt ? '<span class="tag betag">Ulog ' + me.bt + '</span>' : '') + (PV && PV.okl ? '<span class="tag">' + ICON.oklada + ' Oklada: ' + esc(nameOf(d, PV.okl)) + '</span>' : '') + (PV && PV.sap ? '<span class="tag">' + ICON.sapat + ' Šapat: ' + esc(nameOf(d, PV.sap.t)) + (sapCh >= 0 ? ' ✓' : '…') + '</span>' : '');
    const plesShift = hasPles && !answered && !expired ? Math.floor(Date.now() / PLES_MS) % d.q.o.length : 0;
    const opts = d.q.o.map((o, i) => {
      const gone = hide.includes(i);
      let cls = 'p-opt o' + i + (gone ? ' gone' : '') + (locked ? ' locked' : '') + (sapCh === i ? ' sap-hit' : '');
      if (answered && !gone) cls += mine === i ? ' picked' : ' dim';
      const st = answered && !gone ? (mine === i ? 'picked' : 'dim') : '';
      const ordStyle = plesShift ? ' style="order:' + ((i + plesShift) % d.q.o.length) + '"' : '';
      return '<button class="' + cls + '"' + ordStyle + ' data-c="' + i + '" data-bk="op' + i + '" data-bv="' + st + '"' + (st ? ' data-ba="' + (st === 'picked' ? 'pickIn' : 'dimIn') + '"' : '') + (answered || expired || gone ? ' disabled' : '') + '><span class="shape">' + SHAPES[i] + '</span><span class="otxt">' + optText(o, i) + '</span>' + (sapCh === i ? '<span class="sap-peek">' + ICON.sapat + '</span>' : '') + '</button>';
    }).join('');
    const attackers = (d.ev || []).filter((e) => e.t === PID || (e.f === PID && e.rb && !e.fz));
    const hit = d.ntv && attackers.length ? '<div class="p-sub">' + attackers.map((e) => e.f === PID ? esc(nameOf(d, e.t)) + ' ' + ICON[e.p] + ' (odbijanac štitom!)' : esc(nameOf(d, e.f)) + ' ' + ICON[e.p] + (e.cap ? ' (limit napada)' : e.b ? ' (odbijeno štitom)' : '')).join(' · ') + '</div>' : '';
    // v212: isti redak pojačanja i napada ostaje i na otkrivanju, pa pitanje i odgovori ne skaču
    qExtra = { k: d.q.t, h: (buffs ? '<div class="buffs">' + buffs + '</div>' : '') + hit };
    return timerHtml() + '<div class="p-top"><span class="pill">' + esc(d.q.c) + '</span><span id="tnum">' + (clockDur ? Math.ceil(timerNow().ms / 1000) : '') + '</span></div>' +
      (wideQ() ? '<div class="q-main"><div class="q-l">' : '') + qTextHtml(d, false) + (buffs ? '<div class="buffs">' + buffs + '</div>' : '') + hit + (wideQ() ? '</div><div class="q-r">' : '') +
      '<div class="q-area"><div class="p-opts' + (hasZrcalo && !answered && !expired ? ' fx-zrcalo' : '') + '">' + opts + '</div>' + (answered || expired ? '' : fxHtml(L.fx) + bombLayer()) + (wideQ() ? '</div>' + (expired ? '' : boomCover()) : '') +
      '<div class="waiting' + (!answered && !expired && !L.fx && !locked && !(L.bombs && L.bombs.some((b) => b.on)) ? ' q-hint' : '') + '"' + (answered ? ' id="answerReceipt" role="status"' : '') + ' data-bk="qwait" data-ba="subIn">' + (answered ? answerReceipt(me) : expired ? icImg('hourglass') + ' Vrijeme je isteklo. Čekamo rezultat…' : L.fx ? '' : locked ? 'Očišćeno! Odgovori se otključavaju…' : L.bombs && L.bombs.some((b) => b.on) ? ICON.bomba + ' Ne diraj bombe — dodirni odgovor.' : '') + '</div>' + (wideQ() ? '</div></div>' : '</div>' + (expired ? '' : boomCover()));
    // v211: na mobitelu je poruka (.waiting) unutar .q-area, izvan toka (styles.css), pa odgovor ne mijenja visinu ni mjerilo
  }

  function revOpts(d, mine, tv) {
    return '<div class="rv-opts' + (tv ? ' opts' : '') + '">' + d.q.o.map((o, i) => {
      const c = i === d.cor ? ' rv-ok' + (mine === i ? ' mine' : '') : mine === i ? ' rv-bad' : ' rv-dim';
      const wh = d.ph === 'reveal';
      return '<div class="' + (tv ? 'opt' : 'p-opt') + ' o' + i + c + '">' + (wh ? wheel(d).spot(i) : '') + '<span class="shape">' + SHAPES[i] + '</span><span class="' + (tv ? 'txt' : 'otxt') + '">' + esc(o) + '</span>' + (wh ? walkers(d, i, tv) : '') + (tv && d.cnt ? '<span class="cnt">' + d.cnt[i] + '</span>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function revBoard(d, el, off0) {
    const r = d.P.slice().sort((a, b) => b.sc - a.sc), before = d.P.slice().sort((a, b) => prevScore(d, b) - prevScore(d, a));
    const newLead = r.length > 1 && before[0] && r[0].id !== before[0].id && (r[0].g || r[0].ub) > 0 ? r[0] : null;
    const off = off0 != null ? off0 : d.ph === 'reveal' ? whT(d).end : 0, done = el > 2550 + off, delay = done ? 'x' : 1950 + off - el;
    return { html: miniBoard(d, done ? true : Math.max(0, Math.round(2000 + off - el))).replace('<div class="mboard', '<div data-delay="' + delay + '" class="mboard'), lead: newLead };
  }
  // nakon otkrivanja: "+N" se odvoji od broja bodova i odleti u HUD, HUD se kratko "primi"
  // za automatske testove (ne utječe na igru)
  window.__dbg = { get L() { return L; }, get S() { return S; }, makeFx: (k) => makeFx(k), phoneRender: (f) => phoneRender(f) };
  // Dnevna tura (daily.js) crta se istim dijelovima kao glavna igra: prijelazi scena, poskoci, ploča s konopima, prilagodba veličine, vibracija.
  window.MZ_UI = {
    swap(html, fresh, key) { $app.dataset.fk = key || ''; SCENE.swap(html, fresh, key); $app.classList.toggle('fresh', !!fresh); fitScreen(); MOTION.after(key); drawLinks(); },
    lnk(Lt, Rt, pairs, key, sel) { return lnkBoard({ li: { L: Lt, R: Rt } }, pairs, key, sel).replace('<div class="lnk-board">', '<div class="lnk-board" data-pairs="' + pairs.join(',') + '">'); },
    haptic(k) { try { if (HAPTIC[k]) HAPTIC[k](); } catch (e) {} },
    fit() { fitScreen(); },
  };
  function flyPoints(s0, g, d) {
    const el0 = Math.max(0, d.dur - d.ms), endT = whT(d).end;
    if (el0 > 1650 + endT) return;
    setTimeout(() => {
      if (L.s !== s0) return;
      const from = document.querySelector('.rv .rv-pts'), to = document.querySelector('.p-top > span:last-child');
      if (!from || !to) return;
      const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
      if (!a.width || !b.width) return;
      const f = document.createElement('div');
      f.className = 'pts-fly'; f.textContent = '+' + g;
      f.style.left = a.left + a.width / 2 + 'px'; f.style.top = a.top + a.height / 2 + 'px'; f.style.fontSize = getComputedStyle(from).fontSize;
      document.body.appendChild(f);
      const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
      const done = () => { f.remove(); if (L.s !== s0) return; const h = document.querySelector('.p-top > span:last-child'); if (h && !h.hasAttribute('data-cu')) { h.classList.remove('hud-bump'); void h.offsetWidth; h.classList.add('hud-bump'); } AUDIO.play('score'); };
      if (!f.animate || isReducedMotion()) { done(); return; }
      f.animate([
        { transform: 'translate(-50%, -50%)', opacity: 0 },
        { transform: 'translate(-50%, calc(-50% - 10px))', opacity: 1, offset: 0.25 },
        { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(0.45)', opacity: 0.2 },
      ], { duration: 700, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' }).onfinish = done;
    }, Math.max(0, 1500 + endT - el0));
  }
  let qExtra = null, undimRv = null, finExtra = null;
  // smanji slova elementa dok tekst ne stane u njegovu širinu (najviše na 55 %), a tek onda ostavi trotočje
  function shrinkFit(e) {
    e.style.fontSize = ''; if (e.scrollWidth <= e.clientWidth + 1) return;
    const f0 = parseFloat(getComputedStyle(e).fontSize);
    for (let f = f0 * 0.92; f >= f0 * 0.55; f *= 0.92) { e.style.fontSize = f.toFixed(1) + 'px'; if (e.scrollWidth <= e.clientWidth + 1) return; }
  }   // redak pojačanja zadnjeg pitanja (L se briše na svakom koraku partije)
  function revealPhone(d, me) {
    const el = Math.max(0, d.dur - d.ms), ok = me.ch === d.cor, none = me.ch < 0;
    const tie = !!(d.th && d.th.tie), tieSpec = tie && !d.th.tie.includes(me.id);
    const total = (me.g || 0) + (me.ub || 0);
    const pts = tie ? '' : '<div class="rv-pts' + (total ? '' : ' zero') + '">+' + total + ' <small>' + bodWord(total) + '</small>' + (me.d && me.g ? '<span class="x2">×2</span>' : '') + (me.ub ? '<span class="x2"> Novčić utjehe</span>' : '') + '</div>';
    const b = revBoard(d, el);
    const sum = tie
      ? (tieSpec ? 'Izjednačenje za prijestolje' : none ? icImg('hourglass') + ' Vrijeme je isteklo' : ok ? 'Točno!' : 'Netočno')
      : (none ? icImg('hourglass') + ' Vrijeme je isteklo · <b>+0</b>' : ok ? 'Točno! <b>+' + me.g + '</b>' + (me.d ? ' (×2)' : '') : me.ub ? 'Netočno · <b>+' + me.ub + '</b> (Novčić utjehe)' : 'Netočno · <b>+0</b>') + (me.br ? ' · ulog <b>' + (me.br > 0 ? '+' : '−') + Math.abs(me.br) + '</b>' : '');
    const wh = wheel(d);
    return '<div class="timer spent" aria-hidden="true"><div style="width:0"></div></div><div class="p-top"><span class="pill pl-sw" style="--el:' + el + 'ms;--rvo:' + whT(d).end + 'ms"><span class="pl-a">' + esc(d.q.c) + '</span></span><span aria-hidden="true"></span></div><style>' + wh.css + '</style><div class="rv wheel" style="--el:' + el + 'ms;--rvo:' + whT(d).end + 'ms;--rvw:' + whT(d).walk + 'ms">' +
      '<div class="rv-a">' + qTextHtml(d, false) + (!wideQ() && qExtra && qExtra.k === d.q.t ? qExtra.h : '') + revOpts(d, me.ch, false) + pts + (me.br ? '<div class="rv-bet' + (me.br < 0 ? ' neg' : '') + '">Ulog: ' + (me.br > 0 ? '+' : '−') + Math.abs(me.br) + '</div>' : '') + (me.cp ? '<div class="rv-bet">' + ICON.copy + ' Kopirao si odgovor: <b>' + (PV && PV.cpt ? esc(nameOf(d, PV.cpt)) : 'meta nije odgovorila, bez bodova') + '</b></div>' : '') + '</div>' +
      '<div class="rv-b">' + (d.th ? throneHtml(d, { mini: 1 }) : '') + '<div class="rv-sum">' + sum + '</div>' + b.html + (d.mo ? tdLine(d) : '') + krBox(d, me) + '</div></div>';
  }

  function progress(n, done) { let s = ''; for (let i = 0; i < n; i++) s += '<i class="' + (i < done ? 'done' : '') + '"></i>'; return '<div class="progress">' + s + '</div>'; }

  let lastSort = null, lastOrder = null;
  function saveSort(d) {
    lastSort = { k: d.so.it.join('|'), p: L.sortP.slice() };
    sendPartial({ r: L.sortP.slice(), p: 1 });
  }
  function srtCard(d, i) {
    return '<div class="srt-card' + (L.srtSel === i ? ' sel' : '') + '" data-si="' + i + '" role="button" tabindex="0">' + esc(d.so.it[i]) + '</div>';
  }
  function sortZonesHtml(d, place) {
    const z = (k) => '<div class="srt-zone" data-z="' + k + '"><h4>' + esc(k ? d.so.b : d.so.a) + '</h4><div class="srt-in">' + d.so.it.map((_, i) => (place[i] === k ? srtCard(d, i) : '')).join('') + '</div></div>';
    return '<div class="srt-zones">' + z(0) + z(1) + '</div>';
  }
  // Rezultat razvrstavanja na mobitelu: samo promašaji i njihova točna košara (točne već broji ploča iznad).
  const srtBin = (d, i) => esc(d.so.key[i] ? d.so.b : d.so.a);
  function sortMissHtml(d, place) {
    const miss = d.so.it.map((_, i) => i).filter((i) => place[i] !== d.so.key[i]);
    if (!miss.length) return '';
    return '<div class="srt-res"><h4>' + (miss.length === 1 ? 'Promašaj' : 'Promašaji') + '</h4>' + miss.map((i) => '<div class="srt-miss"><b>' + esc(d.so.it[i]) + '</b><span>' + srtBin(d, i) + '</span></div>').join('') + '</div>';
  }
  function sortKeyHtml(d) {
    return '<div class="srt-res"><h4>Točno rješenje</h4>' + [0, 1].map((k) => '<div class="srt-grp"><span>' + esc(k ? d.so.b : d.so.a) + '</span><div>' + d.so.it.map((x, i) => (d.so.key[i] === k ? '<b>' + esc(x) + '</b>' : '')).join('') + '</div></div>').join('') + '</div>';
  }
  // ---- Razvrstavanje: jedna velika kartica, swipe ulijevo/udesno (ista logika slanja: niz 0/1) ----
  const SRT_FLY = 260, SRT_COOL = 380;
  const srtCur = () => L.sortP.findIndex((x) => x < 0);
  function sortPhone(d, me) {
    const n = d.so.it.length;
    if (!L.sortP || L.sortP.length !== n) { L.sortP = new Array(n).fill(-1); L.srtH = []; L.srtLock = false; L.srtCool = 0; }
    const sent = !!(L.sent || me.ok), cur = srtCur(), got = n - L.sortP.filter((x) => x < 0).length;
    const head = '<div class="srt-head"><div class="p-title">Razvrstaj pojmove</div><div class="p-sub">' + (sent ? 'Poslano <img class="ic" src="ui/ic-check.webp" alt="" draggable="false"> Čekamo ostale…' : '') + '</div></div>';
    if (sent) return '<div class="srt sent">' + head + sortZonesHtml(d, L.sortP) + '</div>';
    const cnt = (k) => L.sortP.filter((x) => x === k).length;
    const anim = L.srtBack != null ? ' back-' + (L.srtBack ? 'b' : 'a') : (L.srtIn ? ' enter' : '');
    L.srtBack = null; L.srtIn = false;
    const card = cur >= 0 ? '<div class="swp-card' + anim + '" data-si="' + cur + '" tabindex="0" role="group" aria-label="Pojam: ' + esc(d.so.it[cur]) + '"><span>' + esc(d.so.it[cur]) + '</span></div>' : '<div class="swp-card swp-end"><span>Sve razvrstano <img class="ic" src="ui/ic-check.webp" alt="" draggable="false"></span></div>';
    const peek = cur >= 0 && cur < n - 1 ? '<div class="swp-card swp-peek" aria-hidden="true"></div>' : '';
    const side = (k) => '<div class="swp-side ' + (k ? 'b' : 'a') + '" data-z="' + k + '" data-go="' + k + '" role="button" tabindex="0" aria-label="' + esc(k ? d.so.b : d.so.a) + '"><span class="swp-arr">' + (k ? 'udesno ▶︎' : '◀︎ ulijevo') + '</span><b>' + esc(k ? d.so.b : d.so.a) + '</b><i>' + cnt(k) + '</i></div>';
    const stage = '<div class="swp-stage"><div class="swp-mid">' + peek + card + '</div><div class="swp-bins">' + side(0) + side(1) + '</div></div>';
    const prog = '<div class="swp-prog"><span class="swp-pt">' + Math.min(n, got + (cur >= 0 ? 1 : 0)) + '/' + n + ' pojmova</span><span class="swp-bar"><span style="width:' + Math.round(got / n * 100) + '%"></span></span></div>';
    const btns = '<div class="swp-btns"><button class="swp-b undo" id="swpUndo"' + (L.srtH.length ? '' : ' disabled') + '>↶ Poništi zadnje</button></div>';
    const left = n - got;
    const done = '<button class="btn' + (left ? ' ghost' : '') + '" id="srtDone"' + (!got ? ' disabled' : '') + '>Pošalji rješenje' + '</button>';
    return '<div class="srt swp">' + head + prog + stage + btns + done + '</div>';
  }
  function bindSort(d, me) {
    const root = $app.querySelector('.srt');
    if (!root || root.classList.contains('sent')) return;
    const LL = L, stage = root.querySelector('.swp-stage'), sides = root.querySelectorAll('.swp-side');
    const card = root.querySelector('.swp-card[data-si]');
    let active = true;
    const valid = () => active && LL === L && L.s === d.s && root.isConnected && !L.sent && !me.ok;
    gestureCleanup = () => { active = false; };
    const width = () => (stage && stage.clientWidth) || 320;
    const pointerScale = () => stage && stage.clientWidth ? stage.getBoundingClientRect().width / stage.clientWidth : 1;
    const thr = () => Math.max(64, width() * 0.2);
    const tilt = (dx) => Math.max(-20, Math.min(20, dx / width() * 40));
    const glow = (dx) => { const k = Math.min(1, Math.abs(dx) / thr()); sides[0].style.setProperty('--k', dx < 0 ? k : 0); sides[1].style.setProperty('--k', dx > 0 ? k : 0); if (card) card.dataset.dir = k > 0.4 ? (dx < 0 ? 'a' : 'b') : ''; };
    // jedini put zapisa odgovora: zaključavanje sprječava preskakanje i dvostruko bilježenje
    const commit = (z, dx, dy, viaBtn) => {
      if (!valid() || L.srtLock || z !== 0 && z !== 1) return;
      if (viaBtn && performance.now() < L.srtCool) return;
      const i = srtCur(); if (i < 0) return;
      L.srtLock = true; L.srtCool = performance.now() + SRT_COOL;
      L.sortP[i] = z; L.srtH.push(i); L.srtIn = true; saveSort(d);
      const dir = z ? 1 : -1, w = width();
      if (card) {
        card.classList.remove('snap'); card.classList.add('fly');
        card.style.transform = 'translate(' + (Math.max(Math.abs(dx || 0), w * 0.55) * dir + dir * w * 0.7) + 'px,' + ((dy || 0) * 0.35 - 20) + 'px) rotate(' + dir * 26 + 'deg)';
        card.style.opacity = '0';
      }
      AUDIO.play('tap');
      setTimeout(() => {
        if (LL !== L) return;
        L.srtLock = false;
        phoneRender(true);
      }, SRT_FLY);
    };
    if (card) {
      let id = null, x0 = 0, y0 = 0, t0 = 0, dx = 0, dy = 0, moved = false;
      const release = () => {
        const previous = id; id = null;
        if (previous !== null) try { card.releasePointerCapture(previous); } catch (er) {}
        card.classList.remove('drag');
      };
      gestureCleanup = () => { active = false; release(); card.style.transform = ''; glow(0); };
      card.onpointerdown = (e) => {
        if (!valid() || L.srtLock || e.button > 0 || id !== null) return;
        id = e.pointerId; x0 = e.clientX; y0 = e.clientY; t0 = performance.now(); dx = dy = 0; moved = false;
        try { card.setPointerCapture(id); } catch (er) {}
        card.classList.remove('snap'); card.classList.add('drag');
      };
      card.onpointermove = (e) => {
        if (!valid() || id === null || e.pointerId !== id) return;
        const scale = pointerScale();
        if (!Number.isFinite(scale) || scale <= 0) return;
        dx = (e.clientX - x0) / scale; dy = (e.clientY - y0) / scale;
        if (!moved && Math.hypot(dx, dy) < 5) return;
        moved = true;
        card.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + tilt(dx) + 'deg)';
        glow(dx);
      };
      const end = (e, cancel) => {
        if (!valid() || id === null || e.pointerId !== id) return;
        release();
        const bin = [...sides].find((side) => { const r = side.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
        if (!cancel && moved && bin) return commit(+bin.dataset.go, dx, dy);
        const v = Math.abs(dx) / Math.max(1, performance.now() - t0);
        if (!cancel && moved && (Math.abs(dx) > thr() || (v > 0.55 && Math.abs(dx) > 28))) return commit(dx > 0 ? 1 : 0, dx, dy);
        card.classList.add('snap'); card.style.transform = ''; glow(0);
      };
      card.onpointerup = (e) => end(e, false);
      card.onpointercancel = (e) => end(e, true);
      card.onlostpointercapture = (e) => end(e, true);
      card.onkeydown = (e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); commit(0, 0, 0, true); } else if (e.key === 'ArrowRight') { e.preventDefault(); commit(1, 0, 0, true); } };
    }
    root.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => commit(+b.dataset.go, 0, 0, true); b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); commit(+b.dataset.go, 0, 0, true); } }; });
    bind('swpUndo', () => {
      if (!valid() || L.srtLock || !L.srtH.length) return;
      const i = L.srtH.pop(); L.srtBack = L.sortP[i]; L.sortP[i] = -1; L.srtCool = performance.now() + 200; saveSort(d);
      phoneRender(true);
    });
    bind('srtDone', () => {
      if (!valid() || L.srtLock || !L.sortP.some((x) => x >= 0)) return;
      lastSort = { k: d.so.it.join('|'), p: L.sortP.slice() };
      sendInput({ r: L.sortP.slice() });
    });
  }
  let lastLink = null;
  function saveLink(d) {
    lastLink = { k: d.li.L.join('|') + '#' + d.li.R.join('|'), p: L.linkP.slice() };
    sendPartial({ r: L.linkP.slice(), p: 1 });
  }
  const LNK_COL = ['#e0563c', '#3f93dc', '#e8b532', '#45b35e', '#a866d8', '#e47ab4', '#3fc4c4', '#e08a3c'];
  function lnkBoard(d, pairs, key, sel) {
    const n = d.li.L.length, rows = Math.max(n, d.li.R.length), ofR = {};
    pairs.forEach((j, i) => { if (j >= 0) ofR[j] = i; });
    let h = '';
    for (let k = 0; k < rows; k++) {
      if (k < n) {
        const j = pairs[k], fb = key ? (j === key[k] ? ' ok' : ' bad') : '';
        h += '<div class="lnk-card lnk-l' + (j >= 0 ? ' paired pc' + (k % LNK_COL.length) : '') + (sel === k ? ' sel' : '') + fb + '" data-ll="' + k + '" style="grid-row:' + (k + 1) + (j >= 0 ? ';--pc:' + LNK_COL[k % LNK_COL.length] : '') + '"' + (key ? '' : ' role="button" tabindex="0"') + '>' + (key ? (fb === ' ok' ? '✓ ' : '✕ ') : '') + esc(d.li.L[k]) + (fb === ' bad' ? '<small> → ' + esc(d.li.R[key[k]]) + '</small>' : '') + '</div>';
      }
      if (k < d.li.R.length) {
        const i = ofR[k], fb = key && i !== undefined ? (k === key[i] ? ' ok' : ' bad') : '';
        h += '<div class="lnk-card lnk-r' + (i !== undefined ? ' paired pc' + (i % LNK_COL.length) : '') + fb + '" data-lr="' + k + '" style="grid-row:' + (k + 1) + (i !== undefined ? ';--pc:' + LNK_COL[i % LNK_COL.length] : '') + '"' + (key ? '' : ' role="button" tabindex="0"') + '>' + esc(d.li.R[k]) + '</div>';
      }
    }
    return '<div class="lnk-board"><svg aria-hidden="true"></svg>' + h + '</div>';
  }
  function lnkHtml(d, pairs, key, sent, extra) {
    return lnkBoard(d, pairs, key, sent || key ? null : L.lnkSel).replace('<div class="lnk-board">', '<div class="lnk-board' + (extra || '') + '" data-pairs="' + pairs.join(',') + '">');
  }
  function linkPhone(d, me) {
    const n = d.li.L.length;
    if (!L.linkP || L.linkP.length !== n) L.linkP = new Array(n).fill(-1);
    const sent = !!(L.sent || me.ok), left = L.linkP.filter((x) => x < 0).length;
    const head = '<div class="srt-head"><div class="p-title">Spoji parove</div><div class="p-sub">' + (sent ? 'Poslano <img class="ic" src="ui/ic-check.webp" alt="" draggable="false"> Čekamo ostale…' : '') + '</div>' + (d.li.t ? '<div class="p-sub">' + esc(d.li.t) + '</div>' : '') + '</div>';
    const done = sent ? '' : '<button class="btn ghost" id="lnkDone"' + (left === n ? ' disabled' : '') + '>Pošalji rješenje' + '</button>';
    return '<div class="lnk' + (sent ? ' sent' : '') + '">' + head + lnkHtml(d, L.linkP, null, sent) + done + '</div>';
  }
  // SPOJI PAROVE 2: konop se povlači prstom od pojma do para (dodir-dodir i dalje radi); svaki par ima svoju boju
  function lnkRope(x1, y1, x2, y2, col, live) {
    const mx = (x1 + x2) / 2, d = 'M' + x1 + ' ' + y1 + ' C' + mx + ' ' + y1 + ' ' + mx + ' ' + y2 + ' ' + x2 + ' ' + y2;
    return '<g class="rope' + (live ? ' live' : '') + '"><path d="' + d + '" fill="none" stroke="rgba(20,10,4,0.85)" stroke-width="8" stroke-linecap="round"/>' +
      '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="' + d + '" fill="none" stroke="rgba(255,240,210,0.55)" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="5 6"/>' +
      '<circle cx="' + x1 + '" cy="' + y1 + '" r="6" fill="' + col + '" stroke="rgba(20,10,4,0.9)" stroke-width="2"/>' +
      (live ? '<circle cx="' + x2 + '" cy="' + y2 + '" r="9" fill="' + col + '" fill-opacity="0.5" stroke="#fff3c2" stroke-width="2"/>' : '<circle cx="' + x2 + '" cy="' + y2 + '" r="6" fill="' + col + '" stroke="rgba(20,10,4,0.9)" stroke-width="2"/>') + '</g>';
  }
  function drawLinks() {
    document.querySelectorAll('.lnk-board').forEach((b) => {
      const svg = b.querySelector('svg'); if (!svg) return;
      const br = b.getBoundingClientRect(); let p = '';
      svg.setAttribute('viewBox', '0 0 ' + Math.max(1, br.width) + ' ' + Math.max(1, br.height));
      svg.setAttribute('preserveAspectRatio', 'none');
      b.querySelectorAll('.lnk-l.paired').forEach((l) => {
        const i = +l.dataset.ll, col = getComputedStyle(l).getPropertyValue('--pc').trim();
        const rIdx = (b.dataset.pairs || '').split(',')[i]; const r = b.querySelector('[data-lr="' + rIdx + '"]'); if (!r) return;
        const a = l.getBoundingClientRect(), c = r.getBoundingClientRect();
        p += lnkRope(a.right - br.left, a.top + a.height / 2 - br.top, c.left - br.left, c.top + c.height / 2 - br.top, col, false);
      });
      const lv = L && L.lnkLive && b.closest('.lnk:not(.sent)') ? L.lnkLive : null;
      if (lv) p += lnkRope(lv.x1, lv.y1, lv.x2, lv.y2, lv.col, true);
      svg.innerHTML = p;
    });
  }
  function bindLink(d, me) {
    const root = $app.querySelector('.lnk');
    if (!root || root.classList.contains('sent')) return;
    const board = root.querySelector('.lnk-board'); if (!board) return;
    const LL = L;
    let active = true;
    const valid = () => active && LL === L && L.s === d.s && root.isConnected && !L.sent && !me.ok;
    const re = () => { L.lnkLive = null; phoneRender(true); };
    const pairWith = (i, j) => { if (!valid()) return; const owner = L.linkP.indexOf(j); if (owner >= 0) L.linkP[owner] = -1; L.linkP[i] = j; L.lnkSel = null; L.lnkSelR = null; saveLink(d); AUDIO.play('pop'); HAPTIC.tap(); re(); };
    const tapL = (i) => {
      if (!valid()) return;
      if (L.lnkSelR != null) return pairWith(i, L.lnkSelR);
      if (L.linkP[i] >= 0) { L.linkP[i] = -1; L.lnkSel = i; saveLink(d); AUDIO.play('tap'); return re(); }
      L.lnkSel = L.lnkSel === i ? null : i; AUDIO.play('tap'); re();
    };
    const tapR = (j) => {
      if (!valid()) return;
      if (L.lnkSel != null) return pairWith(L.lnkSel, j);
      const owner = L.linkP.indexOf(j);
      if (owner >= 0) { L.linkP[owner] = -1; L.lnkSelR = j; saveLink(d); AUDIO.play('tap'); return re(); }
      L.lnkSelR = L.lnkSelR === j ? null : j; AUDIO.play('tap'); re();
    };
    if (L.lnkSelR != null) { const c = board.querySelector('[data-lr="' + L.lnkSelR + '"]'); if (c) c.classList.add('sel'); }
    const cardOf = (el) => el && el.closest && el.closest('.lnk-card');
    let drag = null;
    const release = () => {
      const g = drag; drag = null;
      if (g) {
        try { board.releasePointerCapture(g.id); } catch (er) {}
        g.c.classList.remove('drag'); if (g.hov) g.hov.classList.remove('hov');
      }
      board.classList.remove('dragging'); LL.lnkLive = null;
      return g;
    };
    gestureCleanup = () => { active = false; release(); };
    board.onpointerdown = (e) => {
      if (!valid() || drag) return;
      const c = cardOf(e.target); if (!c || (e.button != null && e.button > 0)) return;
      if (!board.contains(c)) return;
      const left = c.dataset.ll !== undefined, idx = +(left ? c.dataset.ll : c.dataset.lr);
      const br = board.getBoundingClientRect(), r = c.getBoundingClientRect();
      if (!(br.width > 0 && br.height > 0)) return;
      drag = { id: e.pointerId, left, idx, c, x0: e.clientX, y0: e.clientY, on: false, br, ax: (left ? r.right : r.left) - br.left, ay: r.top + r.height / 2 - br.top, hov: null,
        col: LNK_COL[(left ? idx : Math.max(0, L.linkP.indexOf(idx) >= 0 ? L.linkP.indexOf(idx) : L.linkP.filter((x) => x >= 0).length)) % LNK_COL.length] };
      try { board.setPointerCapture(e.pointerId); } catch (er) {}
    };
    board.onpointermove = (e) => {
      if (!valid() || !drag || drag.id !== e.pointerId) return;
      if (!drag.on && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 8) return;
      if (!drag.on) { drag.on = true; drag.c.classList.add('drag'); board.classList.add('dragging'); }
      e.preventDefault();
      const under = cardOf(document.elementFromPoint(e.clientX, e.clientY));
      const ok = under && board.contains(under) && (drag.left ? under.dataset.lr !== undefined : under.dataset.ll !== undefined) ? under : null;
      if (drag.hov !== ok) { if (drag.hov) drag.hov.classList.remove('hov'); if (ok) ok.classList.add('hov'); drag.hov = ok; }
      let x2 = e.clientX - drag.br.left, y2 = e.clientY - drag.br.top;
      if (ok) { const r = ok.getBoundingClientRect(); x2 = (drag.left ? r.left : r.right) - drag.br.left; y2 = r.top + r.height / 2 - drag.br.top; }
      L.lnkLive = drag.left ? { x1: drag.ax, y1: drag.ay, x2, y2, col: drag.col } : { x1: x2, y1: y2, x2: drag.ax, y2: drag.ay, col: drag.col };
      drawLinks();
    };
    const end = (e, cancel) => {
      if (!valid() || !drag || drag.id !== e.pointerId) return;
      const g = release();
      if (!g.on) { if (!cancel) (g.left ? tapL : tapR)(g.idx); return; }
      L.lnkLive = null;
      if (!cancel && g.hov) return g.left ? pairWith(g.idx, +g.hov.dataset.lr) : pairWith(+g.hov.dataset.ll, g.idx);
      drawLinks();
    };
    board.onpointerup = (e) => end(e, false);
    board.onpointercancel = (e) => end(e, true);
    board.onlostpointercapture = (e) => end(e, true);
    root.querySelectorAll('.lnk-card[tabindex]').forEach((c) => { c.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); c.dataset.ll !== undefined ? tapL(+c.dataset.ll) : tapR(+c.dataset.lr); } }; });
    bind('lnkDone', () => {
      if (!valid() || !L.linkP.some((x) => x >= 0)) return;
      lastLink = { k: d.li.L.join('|') + '#' + d.li.R.join('|'), p: L.linkP.slice() };
      sendInput({ r: L.linkP.slice() });
    });
  }
  function finalePhone(d, me) {
    const answered = L.sent || me.ok;
    const expired = d.ms <= 0;
    L.expiredPresentation = expired;
    const mine = L.sent ? L.sent.c : -1;
    const locked = !answered && !L.fx && Date.now() < (L.lockUntil || 0);
    const hasZrcalo = !!(me.fx && me.fx.includes('zrcalo'));
    const cr = !!d.crown;
    const opts = d.q.o.map((o, i) => '<button class="p-opt o' + (cr ? i : i === 0 ? 3 : 0) + (locked ? ' locked' : '') + (answered ? (mine === i ? ' picked' : ' dim') : '') + '" data-c="' + i + '"' + (answered || expired ? ' disabled' : '') + '>' + (cr ? '<span class="shape">' + SHAPES[i] + '</span>' : '') + '<span class="otxt">' + optText(o, i) + '</span></button>').join('');
    const buffs = (me.uc ? '<span class="tag">Novčić utjehe</span>' : '') + (me.d ? '<span class="tag">' + ('Dupli: točan odgovor +2 stepenice') + '</span>' : '') + (me.sh ? '<span class="tag"><img class="ic" src="ui/ic-shield.webp" alt="" draggable="false"> Štit</span>' : '');
    const attackers = (d.ev || []).filter((e) => e.t === PID || (e.f === PID && e.rb && !e.fz));
    const hit = d.ntv && attackers.length ? '<div class="p-sub">' + attackers.map((e) => e.f === PID ? esc(nameOf(d, e.t)) + ' ' + ICON[e.p] + ' (odbijanac štitom!)' : esc(nameOf(d, e.f)) + ' ' + ICON[e.p] + (e.cap ? ' (limit napada)' : e.b ? ' (odbijeno štitom)' : '')).join(' · ') + '</div>' : '';
    const tops = d.P.filter((p) => p.top);
    const top = (cr ? '<div class="crown-k">' + (me.top ? '<img class="ic" src="ui/ic-crown.webp" alt="" draggable="false"> Tvoje pitanje za krunu!<small>' + (tops.length > 1 ? 'Točan i najbrži odgovor osvaja krunu' : 'Točan odgovor osvaja krunu') + '</small>' : '<img class="ic" src="ui/ic-crown.webp" alt="" draggable="false"> Pitanje za krunu: ' + esc(tops.map((p) => p.n).join(' i ')) + '<small>' + (tops.length > 1 ? 'Ako pogriješe, utrka se nastavlja' : 'Ako pogriješi, utrka se nastavlja') + ' · ' + icx(esc(progTxt(d, me))) + '</small>') + '</div>' : (me.d ? '<div class="fin-prog">Dupli bodovi · točno +2</div>' : '')) +
      phoneQ(d, '<div class="p-q" style="' + (cr ? '' : 'font-size:1.6rem;') + 'text-align:center">' + esc(d.q.t) + '</div>') + (buffs ? '<div class="buffs">' + buffs + '</div>' : '') + hit;
    // otkrivanje (fr) ponavlja isti vrh (stepenica, pitanje, pojačanja) da ekran ostane na mjestu (v213)
    finExtra = { k: d.q.t, top };
    return timerHtml(3000) + top +
      '<div class="q-area"><div class="p-opts' + (cr ? '' : ' two fin2') + (hasZrcalo && !answered && !expired ? ' fx-zrcalo' : '') + '">' + opts + '</div>' + (answered || expired ? '' : fxHtml(L.fx) + bombLayer()) + '</div>' + (expired ? '' : boomCover()) +
      (!answered && expired ? '<div class="waiting">' + icImg('hourglass') + ' Vrijeme je isteklo. Čekamo rezultat…</div>' : !answered && locked ? '<div class="waiting">Očišćeno! Odgovori se otključavaju…</div>' : !answered && !L.fx && L.bombs && L.bombs.some((b) => b.on) ? '<div class="waiting">' + ICON.bomba + ' Ne diraj bombe — dodirni odgovor.</div>' : '') +
      (answered ? '<div class="waiting" id="answerReceipt" role="status">' + answerReceipt(me) + '</div>' : '');
  }

  function bindPhone(d, me) {
    if (d) { bindSocial(d); showToasts(d); }
    bind('toTv', () => { demoView = 'tv'; render(); });
    bind('leave', leaveLobby);
    bind('leave2', reset);
    bind('meMenu', openGameMenu);
    { const m = document.getElementById('meMenu'); if (m) m.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openGameMenu(); } }; }
    bind('lobAvatar', () => lobbyChange('lobAvatar', () => { L.lobPanel = L.lobPanel === 'avatar' ? null : 'avatar'; phoneRender(true); }, '.av-grid'));
    bind('lobSetDone', () => { AUDIO.play('tap'); L.lobPanel = null; phoneRender(true); const b = document.getElementById('lobSettings'); if (b && keyNav) b.focus({ preventScroll: true }); });
    { const ov = document.getElementById('lobSetOv'); if (ov) ov.addEventListener('click', (e) => { if (e.target === ov) { L.lobPanel = null; phoneRender(true); } }); }
    bind('lobSettings', () => lobbyChange('lobSettings', () => { L.lobPanel = L.lobPanel === 'settings' ? null : 'settings'; phoneRender(true); }, '.lob-settings'));
    bind('dstart', () => game.start());
    if (d && d.ph === 'lobby' && game) { bindBots(d); bindOpt(); }
    bind('dagain', () => { game.restart(); });
    bind('htfull', () => { L.htFull = 1; phoneRender(true); });
    bind('htok', () => { if (L.sent) return; L.sent = { ok: 1 }; sendInput({ ok: 1 }); phoneRender(false); });
    bindLeg(d);
    $app.querySelectorAll('[data-av]').forEach((b) => { b.onclick = () => { L.popAv = +b.dataset.av; chooseAvatar(+b.dataset.av); }; });
    bind('lobInv', () => lobbyChange('lobInv', () => { L.inv = true; phoneRender(true); }, '.inv-card'));
    bind('shareInvite', shareInvitation);
    bind('connectionDiagnostics', openDiagnostics);
    bind('lobbyDiagnostics', openDiagnostics);
    bind('lobDev', () => lobbyChange('lobDev', () => { L.lobDev = !L.lobDev; phoneRender(true); }, '.lob-settings'));
    bind('invClose', () => { L.inv = false; phoneRender(true); });
    { const m = document.getElementById('invModal'); if (m) m.onclick = (e) => { if (e.target === m) { L.inv = false; phoneRender(true); } }; }
    // postavke sobe: nakon promjene (npr. prekidača) panel ostaje na istom mjestu umjesto da skoči na vrh
    { const ls = $app.querySelector('.lob-settings');
      if (ls) { const y = lobSetSc; const put = () => { if (ls.isConnected) ls.scrollTop = y; }; put(); requestAnimationFrame(put); setTimeout(put, 80); ls.onscroll = () => { lobSetSc = ls.scrollTop; }; } else lobSetSc = 0; }
    // predvorje: popis igrača se pomiče sam za sebe; pamti položaj i pokaži da ima još redova
    { const lp = $app.querySelector('.lob-players');
      if (lp) { const upd = () => { lp.classList.toggle('more', lp.scrollTop + lp.clientHeight < lp.scrollHeight - 4); const vb = lp.getBoundingClientRect().top + lp.clientTop + lp.clientHeight; for (const r of lp.children) r.classList.toggle('hid', r.getBoundingClientRect().top > vb - 8); }; lp.scrollTop = L.lobSc || 0; lp.onscroll = () => { L.lobSc = lp.scrollTop; upd(); }; upd(); } }
    $app.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { if (!L.sent) { const o = { v: +b.dataset.v }; if (L.ppOn) o.pp = 1; sendInput(o); } }; });
    { const pb = document.getElementById('ppBtn'); if (pb) pb.onclick = () => { L.ppOn = !L.ppOn; AUDIO.play('tap'); phoneRender(true); }; }
    $app.querySelectorAll('[data-p]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.p;
        if (POWERS[k].atk || POWERS[k].tg) { L.pw = k; phoneRender(true); } else sendInput({ p: k });
      };
    });
    $app.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => sendInput({ p: L.pw, t: b.dataset.t }); });
    $app.querySelectorAll('[data-or]').forEach((b) => { b.onclick = () => {
      if (L.sent) return; const i = +b.dataset.or; L.ord = (L.ord || []).filter((x) => x !== i).concat(i);
      const r = [0, 1, 2, 3].map((k) => L.ord.indexOf(k));
      lastOrder = { k: d.or.it.join('|'), r: r.slice() };
      if (L.ord.length === 4) sendInput({ r }); else { sendPartial({ r, p: 1 }); phoneRender(true); }
    }; });
    bind('ordUndo', () => { if (L.ord && L.ord.length) { L.ord.pop(); const r = [0, 1, 2, 3].map((k) => L.ord.indexOf(k)); lastOrder = { k: d.or.it.join('|'), r: r.slice() }; sendPartial({ r, p: 1 }); phoneRender(true); } });
    $app.querySelectorAll('[data-hl]').forEach((b) => { b.onclick = () => {
      const st = L.hl, list = d.hl && d.hl.list; if (!st || !list || L.sent || st.i >= list.length || hiloCount(st.r, list).miss >= HILO_LIVES) return;
      const k = +b.dataset.hl, x = list[st.i], ok = k === x.w;
      st.r.push(k); st.ok = ok ? 1 : 0; st.i++;
      st.fb = (ok ? '✓ ' : '✗ ') + x.a[x.w] + (x.v ? ' (' + x.v[x.w] + ' : ' + x.v[1 - x.w] + ')' : '');
      AUDIO.play(ok ? 'score' : 'wrong'); if (!ok) HAPTIC.error();
      if (hiloCount(st.r, list).miss >= HILO_LIVES || st.i >= list.length) sendInput({ r: st.r.slice() }); else { sendPartial({ r: st.r.slice(), p: 1 }); phoneRender(true); }
    }; });
    $app.querySelectorAll('[data-nk]').forEach((b) => { b.onclick = () => {
      const st = L.nm, nm = d.nm, list = nm && nm.list; if (!st || !list) return;
      const F = (PV && Array.isArray(PV.nmF) && PV.nmF.length === list.length) ? PV.nmF : list.map(() => []);
      const cur = F.findIndex((r) => !numRowDone(r)); if (cur < 0) return;
      const k = b.dataset.nk, max = nm.k === 'god' ? 4 : 10;
      if (k === 'ok') {
        if (!st.buf || st.wait) return;
        const g = +st.buf;
        if (nm.k === 'god' && g > 2100) { st.fl = { t: Date.now(), txt: 'Upiši godinu do 2100.' }; st.buf = ''; phoneRender(true); return; }
        if (F[cur].some((y) => y[0] === g)) { st.fl = { t: Date.now(), txt: 'Taj je broj već isproban.' }; st.buf = ''; phoneRender(true); return; }
        st.wait = { i: cur, n: F[cur].length, t: Date.now() }; st.buf = ''; AUDIO.play('tap');
        sendPartial({ i: cur, g });
        setTimeout(() => { if (L.nm === st && st.wait && Date.now() - st.wait.t >= 4000 && S && S.ph === 'num') phoneRender(true); }, 4100);
        phoneRender(true);
        return;
      }
      if (k === 'b') st.buf = st.buf.slice(0, -1);
      else if (st.buf !== '' || (k !== '0' && k !== '000')) { if (st.buf.length + k.length > max) return; st.buf += k; }
      else return;
      AUDIO.play('tick');
      const disp = $app.querySelector('.nm-disp'), ok = $app.querySelector('.nm-ok');
      if (disp) disp.innerHTML = numDisp(st.buf, list[cur], nm.k);
      if (ok) ok.disabled = !st.buf || !!st.wait;
    }; });
    $app.querySelectorAll('[data-svc]').forEach((b) => { b.onclick = () => {
      const f = PV && PV.svF, st = L.sv || (L.sv = { wait: null, fl: null });
      if (!f || !f.o || st.wait || !S || S.ph !== 'svitak') return;
      st.wait = { i: f.i, t: Date.now() }; AUDIO.play('tap');
      sendPartial({ i: f.i, c: +b.dataset.svc });
      setTimeout(() => { if (L.sv === st && st.wait && Date.now() - st.wait.t >= 4000 && S && S.ph === 'svitak') phoneRender(true); }, 4100);
      phoneRender(true);
    }; });
    $app.querySelectorAll('[data-bz]').forEach((b) => { b.onclick = () => {
      const st = L.bz, list = d.bz && d.bz.list; if (!st || !list || L.sent || st.i >= list.length) return;
      const v = +b.dataset.bz, ok = v === list[st.i][1];
      st.r.push(v); st.i++; if (ok) st.ok++; else st.bad++; st.last = ok ? 1 : 0; st.fb = ok ? '✓ Točno!' : '✗ Netočno';
      AUDIO.play(ok ? 'tap' : 'wrong');
      if (st.i >= list.length) sendInput({ r: st.r.slice(), f: 1 }); else { sendPartial({ r: st.r.slice() }); phoneRender(true); }
    }; });
    $app.querySelectorAll('[data-ul]').forEach((b) => { b.onclick = () => {
      if (L.sent) return; const i = +b.dataset.ul, a = (L.ulSel || []).slice(), k = a.indexOf(i);
      if (k >= 0) a.splice(k, 1); else { a.push(i); if (a.length > 2) a.shift(); }
      L.ulSel = a; phoneRender(true);
    }; });
    bind('ulOk', () => { if (!L.sent && (L.ulSel || []).length === 2) sendInput({ v: L.ulSel.slice() }); });
    $app.querySelectorAll('[data-ulv]').forEach((b) => { b.onclick = () => { if (!L.sent) sendInput({ v: b.dataset.ulv }); }; });
    $app.querySelectorAll('[data-mj]').forEach((b) => { b.onclick = () => { if (!L.sent) sendInput({ v: +b.dataset.mj }); }; });
    bind('pwback', () => { L.pw = null; phoneRender(true); });
    bind('nopw', () => sendInput({ p: '' }));
    $app.querySelectorAll('[data-c]').forEach((b) => {
      // odgovor vrijedi samo ako je dodir i počeo na tom gumbu, nakon što je efekt uklonjen
      b.onpointerdown = () => { b.dataset.ok = (!L.fx && !questionExpired() && Date.now() >= (L.lockUntil || 0)) ? '1' : ''; };
      b.onclick = (e) => {
        if (L.sent || L.fx || questionExpired()) return;
        if (Date.now() < (L.lockUntil || 0) || Date.now() < (L.boomUntil || 0)) return;
        if (e && e.detail !== 0 && b.dataset.ok !== '1') return;
        HAPTIC.confirm();
        const w = {};
        sendInput(Object.assign({ c: +b.dataset.c, t: Math.max(0, Math.round(Date.now() - L.start)) }, w));
      };
    });
    if (d.ph === 'sort') bindSort(d, me);
    if (d.ph === 'link') bindLink(d, me);
    if (d.ph === 'tbet') bindStake();
    if ((d.ph === 'question' || d.ph === 'fq') && !questionExpired() && L.fx && !(L.sent || (me && me.ok))) bindFx();
    if ((d.ph === 'question' || d.ph === 'fq') && !questionExpired() && !(L.sent || (me && me.ok))) bindBombs();
    guardPhoneActions();
  }

  function guardPhoneActions() {
    const local = L, step = L.s, epoch = phoneInputEpoch;
    // Outgoing animation ghosts remain connected outside #app. Their queued
    // callbacks must not write to a later render, subquestion or round.
    $app.querySelectorAll('button, [role="button"]').forEach(el => {
      for (const property of ['onclick', 'onkeydown', 'onpointerdown', 'onpointercancel']) {
        const handler = el[property]; if (typeof handler !== 'function') continue;
        el[property] = function (event) {
          if (epoch !== phoneInputEpoch || local !== L || step !== L.s || !el.isConnected || !$app.contains(el)) return;
          return handler.call(this, event);
        };
      }
    });
  }

  // ---------- odbrojavanje ----------
  function tick() {
    receiptTick();
    const ms = Math.max(0, clockEnds - Date.now());
    // Expiry only changes presentation; only the server advances the phase.
    if (phoneShown() && questionExpired() && !L.expiredPresentation) {
      L.expiredPresentation = true;
      clearInputBindings(); stopFxTimer();
      if (L.bombRaf) cancelAnimationFrame(L.bombRaf);
      L.bombRaf = 0;
      phoneRender(true);
    }
    const qMe = phoneShown() && S && (S.ph === 'question' || S.ph === 'fq') ? meOf(S) : null;
    if (qMe && qMe.fx && qMe.fx.includes('ples') && !L.sent && !qMe.ok && ms > 0 && S.q && S.q.o) {
      const n = S.q.o.length, sh = Math.floor(Date.now() / PLES_MS) % n;
      if (L.plesSh !== sh) {
        L.plesSh = sh;
        document.querySelectorAll('.p-opts .p-opt').forEach((el, idx) => { el.style.order = String(((+(el.dataset.c ?? idx)) + sh) % n); });
      }
    }
    const bar = document.getElementById('tbar'), num = document.getElementById('tnum'), wrap = document.getElementById('timer');
    if (bar && clockDur) { const fr = ms / clockDur; bar.style.width = (fr * 100) + '%'; bar.dataset.lv = fr > 0.5 ? 'g' : fr > 0.2 ? 'a' : 'r'; }
    const ring = document.getElementById('tring'), arc = document.getElementById('tarc');
    if (num) num.textContent = (wrap || ring) && clockDur ? Math.ceil(ms / 1000) : '';
    if (wrap) wrap.classList.toggle('urgent', ms <= +(wrap.dataset.u || 3000));
    if (arc && clockDur) arc.style.strokeDashoffset = (263.9 * (1 - ms / clockDur)).toFixed(1);
    if (ring) ring.classList.toggle('urgent', ms <= 3000);
    const tvShown = mode === 'host' || (mode === 'demo' && demoView === 'tv');
    const ph = tvShown ? (game && game.view().ph) : (S && S.ph);
    const me = !tvShown && S ? meOf(S) : null;
    const waiting = INPUT_PHASES[ph] && (tvShown ? !!ring : !!(wrap && me && !me.ok && !(L && L.sent)));
    const key = (tvShown ? 't' : 'p') + (tvShown ? tvStep : (L && L.s));
    if (waiting && clockDur) {
      const sec = Math.ceil(ms / 1000);
      if (ms > 0 && sec <= 5 && key + ':' + sec !== lastTickSec) { lastTickSec = key + ':' + sec; SFX.play(sec <= 3 ? 'beep' : 'tick', sec); }
      if (ms <= 0 && lastTickSec !== key + ':end') { lastTickSec = key + ':end'; SFX.play('timeup'); }
    }
    const wantMusic = !!(MUSIC.on && !SFX.muted && (mode === 'host' || mode === 'hostp' || mode === 'demo'));
    // dok glazba treba svirati, provjerava se stalno: zvuk se smije pokrenuti tek nakon dodira, a prije toga poziv ne učini ništa
    if (wantMusic || lastWantMusic) { lastWantMusic = wantMusic; MUSIC.want(wantMusic); }
  }
  let lastWantMusic = false;
  setInterval(tick, 100);

  // Pozivnica u „Moju krčmu” dnevne ture (#krcma-KOD): otvara dnevnu turu, prihvaća se tek na potvrdu
  function krcmaInvite() {
    const m = (location.hash || '').match(/^#krcma-([A-Za-z0-9]{8})$/i);
    if (!m || !window.MZ_DAILY) return false;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (S || cloudSession || game) return true;   // usred igre se pozivnica ne otvara
    MZ_DAILY.invite(m[1]);
    if (mode === 'daily') MZ_DAILY.leave(), MZ_DAILY.invite(m[1]);
    mode = 'daily';
    return true;
  }
  function followInvitationNavigation(event) {
    if (BACK.recent()) return;
    if (krcmaInvite()) { render(); return; }
    const parse = hash => {
      const m = (hash || '').match(/^#([A-Za-z]{4})(?:-([A-Za-z0-9_-]{22}))?$/);
      return m ? { code: m[1].toUpperCase(), secret: m[2] || null, hash: '#' + m[1].toUpperCase() + (m[2] ? '-' + m[2] : '') } : null;
    };
    const next = parse(location.hash);
    if (!next) return;
    // Fragment navigation retains the document in Safari. Room-code case alone
    // must not replace an established identity or interrupt its current round.
    try {
      const previous = event && event.oldURL && parse(new URL(event.oldURL).hash);
      if (previous && previous.hash === next.hash) return;
    } catch (e) {}
    const currentCode = cloudCredentials ? cloudCredentials.code : S ? S.code : game ? game.view().code : null;
    const currentSecret = cloudCredentials ? cloudCredentials.secret : (mode === 'host' || mode === 'hostp') ? HOST_RS : PLAYER_RS;
    if (currentCode === next.code && (!next.secret || next.secret === currentSecret)) return;
    // A different explicit invitation leaves the previous session through the
    // normal cleanup path, then presents its own room and secret together.
    reset();
    try { history.replaceState(null, '', location.pathname + location.search + next.hash); } catch (e) {}
    pcode = next.code; PLAYER_RS = next.secret; HOST_RS = null;
    if (next.secret) rememberRS(next.code, next.secret);
    mode = 'join'; render();
  }
  window.addEventListener('hashchange', followInvitationNavigation);
  krcmaInvite();
  { const hm = (location.hash || '').match(/^#?([A-Za-z]{4})(?:-([A-Za-z0-9_-]{22}))?$/); if (hm) { mode = 'join'; if (hm[2]) rememberRS(hm[1].toUpperCase(), hm[2]); } }
  render();
  restoreCloudRecovery();
})();
