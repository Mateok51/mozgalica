// Isječak uz pitanje (YouTube, bez zvuka): player živi u sloju izvan #app i prati mjesto #clip-slot,
// pa se pri ponovnom iscrtavanju ne učitava ispočetka. YouTubeovo sučelje je izvan vidljivog okvira,
// a pokrivalo skriva početak i kraj. YouTube je ovdje zamijenjen lažnim playerom na istom originu
// (youtube-nocookie.com) koji govori isti postMessage protokol: onReady, stanje i vrijeme.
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
const PORTRAIT = { v: 'Ih7TPoCSCfo', s: 0, e: 10, r: 'p' };

// Lažni YouTube player: na 'listening' javi onReady, nakon 300 ms svira i svakih 100 ms šalje stanje i vrijeme.
const STUB = `<!DOCTYPE html><html><body style="margin:0;background:#000"><script>
const q = new URLSearchParams(location.search); let t = +q.get('start') || 0, st = -1, last = performance.now(), started = false;
window.cmds = []; window.born = Math.random();
function send(o) { parent.postMessage(JSON.stringify(Object.assign({ id: 1, channel: 'widget' }, o)), '*'); }
function tick() { const n = performance.now(); if (st === 1) t += (n - last) / 1000; last = n; send({ event: 'infoDelivery', info: { playerState: st, currentTime: t } }); }
function to(s) { tick(); st = s; last = performance.now(); send({ event: 'onStateChange', info: s }); }
addEventListener('message', (e) => {
  let m; try { m = JSON.parse(e.data); } catch (_) { return; }
  if (m.event === 'listening' && !started) { started = true; send({ event: 'onReady', info: null }); setTimeout(() => to(1), 300); setInterval(tick, 100); }
  if (m.event === 'command') { window.cmds.push(m.func); if (m.func === 'playVideo' && st !== 1) to(1); if (m.func === 'pauseVideo' && st === 1) to(2); }
  if (m.event === 'testPause') to(2);
});
<\/script></body></html>`;

function state(n, ph = 'clip', clip = PORTRAIT) {
  const box = vm.createContext({ setTimeout, clearTimeout });
  vm.runInContext(require('./engine-source.cjs') + '\nthis.game=createGame(' + JSON.stringify({ code: 'CLIP', noTv: true }) + ');', box);
  const g = box.game;
  g.addPlayer('one', 'Igrac', 7, false); g.addPlayer('two', 'Suigrac', 1, false);
  Object.assign(g._G, { ph, s: 5, q: { c: 'Film i TV', t: Q, o: ANSWERS, a: 0, clip }, qn: n, dur: 20000, startedAt: Date.now(), endsAt: Date.now() + 20000 });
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
    await p.route('**/*', (r) => {
      const u = new URL(r.request().url());
      if (u.hostname === 'www.youtube-nocookie.com' && u.pathname.startsWith('/embed/')) return r.fulfill({ body: STUB, contentType: 'text/html' });
      if (u.hostname !== 'game.test') return r.abort();
      const f = path.join(root, u.pathname.slice(1));
      return u.pathname === '/' ? r.fulfill({ body: html, contentType: 'text/html' }) : r.fulfill({ path: f });
    });
    await p.goto('http://game.test/');

    const info = () => p.evaluate(() => {
      const f = document.getElementById('clip-frame'), s = document.getElementById('clip-slot');
      if (!f) return null;
      const L = f.parentElement, lr = L.getBoundingClientRect(), fr = f.getBoundingClientRect(), sr = s && s.getBoundingClientRect();
      return { src: f.getAttribute('src'), n: f.dataset.n, inApp: !!f.closest('#app'), cls: L.className, slotCls: s && s.className, lr: [lr.left, lr.top, lr.width, lr.height], sr: sr && [sr.left, sr.top, sr.width, sr.height], fh: fr.height, fTop: fr.top - lr.top };
    });
    const player = () => p.frames().find((f) => f.url().includes('youtube-nocookie.com'));
    const waitCls = (c, ms) => p.waitForFunction((c) => { const f = document.getElementById('clip-frame'); return f && f.parentElement.classList.contains(c); }, c, { timeout: ms });

    // 1. Faza isječka: player je u sloju izvan #app, točno preko okvira; YouTube sučelje (64 px gore i dolje) je izvan vidljivog dijela.
    await p.evaluate((d) => testUI(d, false), state(7)); await p.waitForTimeout(200);
    let i = await info();
    assert.ok(i, 'isječak mora biti ugrađen u fazi isječka');
    assert.equal(i.inApp, false, 'player ne smije biti u #app (ponovno iscrtavanje bi ga učitalo ispočetka)');
    assert.match(i.src, /^https:\/\/www\.youtube-nocookie\.com\/embed\/Ih7TPoCSCfo\?/);
    assert.match(i.src, /start=0&end=13/, '2 s skrivenog početka + 10 s isječka');
    for (const k of ['mute=1', 'controls=0', 'enablejsapi=1', 'playsinline=1']) assert.ok(i.src.includes(k), k);
    assert.equal(i.n, '7');
    assert.match(i.slotCls, /\bportrait\b/, 'okomiti video dobiva okomit okvir');
    i.lr.forEach((v, k) => assert.ok(Math.abs(v - i.sr[k]) < 1.5, 'sloj mora stajati točno preko okvira: ' + i.lr + ' / ' + i.sr));
    assert.ok(i.sr[3] > i.sr[2] * 1.6, 'okomit okvir je viši nego širi');
    assert.ok(Math.abs(i.fTop + 64) < 1.5 && Math.abs(i.fh - (i.lr[3] + 128)) < 1.5, 'iframe je 64 px viši gore i dolje');
    assert.match(i.cls, /\bwait\b/, 'na početku je pokrivalo');
    assert.equal(await p.locator('.p-opt').count(), 0, 'odgovori se ne smiju prikazati uz isječak');
    await p.evaluate(() => { document.getElementById('clip-frame').__mark = 'kept'; });
    const born = await player().evaluate(() => window.born);

    // 2. Ponovno iscrtavanje za isto pitanje: isti iframe i isti učitani player (nije krenuo ispočetka).
    await p.evaluate((d) => testUI(d, false), state(7)); await p.waitForTimeout(300);
    assert.ok(await p.evaluate(() => document.getElementById('clip-frame').__mark === 'kept'), 'isti iframe pri ponovnom iscrtavanju');
    assert.equal(await player().evaluate(() => window.born), born, 'player se ne smije ponovno učitati');

    // 3. Pokrivalo nestaje tek kad video svira 2 s; pauza se poništava; na kraju se pokrivalo vraća.
    await p.evaluate((d) => testUI(d, false), state(10, 'clip', { v: 'Ih7TPoCSCfo', s: 0, e: 3, r: 'p' }));
    const t0 = Date.now();
    await waitCls('live', 5000);
    assert.ok(Date.now() - t0 >= 1900, 'otkrivanje tek nakon 2 s sviranja (YouTube tada skriva svoje gumbe)');
    assert.ok((await player().evaluate(() => window.cmds)).includes('mute'), 'player se utišava');
    await p.evaluate(() => document.getElementById('clip-frame').contentWindow.postMessage('{"event":"testPause"}', '*'));
    await p.waitForFunction(() => document.getElementById('clip-frame').parentElement.classList.contains('live'), null, { timeout: 1000 });
    await p.waitForTimeout(1200);
    assert.ok((await player().evaluate(() => window.cmds)).filter((c) => c === 'playVideo').length >= 2, 'nakon pauze isječak se ponovno pokreće');
    await waitCls('done', 6000);
    await player().waitForFunction(() => window.cmds.includes('pauseVideo'), null, { timeout: 2000 }); // na kraju se video zaustavlja ispod pokrivala

    // 4. Faza pitanja: isječak nestaje, odgovori se pokazuju.
    await p.evaluate((d) => testUI(d, false), state(10, 'question')); await p.waitForTimeout(300);
    assert.equal(await info(), null, 'isječak nestaje kad se otvore odgovori');
    assert.equal(await p.locator('.clip-layer').count(), 0, 'nema zaostalog sloja');
    assert.equal(await p.locator('.p-opt').count(), 4, 'odgovori su vidljivi u fazi pitanja');

    // 5. Novo pitanje (vodoravni video): novi isječak, okvir 16:9.
    await p.evaluate((d) => testUI(d, false), state(8, 'clip', { v: 'Ivo1JGv_eh4', s: 0, e: 10 })); await p.waitForTimeout(300);
    i = await info();
    assert.equal(i.n, '8', 'novo pitanje mora dobiti novi isječak');
    assert.doesNotMatch(i.slotCls, /portrait/);
    assert.ok(Math.abs(i.sr[2] / i.sr[3] - 16 / 9) < 0.05, 'vodoravni okvir je 16:9');

    // 6. Faza otkrivanja: nema isječka.
    const rv = state(8, 'reveal'); rv.cor = 0;
    await p.evaluate((d) => testUI(d, false), rv); await p.waitForTimeout(300);
    assert.equal(await info(), null, 'nema isječka u fazi otkrivanja');

    // 7. Igra s TV-om: isječak ide na TV, a telefon samo kaže da gleda ekran (bez iframea i bez odgovora).
    await p.evaluate((d) => testUI(d, true), state(9)); await p.waitForTimeout(300);
    i = await info();
    assert.ok(i, 'TV mora prikazati isječak u fazi isječka');
    i.lr.forEach((v, k) => assert.ok(Math.abs(v - i.sr[k]) < 1.5, 'na TV-u sloj stoji preko okvira'));
    const phoneTv = state(9); phoneTv.tvq = true;
    await p.evaluate((d) => testUI(d, false), phoneTv); await p.waitForTimeout(300);
    assert.equal(await info(), null, 'telefon uz TV ne prikazuje isječak');
    assert.ok((await p.locator('#app').innerText()).includes('Gledaj ekran'), 'telefon uz TV kaže da gleda ekran');

    console.log('clip: sloj izvan #app, skriveno YouTube sučelje, pokrivalo, pauza, kraj, zamjena i otkrivanje OK');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
