// Ime igrača je tekst koji upisuje igrač (i drugi igrači ga vide): kroz cijelu demo partiju (predvorje, pitanja,
// ljestvice, mini-igre, finale) ne smije postati HTML. Ime "<i id=xs>" (najviše 12 znakova, validName na serveru)
// ne smije nikad stvoriti element #xs, a mora se vidjeti kao običan tekst.
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const NAME = '<i id=xs>';
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml' };
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await ctx.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.hostname !== 'game.test') return r.abort();
      const f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1)));
      if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return r.fulfill({ status: 404, body: '' });
      return r.fulfill({ body: fs.readFileSync(f), contentType: mime[path.extname(f)] || 'application/octet-stream' }); });
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e.message || e)));
    await page.addInitScript((n) => {
      localStorage.setItem('mz_name', n);
      // svaki umetnuti element s id="xs" ili oznaka <i> s tim atributom bilježi se odmah (i ako ga sljedeće crtanje ukloni)
      new MutationObserver((list) => { for (const m of list) for (const el of m.addedNodes) if (el.nodeType === 1 && (el.id === 'xs' || el.querySelector?.('#xs'))) window.__xs = (window.__xs || 0) + 1; })
        .observe(document, { childList: true, subtree: true });
    }, NAME);
    await page.clock.install({ time: 0 });
    await page.goto('http://game.test/?sezona=off');
    await page.waitForSelector('#play'); await page.clock.runFor(3000);
    await page.evaluate(() => document.querySelector('#play').click()); await page.clock.runFor(1500);
    await page.evaluate(() => document.querySelector('#demo').click()); await page.clock.runFor(3000);
    let seenText = 0, phases = new Set();
    for (let t = 0; t < 4 * 60000 && phases.size < 9; t += 400) {
      await page.clock.runFor(400);
      const r = await page.evaluate((n) => {
        const S = window.__dbg && window.__dbg.S;
        const st = document.querySelector('#dstart:not([disabled]), #start:not([disabled])'); if (st) st.click();
        else { const b = document.querySelector('[data-c]:not([disabled]), .door-btn:not([disabled]), .pw-card:not([disabled]), .target, [data-nk]'); if (b) b.click();
          const ok = document.querySelector('#ready, [data-ready], .kr-go:not([disabled]), #krok:not([disabled]), .sf-ok, [data-kr="ok"]'); if (ok) ok.click(); }
        return { ph: S ? S.ph : '', txt: (document.querySelector('#app')?.textContent || '').includes(n) };
      }, NAME);
      phases.add(r.ph); if (r.txt) seenText++;
    }
    const xs = await page.evaluate(() => (window.__xs || 0) + document.querySelectorAll('#xs').length);
    if (xs) throw Error('Ime igrača je umetnuto kao HTML (' + xs + ' puta)');
    if (!seenText) throw Error('Ime igrača se nigdje nije vidjelo kao tekst');
    if (phases.size < 4) throw Error('Partija nije napredovala: ' + [...phases].join(','));
    if (errors.length) throw Error('Pogreške stranice: ' + errors.slice(0, 3).join(' | '));
    console.log('Ime "' + NAME + '" ostaje tekst kroz faze: ' + [...phases].filter(Boolean).join(', '));
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
