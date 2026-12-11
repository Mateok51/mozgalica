// Stabilnost ekrana: odigra demo partiju uz lažni sat i na svakom ekranu (ista faza igre) prati veličinu
// svakog elementa koji je već na ekranu, te mjerilo cijelog sučelja (#app zoom). Nakon što se ekran smiri
// (ulazne animacije gotove), ništa od onoga što je već prikazano ne smije narasti ni se smanjiti do sljedećeg ekrana.
//   CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/stable-screens.cjs [simuliraneMinute=30] [sirina=390] [visina=844]
// Nije dio CI-ja. Ispis: popis promjena po ekranu (element, prije → poslije).
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const MINUTES = +process.argv[2] || 30, W = +process.argv[3] || 390, H = +process.argv[4] || 844;
const STEP_MS = 250, SETTLE_MS = 1600;
const root = path.join(__dirname, '..');
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml' };
// namjerno promjenjivo: traka vremena, odbrojavanje i slično
const IGNORE = /^(timer|tfill|tbar|fill|cd-|countdown|snowflake|sfx|ptoast|confetti|fx-|bomb|gm-|cast-cv)/;

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: true });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname !== 'game.test') return r.abort();
    const f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1)));
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ body: fs.readFileSync(f), contentType: mime[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 160)));
  await page.clock.install({ time: 0 });
  // TV=1: isti demo, ali prikaz kao na TV-u (domaćinov veliki ekran)
  const qs = [process.env.SEAS ? 'sezona=' + process.env.SEAS : '', process.env.TV ? 'demotv' : ''].filter(Boolean).join('&');
  await page.goto('http://game.test/' + (qs ? '?' + qs : ''));
  await page.waitForSelector('#play');
  await page.locator('#play').dispatchEvent('click'); await page.locator('#demo').dispatchEvent('click');

  const snap = () => page.evaluate(([IGN, DET]) => {
    const ign = new RegExp(IGN), S = window.__dbg && window.__dbg.S, L = window.__dbg && window.__dbg.L, app = document.getElementById('app');
    if (!S || !app) return null;
    const key = S.s + ':' + S.ph + ':' + (L && L.pw ? 'pw' : '') + (L && L.sent ? 's' : '');
    const out = {}, seen = {};
    const walk = (el, pfx) => {
      for (const c of el.children) {
        const cls = (typeof c.className === 'string' ? c.className : (c.className && c.className.baseVal) || '').trim().split(/\s+/)[0] || '';
        if (ign.test(cls) || c.id === 'ptoasts') continue;
        // izrez lica u malom krugu: slika se namjerno mijenja po pozi da vidljivo lice ostane iste veličine
        if (c.tagName === 'IMG' && c.closest('.mini')) continue;
        let sig = c.tagName.toLowerCase() + (c.id ? '#' + c.id : '') + (cls ? '.' + cls : '');
        for (const a of ['data-pid', 'data-player-id', 'data-v', 'data-c', 'data-i', 'data-t', 'data-id']) if (c.hasAttribute(a)) sig += '[' + c.getAttribute(a) + ']';
        const k0 = pfx + '>' + sig; seen[k0] = (seen[k0] || 0) + 1; const k = k0 + (seen[k0] > 1 ? '~' + seen[k0] : '');
        const cs = getComputedStyle(c);
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && cs.position !== 'fixed') {
          const w = c.offsetWidth, h = c.offsetHeight;
          if (w || h) out[k] = [w, h, (c.textContent || '').trim().slice(0, 24) + (DET && c.tagName === 'IMG' ? ' {' + cs.width + ' ' + (c.parentElement.parentElement.className) + ' fitz=' + app.style.getPropertyValue('--fitz') + ' z=' + app.style.zoom + ' ' + (c.getAttribute('src') || '').slice(-28) + '}' : '')];
        }
        if (c.children.length && c.tagName !== 'svg') walk(c, k);
      }
    };
    walk(app, '#app');
    // animacije u tijeku (ne beskonačne) znače da ekran još nije smiren
    const busy = document.getAnimations().some((a) => a.playState === 'running' && a.effect && a.effect.getComputedTiming().iterations !== Infinity);
    return { key, zoom: app.style.zoom || '1', out, busy, ph: S.ph };
  }, [IGNORE.source, !!process.env.DETAIL]);

  const issues = new Map(); // ključ: faza|element
  let cur = null, base = null, t0 = 0, nPh = 0; const shot = new Set(); // SHOTS=dir: jedna slika po vrsti ekrana
  const total = MINUTES * 60 * 1000;
  for (let t = 0; t < total; t += STEP_MS) {
    await page.clock.runFor(STEP_MS);
    if (t % 2500 === 0) await page.evaluate(() => {
      const tv = document.getElementById('toTv'); if (tv) { tv.click(); return; }
      const st = document.querySelector('#dstart:not([disabled]), #start:not([disabled])'); if (st) { st.click(); return; }
      const b = document.querySelector('[data-c]:not([disabled]), .door-btn:not([disabled]), .pw-card:not([disabled]), .target, [data-nk]'); if (b && Math.random() < 0.6) { b.click(); return; }
      const ok = document.querySelector('#ready, [data-ready], .kr-go:not([disabled]), #krok:not([disabled]), .sf-ok, [data-kr="ok"]'); if (ok) ok.click();
    });
    const s = await snap(); if (!s) continue;
    if (!cur || s.key !== cur) { cur = s.key; base = null; t0 = t; nPh++; continue; }
    if (t - t0 < SETTLE_MS) continue;
    // SHOTS=dir: jedna slika po vrsti ekrana (faza, bez broja runde), za pregled izgleda
    if (process.env.SHOTS) { const sk = s.key.replace(/^\d+:/, ''); if (!shot.has(sk)) { shot.add(sk); await page.screenshot({ path: path.join(process.env.SHOTS, String(nPh).padStart(3, '0') + '-' + sk.replace(/[^a-z0-9]+/gi, '_') + '.png') }); } }
    if (!base) { if (!s.busy) base = s; continue; }
    if (s.zoom !== base.zoom) { const k = s.ph + '|#app zoom'; if (!issues.has(k)) issues.set(k, base.zoom + ' → ' + s.zoom); base.zoom = s.zoom; }
    for (const [k, v] of Object.entries(s.out)) {
      const b = base.out[k]; if (!b) { base.out[k] = v; continue; }
      if (Math.abs(b[0] - v[0]) > 1 || Math.abs(b[1] - v[1]) > 1) {
        const ik = s.ph + '|' + k.replace(/^#app>/, '');
        if (!issues.has(ik)) issues.set(ik, b[0] + 'x' + b[1] + ' → ' + v[0] + 'x' + v[1] + '  "' + b[2] + '" → "' + v[2] + '"');
        base.out[k] = v;
      }
    }
    if (errors.length > 25) break;
  }
  console.log(W + 'x' + H + ', ' + MINUTES + ' simuliranih min, ekrana: ' + nPh + ', promjena: ' + issues.size);
  for (const [k, v] of issues) console.log('  ' + k + '\n      ' + v);
  console.log('pogreške stranice: ' + errors.length + (errors.length ? '\n  ' + [...new Set(errors)].slice(0, 5).join('\n  ') : ''));
  await browser.close();
})().catch((e) => { console.error(e); process.exitCode = 2; });
