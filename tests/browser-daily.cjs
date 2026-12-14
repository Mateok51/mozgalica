// Dnevna tura u pravom pregledniku, sa serverom iz server/daily.mjs (ista jezgra kao na Cloudflareu, spremište u memoriji):
// nadimak, cijela tura bez skrolanja (iPhone i iPhone SE), Moja krčma (pozivnica, prihvaćanje, uklanjanje), titula,
// javni položaj bez tuđih nadimaka, postotak po zadatku, istek vremena, nastavak nakon osvježavanja,
// jedan pokušaj dnevno, nova tura u ponoć, tekst za dijeljenje i prikaz bez mreže.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
let pw; try { pw = require('playwright'); } catch { pw = require('/workspace/trivia-browsers/node_modules/playwright'); }
const root = path.join(__dirname, '..'), engine = process.env.BROWSER || 'chromium';
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json' };
const API = 'https://trivia-tavern.chaos-ballad.workers.dev';
// Pri prijelazu ekrana kratko postoji kopija stare scene (i zatvorenog prozora) s istim oznakama; klik na nju ne radi ništa,
// a u WebKitu je „nestabilna” dok blijedi. Svi lokatori zato traže samo pravi ekran.
const G = ':not(.scene-ghost-box *):not(#modal-ghost *)';
(async () => {
  const srv = await import('../server/daily.mjs');
  const DATA = new Function(fs.readFileSync(path.join(root, 'data', 'questions.js'), 'utf8') + ';return DATA')();
  const launch = () => pw[engine].launch(engine === 'chromium' ? { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] } : {});
  // pad preglednika ili stranice (Playwright ga javlja događajem; čekanje koje je u tijeku ponekad samo istekne)
  let crashSeen = false;
  const launchWatched = async () => { const b = await launch(); b.on('disconnected', () => { crashSeen = true; }); return b; };
  let browser = await launchWatched();
  // WebKit za Linux (Playwright, WPE) povremeno se sruši u vlastitoj niti ThreadedCompositor (segfault u libWPEWebKit, zapis u dmesg;
  // isto i na main od v199, neovisno o zvuku, iscrtavanju i broju konteksta). Tada se samo taj dio scenarija ponovi u novom pregledniku.
  // Neuspjela provjera (assert) ili istek čekanja bez pada preglednika i dalje odmah ruše test; ponavlja se samo pad samog preglednika.
  const crashed = (e) => /Target page, context or browser has been closed|Target crashed|Browser has been closed|Page crashed/i.test(String((e && e.message) || e));
  const step = async (name, fn) => {
    for (let a = 1; ; a++) {
      crashSeen = false;
      try { return await fn(); } catch (e) {
        if (engine !== 'webkit' || a >= 4 || !(crashed(e) || crashSeen)) throw e;
        console.warn('WebKit se srušio (' + name + '); taj dio se ponavlja u novom pregledniku, pokušaj ' + (a + 1));
        // zatvaranje srušenog preglednika zna visjeti: najviše 5 s, zatim novi preglednik
        const old = browser; old.removeAllListeners('disconnected');
        await Promise.race([old.close().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
        browser = await launchWatched(); console.warn('novi preglednik spreman (' + name + ')');
      }
    }
  };
  try {
    // Svaki kontekst ima svoj server; vrijeme servera je vrijeme stranice (lažni sat)
    const open = async (day, vp, opts = {}) => {
      const ctx = await browser.newContext({ viewport: vp, hasTouch: true }), page = await ctx.newPage(), errors = [];
      const core = opts.core || new srv.DailyCore(new srv.MemoryStore(), undefined, DATA);
      const net = { down: false, calls: [] };
      page.on('pageerror', (e) => errors.push(e.message)); page.on('crash', () => { crashSeen = true; });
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
          // zahtjev koji stigne dok se stranica zatvara (kraj scenarija) samo se prekida, ne ruši test
          let t; try { t = await page.evaluate(() => Date.now()); } catch (e) { if (page.isClosed() || /closed/i.test(String(e && e.message))) return route.abort().catch(() => {}); throw e; }
          const action = u.pathname.split('/').pop();
          core.now = () => t; net.calls.push(action);
          const r = await core.handle(action, JSON.parse(req.postData() || '{}'));
          return route.fulfill({ status: r.status, headers: head, contentType: 'application/json', body: JSON.stringify(r.value) });
        }
        if (u.hostname !== 'game.test') return route.abort();
        const f = path.join(root, u.pathname.slice(1));
        return u.pathname === '/' ? route.fulfill({ body: html, contentType: 'text/html' }) : fs.existsSync(f) && fs.statSync(f).isFile() ? route.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : route.abort();
      });
      await page.goto('http://game.test/' + (opts.hash || '')); await page.waitForSelector(opts.hash ? '#app.daily-screen' : '#daily'); await page.evaluate(() => document.fonts.ready);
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
    const numFmtT = (n, k) => k === 'god' ? n + '.' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
    const nameIn = async (p, name) => { await p.waitForSelector('#app[data-v="name"]'); await p.fill('#dlname', name); await p.click('#dlform [type="submit"]'); };
    // Rješenje za test čita se iz serverske jezgre (igraču zadatak dolazi bez odgovora)
    const solve = async (page, n, i) => {
      const t = page.__core.tasksFor(n)[i], rv = srv.reveal(t, n, i);
      if (t.k === 'who') { for (let c = 2; c <= 4; c++) { await page.click(G + '[data-dl="clue"]'); await page.waitForSelector(G + '.whoq li:nth-child(' + c + '):not(.hold)');
        // novi trag mora se i vidjeti (prije v204 poskok mu je ostavio prozirnost 0 do sljedećeg crtanja ekrana)
        await page.waitForFunction((c) => { const l = document.querySelector('#app .whoq li:nth-child(' + c + ')'); return l && +getComputedStyle(l).opacity > 0.95; }, c, { timeout: 3000 }).catch(async () => {
          throw new Error('trag ' + c + ' se ne vidi: ' + await page.evaluate((c) => { const l = document.querySelector('#app .whoq li:nth-child(' + c + ')'); return l.className + ' opacity ' + getComputedStyle(l).opacity; }, c)); }); } }
      await fits(page, t.k);
      // mjerilo se ne nasljeđuje sa sitnije povratne informacije (Safari bez focusout-a na dodir gumba ostajao je na ~0,44)
      if (t.k === 'link') { const z = await page.evaluate(() => parseFloat(document.getElementById('app').style.zoom || '1')); assert.ok(z > 0.7, 'Poveži nije smanjen zbog prethodnog ekrana: ' + z);
        for (let l = 0; l < 4; l++) { await page.click(G + '[data-ll="' + l + '"]'); await page.click(G + '[data-lr="' + rv.R[l] + '"]'); } await page.click(G + '[data-dl="check"]'); }
      else if (t.k === 'num') {
        // Krčmareva procjena: promašaj (strelica i blizina sa servera), zatim pogodak iz drugog pokušaja
        const typ = async (g) => { for (const c of String(g)) await page.click('#app [data-dl="nk"][data-k="' + c + '"]'); await page.click('#app [data-dl="nk"][data-k="ok"]'); };
        const wrong = t.nk === 'god' ? rv.a - 40 : rv.a * 3 + 7;
        await typ(wrong); await page.waitForSelector('#app .nm-try');
        assert.equal(await page.textContent('#app .nm-try'), numFmtT(wrong, t.nk) + ' ' + (wrong < rv.a ? '⬆️' : '⬇️') + '🧊');
        await fits(page, 'procjena nakon pokušaja');
        await typ(rv.a);
      }
      else if (t.k === 'order') { for (const j of rv.seq) await page.click(G + '[data-dl="ord"][data-i="' + j + '"]'); await page.click(G + '[data-dl="check"]'); }
      else await page.click(G + '[data-dl="opt"][data-i="' + rv.a + '"]');
      await page.waitForSelector('#app[data-v="fb"]'); await fits(page, 'povratna informacija ' + t.k);
      return t;
    };

    for (const vp of [{ width: 390, height: 664 }, { width: 320, height: 553 }]) {
      // na 320 px umjesto prvog dana ide 4. dan (Krčmareva procjena), da test ne traje dulje
      for (const day of vp.width === 390 ? ['2026-12-06', '2026-12-07', '2026-12-08'] : ['2026-12-07', '2026-12-08', '2026-12-09']) await step(vp.width + ' px, ' + day, async () => {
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
        await p.click(G + '[data-dl="go"]');
        let first, num = null;
        for (let i = 0; i < 5; i++) {
          await p.waitForSelector('#app[data-v="task"]');
          const task = await solve(p, n, i); if (!i) first = task; if (task.k === 'num') num = task;
          await p.click(i < 4 ? G + '[data-dl="next"]' : G + '[data-dl="res"]');
        }
        await p.waitForSelector('#app[data-v="res"]'); await p.waitForSelector('.dl-km .dl-lb.me'); await fits(p, 'rezultat');
        const sq = (await p.$$eval('.dl-md', (e) => e.map((x) => x.dataset.g))).map((g) => ['🟥', '🟨', '🟩'][g]).join('');
        // Tko sam ja? iz 4. traga je djelomično (🟨), sve ostalo točno
        assert.equal(sq, (first.k === 'who' ? '🟨' : '🟩') + '🟩🟩🟩🟩', 'rezultat ' + sq);
        // Moja krčma: samo ja (bez prijatelja), titula i napredak
        assert.ok((await p.textContent('.dl-lb.me')).includes('Tester ' + vp.width) && (await p.textContent('.dl-lb.me')).includes('Šegrt'));
        { const tl = await p.textContent('.dl-title'); assert.ok(tl.includes('Šegrt') && !/Još \d+/.test(tl), tl); }
        // titula: objašnjenje tek na dodir (oblačić), bez teksta ispod trake
        await p.click('.dl-title'); { const tp = await p.textContent('#dlTip'); assert.ok(/još \d+ do Perača vrčeva/.test(tp), tp); }
        assert.equal(await p.locator('#app [data-dl="share"], #app .dl-score, #app [data-dl="home"].btn').count(), 0, 'bez Podijeli, retka rezultata i tipke Početna');
        assert.equal(await p.locator('#dlcode').count(), 0, 'polje za kod je skriveno dok igrač ne zatraži');
        await p.click(G + '[data-dl="kp"][data-k="week"]'); await p.click(G + '[data-dl="kp"][data-k="all"]'); await fits(p, 'krčma');
        // Svi igrači: samo vlastiti položaj, bez ukupnog broja i tuđih nadimaka
        await p.evaluate(() => { document.querySelector('.dl-md-row').dataset.keep = '1'; });
        await p.click(G + '[data-dl="tab"][data-k="all"]'); await p.waitForSelector('.dl-stats');
        assert.equal(await p.getAttribute('.dl-md-row', 'data-keep'), '1', 'promjena kartice ne crta vrh ponovno');
        { const st = await p.textContent('.dl-stats'); assert.ok(st.includes('1.Danas') && st.includes('1.Ukupno'), st); }
        assert.ok(!/\d\s*igrač/.test(await p.textContent('.dl-panel')), 'nema broja igrača');
        // dodir na zadatak: pitanje i točan odgovor; ponovni dodir zatvara oblačić
        await p.click('.dl-pr >> nth=1'); { const tp = await p.textContent('#dlTip'); assert.ok(tp.includes('✓ '), tp); }
        await p.click('.dl-pr >> nth=1'); assert.equal(await p.locator('#dlTip').count(), 0, 'drugi dodir zatvara oblačić');
        await p.click('.dl-title'); await p.clock.runFor(10000); assert.equal(await p.locator('#dlTip').count(), 0, 'oblačić nestaje sam');
        await fits(p, 'svi igrači');
        // jedna tipka Pozovi prijatelje: izbor pozivnice ili koda; pozivnica nosi i današnji rezultat
        await p.click(G + '[data-dl="tab"][data-k="krcma"]'); await p.click(G + '[data-dl="invmenu"]'); await p.click(G + '[data-dl="invite"]');
        await p.waitForFunction(() => window.__shared.length > 0);
        const shared = await p.evaluate(() => window.__shared[0] || '');
        assert.ok(shared.startsWith('Trivia Tavern · Dnevna tura #' + n + '\n'), shared);
        assert.ok(shared.includes(sq + ' ' + (first.k === 'who' ? 4 : 5) + '/5') && shared.includes('🔥 1') && !shared.includes('/1\n') && /http:\/\/game\.test\/#krcma-[A-Z2-9]{8}$/.test(shared), shared);
        // Krčmareva procjena: u pozivnici samo trag (strelice i 🎯), bez brojeva
        if (num) assert.ok(shared.includes('🎯 Procjena: ' + ((num.nk === 'god' ? num.a - 40 : num.a * 3 + 7) < num.a ? '⬆️' : '⬇️') + '🎯\n') && !shared.includes(String(num.a)), shared);
        else assert.ok(!shared.includes('Procjena'), shared);
        // jedan pokušaj: nakon osvježavanja ostaje rezultat, nema ponovne igre
        await p.reload(); await p.waitForSelector('#daily');
        assert.ok((await p.textContent('#daily')).includes('Danas '), 'početni gumb pokazuje odigranu turu');
        // ulazak: ekran rezultata ne smije se pokazati s praznom krčmom pa popuniti (čeka se ploča)
        await p.evaluate(() => { window.__emptyBoard = 0; new MutationObserver(() => { if (document.querySelector('#app .dl-empty') && /Učitavam/.test(document.querySelector('#app .dl-empty').textContent)) window.__emptyBoard++; }).observe(document.body, { subtree: true, childList: true }); });
        await p.click('#daily'); await p.waitForSelector('#app[data-v="res"]'); await p.waitForSelector('#app .dl-km');
        assert.equal(await p.evaluate(() => window.__emptyBoard), 0, 'krčma se pokazala prazna pa popunila');
        assert.equal(await p.locator(G + '[data-dl="go"]').count(), 0);
        assert.equal(t.errors.length, 0, t.errors.join('|'));
        await t.ctx.close();
      });
    }

    // Istek vremena i nastavak nakon osvježavanja: vrijeme ne kreće ispočetka (dan 2 počinje emoji zagonetkom, 25 s)
    await step('istek vremena i nastavak', async () => {
      const t = await open('2026-12-07', { width: 390, height: 664 }), p = t.page;
      await p.click('#daily'); await nameIn(p, 'Spori'); await p.waitForSelector('#app[data-v="intro"]'); await p.click(G + '[data-dl="go"]'); await p.waitForSelector('#app[data-v="task"]');
      const T0 = await p.evaluate(() => Date.now()); await p.clock.runFor(10000);
      await p.reload(); await p.waitForSelector('#daily'); assert.ok((await p.textContent('#daily')).includes('Nastavi'), 'započeta tura');
      await p.click('#daily'); await p.waitForSelector('#app[data-v="task"]');
      // vrijeme teče i dok se stranica učitava (WebKit osvježava sporije), pa se uspoređuje sa stvarno proteklim
      const left = +(await p.textContent('#dlnum')), want = 25 - ((await p.evaluate(() => Date.now())) - T0) / 1000;
      assert.ok(want > 3 && Math.abs(left - want) <= 2, 'preostalo vrijeme se nastavlja: ' + left + ' (očekivano ~' + want.toFixed(1) + ')');
      await p.clock.runFor(left * 1000 + 2000);
      await p.waitForSelector('#app[data-v="fb"]'); assert.ok((await p.textContent('.dl-verdict')).includes('Vrijeme je isteklo'));
      // zatvorena aplikacija: server sam zaključi zadatak kojem je isteklo vrijeme
      await p.click(G + '[data-dl="next"]'); await p.waitForSelector('#app[data-v="task"]');
      await p.reload(); await p.waitForSelector('#daily'); await p.clock.runFor(60000);
      await p.click('#daily'); await p.waitForSelector('#app[data-v="ready"]');
      assert.equal(await p.locator('.dl-prog .g0').count(), 2, 'oba zadatka bez odgovora su 🟥');
      assert.equal(t.errors.length, 0, t.errors.join('|'));
      await t.ctx.close();
    });
    // Nova tura u ponoć: rezultat jučerašnje ture zamjenjuje se novom turom, serija ostaje
    await step('nova tura u ponoć', async () => {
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
    });
    // Bez mreže: jasna poruka i ponovni pokušaj; promjena nadimka i brisanje podataka
    await step('bez mreže', async () => {
      const t = await open('2026-12-06', { width: 320, height: 553 }), p = t.page;
      t.net.down = true;
      await p.click('#daily'); await p.waitForSelector('#app[data-v="err"]'); await fits(p, 'bez mreže');
      assert.ok((await p.textContent('.dl')).includes('internet'));
      t.net.down = false;
      await p.click(G + '[data-dl="retry"]'); await nameIn(p, 'Mreža'); await p.waitForSelector('#app[data-v="intro"]');
      await t.ctx.close();
    });
    await step('nadimak i brisanje podataka', async () => {
      const core = new srv.DailyCore(new srv.MemoryStore(), undefined, DATA), sec = 'test-secret-zyxwvutsrqponml';
      core.now = () => Date.parse('2026-12-06T09:00:00+01:00');
      await core.handle('name', { sec, name: 'Stari' }); await core.handle('start', { sec });
      for (let i = 0; i < 5; i++) { await core.handle('answer', { sec, i, ans: -1 }); await core.handle('start', { sec }); }
      await core.handle('name', { sec: 'drugi-igrac-abcdefghijklmn', name: 'Isti' });
      // današnja tura je donijela novu titulu (22 → 30 bodova): proslava s krčmarovom rečenicom
      for (const r of core.store.runs.values()) r.pts = 8;
      for (const pl of core.store.players.values()) if (pl.name === 'Stari') pl.pts = 30;
      const t = await open('2026-12-06', { width: 320, height: 553 }, { core, sec }), p = t.page;
      await p.click('#daily'); await p.waitForSelector('#app[data-v="res"]'); await fits(p, 'rezultat 320');
      { const tl = await p.textContent('.dl-title.up'); assert.ok(tl.includes('Nova titula') && tl.includes('Perač vrčeva'), tl); assert.ok((await p.getAttribute('.dl-title.up', 'data-tip')).includes('Vrčevi nikad nisu bili čišći.')); }
      await p.click(G + '[data-dl="set"]'); await p.waitForSelector('#app[data-v="set"]'); await fits(p, 'postavke');
      await p.click(G + '[data-dl="rename"]'); await nameIn(p, 'isti'); await p.waitForSelector('#app[data-v="res"]');
      assert.ok((await p.textContent('.dl-foot')).includes('isti'), 'nadimci ne moraju biti jedinstveni');
      await p.click(G + '[data-dl="set"]'); await p.click(G + '[data-dl="rename"]'); await nameIn(p, 'Novi'); await p.waitForSelector('#app[data-v="res"]');
      assert.ok((await p.textContent('.dl-foot')).includes('Novi'));
      await p.click(G + '[data-dl="set"]'); await p.click(G + '[data-dl="forget"]'); await p.click(G + '[data-dl="forget0"]'); await p.waitForSelector('#app [data-dl="forget"]'); await p.click(G + '[data-dl="forget"]'); await p.click(G + '[data-dl="forget2"]'); await p.waitForSelector('#daily');
      assert.equal(await p.evaluate(() => localStorage.getItem('mz_daily_sec')), null);
      assert.ok(![...core.store.players.values()].some((r) => r.name === 'Novi'), 'igrač je obrisan sa servera');
      assert.equal(t.errors.length, 0, t.errors.join('|'));
      await t.ctx.close();
    });
    // Moja krčma: pozivnica poveznicom, prihvaćanje prije prve ture, kod upisan ručno, uklanjanje; postotak nakon zadatka
    await step('Moja krčma', async () => {
      const core = new srv.DailyCore(new srv.MemoryStore(), undefined, DATA), secA = 'krcma-ana-abcdefghijklmn', secC = 'krcma-cvita-abcdefghijkl';
      core.now = () => Date.parse('2026-12-06T09:00:00+01:00');
      await core.handle('name', { sec: secA, name: 'Ana' }); await core.handle('name', { sec: secC, name: 'Cvita' });
      const codeA = (await core.handle('invite', { sec: secA })).value.code, codeC = (await core.handle('invite', { sec: secC })).value.code;
      // Ana je već odigrala turu (prvi zadatak krivo): bit će duh prijatelja za šankom
      const tsA = core.tasksFor(1), anaPick = (tsA[0].a + 1) % tsA[0].o.length;
      await core.handle('start', { sec: secA });
      for (let i = 0; i < 5; i++) { const ta = tsA[i], rv = srv.reveal(ta, 1, i); if (i) await core.handle('start', { sec: secA });
        if (ta.k === 'num') { await core.handle('guess', { sec: secA, i, g: ta.a }); continue; }
        await core.handle('answer', { sec: secA, i, ans: i === 0 ? anaPick : ta.k === 'link' ? rv.R : ta.k === 'order' ? rv.seq : ta.a }); }
      // 20 igrača je već odgovorilo na prvi zadatak (5 točno): nakon njega se vidi „25 % je ovo znalo”
      const t0 = core.tasksFor(1)[0];
      for (let k = 0; k < 20; k++) { const sec = ('gost-' + k).padEnd(22, 'x'); await core.handle('name', { sec, name: 'Gost' }); await core.handle('start', { sec }); await core.handle('answer', { sec, i: 0, ans: k < 5 ? t0.a : (t0.a + 1) % t0.o.length }); }
      const t = await open('2026-12-06', { width: 320, height: 553 }, { core, hash: '#krcma-' + codeA }), p = t.page;
      await nameIn(p, 'Bruno');
      await p.waitForSelector('#app[data-v="inv"]'); await fits(p, 'pozivnica');
      assert.ok((await p.textContent('.dl-inv')).includes('Ana'));
      assert.equal(await p.evaluate(() => location.hash), '', 'kod nestaje iz adrese');
      await p.click(G + '[data-dl="invok"]'); await p.waitForSelector('#app[data-v="krcma"] .dl-km');
      assert.deepEqual((await p.$$eval('.dl-km .nm', (e) => e.map((x) => x.firstChild.textContent))).sort(), ['Ana', 'Bruno']);
      await fits(p, 'krčma prije ture');
      // kod upisan ručno (s razmakom i malim slovima)
      await p.click(G + '[data-dl="invmenu"]'); await p.fill('#dlcode', codeC.slice(0, 4).toLowerCase() + ' ' + codeC.slice(4)); await p.click('#dljoin [type="submit"]');
      await p.waitForSelector('#app[data-v="inv"]'); await p.click(G + '[data-dl="invok"]'); await p.waitForSelector('#app[data-v="krcma"]');
      await p.waitForFunction(() => document.querySelectorAll('.dl-km .dl-lb').length === 3);
      // uklanjanje: dodir na redak pa potvrda
      const cvita = await p.$$eval('.dl-km .dl-lb', (rows) => rows.find((r) => r.textContent.includes('Cvita')).dataset.id);
      await p.click('.dl-lb[data-id="' + cvita + '"]'); await p.click(G + '[data-dl="unf2"]');
      await p.waitForFunction(() => document.querySelectorAll('.dl-km .dl-lb').length === 2);
      // poziv: kopira se poveznica s kodom
      await p.click(G + '[data-dl="invmenu"]'); await p.click(G + '[data-dl="invite"]'); await p.waitForFunction(() => window.__shared.length > 0); await p.click(G + '[data-dl="invclose"]');
      assert.match(await p.evaluate(() => window.__shared[0]), /http:\/\/game\.test\/#krcma-[A-Z2-9]{8}$/);
      await p.click(G + '[data-dl="back"]'); await p.waitForSelector('#app[data-v="intro"]');
      // tura uz Anu (duh prijatelja): na uvodu je predložena, njezin odgovor stiže tek nakon mog
      // (bez ponovnog učitavanja: prihvaćanje pozivnice osvježi popis na uvodu)
      await p.waitForSelector('#app[data-v="intro"] .dl-gh-chip.on');
      assert.deepEqual(await p.$$eval('#app .dl-gh-chip', (e) => e.map((x) => x.textContent)), ['Ana', 'Sam']);
      assert.equal(await p.textContent('#app .dl-gh-chip.on'), 'Ana'); await fits(p, 'uvod s prijateljem');
      await p.click('#app [data-dl="go"]'); await p.waitForSelector('#app[data-v="task"]');
      assert.equal(await p.locator('#app .dl-ghw, #app .dl-gh-line').count(), 0, 'prijateljev odgovor se ne vidi prije mog');
      // tura: nakon prvog zadatka vidi se postotak s krčmarovim komentarom
      await solve(p, 1, 0);
      { const pc = await p.textContent('.dl-pct'); assert.ok(pc.startsWith('25 % je ovo znalo'), pc); }
      { const gl = await p.textContent('#app .dl-gh-line'); assert.ok(gl.startsWith('Ana 🟥') && gl.includes('Ana'), gl); }
      assert.equal(await p.locator('#app .rv-opts > .p-opt').nth(anaPick).locator('.dl-ghw').count(), 1, 'Anin lik stoji na njezinom odgovoru');
      for (let i = 1; i < 5; i++) { await p.click('#app [data-dl="next"]'); await p.waitForSelector('#app[data-v="task"]'); await solve(p, 1, i); assert.ok((await p.textContent('#app .dl-gh-line')).startsWith('Ana'), 'duh na zadatku ' + i); }
      await p.click('#app [data-dl="res"]'); await p.waitForSelector('#app[data-v="res"] .dl-duel'); await fits(p, 'rezultat s dvobojem');
      { const d = await p.textContent('#app .dl-duel'); assert.ok(/Ti \d+ : \d+ Ana/.test(d.replace(/\s+/g, ' ')), d); }
      // pozivnica nakon ture: dvoboj bez Anina imena
      await p.click(G + '[data-dl="invmenu"]'); await p.click(G + '[data-dl="invite"]'); await p.waitForFunction(() => window.__shared.length > 1);
      { const sh = await p.evaluate(() => window.__shared[window.__shared.length - 1]); assert.ok(/🍺 Dvoboj za šankom \d+:\d+\n/.test(sh) && !sh.includes('Ana'), sh); }
      // Ana vidi Bruna u svojoj krčmi
      const ka = (await core.handle('board', { sec: secA })).value.krcma.map((r) => r.name).sort();
      assert.deepEqual(ka, ['Ana', 'Bruno']);
      assert.equal(t.errors.length, 0, t.errors.join('|'));
      await t.ctx.close();
    });
    console.log(engine + ': dnevna tura (nadimak, 390 i 320 px, tri vrste dana, procjena, duh prijatelja, ljestvica, istek vremena, nastavak, ponoć, bez mreže, brisanje, dijeljenje, krčma)');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
