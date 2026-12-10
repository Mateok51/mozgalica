// Izlaz iz igre u tijeku: dodir na svoje ime u zaglavlju otvara izbornik, a "Izađi" uz potvrdu vraća na početni ekran.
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
html = html.replace(anchor, anchor + ' window.testUI=(d,tv)=>{if(tv){mode="host";tvV(d);}else{mode="player";applyState(d);}}; window.testConnecting=()=>{mode="player";pcode="CKWL";S=null;PV=null;render();};');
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
    const context = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: pw.devices['iPhone 13'].userAgent });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.hostname !== 'game.test') return r.abort(); return u.pathname === '/' ? r.fulfill({ body: html, contentType: 'text/html' }) : r.fulfill({ path: path.join(root, u.pathname.slice(1)) }); });
    await page.addInitScript(() => localStorage.setItem('mz_pid', 'one'));
    await page.goto('http://game.test/');
    await page.evaluate((d) => window.testUI(d), state('question'));
    await page.waitForSelector('#meMenu');
    // "Natrag u igru" zatvara izbornik i ostaje u igri
    const hit = await page.evaluate(() => { const r = document.querySelector('#meMenu').getBoundingClientRect(); return r.height; });
    assert.ok(hit >= 44, 'dodirna površina izbornika premala: ' + Math.round(hit) + ' px');
    await page.locator('#meMenu').click();
    await page.waitForSelector('#gameMenuModal #gmLeave');
    // Tema se može isključiti i iz igre (igrač koji se pridružio preko QR-a nema početni zaslon)
    await page.locator('#gmTheme').click();
    await page.waitForSelector('#seasonModal [data-season-pref="off"]');
    assert.equal(await page.locator('#gameMenuModal').count(), 0, 'Izbornik se zatvara kad se otvori izbor teme');
    await page.locator('#seasonClose').click();
    assert.equal(await page.locator('#seasonModal').count(), 0);
    assert.equal(await page.locator('#meMenu').count(), 1, 'ostaje u igri');
    await page.locator('#meMenu').click();
    await page.waitForSelector('#gameMenuModal #gmLeave');
    await page.locator('#gmClose').click();
    assert.equal(await page.locator('#gameMenuModal').count(), 0);
    assert.equal(await page.locator('#meMenu').count(), 1, 'ostaje u igri');
    // "Ostani u igri" na potvrdi vraća na izbornik
    await page.locator('#meMenu').click();
    await page.locator('#gmLeave').click();
    await page.locator('#gmNo').click();
    await page.waitForSelector('#gmLeave');
    // izlaz uz potvrdu vraća na početni ekran
    await page.locator('#gmLeave').click();
    await page.locator('#gmYes').click();
    await page.waitForSelector('#play');
    assert.equal(await page.locator('#gameMenuModal').count(), 0);
    assert.equal(await page.locator('#meMenu').count(), 0);
    // zaglavljeni ekran "Spajam se…" (obnovljena soba bez odgovora): uvijek postoji izlaz na početni ekran
    await page.evaluate(() => window.testConnecting());
    await page.waitForSelector('text=Spajam se');
    await page.locator('#leave').click();
    await page.waitForSelector('#play');
    // domaćin na TV-u: isti izbornik na natpisu runde
    await page.evaluate((d) => window.testUI(d, true), state('question'));
    await page.waitForSelector('#meMenu');
    await page.locator('#meMenu').click();
    await page.waitForSelector('#gameMenuModal #gmLeave');
    assert.match(await page.locator('#gmLeave').textContent(), /Završi/);
    await page.locator('#gmClose').click();
    assert.deepEqual(errors, []);
    await context.close();
    console.log('game menu ok');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
