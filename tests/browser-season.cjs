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
    assert.ok((await t.page.evaluate(() => getComputedStyle(document.body).backgroundImage)).includes('ui/bg-wall.webp'), 'Tema zadržava drvenu pozadinu krčme (portret)');
    if (await t.page.locator('#app.home-screen .home').count()) assert.ok((await t.page.evaluate(() => getComputedStyle(document.querySelector('#app .home'), '::before').backgroundImage)).includes('home-garl-christmas.webp'), 'Božićna girlanda na početnom ekranu');
    assert.ok((await t.page.evaluate(() => getComputedStyle(document.querySelector('.logo')).backgroundImage)).includes('logo-christmas.webp'), 'Božićni logotip');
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
    // 4) smanjeno kretanje: ukrasi pozadine i logotipa ostaju, pahulje ne
    t = await open('?sezona=bozic', { reducedMotion: 'reduce' }); assert.equal(await t.page.locator('#season-fx i').count(), 0); assert.ok((await t.page.evaluate(() => getComputedStyle(document.body).backgroundImage)).includes('url('), 'pozadinski ukras ostaje'); await t.ctx.close();
    // 5) postavka na početnom zaslonu: odabir teme, običan izgled, automatika; gumbi bar 44 px i na niskom zaslonu
    for (const vp of [{ width: 390, height: 664 }, { width: 320, height: 460 }]) {
      t = await open('?sezona=ljeto', { viewport: vp });
      assert.equal(await t.page.evaluate(() => document.documentElement.dataset.season), 'summer');
      await t.page.click('#settings'); await t.page.click('#homeSeason'); await t.page.waitForSelector('#seasonModal');
      assert.equal(await t.page.getAttribute('[data-season-pref="ljeto"]', 'aria-pressed'), 'true');
      assert.ok((await t.page.textContent('#seasonAutoNow')).startsWith('sada: '));
      const small = await t.page.$$eval('#seasonModal button', (bs) => bs.map((b) => Math.round(b.getBoundingClientRect().height)).filter((h) => h < 44));
      assert.deepEqual(small, [], 'Gumbi u dijalogu teme bar 44 px');
      assert.equal(await t.page.locator('#seasonModal [data-season-pref]').count(), 12, '10 tema + automatski + običan izgled');
      const xb = await t.page.locator('#seasonClose').boundingBox(); assert.ok(xb && xb.y >= 0 && xb.y + xb.height <= vp.height / 3, 'Zatvaranje je gore, bez pomicanja');
      if (vp.width === 390) assert.ok(await t.page.$eval('.season-card', (c) => c.scrollHeight <= c.clientHeight + 1), 'Cijeli izbor teme stane bez pomicanja');
      if (vp.width === 390 && process.env.SHOT) await t.page.waitForTimeout(900), await t.page.screenshot({ path: process.env.SHOT || '/dev/null' }).catch(() => {});
      await t.page.click('[data-season-pref="off"]');
      assert.equal(await t.page.locator('#season-fx').count(), 0); assert.equal(await t.page.evaluate(() => document.documentElement.dataset.season || ''), '');
      assert.ok((await t.page.evaluate(() => getComputedStyle(document.querySelector('.logo')).backgroundImage)).includes('/logo.webp'), 'Običan izgled: izvorni logotip');
      assert.equal(await t.page.evaluate(() => localStorage.getItem('mz_season')), 'off');
      await t.page.click('[data-season-pref="zima"]');
      assert.equal(await t.page.evaluate(() => document.documentElement.dataset.season), 'winter'); assert.ok(await t.page.locator('#season-fx i').count() >= 5);
      await t.page.click('[data-season-pref="bozic"]');
      assert.equal(await t.page.evaluate(() => document.documentElement.dataset.season), 'christmas');
      await t.page.click('[data-season-pref="auto"]');
      assert.equal(await t.page.evaluate(() => localStorage.getItem('mz_season')), null, 'Automatika briše ručni izbor');
      // dijalog je pomičan i zadnji gumb dohvatljiv i na niskom zaslonu
      await t.page.locator('#seasonClose').scrollIntoViewIfNeeded(); await t.page.click('#seasonClose');
      assert.equal(await t.page.locator('#seasonModal').count(), 0);
      await t.page.click('#homeSeason'); await t.page.keyboard.press('Escape'); assert.equal(await t.page.locator('#seasonModal').count(), 0, 'Escape zatvara');
      assert.equal(t.errors.length, 0, t.errors.join('|')); await t.ctx.close();
    }
    console.log(engine + ': blagdanski način (teme, postavka, off/auto, smanjeno kretanje, dodir, raspored)');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
