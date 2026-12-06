// Blagdanski način u pravom pregledniku: ukrasi se prikažu, ne hvataju dodir i ne mijenjaju raspored; bez zahtjeva ništa.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
let pw; try { pw = require('playwright'); } catch { pw = require('/workspace/trivia-browsers/node_modules/playwright'); }
const root = path.join(__dirname, '..'), engine = process.env.BROWSER || 'chromium';
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
(async () => {
  const browser = await pw[engine].launch(engine === 'chromium' ? { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] } : {});
  try {
    const logoBox = async (page) => { let prev = '', cur = ''; for (let i = 0; i < 60; i++) { cur = JSON.stringify(await page.evaluate(() => { const r = document.querySelector('.logo').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; })); if (cur === prev) break; prev = cur; await page.waitForTimeout(150); } return JSON.parse(cur); };
    const open = async (query, opts = {}) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, ...opts }), page = await ctx.newPage(), errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route('**/*', (route) => { const u = new URL(route.request().url()); if (u.hostname !== 'game.test') return route.abort(); const f = path.join(root, u.pathname.slice(1));
        return u.pathname === '/' ? route.fulfill({ body: html, contentType: 'text/html' }) : fs.existsSync(f) && fs.statSync(f).isFile() ? route.fulfill({ body: fs.readFileSync(f), contentType: { '.css': 'text/css', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json' }[path.extname(f)] || 'application/octet-stream' }) : route.abort(); });
      await page.goto('http://game.test/' + query); await page.waitForSelector('#app .logo',{state:'attached'}); await page.evaluate(() => document.fonts.ready); return { page, ctx, errors };
    };
    // 1) bez zahtjeva (automatizirani preglednik): bez ukrasa, bez promjene
    let t = await open(''); assert.equal(await t.page.locator('#season-fx').count(), 0); assert.equal(await t.page.evaluate(() => document.documentElement.dataset.season || ''), '');
    const base = await logoBox(t.page); await t.ctx.close();
    // 2) Božić: ukrasi postoje, ne hvataju dodir, raspored logotipa isti
    t = await open('?sezona=bozic');
    assert.equal(await t.page.evaluate(() => document.documentElement.dataset.season), 'christmas');
    assert.ok(await t.page.locator('#season-fx i').count() >= 10, 'pahulje');
    assert.equal(await t.page.locator('#season-fx .season-garland').count(), 1);
    assert.equal(await t.page.evaluate(() => getComputedStyle(document.getElementById('season-fx')).pointerEvents), 'none', await t.page.evaluate(() => JSON.stringify([getComputedStyle(document.getElementById("season-fx")).position, document.styleSheets.length, document.getElementById("season-fx").className])));
    assert.equal(await t.page.evaluate(() => document.querySelector('meta[name="theme-color"]').content), '#1b0d0f');
    const top = await logoBox(t.page);
    assert.ok(top.every((v, k) => Math.abs(v - base[k]) <= 3), 'Tema ne smije pomaknuti raspored ' + JSON.stringify([top, base]));
    // dodir prolazi kroz ukrase do gumba ispod
    const hit = await t.page.evaluate(() => { const b = document.querySelector('#app button, #app input'); const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && e.closest('#season-fx') ? 'fx' : 'ok'; });
    assert.equal(hit, 'ok', 'Ukrasi ne smiju hvatati dodir');
    assert.equal(t.errors.length, 0, t.errors.join('|')); await t.ctx.close();
    // 3) ?sezona=off gasi i pamti se; ?sezona=auto vraća
    t = await open('?sezona=off'); assert.equal(await t.page.locator('#season-fx').count(), 0);
    assert.equal(await t.page.evaluate(() => localStorage.getItem('mz_season')), 'off'); await t.ctx.close();
    // 4) smanjeno kretanje: lampice ostaju, pahulje ne
    t = await open('?sezona=bozic', { reducedMotion: 'reduce' }); assert.equal(await t.page.locator('#season-fx i').count(), 0); assert.equal(await t.page.locator('.season-garland').count(), 1); await t.ctx.close();
    console.log(engine + ': blagdanski način (Božić, off, smanjeno kretanje, dodir, raspored)');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
