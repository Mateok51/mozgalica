// Dnevna tura u pravom pregledniku: početni gumb, cijela tura bez skrolanja (iPhone i iPhone SE), istek vremena,
// nastavak nakon osvježavanja, jedan pokušaj dnevno i tekst za dijeljenje.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
let pw; try { pw = require('playwright'); } catch { pw = require('/workspace/trivia-browsers/node_modules/playwright'); }
const root = path.join(__dirname, '..'), engine = process.env.BROWSER || 'chromium';
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json' };
(async () => {
  const browser = await pw[engine].launch(engine === 'chromium' ? { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] } : {});
  try {
    const open = async (day, vp) => {
      const ctx = await browser.newContext({ viewport: vp, hasTouch: true }), page = await ctx.newPage(), errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.clock.install({ time: new Date(day + 'T10:00:00+01:00') });
      await page.addInitScript(() => { window.__shared = []; try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch (e) {}
        try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__shared.push(t); } }, configurable: true }); } catch (e) {} });
      await page.route('**/*', (route) => { const u = new URL(route.request().url()); if (u.hostname !== 'game.test') return route.abort(); const f = path.join(root, u.pathname.slice(1));
        return u.pathname === '/' ? route.fulfill({ body: html, contentType: 'text/html' }) : fs.existsSync(f) && fs.statSync(f).isFile() ? route.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : route.abort(); });
      await page.goto('http://game.test/'); await page.waitForSelector('#daily'); await page.evaluate(() => document.fonts.ready);
      return { page, ctx, errors };
    };
    // Sve što je na ekranu stane bez skrolanja, a svaki gumb ture je cijeli unutar prikaza
    const fits = async (page, what) => {
      const r = await page.evaluate(() => {
        const vh = window.innerHeight, sh = document.documentElement.scrollHeight;
        const out = [...document.querySelectorAll('.dl button, .dl .dl-who li, .dl .p-q')].filter((b) => { const x = b.getBoundingClientRect(); return x.height && (x.bottom > vh + 1 || x.top < -1); }).map((b) => b.textContent.trim().slice(0, 30));
        return { vh, sh, out };
      });
      assert.ok(r.sh <= r.vh + 1 && !r.out.length, what + ': sadržaj ne stane na ekran ' + JSON.stringify(r));
    };
    const tasks = (page) => page.evaluate(() => { const D = window.MZ_DAILY_DATA, n = MZ_DAILY.homeInfo().n; return D.days[(n - 1) % D.days.length]; });
    const solve = async (page, t) => {
      if (t.k === 'who') { await page.click('[data-dl="clue"]'); await page.click('[data-dl="clue"]'); await page.click('[data-dl="clue"]'); }
      await fits(page, t.k);
      if (t.k === 'link') { for (let i = 0; i < 4; i++) { await page.click('[data-dl="L"][data-i="' + i + '"]'); await page.click('[data-dl="R"][data-i="' + i + '"]'); } await page.click('[data-dl="check"]'); }
      else if (t.k === 'order') { for (let i = 0; i < 4; i++) await page.click('[data-dl="ord"][data-i="' + i + '"]'); await page.click('[data-dl="check"]'); }
      else await page.click('[data-dl="opt"][data-i="' + t.a + '"]');
      await page.waitForSelector('.dl[data-v="fb"]'); await fits(page, 'povratna informacija ' + t.k);
    };

    for (const vp of [{ width: 390, height: 664 }, { width: 320, height: 553 }]) {
      for (const day of ['2026-12-06', '2026-12-07', '2026-12-08']) {
        const t = await open(day, vp), p = t.page;
        const n = await p.evaluate(() => MZ_DAILY.homeInfo().n);
        assert.ok((await p.textContent('#daily')).includes('Dnevna tura #' + n));
        const home = await p.evaluate(() => ({ sh: document.documentElement.scrollHeight, vh: innerHeight }));
        assert.ok(home.sh <= home.vh + 1, 'početni ekran s gumbom ture stane ' + JSON.stringify(home));
        await p.click('#daily'); await p.waitForSelector('.dl[data-v="intro"]'); await fits(p, 'uvod');
        await p.click('[data-dl="go"]');
        const ts = await tasks(p);
        for (let i = 0; i < 5; i++) {
          await p.waitForSelector('.dl[data-v="task"]');
          await solve(p, ts[i]);
          await p.click(i < 4 ? '[data-dl="next"]' : '[data-dl="res"]');
        }
        await p.waitForSelector('.dl[data-v="res"]'); await fits(p, 'rezultat');
        const sq = await p.textContent('.dl-sq');
        // Tko sam ja? iz 4. traga je djelomično (🟨), sve ostalo točno
        assert.equal(sq, (ts[0].k === 'who' ? '🟨' : '🟩') + '🟩🟩🟩🟩', 'rezultat ' + sq);
        await p.click('[data-dl="share"]');
        const shared = await p.evaluate(() => window.__shared[0] || '');
        assert.ok(shared.startsWith('Trivia Tavern · Dnevna tura #' + n + '\n'), shared);
        assert.ok(shared.includes(sq + ' ' + (ts[0].k === 'who' ? 4 : 5) + '/5') && shared.includes('🔥 1') && shared.includes('http://game.test/'), shared);
        // jedan pokušaj: nakon osvježavanja ostaje rezultat, nema ponovne igre
        await p.reload(); await p.waitForSelector('#daily');
        assert.ok((await p.textContent('#daily')).includes('Odigrano'), 'početni gumb pokazuje odigranu turu');
        await p.click('#daily'); await p.waitForSelector('.dl[data-v="res"]');
        assert.equal(await p.locator('[data-dl="go"]').count(), 0);
        assert.equal(t.errors.length, 0, t.errors.join('|'));
        await t.ctx.close();
      }
    }

    // Istek vremena i nastavak nakon osvježavanja: vrijeme ne kreće ispočetka
    {
      const t = await open('2026-12-07', { width: 390, height: 664 }), p = t.page;
      await p.click('#daily'); await p.waitForSelector('.dl[data-v="intro"]'); await p.click('[data-dl="go"]'); await p.waitForSelector('.dl[data-v="task"]');
      await p.clock.runFor(10000);
      await p.reload(); await p.waitForSelector('#daily'); assert.ok((await p.textContent('#daily')).includes('Nastavi'), 'započeta tura');
      await p.click('#daily'); await p.waitForSelector('.dl[data-v="task"]');
      const left = +(await p.textContent('#dlnum')); assert.ok(left <= 16 && left >= 9, 'preostalo vrijeme se nastavlja: ' + left);
      await p.clock.runFor(17000);
      await p.waitForSelector('.dl[data-v="fb"]'); assert.ok((await p.textContent('.dl-verdict')).includes('Vrijeme je isteklo'));
      assert.equal(t.errors.length, 0, t.errors.join('|'));
      await t.ctx.close();
    }
    // Nova tura u ponoć: rezultat jučerašnje ture zamjenjuje se novom turom
    {
      const t = await open('2026-12-06', { width: 390, height: 664 }), p = t.page;
      await p.evaluate(() => { localStorage.setItem('mz_daily_v1', JSON.stringify({ v: 1, h: { 1: { r: [2, 2, 1, 0, 2], w: 2 } }, cur: 1, max: 1, last: 1, frz: 0, run: null })); });
      await p.reload(); await p.waitForSelector('#daily'); await p.click('#daily'); await p.waitForSelector('.dl[data-v="res"]');
      await p.clock.setSystemTime(new Date('2026-12-07T00:00:05+01:00')); await p.clock.runFor(1000);
      await p.waitForSelector('.dl[data-v="intro"]');
      assert.ok((await p.textContent('.dl-t')).includes('#2'));
      assert.ok((await p.textContent('.dl-streak')).includes('1'), 'serija se vidi uz novu turu');
      await t.ctx.close();
    }
    console.log(engine + ': dnevna tura (početni gumb, 390 i 320 px, tri vrste dana, istek vremena, nastavak, ponoć, dijeljenje)');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
