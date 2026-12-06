// Blagdanski i sezonski izgled: po datumu bira temu (blagdani imaju prednost pred godišnjim dobima) i dodaje ukrase.
// Ukrasi su fiksni slojevi izvan #app (pointer-events: none), pa ne mijenjaju raspored ni mjerenje zaslona.
// Postavka je po uređaju (localStorage mz_season): nema je = automatski po datumu, "off" = običan izgled, ili ključ teme.
// Ručno i preko adrese: ?sezona=auto | off | <ključ teme>.
(function (root) {
  'use strict';
  // kind: holiday (ukrasne lampice + gušće čestice) ili season (samo blage čestice)
  var SEASONS = {
    novagodina: { cls: 'newyear', kind: 'holiday', label: 'Nova godina', icon: '🎆', flakes: ['✨', '🎆', '🥂', '✦', '🎉'], motion: 'fall', n: 1, garland: true, theme: '#12102a' },
    bozic: { cls: 'christmas', kind: 'holiday', label: 'Božić', icon: '🎄', flakes: ['❄', '❅', '❆', '✦'], motion: 'fall', n: 1, garland: true, theme: '#1b0d0f' },
    valentinovo: { cls: 'valentine', kind: 'holiday', label: 'Valentinovo', icon: '💖', flakes: ['💖', '💗', '❤', '✦'], motion: 'rise', n: 0.8, garland: true, theme: '#1d0c16' },
    fasnik: { cls: 'carnival', kind: 'holiday', label: 'Fašnik', icon: '🎭', flakes: ['🎉', '🎊', '🎭', '✦'], motion: 'fall', n: 1, garland: true, theme: '#170d22' },
    uskrs: { cls: 'easter', kind: 'holiday', label: 'Uskrs', icon: '🐣', flakes: ['🌷', '🐣', '🥚', '✿'], motion: 'fall', n: 0.9, garland: true, theme: '#171a10' },
    drzavnost: { cls: 'statehood', kind: 'holiday', label: 'Dan državnosti', icon: '🇭🇷', flakes: ['✦', '⭐', '✧'], motion: 'fall', n: 0.7, garland: true, theme: '#0f1022' },
    vjestice: { cls: 'halloween', kind: 'holiday', label: 'Noć vještica', icon: '🎃', flakes: ['🎃', '🦇', '🕸', '✦'], motion: 'fall', n: 0.9, garland: true, theme: '#150b1c' },
    proljece: { cls: 'spring', kind: 'season', label: 'Proljeće', icon: '🌸', flakes: ['🌸', '🌷', '🍃', '✿'], motion: 'fall', n: 0.55, garland: false, theme: '#12170f' },
    ljeto: { cls: 'summer', kind: 'season', label: 'Ljeto', icon: '☀️', flakes: ['☀️', '🌴', '🐚', '🫧'], motion: 'rise', n: 0.45, garland: false, theme: '#1a120a' },
    jesen: { cls: 'autumn', kind: 'season', label: 'Jesen', icon: '🍂', flakes: ['🍂', '🍁', '🍃'], motion: 'fall', n: 0.55, garland: false, theme: '#1b0f08' },
    zima: { cls: 'winter', kind: 'season', label: 'Zima', icon: '⛄', flakes: ['❄', '❅', '❆'], motion: 'fall', n: 0.55, garland: false, theme: '#0b1220' }
  };
  var ORDER = ['novagodina', 'bozic', 'valentinovo', 'fasnik', 'uskrs', 'drzavnost', 'vjestice', 'proljece', 'ljeto', 'jesen', 'zima'];

  function easter(y) {                       // Meeusov/Jonesov algoritam (gregorijanski)
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, month - 1, day);
  }
  function dayIn(now, m1, d1, m2, d2) {      // uključivo; raspon može prelaziti kraj godine
    var v = (now.getMonth() + 1) * 100 + now.getDate(), a = m1 * 100 + d1, b = m2 * 100 + d2;
    return a <= b ? v >= a && v <= b : v >= a || v <= b;
  }
  function fromEaster(now) {                 // dana od Uskrsa (negativno = prije)
    var e = easter(now.getFullYear());
    return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(e.getFullYear(), e.getMonth(), e.getDate())) / 86400000);
  }
  function auto(now) {
    if (dayIn(now, 12, 31, 1, 2)) return 'novagodina';
    if (dayIn(now, 12, 1, 12, 30) || dayIn(now, 1, 3, 1, 6)) return 'bozic';   // do Sveta tri kralja
    if (dayIn(now, 2, 10, 2, 14)) return 'valentinovo';
    var diff = fromEaster(now);
    if (diff >= -52 && diff <= -47) return 'fasnik';                          // pokladni dani do Pepelnice
    if (diff >= -7 && diff <= 1) return 'uskrs';                              // tjedan prije do Uskrsnog ponedjeljka
    if (dayIn(now, 5, 28, 5, 30)) return 'drzavnost';
    if (dayIn(now, 10, 24, 11, 1)) return 'vjestice';
    if (dayIn(now, 3, 20, 6, 20)) return 'proljece';
    if (dayIn(now, 6, 21, 9, 22)) return 'ljeto';
    if (dayIn(now, 9, 23, 11, 30)) return 'jesen';
    return 'zima';                                                            // 7. 1. do 19. 3.
  }
  function choose(now, pref) {
    if (pref === 'off') return null;
    if (pref && SEASONS[pref]) return pref;
    return auto(now);
  }
  function list() { return ORDER.map(function (k) { var s = SEASONS[k]; return { key: k, label: s.label, icon: s.icon, kind: s.kind }; }); }

  var win = null, store = null, explicit = false;
  function getPref() {
    var v = ''; try { v = (store && store.getItem('mz_season')) || ''; } catch (e) {}
    return v === 'off' || SEASONS[v] ? v : 'auto';
  }
  function active() { return win && win.document.documentElement.dataset.seasonKey || null; }
  function clear() {
    var d = win.document, box = d.getElementById('season-fx'); if (box) box.remove();
    delete d.documentElement.dataset.season; delete d.documentElement.dataset.seasonKey;
    var meta = d.querySelector('meta[name="theme-color"]');
    if (meta && meta.dataset.base) meta.setAttribute('content', meta.dataset.base);
  }
  function apply() {
    if (!win) return null;
    clear();
    var pref = getPref();
    // Automatizirani preglednici (testovi) ne dobivaju temu po datumu, nego samo izričitim izborom
    if (pref === 'auto' && win.navigator && win.navigator.webdriver) return null;
    var key = choose(new Date(), pref), S = key && SEASONS[key];
    if (!S) return null;
    var doc = win.document, html = doc.documentElement;
    html.dataset.season = S.cls; html.dataset.seasonKey = key;
    var meta = doc.querySelector('meta[name="theme-color"]');
    if (meta) { if (!meta.dataset.base) meta.dataset.base = meta.getAttribute('content') || ''; meta.setAttribute('content', S.theme); }
    function mount() {
      if (doc.getElementById('season-fx') || html.dataset.seasonKey !== key) return;
      var calm = win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var box = doc.createElement('div'); box.id = 'season-fx'; box.setAttribute('aria-hidden', 'true'); box.dataset.motion = S.motion;
      if (S.garland) { var g = doc.createElement('div'); g.className = 'season-garland'; box.appendChild(g); }
      if (!calm) {
        var n = Math.max(5, Math.round(((win.innerWidth || 400) >= 900 ? 26 : 14) * S.n)), seed = 7;
        var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        for (var i = 0; i < n; i++) {
          var f = doc.createElement('i');
          f.textContent = S.flakes[i % S.flakes.length];
          f.style.setProperty('--x', (rnd() * 100).toFixed(1) + '%');
          f.style.setProperty('--s', (0.7 + rnd() * 0.9).toFixed(2) + 'rem');
          f.style.setProperty('--d', (11 + rnd() * 12).toFixed(1) + 's');
          f.style.setProperty('--t', (-rnd() * 22).toFixed(1) + 's');
          f.style.setProperty('--w', (rnd() * 40 - 20).toFixed(0) + 'px');
          box.appendChild(f);
        }
      }
      doc.body.appendChild(box);
    }
    if (doc.body) mount(); else doc.addEventListener('DOMContentLoaded', mount);
    return key;
  }
  function set(pref) {                       // 'auto' | 'off' | ključ teme; pamti se po uređaju
    var v = pref === 'off' || SEASONS[pref] ? pref : 'auto';
    try { if (store) { if (v === 'auto') store.removeItem('mz_season'); else store.setItem('mz_season', v); } } catch (e) {}
    return apply();
  }
  function start(w) {
    win = w; store = null;
    try { store = w.localStorage; } catch (e) {}
    var q = ''; try { q = new URLSearchParams(w.location.search).get('sezona') || ''; } catch (e) {}
    try { if (q && store) { if (q === 'auto') store.removeItem('mz_season'); else if (q === 'off' || SEASONS[q]) store.setItem('mz_season', q); } } catch (e) {}
    return apply();
  }
  function autoLabel(now) { var k = auto(now || new Date()); return SEASONS[k].label; }
  var api = { auto: auto, choose: choose, easter: easter, list: list, SEASONS: SEASONS, start: start, set: set, pref: getPref, active: active, autoLabel: autoLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.MZ_SEASON = api; try { start(root); } catch (e) {} }
})(typeof window !== 'undefined' ? window : this);
