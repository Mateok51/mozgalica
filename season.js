// Blagdanski način: po datumu bira temu (Božić, Noć vještica, Uskrs) i dodaje ukrase.
// Ukrasi su fiksni slojevi izvan #app (pointer-events: none), pa ne mijenjaju raspored ni mjerenje zaslona.
// Ručno: ?sezona=bozic | vjestice | uskrs | off (pamti se u localStorage; ?sezona=auto vraća automatiku).
(function (root) {
  'use strict';
  var SEASONS = {
    bozic: { cls: 'christmas', flakes: ['❄', '❅', '❆', '✦'], theme: '#1b0d0f', title: 'Sretan Božić!' },
    vjestice: { cls: 'halloween', flakes: ['🎃', '🦇', '🕸', '✦'], theme: '#150b1c', title: 'Sretna Noć vještica!' },
    uskrs: { cls: 'easter', flakes: ['🌷', '🐣', '🥚', '✿'], theme: '#171a10', title: 'Sretan Uskrs!' }
  };
  function easter(y) {                       // Meeusov/Jonesov algoritam (gregorijanski)
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, month - 1, day);
  }
  function auto(now) {
    var y = now.getFullYear(), m = now.getMonth() + 1, d = now.getDate();
    if (m === 12 || (m === 1 && d <= 6)) return 'bozic';                 // 1. 12. do Sveta tri kralja
    if ((m === 10 && d >= 24) || (m === 11 && d === 1)) return 'vjestice';
    var e = easter(y), day = new Date(y, now.getMonth(), d), diff = Math.round((day - e) / 86400000);
    if (diff >= -7 && diff <= 1) return 'uskrs';                           // tjedan prije do Uskrsnog ponedjeljka
    return null;
  }
  function choose(now, override) {
    if (override === 'off') return null;
    if (override && SEASONS[override]) return override;
    return auto(now);
  }
  function start(win) {
    var doc = win.document, store = null, q = '';
    try { store = win.localStorage; } catch (e) {}
    try { q = new URLSearchParams(win.location.search).get('sezona') || ''; } catch (e) {}
    try { if (store) { if (q === 'auto') store.removeItem('mz_season'); else if (q) store.setItem('mz_season', q); } } catch (e) {}
    var ov = q === 'auto' ? '' : (q || (store && store.getItem('mz_season')) || '');
    // Automatizirani preglednici (testovi) ne dobivaju temu po datumu, nego samo izričitim ?sezona=
    if (!ov && win.navigator && win.navigator.webdriver) return null;
    var key = choose(new Date(), ov), S = key && SEASONS[key];
    if (!S) return null;
    var html = doc.documentElement;
    html.dataset.season = S.cls;
    var meta = doc.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', S.theme);
    function mount() {
      if (doc.getElementById('season-fx')) return;
      var calm = win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var box = doc.createElement('div'); box.id = 'season-fx'; box.setAttribute('aria-hidden', 'true');
      if (S.cls === 'christmas') { var g = doc.createElement('div'); g.className = 'season-garland'; box.appendChild(g); }
      if (!calm) {
        var n = (win.innerWidth || 400) >= 900 ? 26 : 14, seed = 7;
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
  var api = { auto: auto, choose: choose, easter: easter, SEASONS: SEASONS, start: start };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.MZ_SEASON = api; try { start(root); } catch (e) {} }
})(typeof window !== 'undefined' ? window : this);
