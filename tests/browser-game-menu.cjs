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
html = html.replace(anchor, anchor + ' window.testUI=(d,tv)=>{if(tv){mode="host";tvV(d);}else{mode="player";applyState(d);}}; window.testConnecting=()=>{mode="player";pcode="CKWL";S=null;PV=null;render();}; window.testHostLobby=(d)=>{mode="hostp";applyState(d);}; window.testReset=()=>reset();');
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
    // izbornik igre je kratak (odluka korisnika, v173): bez pomoći s vezom i bez teme; obje su u Postavkama na početnom ekranu
    // sigurna radnja prva i u fokusu, izlaz zadnji (uobičajeno u igrama)
    assert.deepEqual(await page.locator('#gameMenuModal button').evaluateAll((bs) => bs.map((b) => b.id)), ['gmClose', 'gmMusic', 'gmLeave']);
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'gmClose');
    await page.locator('#gmClose').click();
    assert.equal(await page.locator('#gameMenuModal').count(), 0);
    // dodir izvan prozora zatvara izbornik
    await page.locator('#meMenu').click();
    await page.waitForSelector('#gameMenuModal #gmLeave');
    await page.mouse.click(8, 650);
    await page.waitForFunction(() => !document.getElementById('gameMenuModal'));
    assert.equal(await page.locator('#gameMenuModal').count(), 0);
    assert.equal(await page.locator('#meMenu').count(), 1, 'ostaje u igri');
    // "Ostani u igri" na potvrdi vraća na izbornik
    await page.locator('#meMenu').click();
    await page.locator('#gmLeave').click();
    assert.deepEqual(await page.locator('#gameMenuModal button').evaluateAll((bs) => bs.map((b) => b.id)), ['gmNo', 'gmYes'], 'potvrda: ostanak prvi, izlaz zadnji');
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
    // tipka/gesta „natrag”: u igri otvara izbornik, drugi put ga zatvara, a stranica ostaje
    await page.evaluate((d) => window.testUI(d), state('question'));
    await page.waitForSelector('#meMenu');
    await page.locator('#app .p-q, #app .q-text').first().click({ force: true }).catch(() => {});
    await page.goBack(); await page.waitForSelector('#gameMenuModal #gmClose');
    await page.goBack(); await page.waitForFunction(() => !document.getElementById('gameMenuModal'));
    assert.equal(await page.locator('#meMenu').count(), 1, 'natrag ne napušta igru');
    assert.match(page.url(), /game\.test/);
    // domaćin u predvorju s igračima: „Izađi” traži potvrdu (soba se zatvara za sve)
    await page.evaluate((d) => window.testHostLobby(d), state('lobby'));
    await page.waitForSelector('#app #leave');
    await page.locator('#app #leave').click();
    await page.waitForSelector('#gameMenuModal #gmYes');
    assert.match(await page.locator('#gameMenuModal h2').textContent(), /Zatvoriti sobu/);
    await page.locator('#gmNo').click();
    assert.equal(await page.locator('#gameMenuModal').count(), 0);
    assert.equal(await page.locator('#app #leave').count(), 1, 'ostaje u predvorju');
    await page.evaluate(() => window.testReset());
    // početni ekran: natrag iz podizbornika vraća na glavni izbornik
    await page.waitForSelector('#app #settings'); await page.locator('#app #settings').click();
    await page.waitForSelector('#app #homeBack');
    await page.goBack(); await page.waitForSelector('#app #settings');
    assert.equal(await page.locator('#app #homeBack').count(), 0);
    // glavni izbornik: prvi „natrag” samo javi poruku (igra se ne može zatvoriti iz koda, pa nema prozora s potvrdom)
    await page.goBack(); await page.waitForSelector('.exit-toast');
    assert.match(await page.locator('.exit-toast').textContent(), /još jednom/);
    assert.equal(await page.locator('.inv-modal:not(#modal-ghost *):not(.scene-ghost-box *):not(#modal-ghost)').count(), 0, 'bez prozora za izlaz');
    assert.match(page.url(), /game\.test/);
    assert.equal(await page.locator('#app #settings').count(), 1, 'ostaje na početnom ekranu');
    // nakon poruke čuvar se vraća: kasniji „natrag” opet samo javi poruku
    await page.waitForSelector('.exit-toast', { state: 'detached', timeout: 5000 });
    await page.waitForFunction(() => history.state && history.state.mzBack);
    // Pridruži se: Natrag vraća u izbornik „Igraj”, ne na prvi ekran
    await page.locator('#app #play').click(); await page.waitForSelector('#app #join');
    await page.locator('#app #join').click(); await page.waitForSelector('#app #back');
    await page.locator('#app #back').click(); await page.waitForSelector('#app #homeBack');
    assert.equal(await page.locator('#app #join').count(), 1, 'natrag u izbornik Igraj');
    // dva „natrag” zaredom na glavnom izborniku: drugi odmah napušta igru
    await page.locator('#app #homeBack').click(); await page.waitForSelector('#app #settings');
    await page.goBack(); await page.waitForSelector('.exit-toast');
    assert.deepEqual(errors, []);
    await page.goBack(); await page.waitForURL((u) => !/game\.test/.test(u.href), { timeout: 5000 });
    await context.close();
    console.log('game menu ok');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
