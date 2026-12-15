// Najmanji iPhone (visina do 560 px, npr. SE sa Safarijevim trakama): gumbi odgovora ne smiju biti sabijeni ispod ~38 px, a veći ekrani ostaju
// nepromijenjeni (traka s igračima i dalje se vidi). Model izgleda u WebKitu/Chromiumu, ne pravi iOS.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const pw = require('playwright');
const root = path.join(__dirname, '..');
const engine = process.env.BROWSER || 'chromium';
let html = require('./page-source.cjs');
const anchor = '  setInterval(tick, 100);';
assert.ok(html.includes(anchor));
html = html.replace(anchor, anchor + ' window.testUI=(d)=>{mode="player";applyState(d);};');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => s.trim());
(html.split('</head>')[0].match(/sha256-[A-Za-z0-9+/=]+/g) || []).forEach((h, i) => {
  html = html.replace(h, 'sha256-' + crypto.createHash('sha256').update(scripts[i]).digest('base64'));
});
function state(ph) {
  const context = vm.createContext({setTimeout, clearTimeout});
  vm.runInContext(require('./engine-source.cjs') + '\nthis.game=createGame({code:"TEST",noTv:true});', context);
  const game = context.game;
  [['one','Mateo'],['two','Ana'],['three','Iva']].forEach(([id,name], i) => game.addPlayer(id,name,i,false,i===0));
  Object.assign(game._G, {ph,s:5,inFinale:ph==='fq',q:{n:1,c:'Povijest',
    t:ph==='fq'?'Mjesec odbija Sunčevu svjetlost.':'Koja je britanska Netflixova miniserija iz 2025. o dječaku optuženom za ubojstvo vršnjakinje postala najgledanija?',
    o:ph==='fq'?['Točno','Netočno']:['Karl Benz','Henry Ford','Bertha Benz','Gottlieb Daimler'],a:2},
    dur:20000,startedAt:Date.now(),endsAt:Date.now()+20000,ev:[]});
  const result = JSON.parse(JSON.stringify(game.view())); game.stop(); return result;
}
(async () => {
  const browser = await pw[engine].launch(engine === 'chromium' ? { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] } : {});
  try {
    for (const [W, H, small] of [[375, 553, true], [390, 664, false]]) {
      const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: pw.devices['iPhone 13'].userAgent });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.hostname !== 'game.test') return r.abort(); return u.pathname === '/' ? r.fulfill({ body: html, contentType: 'text/html' }) : r.fulfill({ path: path.join(root, u.pathname.slice(1)) }); });
      await page.addInitScript(() => localStorage.setItem('mz_pid', 'one'));
      await page.goto('http://game.test/');
      await page.evaluate((d) => window.testUI(d), state('question'));
      await page.waitForSelector('.p-opt');
      await page.waitForTimeout(900);
      const m = await page.evaluate(() => {
        const o = [...document.querySelectorAll('.p-opt')], bar = document.querySelector('.bar-row'), w = document.querySelector('.waiting');
        return { minH: Math.min(...o.map((e) => e.getBoundingClientRect().height)), bar: !!bar && getComputedStyle(bar).display !== 'none', hint: !!w && getComputedStyle(w).display !== 'none' };
      });
      if (small) {
        assert.ok(m.minH >= 38, W + 'x' + H + ': gumbi odgovora sabijeni na ' + Math.round(m.minH) + ' px');
        assert.equal(m.bar, false, 'traka s igračima skrivena na najmanjem ekranu');
        assert.equal(m.hint, false, 'zadani savjet skriven na najmanjem ekranu');
      } else {
        assert.equal(m.bar, true, 'traka s igračima ostaje na većim ekranima');
        assert.equal(m.hint, false, 'savjet „Brže = više bodova” nije ispod odgovora ni na većim ekranima (v210)');
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
    console.log('small iphone ok');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
