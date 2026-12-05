// Pitanje sa slikom (Wikimedia Commons ili YouTube kadar): slika stoji iznad pitanja odmah s odgovorima,
// svi odgovori ostaju vidljivi i na malom mobitelu, TV prikazuje sliku, a telefon uz TV ne.
const { chromium } = require('playwright');
const vm = require('vm'), crypto = require('crypto'), path = require('path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
let html = require('./page-source.cjs');
html = html.replace('  setInterval(tick, 100);', '  setInterval(tick, 100); window.testUI=(d,tv)=>{if(tv){mode="host";tvV(d);}else{mode="player";applyState(d);}};');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map((x) => x[1]).filter((x) => x.trim());
const hashes = html.split('</head>')[0].match(/sha256-[A-Za-z0-9+/=]+/g);
hashes.forEach((h, i) => { html = html.replace(h, 'sha256-' + crypto.createHash('sha256').update(scripts[i]).digest('base64')); });
const Q = 'Iz kojeg je animiranog filma ovaj crveni lik?';
const ANSWERS = ['Izvrnuto obrnuto', 'Elementi', 'Duša', 'Crvena panda'];
const IMG = { v: 'Ivo1JGv_eh4', f: 'hq3' };

function state(n, ph = 'question', img = IMG) {
  const box = vm.createContext({ setTimeout, clearTimeout });
  vm.runInContext(require('./engine-source.cjs') + '\nthis.game=createGame(' + JSON.stringify({ code: 'QIMG', noTv: true }) + ');', box);
  const g = box.game;
  g.addPlayer('one', 'Igrac', 7, false); g.addPlayer('two', 'Suigrac', 1, false);
  const q = { c: 'Film i TV', t: Q, o: ANSWERS, a: 0 };
  if (img) q.img = img;
  Object.assign(g._G, { ph, s: 5, q, qn: n, dur: 20000, startedAt: Date.now(), endsAt: Date.now() + 20000 });
  const view = JSON.parse(JSON.stringify(g.view())); g.stop();
  view.q.n = n;
  return view;
}

(async () => {
  const engine = process.env.BROWSER === 'webkit' ? require('playwright').webkit : chromium; const browser = await engine.launch(process.env.BROWSER === 'webkit' ? {} : { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.on('pageerror', (e) => { throw e; });
    const asked = [];
    await p.addInitScript(() => { localStorage.setItem('mz_pid', 'one'); });
    await p.route('**/*', (r) => {
      const u = new URL(r.request().url());
      if (u.hostname === 'i.ytimg.com' || u.hostname === 'thumb.wikimedia.org') { asked.push(u.pathname); return r.fulfill({ path: path.join(root, 'icon-512.png'), contentType: 'image/png' }); }
      if (u.hostname !== 'game.test') return r.abort();
      return u.pathname === '/' ? r.fulfill({ body: html, contentType: 'text/html' }) : r.fulfill({ path: path.join(root, u.pathname.slice(1)) });
    });
    await p.goto('http://game.test/');
    const look = () => p.evaluate(() => {
      const box = document.querySelector('.q-img'), img = box && box.querySelector('img'), opts = [...document.querySelectorAll('.p-opt')];
      const r = box && box.getBoundingClientRect(), last = opts.length && opts[opts.length - 1].getBoundingClientRect();
      return { src: img && img.getAttribute('src'), loaded: !!(img && img.complete && img.naturalWidth), box: r && [r.width, r.height], opts: opts.length, lastBottom: last && last.bottom, vh: innerHeight, frame: document.querySelectorAll('iframe').length };
    });

    // 1. Pitanje: slika iznad pitanja odmah s 4 odgovora; kadar s YouTubeovog poslužitelja slika; bez iframea.
    await p.evaluate((d) => testUI(d, false), state(1)); await p.waitForTimeout(400);
    let i = await look();
    assert.equal(i.src, 'https://i.ytimg.com/vi/Ivo1JGv_eh4/hq3.jpg');
    assert.ok(i.loaded, 'slika se učitala');
    assert.equal(i.opts, 4, 'odgovori su odmah vidljivi');
    assert.equal(i.frame, 0, 'nema video playera');
    assert.ok(Math.abs(i.box[0] / i.box[1] - 16 / 9) < 0.03, 'okvir slike je 16:9');
    assert.ok(i.lastBottom <= i.vh, 'zadnji odgovor stane na ekran: ' + i.lastBottom + ' / ' + i.vh);
    assert.ok((await p.locator('.p-q').innerText()).includes('crveni lik'));

    // 2. Mali mobitel (360x640): slika se smanji, odgovori i dalje stanu.
    await p.setViewportSize({ width: 360, height: 640 });
    await p.evaluate((d) => testUI(d, false), state(1)); await p.waitForTimeout(300);
    i = await look();
    assert.ok(i.box[1] <= 640 * 0.26 + 1, 'slika je najviše 26% visine ekrana');
    assert.ok(i.lastBottom <= i.vh, 'zadnji odgovor stane na mali ekran: ' + i.lastBottom + ' / ' + i.vh);
    await p.setViewportSize({ width: 390, height: 844 });

    // 3. Otkrivanje odgovora: slika ostaje uz pitanje.
    const rv = state(1, 'reveal'); rv.cor = 0;
    await p.evaluate((d) => testUI(d, false), rv); await p.waitForTimeout(300);
    assert.equal((await look()).src, 'https://i.ytimg.com/vi/Ivo1JGv_eh4/hq3.jpg', 'slika ostaje pri otkrivanju');

    // 4. Obično pitanje bez slike i neispravan kadar: nema okvira slike.
    await p.evaluate((d) => testUI(d, false), state(2, 'question', null)); await p.waitForTimeout(300);
    assert.equal(await p.locator('.q-img').count(), 0, 'obično pitanje nema sliku');
    await p.evaluate((d) => testUI(d, false), state(3, 'question', { v: 'Ivo1JGv_eh4', f: '../x' })); await p.waitForTimeout(300);
    assert.equal(await p.locator('.q-img').count(), 0, 'neispravan kadar se ne prikazuje');
    await p.evaluate((d) => testUI(d, false), state(4, 'question', { v: 'bad id"><b', f: 'hq1' })); await p.waitForTimeout(300);
    assert.equal(await p.locator('.q-img').count(), 0, 'neispravan ID se ne prikazuje');

    // 5. Igra s TV-om: slika na TV-u, telefon uz TV je ne prikazuje.
    await p.setViewportSize({ width: 1280, height: 720 });
    await p.evaluate((d) => testUI(d, true), state(5)); await p.waitForTimeout(300);
    assert.equal(await p.locator('.q-img.tv img').getAttribute('src'), 'https://i.ytimg.com/vi/Ivo1JGv_eh4/hq3.jpg', 'TV prikazuje sliku');
    await p.setViewportSize({ width: 390, height: 844 });
    const phoneTv = state(5); phoneTv.tvq = true;
    await p.evaluate((d) => testUI(d, false), phoneTv); await p.waitForTimeout(300);
    assert.equal(await p.locator('.q-img').count(), 0, 'telefon uz TV ne prikazuje sliku');
    assert.ok(asked.every((x) => /^\/vi\/[A-Za-z0-9_-]{11}\/(hqdefault|hq[123]|sd[123]|maxres[123])\.jpg$/.test(x) || x.startsWith('/wikipedia/commons/thumb/')), 'traže se samo dopuštene slike: ' + asked);

    // 6. Commons slika: URL sličice od 960 px (posebni znakovi enkodirani) i potpis autora i licence.
    const cm = { cm: '7/7d/Aerial_view_of_Zlatni_rat_(Golden_Horn)_Beach_in_Bol,_Croatia_(48608813081).jpg', by: 'dronepicr', lic: 'CC BY 2.0' };
    await p.evaluate((d) => testUI(d, false), state(6, 'question', cm)); await p.waitForTimeout(400);
    i = await look();
    assert.equal(i.src, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7d/Aerial_view_of_Zlatni_rat_(Golden_Horn)_Beach_in_Bol%2C_Croatia_(48608813081).jpg/500px-Aerial_view_of_Zlatni_rat_(Golden_Horn)_Beach_in_Bol%2C_Croatia_(48608813081).jpg', 'mobitel dobiva malu sličicu (500 px)');
    assert.ok(i.loaded, 'Commons slika se učitala');
    assert.equal(await p.locator('.q-img-cr').innerText(), 'dronepicr · CC BY 2.0', 'potpis autora i licence');
    await p.evaluate((d) => testUI(d, false), state(7, 'question', { cm: '../x/evil.jpg', by: 'x', lic: 'CC0' })); await p.waitForTimeout(300);
    assert.equal(await p.locator('.q-img').count(), 0, 'neispravna Commons putanja se ne prikazuje');
    await p.evaluate((d) => testUI(d, false), state(8, 'question', { cm: '7/7d/a.jpg', by: '<b>x</b>', lic: 'CC0' })); await p.waitForTimeout(300);
    assert.equal(await p.locator('.q-img-cr b').count(), 0, 'autor se prikazuje kao tekst, ne HTML');
    await p.evaluate((d) => testUI(d, true), state(9, 'question', cm)); await p.waitForTimeout(300);
    assert.match(await p.locator('.q-img.tv img').getAttribute('src'), /\/960px-Aerial_view_of_Zlatni_rat/, 'TV dobiva veću sličicu (960 px)');

    // 7. SVG (zastava): sličica je PNG koji Commons pretvara iz SVG-a, okvir 3:2 s cijelom slikom, bez potpisa za javnu domenu
    await p.evaluate((d) => testUI(d, false), state(10, 'question', { cm: '8/80/Flag_of_Croatia.svg', by: '', lic: 'Public domain', fit: 'contain' })); await p.waitForTimeout(300);
    assert.equal(await p.locator('.q-img.contain img').getAttribute('src'), 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/80/Flag_of_Croatia.svg/500px-Flag_of_Croatia.svg.png', 'SVG ide kao PNG sličica');
    const fb = await p.locator('.q-img.contain').boundingBox();
    assert.ok(Math.abs(fb.width / fb.height - 1.5) < 0.03, 'okvir zastave je 3:2');
    assert.equal(await p.locator('.q-img-cr').count(), 0, 'javna domena nema potpisa');

    // 8. HD kadar iz videa (maxres2): dopušten i ide izravno s i.ytimg.com
    await p.evaluate((d) => testUI(d, false), state(11, 'question', { v: 'Ivo1JGv_eh4', f: 'maxres2' })); await p.waitForTimeout(300);
    assert.equal((await look()).src, 'https://i.ytimg.com/vi/Ivo1JGv_eh4/maxres2.jpg', 'HD kadar');
    assert.equal(await p.locator('.q-img img').getAttribute('style'), null, 'bez zooma nema stila');
    await p.evaluate((d) => testUI(d, false), state(12, 'question', { v: 'Ivo1JGv_eh4', f: 'maxres2', z: 1.34 })); await p.waitForTimeout(300);
    assert.equal(await p.locator('.q-img img').getAttribute('style'), 'transform:scale(1.34)', 'zoom skriva crne trake');
    await p.evaluate((d) => testUI(d, false), state(13, 'question', { v: 'Ivo1JGv_eh4', f: 'maxres2', z: '2);background:url(x' })); await p.waitForTimeout(300);
    assert.equal(await p.locator('.q-img img').getAttribute('style'), null, 'neispravan zoom se ignorira');

    // 9. Logotip: cijela slika na svijetloj podlozi (crni znak na prozirnoj pozadini mora se vidjeti); nepoznat fit se ignorira
    await p.evaluate((d) => testUI(d, false), state(14, 'question', { cm: 'f/fa/Apple_logo_black.svg', by: '', lic: 'Public domain', fit: 'logo' })); await p.waitForTimeout(300);
    assert.equal(await p.locator('.q-img.contain.logo').count(), 1, 'logotip ima okvir 3:2 i klasu logo');
    assert.equal(await p.locator('.q-img.logo').evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(244, 234, 210)', 'svijetla podloga logotipa');
    await p.evaluate((d) => testUI(d, false), state(15, 'question', { cm: 'f/fa/Apple_logo_black.svg', by: '', lic: 'Public domain', fit: 'x" onerror="alert(1)' })); await p.waitForTimeout(300);
    assert.equal(await p.locator('.q-img').getAttribute('class'), 'q-img', 'nepoznat fit nema klasu');

    console.log('qimg: slika uz pitanje, mali ekran, otkrivanje, bez slike, neispravni podaci, TV i Commons s potpisom OK');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
