// Dnevna tura u pravom pregledniku, sa serverom iz server/daily.mjs (ista jezgra kao na Cloudflareu, spremište u memoriji):
// nadimak, cijela tura bez skrolanja (iPhone i iPhone SE), ljestvica, istek vremena, nastavak nakon osvježavanja,
// jedan pokušaj dnevno, nova tura u ponoć, tekst za dijeljenje i prikaz bez mreže.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
let pw; try { pw = require('playwright'); } catch { pw = require('/workspace/trivia-browsers/node_modules/playwright'); }
const root = path.join(__dirname, '..'), engine = process.env.BROWSER || 'chromium';
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json' };
const API = 'https://trivia-tavern.chaos-ballad.workers.dev';
(async () => {
  const srv = await import('../server/daily.mjs');
  const DATA = new Function(fs.readFileSync(path.join(root, 'data', 'questions.js'), 'utf8') + ';return DATA')();
  const browser = await pw[engine].launch(engine === 'chromium' ? { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] } : {});
  try {
    // Svaki kontekst ima svoj server; vrijeme servera je vrijeme stranice (lažni sat)
    const open = async (day, vp, opts = {}) => {
      const ctx = await browser.newContext({ viewport: vp, hasTouch: true }), page = await ctx.newPage(), errors = [];
      const core = opts.core || new srv.DailyCore(new srv.MemoryStore(), undefined, DATA);
      const net = { down: false, calls: [] };
      page.on('pageerror', (e) => errors.push(e.message));
      await page.clock.install({ time: new Date(day + 'T10:00:00+01:00') });
      await page.addInitScript((sec) => { window.__shared = []; try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch (e) {}
        try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__shared.push(t); } }, configurable: true }); } catch (e) {}
        if (sec && !localStorage.getItem('mz_daily_sec')) localStorage.setItem('mz_daily_sec', sec); }, opts.sec || '');
      await page.route('**/*', async (route) => {
        const req = route.request(), u = new URL(req.url());
        if (u.origin === API) {
          if (net.down) return route.abort();
          const head = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST' };
          if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: head });
          const action = u.pathname.split('/').pop(), t = await page.evaluate(() => Date.now());
          core.now = () => t; net.calls.push(action);
          const r = await core.handle(action, JSON.parse(req.postData() || '{}'));
          return route.fulfill({ status: r.status, headers: head, contentType: 'application/json', body: JSON.stringify(r.value) });
        }
        if (u.hostname !== 'game.test') return route.abort();
        const f = path.join(root, u.pathname.slice(1));
        return u.pathname === '/' ? route.fulfill({ body: html, contentType: 'text/html' }) : fs.existsSync(f) && fs.statSync(f).isFile() ? route.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : route.abort();
      });
      await page.goto('http://game.test/'); await page.waitForSelector('#daily'); await page.evaluate(() => document.fonts.ready);
      page.__core = core;
      return { page, ctx, errors, core, net };
    };
    // Sve što je na ekranu stane bez skrolanja, a svaki gumb ture je cijeli unutar prikaza
    const fits = async (page, what) => {
      const r = await page.evaluate(() => {
        const vh = window.innerHeight, sh = document.documentElement.scrollHeight;
        const out = [...document.querySelectorAll('#app button, #app .whoq li, #app .p-q, #app input, #app .lnk-card')].filter((b) => { if (b.closest('.dl-panel')) return false; const x = b.getBoundingClientRect(); return x.height && (x.bottom > vh + 1 || x.top < -1); }).map((b) => b.textContent.trim().slice(0, 30));
        return { vh, sh, out };
      });
      assert.ok(r.sh <= r.vh + 1 && !r.out.length, what + ': sadržaj ne stane na ekran ' + JSON.stringify(r));
    };
    const nameIn = async (p, name) => { await p.waitForSelector('#app[data-v="name"]'); await p.fill('#dlname', name); await p.click('#dlform [type="submit"]'); };
    // Rješenje za test čita se iz serverske jezgre (igraču zadatak dolazi bez odgovora)
    const solve = async (page, n, i) => {
      const t = page.__core.tasksFor(n)[i], rv = srv.reveal(t, n, i);
      if (t.k === 'who') { for (let c = 2; c <= 4; c++) { await page.click('[data-dl="clue"]'); await page.waitForSelector('.whoq li:nth-child(' + c + ')'); } }
      await fits(page, t.k);
      if (t.k === 'link') { for (let l = 0; l < 4; l++) { await page.click('[data-ll="' + l + '"]'); await page.click('[data-lr="' + rv.R[l] + '"]'); } await page.click('[data-dl="check"]'); }
      else if (t.k === 'order') { for (const j of rv.seq) await page.click('[data-dl="ord"][data-i="' + j + '"]'); await page.click('[data-dl="check"]'); }
      else await page.click('[data-dl="opt"][data-i="' + rv.a + '"]');
      await page.waitForSelector('#app[data-v="fb"]'); await fits(page, 'povratna informacija ' + t.k);
      return t;
    };

    for (const vp of [{ width: 390, height: 664 }, { width: 320, height: 553 }]) {
      for (const day of ['2026-12-06', '2026-12-07', '2026-12-08']) {
        const t = await open(day, vp), p = t.page;
        const n = await p.evaluate(() => MZ_DAILY.homeInfo().n);
        assert.ok((await p.textContent('#daily')).includes('Dnevna tura #' + n));
        const home = await p.evaluate(() => ({ sh: document.documentElement.scrollHeight, vh: innerHeight }));
        assert.ok(home.sh <= home.vh + 1, 'početni ekran s gumbom ture stane ' + JSON.stringify(home));
        await p.click('#daily'); await p.waitForSelector('#app[data-v="name"]'); await fits(p, 'nadimak');
        // neispravan nadimak se odbija, ispravan prolazi
        await nameIn(p, 'x'); await p.waitForSelector('.dl-msg'); assert.equal(await p.getAttribute('#app', 'data-v'), 'name');
        await nameIn(p, 'Tester ' + vp.width);
        await p.waitForSelector('#app[data-v="intro"]'); await fits(p, 'uvod');
        await p.click('[data-dl="go"]');
        let first;
        for (let i = 0; i < 5; i++) {
          await p.waitForSelector('#app[data-v="task"]');
          const task = await solve(p, n, i); if (!i) first = task;
          await p.click(i < 4 ? '[data-dl="next"]' : '[data-dl="res"]');
        }
        await p.waitForSelector('#app[data-v="res"]'); await p.waitForSelector('.dl-today'); await fits(p, 'rezultat');
        const sq = await p.textContent('.dl-sq');
        // Tko sam ja? iz 4. traga je djelomično (🟨), sve ostalo točno
        assert.equal(sq, (first.k === 'who' ? '🟨' : '🟩') + '🟩🟩🟩🟩', 'rezultat ' + sq);
        { const st = await p.textContent('.dl-stats'); assert.ok(st.includes('1.tvoje mjesto'), st); }
        await p.click('[data-dl="tab"][data-k="week"]'); await p.waitForSelector('.dl-lb.me');
        assert.ok((await p.textContent('.dl-lb.me')).includes('Tester ' + vp.width));
        await p.click('[data-dl="tab"][data-k="all"]'); await p.waitForSelector('.dl-lb.me'); await fits(p, 'ljestvica');
        await p.click('[data-dl="share"]');
        const shared = await p.evaluate(() => window.__shared[0] || '');
        assert.ok(shared.startsWith('Trivia Tavern · Dnevna tura #' + n + '\n'), shared);
        assert.ok(shared.includes(sq + ' ' + (first.k === 'who' ? 4 : 5) + '/5') && shared.includes('🔥 1') && shared.includes('🏆 1./1') && shared.includes('http://game.test/'), shared);
        // jedan pokušaj: nakon osvježavanja ostaje rezultat, nema ponovne igre
        await p.reload(); await p.waitForSelector('#daily');
        assert.ok((await p.textContent('#daily')).includes('Danas '), 'početni gumb pokazuje odigranu turu');
        await p.click('#daily'); await p.waitForSelector('#app[data-v="res"]');
        assert.equal(await p.locator('[data-dl="go"]').count(), 0);
        assert.equal(t.errors.length, 0, t.errors.join('|'));
        await t.ctx.close();
      }
    }

    // Istek vremena i nastavak nakon osvježavanja: vrijeme ne kreće ispočetka (dan 2 počinje emoji zagonetkom, 25 s)
    {
      const t = await open('2026-12-07', { width: 390, height: 664 }), p = t.page;
      await p.click('#daily'); await nameIn(p, 'Spori'); await p.waitForSelector('#app[data-v="intro"]'); await p.click('[data-dl="go"]'); await p.waitForSelector('#app[data-v="task"]');
      const T0 = await p.evaluate(() => Date.now()); await p.clock.runFor(10000);
      await p.reload(); await p.waitForSelector('#daily'); assert.ok((await p.textContent('#daily')).includes('Nastavi'), 'započeta tura');
      await p.click('#daily'); await p.waitForSelector('#app[data-v="task"]');
      // vrijeme teče i dok se stranica učitava (WebKit osvježava sporije), pa se uspoređuje sa stvarno proteklim
      const left = +(await p.textContent('#dlnum')), want = 25 - ((await p.evaluate(() => Date.now())) - T0) / 1000;
      assert.ok(want > 3 && Math.abs(left - want) <= 2, 'preostalo vrijeme se nastavlja: ' + left + ' (očekivano ~' + want.toFixed(1) + ')');
      await p.clock.runFor(left * 1000 + 2000);
      await p.waitForSelector('#app[data-v="fb"]'); assert.ok((await p.textContent('.dl-verdict')).includes('Vrijeme je isteklo'));
      // zatvorena aplikacija: server sam zaključi zadatak kojem je isteklo vrijeme
      await p.click('[data-dl="next"]'); await p.waitForSelector('#app[data-v="task"]');
      await p.reload(); await p.waitForSelector('#daily'); await p.clock.runFor(60000);
      await p.click('#daily'); await p.waitForSelector('#app[data-v="ready"]');
      assert.equal(await p.locator('.dl-prog .g0').count(), 2, 'oba zadatka bez odgovora su 🟥');
      assert.equal(t.errors.length, 0, t.errors.join('|'));
      await t.ctx.close();
    }
    // Nova tura u ponoć: rezultat jučerašnje ture zamjenjuje se novom turom, serija ostaje
    {
      const core = new srv.DailyCore(new srv.MemoryStore(), undefined, DATA), sec = 'test-secret-abcdefghijklmnop';
      core.now = () => Date.parse('2026-12-06T09:00:00+01:00');
      await core.handle('name', { sec, name: 'Jučer' }); await core.handle('start', { sec });
      for (let i = 0; i < 5; i++) { await core.handle('answer', { sec, i, ans: -1 }); await core.handle('start', { sec }); }
      const t = await open('2026-12-06', { width: 390, height: 664 }, { core, sec }), p = t.page;
      await p.click('#daily'); await p.waitForSelector('#app[data-v="res"]');
      await p.clock.setSystemTime(new Date('2026-12-07T00:00:05+01:00')); await p.clock.runFor(1000);
      await p.waitForSelector('#app[data-v="intro"]');
      assert.ok((await p.textContent('.dl-t')).includes('#2'));
      assert.ok((await p.textContent('.dl-streak')).includes('1'), 'serija se vidi uz novu turu');
      await t.ctx.close();
    }
    // Bez mreže: jasna poruka i ponovni pokušaj; promjena nadimka i brisanje podataka
    {
      const t = await open('2026-12-06', { width: 320, height: 553 }), p = t.page;
      t.net.down = true;
      await p.click('#daily'); await p.waitForSelector('#app[data-v="err"]'); await fits(p, 'bez mreže');
      assert.ok((await p.textContent('.dl')).includes('internet'));
      t.net.down = false;
      await p.click('[data-dl="retry"]'); await nameIn(p, 'Mreža'); await p.waitForSelector('#app[data-v="intro"]');
      await t.ctx.close();
    }
    {
      const core = new srv.DailyCore(new srv.MemoryStore(), undefined, DATA), sec = 'test-secret-zyxwvutsrqponml';
      core.now = () => Date.parse('2026-12-06T09:00:00+01:00');
      await core.handle('name', { sec, name: 'Stari' }); await core.handle('start', { sec });
      for (let i = 0; i < 5; i++) { await core.handle('answer', { sec, i, ans: -1 }); await core.handle('start', { sec }); }
      await core.handle('name', { sec: 'drugi-igrac-abcdefghijklmn', name: 'Zauzet' });
      const t = await open('2026-12-06', { width: 320, height: 553 }, { core, sec }), p = t.page;
      await p.click('#daily'); await p.waitForSelector('#app[data-v="res"]'); await fits(p, 'rezultat 320');
      await p.click('[data-dl="rename"]'); await nameIn(p, 'zauzet'); await p.waitForSelector('.dl-msg');
      assert.ok((await p.textContent('.dl-msg')).includes('zauzet'));
      await nameIn(p, 'Novi'); await p.waitForSelector('#app[data-v="res"]');
      assert.ok((await p.textContent('.dl-foot')).includes('Novi'));
      await p.click('[data-dl="forget"]'); await p.click('[data-dl="forget2"]'); await p.waitForSelector('#daily');
      assert.equal(await p.evaluate(() => localStorage.getItem('mz_daily_sec')), null);
      assert.ok(!core.store.top('all', 0, 0, 10).some((r) => r.name === 'Novi'), 'igrač je obrisan sa servera');
      assert.equal(t.errors.length, 0, t.errors.join('|'));
      await t.ctx.close();
    }
    console.log(engine + ': dnevna tura (nadimak, 390 i 320 px, tri vrste dana, ljestvica, istek vremena, nastavak, ponoć, bez mreže, brisanje, dijeljenje)');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
