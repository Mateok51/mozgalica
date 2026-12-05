// Mobitel u pejzažu (iPhone ~750x340): gumbi odgovora ostaju upotrebljivi (nisu smanjeni zoomom na nekoliko piksela), a ekran se pomiče
// do zadnjeg odgovora. Model izgleda u pejzažu, ne pravi iOS.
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
    t:ph==='fq'?'Mjesec odbija Sunčevu svjetlost.':'Koja se osoba prva uputila na dugo putovanje automobilom?',
    o:ph==='fq'?['Točno','Netočno']:['Karl Benz','Henry Ford','Bertha Benz','Gottlieb Daimler'],a:2},
    dur:20000,startedAt:Date.now(),endsAt:Date.now()+20000,ev:[]});
  const result = JSON.parse(JSON.stringify(game.view())); game.stop(); return result;
}
(async () => {
  const browser = await pw[engine].launch(engine === 'chromium' ? { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] } : {});
  try {
    for (const [W, H] of [[750, 340], [667, 375], [844, 390]]) {
      const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: pw.devices['iPhone 13'].userAgent });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.hostname !== 'game.test') return r.abort(); return u.pathname === '/' ? r.fulfill({ body: html, contentType: 'text/html' }) : r.fulfill({ path: path.join(root, u.pathname.slice(1)) }); });
      await page.addInitScript(() => localStorage.setItem('mz_pid', 'one'));
      await page.goto('http://game.test/');
      await page.evaluate((d) => window.testUI(d), state('question'));
      await page.waitForTimeout(900);
      const m = await page.evaluate(() => {
        const a = document.querySelector('#app'), o = [...document.querySelectorAll('.p-opt')];
        const minH = Math.min(...o.map((e) => e.getBoundingClientRect().height));
        a.scrollTop = 1e5;
        const last = o[o.length - 1].getBoundingClientRect();
        return { minH, reachable: last.bottom <= innerHeight + 1 && last.top >= 0, n: o.length };
      });
      assert.equal(m.n, 4);
      assert.ok(m.minH >= 36, W + 'x' + H + ': gumb odgovora previše mali: ' + m.minH);
      assert.ok(m.reachable, W + 'x' + H + ': zadnji odgovor nije dohvatljiv pomicanjem');
      // glasanje za kategoriju: vrata moraju biti dovoljno velika za dodir
      const vote = state('question'); vote.ph = 'vote'; vote.cats = ['Hrvatski običaji i baština', 'Bajke i dječje priče', 'Moda', 'Biljke i priroda']; vote.cw = -1; delete vote.q;
      await page.evaluate((d) => window.testUI(d), vote);
      await page.waitForTimeout(900);
      const doors = await page.evaluate(() => [...document.querySelectorAll('.door-btn')].map((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }));
      assert.equal(doors.length, 4);
      for (const [w, h] of doors) assert.ok(w >= 44 && h >= 60, W + 'x' + H + ': vrata premala ' + Math.round(w) + 'x' + Math.round(h));
      assert.deepEqual(errors, []);
      await context.close();
    }
    console.log('landscape phone ok');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
