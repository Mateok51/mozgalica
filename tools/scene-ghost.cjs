// Prijelazi ekrana: na početku svakog prijelaza stara scena („duh”, app.js SCENE) mora izgledati jednako kao ekran
// trenutak prije (inače se vidi skok). Prolazi izbornike početnog ekrana, pridruživanje, novu igru, dnevnu turu i
// demo partiju (lažni sat), i za svaki prijelaz ispiše udio piksela koji se razlikuju (prag 3 %).
//   CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/scene-ghost.cjs [simuliraneMinute=6] [sirina=390] [visina=844]
// TV=1 za prikaz na TV-u. Nije dio CI-ja.
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const MINUTES = +process.argv[2] || 6, W = +process.argv[3] || 390, H = +process.argv[4] || 844, LIMIT = 0.03;
const root = path.join(__dirname, '..');
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml' };
// PNG (8-bit RGBA ili RGB, bez prepleta) u piksele, bez dodatnih paketa
function png(buf) {
  let p = 8, w, h, ct, idat = [];
  while (p < buf.length) { const len = buf.readUInt32BE(p), t = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } else if (t === 'IDAT') idat.push(d); p += 12 + len; }
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), out = Buffer.alloc(w * h * bpp), st = w * bpp;
  for (let y = 0; y < h; y++) { const f = raw[y * (st + 1)], r = y * (st + 1) + 1;
    for (let x = 0; x < st; x++) { const a = x >= bpp ? out[y * st + x - bpp] : 0, b = y ? out[(y - 1) * st + x] : 0, c = x >= bpp && y ? out[(y - 1) * st + x - bpp] : 0; let v = raw[r + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * st + x] = v & 255; } }
  return { w, h, bpp, px: out };
}
function diff(a, b) { const A = png(a), B = png(b); let n = 0, tot = 0; for (let i = 0; i < A.px.length; i += A.bpp * 2) { tot++; if (Math.abs(A.px[i] - B.px[i]) + Math.abs(A.px[i + 1] - B.px[i + 1]) + Math.abs(A.px[i + 2] - B.px[i + 2]) > 60) n++; } return n / tot; }

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: !process.env.TV, reducedMotion: 'no-preference' });
  await ctx.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.hostname !== 'game.test') return r.abort();
    const f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1)));
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ body: fs.readFileSync(f), contentType: mime[path.extname(f)] || 'application/octet-stream' }); });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 160)));
  await page.clock.install({ time: 0 });
  await page.goto('http://game.test/?sezona=off' + (process.env.TV ? '&demotv' : ''));
  await page.waitForSelector('#play'); await page.clock.runFor(4000);
  // prijelaz čeka dok se ne izmjeri (app.js SCENE.start)
  await page.evaluate(() => { window.__sceneFreeze = true; });
  const go = () => page.evaluate(() => { window.__sceneFreeze = false; });
  const stop = () => page.evaluate(() => { window.__sceneFreeze = true; });
  const res = [], fades = []; let prev = null;
  // beskonačne animacije (svjećice, sjaj) stoje, da se razlikuje samo ono što prijelaz mijenja; duh ih preuzme zaustavljene
  // traka na vrhu (HUD) namjerno ostaje mirna i samo osvježi brojke: ne uspoređuje se
  const shot = async () => { await page.evaluate(() => { if (!document.getElementById('sg-hide')) document.head.insertAdjacentHTML('beforeend', '<style id="sg-hide">.p-top, .demo-bar { visibility: hidden !important; }</style>'); for (const a of document.getAnimations()) if (a.effect && a.effect.getComputedTiming().iterations === Infinity && a.playState === 'running') { a.currentTime = 0; a.pause(); } }); return page.screenshot({ caret: 'hide' }); };
  const ghost = () => page.evaluate(() => !!document.querySelector('.scene-ghost-box, #modal-ghost'));
  let nd = 0; const dump = (name, a, b) => { if (!process.env.DUMP) return; const f = path.join(process.env.DUMP, String(nd++).padStart(3, '0') + '-' + name.replace(/[^a-z0-9]+/gi, '_')); fs.writeFileSync(f + '-a.png', a); fs.writeFileSync(f + '-b.png', b); };
  const cmp = async (name) => { const g = await shot(); const d = diff(prev, g); if (d > LIMIT) dump(name, prev, g); res.push([name, d]); };
  const check = async (name) => { for (let i = 0; i < 20 && !(await ghost()); i++) await page.clock.runFor(50);   // npr. demo se otvara asinkrono
    // otvoreni prozor (.inv-modal) nema duha: mora imati vlastiti ulazak iz prozirnog (npr. invIn)
    if (!(await ghost())) { const m = await page.evaluate(() => { const el = [...document.querySelectorAll('.inv-modal')].pop(); if (!el) return null;
      const a = el.getAnimations().find((x) => { const k = x.effect.getKeyframes(); return k.length && k[0].opacity !== undefined && +k[0].opacity < 0.1; }); return a ? Math.round(a.effect.getTiming().duration) : 0; });
      if (m) fades.push([name, m]); else res.push([name, null]); return; } await cmp(name); await go(); await page.clock.runFor(1200); await stop(); };
  const click = async (sel, name) => { await page.clock.runFor(1500); prev = await shot(); await page.evaluate((s) => document.querySelector(s).click(), sel); await check(name); };
  await click('#play', 'početni > Igraj'); await click('#homeBack', 'Igraj > početni'); await click('#settings', 'početni > Postavke');
  await click('#homeSeason', 'Postavke > prozor Tema'); await click('#seasonClose', 'prozor Tema zatvoren');
  await click('#homeBack', 'Postavke > početni'); await click('#play', 'početni > Igraj'); await click('#join', 'Igraj > Pridruži se');
  await click('#back', 'Pridruži se > početni'); await click('#play', 'početni > Igraj'); await click('#hostp', 'Igraj > Nova igra');
  await click('#back', 'Nova igra > početni'); await click('#daily', 'početni > Dnevna tura'); await click('[data-dl="home"]', 'Dnevna tura > početni');
  await click('#play', 'početni > Igraj'); await click('#demo', 'Igraj > demo');
  if (process.env.TV) await click('#toTv', 'demo > TV');
  // partija: prije svakog koraka slika; kad se pojavi duh, usporedi ga s posljednjom slikom
  const total = MINUTES * 60000; let last = '';
  for (let t = 0; t < total; t += 200) {
    prev = await shot();
    const k0 = await page.evaluate(() => { const S = window.__dbg && window.__dbg.S; return S ? S.ph : ''; });
    await page.clock.runFor(200);
    if (await ghost()) { const k1 = await page.evaluate(() => { const S = window.__dbg && window.__dbg.S; return S ? S.ph : ''; }); await cmp(k0 + ' > ' + k1); await go(); await page.clock.runFor(800); await stop(); t += 800; continue; }
    if (t % 2400 === 0) await page.evaluate(() => {
      const st = document.querySelector('#dstart:not([disabled]), #start:not([disabled])'); if (st) return st.click();
      const b = document.querySelector('[data-c]:not([disabled]), .door-btn:not([disabled]), .pw-card:not([disabled]), .target, [data-nk]'); if (b && Math.random() < 0.6) return b.click();
      const ok = document.querySelector('#ready, [data-ready], .kr-go:not([disabled]), #krok:not([disabled]), .sf-ok, [data-kr="ok"]'); if (ok) ok.click(); });
  }
  const seen = new Map(); for (const [n, d] of res) { const o = seen.get(n); if (!o || (d !== null && (o === null || d > o))) seen.set(n, d); }
  let bad = 0;
  for (const [n, d] of seen) { const f = d === null ? 'bez prijelaza' : (d * 100).toFixed(1) + ' %'; if (d !== null && d > LIMIT) bad++; console.log((d !== null && d > LIMIT ? '  SKOK  ' : '        ') + n.padEnd(34) + f); }
  for (const [n, ms] of fades) console.log('        ' + n.padEnd(34) + 'prozor ulazi ' + ms + ' ms');
  const none = [...seen.values()].filter((d) => d === null).length;
  console.log(W + 'x' + H + ': prijelaza ' + (seen.size + fades.length) + ', sa skokom ' + bad + ', bez prijelaza ' + none + ', pogreške stranice: ' + errors.length + (errors.length ? '\n  ' + [...new Set(errors)].slice(0, 5).join('\n  ') : ''));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(2); });
