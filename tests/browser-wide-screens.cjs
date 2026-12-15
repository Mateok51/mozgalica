// Tablet i računalo (v206): ekran mobitela se poveća koliko stane, na položenom tabletu i računalu pitanje je u dva stupca
// (pitanje lijevo, odgovori desno), zaglavlje nije odrezano, polica je u sredini, Započni igru nije traka od ruba do ruba,
// pozadina je zid od dasaka. Mobitel ostaje kakav je bio (bez omotača, bez povećanja). Model izgleda, ne pravi uređaji.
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
html = html.replace(anchor, anchor + ' window.testUI=(d)=>{PID="one";mode=d._mode||"player";applyState(d);};');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((s) => s.trim());
(html.split('</head>')[0].match(/sha256-[A-Za-z0-9+/=]+/g) || []).forEach((h, i) => {
  html = html.replace(h, 'sha256-' + crypto.createHash('sha256').update(scripts[i]).digest('base64'));
});
function state(ph, extra) {
  const context = vm.createContext({ setTimeout, clearTimeout });
  vm.runInContext(require('./engine-source.cjs') + '\nthis.game=createGame({code:"TEST"});', context);
  const game = context.game;
  [['one', 'Mateo', 7], ['two', 'Iva', 1], ['p3', 'Marko', 3], ['p4', 'Ana', 4]].forEach(([id, n, a]) => game.addPlayer(id, n, a, false));
  Object.assign(game._G, { ph, s: 5, q: { n: 1, c: 'Videoigre', t: 'Koja je tvrtka napravila igru Minecraft?', o: ['Mojang', 'Valve', 'Nintendo', 'Ubisoft'], a: 0 },
    dur: 20000, startedAt: Date.now(), endsAt: Date.now() + 20000, ev: [] });
  const d = JSON.parse(JSON.stringify(game.view())); game.stop();
  return Object.assign(d, extra || {});
}

(async () => {
  const browser = await pw[engine].launch(engine === 'chromium' && process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const errors = [];
  const open = async (w, h, d) => {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', (e) => errors.push(w + 'x' + h + ': ' + e.message));
    await page.addInitScript(() => { localStorage.setItem('mz_pid', 'one'); });
    await page.route('**/*', (r) => {
      const u = new URL(r.request().url());
      if (u.hostname !== 'game.test') return r.abort();
      if (u.pathname === '/') return r.fulfill({ body: html, contentType: 'text/html' });
      const f = path.join(root, decodeURIComponent(u.pathname.slice(1)));
      return f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ body: fs.readFileSync(f) }) : r.abort();
    });
    await page.goto('http://game.test/');
    await page.waitForTimeout(300);
    if (d) await page.evaluate((x) => window.testUI(x), d);
    await page.waitForTimeout(1000);
    return page;
  };
  const geo = (page) => page.evaluate(() => {
    const A = document.querySelector('#app'), r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
    const bw = [...A.querySelectorAll('.bar-row .bw')].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0);
    return { cls: A.className, zoom: parseFloat(A.style.zoom || '1'), app: r('#app'), q: r('#app .p-q'), opts: r('#app .p-opts'), me: r('#app .p-me'), main: !!A.querySelector('.q-main'),
      shelf: bw.length ? { l: Math.min(...bw.map((b) => b.left)), r: Math.max(...bw.map((b) => b.right)) } : null, start: r('#dstart'), W: innerWidth, H: innerHeight,
      bg: getComputedStyle(document.body).backgroundImage };
  });
  try {
    // položeni tablet i računala: dva stupca, ekran u sredini, zaglavlje i polica cijeli i u sredini
    for (const [w, h] of [[1366, 657], [1180, 746], [1920, 969]]) {
      const page = await open(w, h, state('question', { tvq: 0, ntv: 1 }));
      const g = await geo(page), tag = w + 'x' + h;
      assert.ok(g.cls.includes('two-col'), tag + ': ekran pitanja u dva stupca (' + g.cls + ')');
      assert.ok(g.q.r <= g.opts.l && g.q.b > g.opts.t && g.q.t < g.opts.b, tag + ': pitanje lijevo od odgovora, u istoj visini');
      assert.ok(g.q.w > 300 && g.opts.w > 300, tag + ': oba stupca široka');
      assert.ok(Math.abs(g.app.l - (g.W - g.app.r)) < 4, tag + ': ekran u sredini (' + g.app.l + ' / ' + (g.W - g.app.r) + ')');
      assert.ok(g.app.l >= 0 && g.app.r <= g.W, tag + ': ništa šire od prozora');
      assert.ok(g.opts.b <= g.H, tag + ': odgovori vidljivi bez pomicanja');
      assert.ok(g.me && g.me.t >= g.app.t - 20 && !g.cls.includes('fit-scroll'), tag + ': zaglavlje nije odrezano (' + JSON.stringify(g.me) + ', ' + g.cls + ')');
      assert.ok(g.shelf && Math.abs((g.shelf.l + g.shelf.r) / 2 - g.W / 2) < 24, tag + ': likovi na polici u sredini');
      assert.ok(g.bg.includes('bg-tv'), tag + ': pozadina je zid od dasaka (' + g.bg + ')');
      await page.close();
    }
    // tablet uspravno: jedan stupac, ali povećan (nije sitan stupac mobitela s praznim dnom)
    for (const [w, h] of [[820, 1106], [744, 1059]]) {
      const page = await open(w, h, state('question', { tvq: 0, ntv: 1 }));
      const g = await geo(page), tag = w + 'x' + h;
      assert.ok(!g.cls.includes('two-col') && !g.main, tag + ': uspravno jedan stupac');
      assert.ok(g.zoom >= 1.1 && g.app.w >= 570, tag + ': ekran povećan (' + g.zoom + ', ' + g.app.w + ')');
      assert.ok(g.app.r <= w && g.app.l >= 0, tag + ': ništa šire od prozora');
      assert.ok(g.me && g.me.t >= 0 && !g.cls.includes('fit-scroll'), tag + ': zaglavlje nije odrezano');
      await page.close();
    }
    // laptop, predvorje domaćina: Započni igru je tipka u sredini, ne traka od ruba do ruba
    {
      const page = await open(1366, 657, Object.assign(state('lobby'), { _mode: 'hostp' }));
      const g = await geo(page);
      assert.ok(g.start, 'predvorje ima Započni igru');
      assert.ok(g.start.w <= 380, 'Započni igru najviše ~340 px (' + g.start.w + ')');
      assert.ok(Math.abs(g.start.l - (g.W - g.start.r)) < 4, 'Započni igru u sredini');
      await page.close();
    }
    // mobitel: bez omotača, povećanja i dva stupca
    {
      const page = await open(390, 664, state('question', { tvq: 0, ntv: 1 }));
      const g = await geo(page);
      assert.ok(!g.main && !/(^|\s)(two-col|up)(\s|$)/.test(g.cls) && g.zoom <= 1, 'mobitel ostaje jedan stupac bez povećanja (' + g.cls + ', ' + g.zoom + ')');
      assert.ok(g.q.b <= g.opts.t, 'mobitel: pitanje iznad odgovora');
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log('browser-wide-screens: OK');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
