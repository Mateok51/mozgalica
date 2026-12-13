// Kratko pogrešna veličina prikaza (iPhone, osobito aplikacija s početnog zaslona pri povratku iz pozadine): na svakom ekranu
// preglednik na trenutak javi premalu širinu ili visinu (visualViewport), a zatim pravu, BEZ događaja resize. Ekran se mora
// sam vratiti na punu širinu i isto mjerilo; ni za vrijeme pogreške stupac ne smije biti uži od ~300 px.
// Prije v202 jedan takav trenutak ostavio je ekran u stupcu od ~120 px (tekst se lomio po riječ, dijelovi su se preklapali).
// Zajednički dio testova browser-viewport-glitch.cjs (mobitel, dnevna tura) i browser-viewport-glitch-tv.cjs (TV).
// Prolazi: početni ekran, izbornici i prozori postavki, predvorje (igrač i domaćin s mobitela, pozivnica, postavke igre, kategorije,
// mini igre), spajanje, izbornik u igri, prekid veze, sve vrste ekrana partije (sve mini igre, izazov vođi, piramida, prijestolje),
// sve faze dnevne ture.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');
let pw; try { pw = require('playwright'); } catch { pw = require('/workspace/trivia-browsers/node_modules/playwright'); }
const root = path.join(__dirname, '..'), engine = process.env.BROWSER || 'chromium';
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
// stranica s ugrađenim kodom i kukom za prikaz zadanog stanja igre (kao mobitel igrača 'me' ili kao TV)
let inlineHtml = require('./page-source.cjs').replace('  setInterval(tick, 100);', '  setInterval(tick, 100); window.testUI = (d, tv) => { PID = "me"; if (tv) { mode = "host"; tvV(d); } else { mode = "player"; applyState(d); } };' +
  ' window.testHost = (d) => { PID = "me"; mode = "hostp"; HOST_RS = "a".repeat(22); game = { view: () => d, priv: () => ({}), setOpt() {}, setBots() {}, start() {} }; applyState(d); };' +
  ' window.testConnecting = () => { mode = "player"; pcode = "CKWL"; S = null; PV = null; render(); };');
{ const scripts = [...inlineHtml.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map((x) => x[1]).filter((x) => x.trim()), hashes = inlineHtml.split('</head>')[0].match(/sha256-[A-Za-z0-9+/=]+/g);
  hashes.forEach((h, i) => { inlineHtml = inlineHtml.replace(h, 'sha256-' + crypto.createHash('sha256').update(scripts[i]).digest('base64')); }); }
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json' };
const API = 'https://trivia-tavern.chaos-ballad.workers.dev';
const G = ':not(.scene-ghost-box *):not(#modal-ghost *)';

module.exports = async (parts) => {
  const srv = await import('../server/daily.mjs');
  const DATA = new Function(fs.readFileSync(path.join(root, 'data', 'questions.js'), 'utf8') + ';return DATA')();
  const browser = await pw[engine].launch(engine === 'chromium' ? { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] } : {});
  const seen = [];
  try {
    const open = async (vp, opts = {}) => {
      const ctx = await browser.newContext({ viewport: vp, hasTouch: true }), page = await ctx.newPage(), errors = [];
      const core = new srv.DailyCore(new srv.MemoryStore(), undefined, DATA);
      page.on('pageerror', (e) => errors.push(e.message));
      await page.clock.install({ time: new Date((opts.day || '2026-12-08') + 'T10:00:00+01:00') });
      // lažna veličina visualViewport-a (0 = prava)
      await page.addInitScript(() => {
        window.__vvw = 0; window.__vvh = 0;
        const vv = window.visualViewport; if (!vv) return;
        const P = Object.getPrototypeOf(vv), dw = Object.getOwnPropertyDescriptor(P, 'width'), dh = Object.getOwnPropertyDescriptor(P, 'height');
        Object.defineProperty(vv, 'width', { get() { return window.__vvw || dw.get.call(vv); }, configurable: true });
        Object.defineProperty(vv, 'height', { get() { return window.__vvh || dh.get.call(vv); }, configurable: true });
      });
      await page.route('**/*', async (route) => {
        const req = route.request(), u = new URL(req.url());
        if (u.origin === API) {
          const head = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST' };
          if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: head });
          let t; try { t = await page.evaluate(() => Date.now()); } catch (e) { return route.abort().catch(() => {}); }
          core.now = () => t;
          const r = await core.handle(u.pathname.split('/').pop(), JSON.parse(req.postData() || '{}'));
          return route.fulfill({ status: r.status, headers: head, contentType: 'application/json', body: JSON.stringify(r.value) });
        }
        if (u.hostname !== 'game.test') return route.abort();
        const f = path.join(root, decodeURIComponent(u.pathname.slice(1)));
        return u.pathname === '/' ? route.fulfill({ body: opts.inline ? inlineHtml : html, contentType: 'text/html' }) : fs.existsSync(f) && fs.statSync(f).isFile() ? route.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : route.abort();
      });
      await page.goto('http://game.test/' + (opts.qs || '')); await page.waitForSelector('#app');
      return { page, ctx, errors };
    };
    const tick = (page, ms) => page.clock.runFor(ms);
    const state = (page) => page.evaluate(() => {
      const a = document.getElementById('app'), r = a.getBoundingClientRect(), bs = getComputedStyle(document.body);
      const fit = a.classList.contains('phone') || a.classList.contains('tv');
      const w0 = document.documentElement.clientWidth - parseFloat(bs.paddingLeft) - parseFloat(bs.paddingRight);
      const S = window.__dbg && window.__dbg.S;
      return { w: r.width, z: parseFloat(a.style.zoom || '1') || 1, fit, want: Math.min(a.classList.contains('tv') ? 1600 : 520, w0),
        key: (a.className.match(/\b(tv|phone)\b/) || [''])[0] + ':' + (a.dataset.v || (S ? S.s + ':' + S.ph : 'home')), vw: innerWidth };
    });
    const glitch = (page, w, h) => page.evaluate(([w, h]) => { window.__vvw = w; window.__vvh = h; window.visualViewport.dispatchEvent(new Event('resize')); dispatchEvent(new Event('resize')); }, [w, h]);
    const restore = (page) => page.evaluate(() => { window.__vvw = 0; window.__vvh = 0; });   // bez događaja, kao na iPhoneu
    // jedan ekran: premala širina, pa premala visina; nakon povratka puna širina i isto mjerilo kao nakon pravog resize
    const probe = async (page, name) => {
      const s0 = await state(page);
      await glitch(page, 150, 0); await tick(page, 520);
      const mid = await state(page);
      if (mid.fit && mid.key === s0.key) assert.ok(mid.w >= Math.min(300, mid.want) - 1, name + ': za vrijeme pogrešne širine stupac je ' + mid.w + ' px');
      await restore(page); await tick(page, 1250);
      const s1 = await state(page);
      if (s1.fit) assert.ok(s1.w >= s1.want - 2, name + ': nakon pogrešne širine ekran ostaje uzak (' + s1.w + ' < ' + s1.want + ')');
      await glitch(page, 0, 120); await tick(page, 520);
      await restore(page); await tick(page, 1250);
      const s2 = await state(page);
      // usporedba s mjerilom nakon pravog resize (isti ekran)
      await page.evaluate(() => dispatchEvent(new Event('resize'))); await tick(page, 520);
      const s3 = await state(page);
      if (s2.fit && s2.key === s3.key) assert.ok(Math.abs(s2.z - s3.z) < 0.03 && s2.w >= s2.want - 2, name + ': nakon pogrešne visine mjerilo ' + s2.z + ' umjesto ' + s3.z);
      seen.push(name);
    };

    // ---- početni ekran i izbornici ----
    if (parts.includes('home')) {
      const { page, ctx, errors } = await open({ width: 390, height: 844 });
      await page.waitForSelector('#play'); await probe(page, 'početni ekran');
      await page.click(G + '#play'); await tick(page, 500); await probe(page, 'izbornik Igraj s društvom');
      await page.click(G + '#join'); await tick(page, 500); await probe(page, 'pridruživanje');
      await page.click(G + '#back'); await tick(page, 500);
      await page.click(G + '#homeBack').catch(() => {}); await tick(page, 500);
      await page.click(G + '#settings'); await tick(page, 500); await probe(page, 'postavke');
      // prozori iz postavki
      for (const [open, close, name] of [['#homeDiagnostics', '#diagClose', 'pomoć s vezom'], ['#homeHaptics', '#hapticClose', 'vibracija'], ['#homeSeason', '#seasonClose', 'sezona']]) {
        await page.click(G + open); await tick(page, 500); await probe(page, 'postavke: ' + name + ' (prozor)');
        await page.click(close); await tick(page, 500);
      }
      await page.click(G + '#homeBack').catch(() => {}); await tick(page, 500);
      // Otvori sobu (bez servera javlja da radi samo online), zatim Igraj sam (lokalna partija s botovima)
      await page.click(G + '#play'); await tick(page, 500); await page.click(G + '#hostp'); await tick(page, 500); await probe(page, 'Otvori sobu');
      await page.goto('http://game.test/'); await page.waitForSelector('#play');
      await page.click(G + '#play'); await tick(page, 500); await page.click(G + '#demo'); await tick(page, 800); await probe(page, 'Igraj sam: prvi ekran');
      await tick(page, 6000); await probe(page, 'Igraj sam: nakon 6 s');
      assert.deepEqual(errors, []); await ctx.close();
    }

    // ---- sve vrste ekrana partije (mobitel i TV): stvarna stanja iz jezgre igre, redom kroz sve faze ----
    // Piramida: unaprijed zadan plan sa svih 10 mini igara, Tko sam ja?, emoji i izazovom vođi s okladom publike;
    // Prijestolje: kratka partija (prijestolje se ne igra uz zadan plan).
    const screens = [];
    for (const end of ['pyr', 'throne']) {
      const box = vm.createContext({ setTimeout: () => 0, clearTimeout() {}, console });
      const chal = ['sort', 'link', 'order', 'hilo', 'blitz', 'maj', 'uljez', 'est', 'god', 'svitak'];
      const plan = [{ t: 'intro', title: 'Runda 1', sub: '' }, { t: 'battle' }, { t: 'battle' }, { t: 'battle' }].concat(chal.flatMap(() => [{ t: 'challenge' }, { t: 'battle' }]), [{ t: 'finale' }]);
      const opts = end === 'pyr' ? { code: 'GLCH', noTv: true, end, plan, cfg: { chal, qv: { who: 1, emoji: 1 } } } : { code: 'GLCH', noTv: true, end, len: 'brza', cfg: { chal: ['est'] } };
      vm.runInContext(require('./engine-source.cjs') + '\nthis.game=createGame(' + JSON.stringify(opts) + ');', box);
      const g = box.game, ids = ['me', 'b', 'c', 'd'];
      ['Mateo', 'Anastazija', 'Ivo', 'Luka'].forEach((n, i) => g.addPlayer(ids[i], n, i, false));
      const seenK = new Set(); let duel = 0;
      const keep = (k) => { if (seenK.has(k)) return; seenK.add(k); screens.push({ k: end + ' ' + k, v: JSON.parse(JSON.stringify(Object.assign(g.view(), { pv: g.priv('me') || {} }))) }); };
      keep('lobby');   // predvorje (igrač čeka, TV s kodom)
      g.start();
      for (let i = 0; i < 600; i++) {
        const v = g.view(), S = g._G;
        keep(v.ph + (S.qv && !S.inFinale && /^(howto|question|reveal)$/.test(v.ph) ? ':' + S.qv : '') + (S.inFinale ? ':finale' : ''));
        if (v.ph === 'final') break;
        if (v.ph === 'reveal' && !duel && !S.inFinale) { duel = 1; g._p('c').score = 10; g._p('b').score = 2000; S.lc = { id: 77, a: 'c', b: 'b', st: 'o', sa: 150, sb: 300, g: 150 }; keep('reveal:izazov'); g.pactAction('c', { k: 'krCh', yes: true, id: 77 }); }
        if (v.ph === 'duelIntro' && S.du && S.du.bet) { keep('duelIntro:oklada'); g.setInput('me', { s: S.s, o: 'c' }); keep('duelIntro:okladaDana'); }
        // Zapečaćeni svitak: i ekrani nakon prvog i drugog pečata (tekst se odmotava, mijenja se visina)
        if (v.ph === 'svitak' && S.sv) { g.setInput('me', { s: S.s, i: 0, c: S.sv.l[0].a }); keep('svitak:pecat2'); g.setInput('me', { s: S.s, i: 1, c: (S.sv.l[1].a + 1) % 4 }); keep('svitak:zadnji'); }
        if (v.ph === 'rope' && S.du) { keep('rope'); g.setInput('c', { s: S.s, r: S.rp.list.map((x) => x[1]), p: 1 }); }
        g._endPhase();
      }
      g.stop();
    }
    assert.ok(screens.length >= 60, 'premalo vrsta ekrana: ' + screens.length);
    // mobitel uspravno, najmanji mobitel (iPhone SE), TV i mobitel položeno (vlastiti put u fitScreen: najmanje mjerilo i pomicanje)
    const views = { phone: ['mobitel ', { width: 390, height: 844 }, false], tv: ['TV ', { width: 1280, height: 720 }, true], land: ['položeno ', { width: 844, height: 390 }, false], small: ['mali mobitel ', { width: 320, height: 568 }, false] };
    for (const [label, vp, tv] of Object.keys(views).filter((k) => parts.includes(k)).map((k) => views[k])) {
      const { page, ctx, errors } = await open(vp, { inline: true });
      for (const sc of screens) {
        await page.evaluate(([d, tv]) => { d.ms = d.dur || 10000; window.testUI(d, tv); }, [sc.v, tv]); await tick(page, 500);
        await probe(page, label + sc.k);
      }
      assert.deepEqual(errors, []); await ctx.close();
    }

    // ---- predvorje domaćina s mobitela, spajanje, izbornik u igri, prekid veze (prozori nad ekranom) ----
    if (parts.includes('extra')) {
      for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
        const { page, ctx, errors } = await open(vp, { inline: true }), L = (n) => (vp.width === 320 ? 'mali mobitel: ' : '') + n;
        const lobby = screens.find((x) => x.k === 'pyr lobby').v, question = screens.find((x) => x.k === 'pyr question').v;
        await page.evaluate(() => window.testConnecting()); await tick(page, 500); await probe(page, L('spajanje'));
        await page.evaluate((d) => window.testHost(d), lobby); await page.waitForSelector('#app #lobInv'); await tick(page, 500); await probe(page, L('predvorje domaćina'));
        await page.click(G + '#lobInv'); await page.waitForSelector('#invModal'); await tick(page, 500); await probe(page, L('predvorje: pozivnica (prozor)'));
        await page.click('#invClose'); await tick(page, 500);
        await page.click(G + '#lobSettings'); await tick(page, 500); await probe(page, L('predvorje: postavke igre'));
        for (const [open, close, name] of [['#catOpen', '#catDone', 'kategorije'], ['#mgOpen', '#mgDone', 'mini igre']]) {
          await page.click(G + open); await tick(page, 500); await probe(page, L('predvorje: ' + name + ' (prozor)'));
          await page.click(close); await tick(page, 500);
        }
        // dugo vrijeme: pitanje ne smije isteći usred provjera (ekran bi se promijenio)
        await page.evaluate((d) => { d.dur = d.ms = 600000; window.testUI(d); }, question); await page.waitForSelector('#app #meMenu'); await tick(page, 500);
        await page.click(G + '#meMenu'); await page.waitForSelector('#gameMenuModal #gmLeave'); await tick(page, 500); await probe(page, L('izbornik u igri (prozor)'));
        await page.click('#gmLeave'); await page.waitForSelector('#gmNo'); await tick(page, 300); await probe(page, L('izbornik u igri: potvrda izlaza'));
        await page.click('#gmNo'); await page.click('#gmClose'); await tick(page, 500);
        await page.evaluate(() => dispatchEvent(new Event('offline'))); await tick(page, 600); await probe(page, L('prekid veze'));
        await page.click(G + '#connectionDiagnostics'); await page.waitForSelector('#diagModal'); await tick(page, 500); await probe(page, L('prekid veze: pomoć s vezom (prozor)'));
        await page.click('#diagClose'); await tick(page, 500);
        assert.deepEqual(errors, []); await ctx.close();
      }
    }

    // ---- dnevna tura: nadimak, uvod, zadatak, povratna informacija, rezultat, Moja krčma, pozivnica, postavke ----
    if (parts.includes('daily')) {
      const { page, ctx, errors } = await open({ width: 390, height: 844 });
      await page.waitForSelector('#daily'); await page.click('#daily');
      await page.waitForSelector('#app[data-v="name"]'); await probe(page, 'dnevna: nadimak');
      await page.fill('#dlname', 'Tester'); await page.click(G + '#dlform [type="submit"]');
      await page.waitForSelector('#app[data-v="intro"]'); await probe(page, 'dnevna: uvod');
      // Moja krčma prije ture (ekran sa snimke s iPhonea)
      await page.click(G + '[data-dl="krcma"]'); await page.waitForSelector('#app[data-v="krcma"]'); await tick(page, 800); await probe(page, 'dnevna: Moja krčma');
      for (const k of ['week', 'all']) { await page.click(G + '[data-dl="kp"][data-k="' + k + '"]').catch(() => {}); await tick(page, 600); }
      await probe(page, 'dnevna: Moja krčma (ukupno)');
      await page.click(G + '[data-dl="back"]'); await page.waitForSelector('#app[data-v="intro"]');
      await page.click(G + '[data-dl="go"]'); await page.waitForSelector('#app[data-v="task"]'); await probe(page, 'dnevna: zadatak');
      // pusti da istekne vrijeme: povratna informacija bez odgovora
      for (let i = 0; i < 5; i++) {
        await page.waitForSelector('#app[data-v="task"]'); await tick(page, 70000);
        await page.waitForSelector('#app[data-v="fb"]'); if (!i) await probe(page, 'dnevna: povratna informacija');
        await page.click(G + (i < 4 ? '[data-dl="next"]' : '[data-dl="res"]'));
      }
      await page.waitForSelector('#app[data-v="res"]'); await tick(page, 1500); await probe(page, 'dnevna: rezultat');
      await page.click(G + '[data-dl="tab"][data-k="krcma"]').catch(() => {}); await tick(page, 600);
      await page.click(G + '[data-dl="invmenu"]'); await tick(page, 600); await probe(page, 'dnevna: pozivnica (prozor)');
      await page.keyboard.press('Escape'); await page.click(G + '[data-dl="invclose"]').catch(() => {}); await tick(page, 600);
      await page.click(G + '[data-dl="set"]'); await page.waitForSelector('#app[data-v="set"]'); await probe(page, 'dnevna: postavke');
      assert.deepEqual(errors, []); await ctx.close();
    }
    console.log(engine + ': ekran se vraća nakon pogrešne veličine prikaza (' + seen.length + ' ekrana): ' + seen.join(' · '));
  } finally { await browser.close(); }
};
