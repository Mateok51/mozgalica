// Revizija prikaza na iPhone veličinama u WebKitu (motor Safarija): odigra demo partiju uz lažni sat i na svakom
// novom ekranu mjeri izljeve izvan zaslona, premale mete dodira, preklapanja i pogreške te sprema snimku zaslona.
//   PLAYWRIGHT_BROWSERS_PATH=<putanja> node tools/ios-audit.cjs [simuliraneMinute=30] [sirina=390] [visina=664] [izlaz=/tmp/ios-audit] [sjeme=1]
// Nije dio CI-ja. WebKit u Playwrightu nije pravi iOS (nema Safarijeve trake, sistemskih gesta ni tipkovnice).
const { webkit, devices } = require('playwright');
const fs = require('node:fs'), path = require('node:path');

const MINUTES = +process.argv[2] || 30, W = +process.argv[3] || 390, H = +process.argv[4] || 664;
const OUT = process.argv[5] || '/tmp/ios-audit', SEED = +process.argv[6] || 1;
const root = path.join(__dirname, '..');
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
let seed = SEED * 7919; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
fs.mkdirSync(OUT, { recursive: true });
const tag = W + 'x' + H;

// izvršava se u stranici: vraća potpis ekrana i popis nalaza
const AUDIT = () => {
  const vw = innerWidth, vh = innerHeight, app = document.querySelector('#app');
  const vis = (el) => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05 && cs.pointerEvents !== 'none'; };
  const name = (el) => (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + (el.tagName === 'BUTTON' || el.tagName === 'A' ? '' : '<' + el.tagName.toLowerCase() + '>') + ' "' + (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24) + '"';
  const q = [...document.querySelectorAll('button, a[href], input, select, textarea, [role=button], [data-c], [data-pw]')].filter(vis);
  const issues = [];
  const de = document.documentElement;
  if (de.scrollWidth > vw + 1) issues.push('H-IZLJEV dokument ' + de.scrollWidth + '>' + vw);
  for (const el of q) {
    const r = el.getBoundingClientRect();
    if (r.left < -1 || r.right > vw + 1) issues.push('IZVAN-X ' + name(el) + ' [' + Math.round(r.left) + ',' + Math.round(r.right) + ']');
    if (r.bottom > vh + 1 && !(app && app.scrollHeight > app.clientHeight + 4)) issues.push('IZVAN-Y bez skrola ' + name(el) + ' dno ' + Math.round(r.bottom) + '>' + vh);
    if ((r.height < 36 || r.width < 36) && !el.closest('.dots, .mini, [aria-hidden=true]')) issues.push('MALA-META ' + name(el) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  }
  for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) {
    const a = q[i], b = q[j]; if (a.contains(b) || b.contains(a)) continue;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (ix > 6 && iy > 6 && ix * iy > 0.25 * Math.min(ra.width * ra.height, rb.width * rb.height)) issues.push('PREKLAPANJE ' + name(a) + ' x ' + name(b));
  }
  // tekst koji viri iz svog okvira (samo nenamjerni: bez ellipsisa)
  for (const el of document.querySelectorAll('#app button, #app .p-opt, #app h1, #app h2, #app .hb-t, #app .hb-s, #app .tag, #app .chip')) {
    if (!vis(el)) continue; const cs = getComputedStyle(el);
    if (el.scrollWidth > el.clientWidth + 2 && cs.textOverflow !== 'ellipsis' && cs.overflowX !== 'visible') issues.push('TEKST-REZAN ' + name(el) + ' ' + el.scrollWidth + '>' + el.clientWidth);
    if (el.scrollHeight > el.clientHeight + 3 && cs.overflowY === 'hidden') issues.push('TEKST-REZAN-Y ' + name(el));
  }
  const kids = app ? [...app.children].slice(0, 3).map((c) => (c.className || c.tagName).toString().split(' ').slice(0, 2).join('.')).join('/') : '-';
  const keys = [...new Set(q.map((e) => e.id || Object.keys(e.dataset)[0] || e.className.toString().split(' ')[0]).filter(Boolean))].sort().slice(0, 12).join(',');
  return { sig: (app ? app.className.split(' ').slice(0, 3).join('.') : '-') + '|' + kids + '|' + keys, issues: [...new Set(issues)] };
};

(async () => {
  const browser = await webkit.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: W, height: H }, serviceWorkers: 'block' });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname !== 'game.test') return r.abort();
    const f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1)));
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ body: fs.readFileSync(f), contentType: mime[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage();
  const errors = []; let lastS = 0;
  page.on('crash', () => errors.push('STRANICA SE SRUŠILA oko simulirane sekunde ' + lastS));
  page.on('close', () => errors.push('stranica zatvorena oko sekunde ' + lastS));
  page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160)); });
  await page.clock.install({ time: 0 });
  await page.goto('http://game.test/');
  await page.waitForSelector('#play');
  await page.screenshot({ path: path.join(OUT, tag + '_home.png') });
  const home = await page.evaluate(AUDIT);
  const seen = new Map([[home.sig, { n: 1, issues: home.issues, shot: tag + '_home.png' }]]);
  await page.locator('#play').dispatchEvent('click'); await page.locator('#demo').dispatchEvent('click');

  let clicks = 0;
  const total = MINUTES * 60;
  let lastSig = '';
  try {
  for (let s = 1; s <= total; s++) {
    lastS = s; if (process.env.DBG && s % 5 === 0) console.log('s=' + s + ' ' + lastSig.slice(0, 80));
    await page.clock.runFor(+process.env.STEP || 1000);
    if (s % 3 === 0) {
      const a = await page.evaluate(AUDIT); lastSig = a.sig;
      let e = seen.get(a.sig);
      if (!e) {
        const shot = tag + '_' + String(seen.size).padStart(3, '0') + '.png';
        await page.screenshot({ path: path.join(OUT, shot) });
        seen.set(a.sig, e = { n: 0, issues: a.issues, shot, t: s });
      }
      e.n++;
      for (const i of a.issues) if (!e.issues.includes(i)) e.issues.push(i);
    }
    if (s % 4 === 0) {
      // igrač klikće kao stvarna osoba: nasumična vidljiva, omogućena tipka koja ne napušta igru
      const pick = rnd();
      const did = await page.evaluate((pick) => {
        const bad = /leave|home|exit|quit|menu|diag|install|sound|music|mute|host|join|back/i;
        const ok = [...document.querySelectorAll('#app button:not([disabled]), #app [data-c]:not([disabled])')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.top >= 0 && r.bottom <= innerHeight && !bad.test((b.id || '') + ' ' + Object.keys(b.dataset).join(' ') + ' ' + b.className); });
        const pri = ok.filter((b) => b.id === 'dstart' || b.id === 'start' || b.id === 'ready' || b.hasAttribute('data-c'));
        const set = pri.length && pick < 0.7 ? pri : ok; if (!set.length) return 0;
        set[Math.floor(pick * 977) % set.length].click(); return 1;
      }, pick);
      clicks += did;
    }
    if (errors.length > 30) break;
  }
  } catch (e) { errors.push('PAD: ' + String(e.message).slice(0, 80) + ' u sekundi ' + lastS + ', zadnji ekran ' + lastSig); }
  const rows = [...seen.entries()].map(([sig, e]) => ({ sig, ...e }));
  const bad = rows.filter((r) => r.issues.length);
  console.log(tag + ': simulirano ' + MINUTES + ' min, klikova ' + clicks + ', različitih ekrana ' + rows.length + ', ekrana s nalazima ' + bad.length + ', pogrešaka stranice ' + errors.length);
  for (const r of bad) console.log('\n[' + r.shot + '] ' + r.sig + ' (viđen ' + r.n + '×)\n  ' + r.issues.slice(0, 8).join('\n  '));
  if (errors.length) console.log('\nPOGREŠKE:\n  ' + [...new Set(errors)].slice(0, 8).join('\n  '));
  fs.writeFileSync(path.join(OUT, tag + '.json'), JSON.stringify({ rows, errors }, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exitCode = 2; });
