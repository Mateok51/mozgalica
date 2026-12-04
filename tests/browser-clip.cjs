// Isječak uz pitanje (YouTube, bez zvuka) na mobitelu u igri bez TV-a:
// iframe se pojavi za pitanje, ostaje isti element kad se igra ponovno iscrta za isto pitanje,
// zamijeni se za novo pitanje i nestane u fazi otkrivanja odgovora.
const { chromium } = require('playwright');
const fs = require('fs'), vm = require('vm'), crypto = require('crypto'), path = require('path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
let html = require('./page-source.cjs');
html = html.replace('  setInterval(tick, 100);', '  setInterval(tick, 100); window.testUI=(d,tv)=>{if(tv){mode="host";tvV(d);}else{mode="player";applyState(d);}};');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map((x) => x[1]).filter((x) => x.trim());
const hashes = html.split('</head>')[0].match(/sha256-[A-Za-z0-9+/=]+/g);
hashes.forEach((h, i) => { html = html.replace(h, 'sha256-' + crypto.createHash('sha256').update(scripts[i]).digest('base64')); });
const Q = 'Iz kojeg je filma ovaj kadar?';
const ANSWERS = ['Povratak u budućnost', 'Istjerivači duhova', 'Kratki spoj', 'Istraživači'];

function state(n, ph = 'clip') {
  const box = vm.createContext({ setTimeout, clearTimeout });
  vm.runInContext(require('./engine-source.cjs') + '\nthis.game=createGame(' + JSON.stringify({ code: 'CLIP', noTv: true }) + ');', box);
  const g = box.game;
  g.addPlayer('one', 'Igrac', 7, false); g.addPlayer('two', 'Suigrac', 1, false);
  Object.assign(g._G, { ph, s: 5, q: { c: 'Film i TV', t: Q, o: ANSWERS, a: 0, clip: { v: 'tZSELaw-mJM', s: 0, e: 10 } }, qn: n, dur: 20000, startedAt: Date.now(), endsAt: Date.now() + 20000 });
  const view = JSON.parse(JSON.stringify(g.view())); g.stop();
  view.q.n = n;
  return view;
}

(async () => {
  const engine = process.env.BROWSER === 'webkit' ? require('playwright').webkit : chromium; const browser = await engine.launch(process.env.BROWSER === 'webkit' ? {} : { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.on('pageerror', (e) => { throw e; });
    await p.addInitScript(() => { if (window.top === window) localStorage.setItem('mz_pid', 'one'); });
    await p.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.hostname !== 'game.test') return r.abort(); const f = path.join(root, u.pathname.slice(1)); return u.pathname === '/' ? r.fulfill({ body: html, contentType: 'text/html' }) : r.fulfill({ path: f }); });
    await p.goto('http://game.test/');

    const frameInfo = () => p.evaluate(() => { const f = document.getElementById('clip-frame'); return f ? { src: f.getAttribute('src') || f.src, n: f.dataset.n, connected: f.isConnected } : null; });
    const marker = () => p.evaluate(() => { const f = document.getElementById('clip-frame'); if (f) f.__mark = 'kept'; return !!f; });

    // 1. Faza isječka: iframe je ugrađen, bez zvuka, s rasponom 0 do 10 s; odgovora još nema.
    await p.evaluate((d) => testUI(d, false), state(7, 'clip')); await p.waitForTimeout(400);
    let info = await frameInfo();
    assert.ok(info, 'isječak mora biti ugrađen u fazi isječka');
    assert.match(info.src, /^https:\/\/www\.youtube-nocookie\.com\/embed\/tZSELaw-mJM\?/);
    assert.match(info.src, /start=0&end=10/);
    assert.match(info.src, /mute=1/);
    assert.equal(info.n, '7');
    assert.equal(await p.locator('.p-opt').count(), 0, 'odgovori se ne smiju prikazati uz isječak');
    await marker();

    // 2. Ponovno iscrtavanje za isto pitanje ne smije ponovno pokrenuti isječak.
    await p.evaluate((d) => testUI(d, false), state(7, 'clip')); await p.waitForTimeout(400);
    const kept = await p.evaluate(() => { const f = document.getElementById('clip-frame'); return f && f.__mark === 'kept'; });
    assert.ok(kept, 'isti iframe mora ostati isti element pri ponovnom iscrtavanju');

    // 3. Faza pitanja: isječak nestaje, odgovori se pokazuju.
    await p.evaluate((d) => testUI(d, false), state(7, 'question')); await p.waitForTimeout(400);
    assert.equal(await frameInfo(), null, 'isječak nestaje kad se otvore odgovori');
    assert.equal(await p.locator('.p-opt').count(), 4, 'odgovori su vidljivi u fazi pitanja');

    // 4. Novo pitanje u fazi isječka: novi isječak.
    await p.evaluate((d) => testUI(d, false), state(8, 'clip')); await p.waitForTimeout(400);
    info = await frameInfo();
    assert.equal(info.n, '8', 'novo pitanje mora dobiti novi isječak');

    // 5. Faza otkrivanja: nema isječka.
    const rv = state(8, 'reveal'); rv.cor = 0;
    await p.evaluate((d) => testUI(d, false), rv); await p.waitForTimeout(400);
    assert.equal(await frameInfo(), null, 'nema isječka u fazi otkrivanja');
    // 6. Igra s TV-om: isječak ide na TV, a telefon samo kaže da gleda ekran (bez iframea i bez odgovora).
    const tvClip = state(9, 'clip'); await p.evaluate((d) => testUI(d, true), tvClip); await p.waitForTimeout(400);
    assert.ok(await frameInfo(), 'TV mora prikazati isječak u fazi isječka');
    const phoneTv = state(9, 'clip'); phoneTv.tvq = true;
    await p.evaluate((d) => testUI(d, false), phoneTv); await p.waitForTimeout(400);
    assert.equal(await frameInfo(), null, 'telefon uz TV ne prikazuje isječak');
    assert.ok((await p.locator('#app').innerText()).includes('Gledaj ekran'), 'telefon uz TV kaže da gleda ekran');

    console.log('clip: isječak prije odgovora, ponovno iscrtavanje, odgovori bez isječka, zamjena i otkrivanje OK');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
