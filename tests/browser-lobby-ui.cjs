const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
// Test uses the real demo game, switching its rendering to host mode for invitation controls.
const html = require('./page-source.cjs')
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
  .replace('  setInterval(tick, 100);', '  setInterval(tick, 100); window.reviewHost=(solo)=>{mode="hostp";if(solo&&S){window.fullP=window.fullP||S.P;S.P=solo>0?S.P.slice(0,1):window.fullP;}phoneRender(true)};');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  try {
    for (const [width, height] of [[320,568], [360,640], [390,844]]) {
      const p = await browser.newPage({ viewport: { width, height } });
      await p.route('**/*', r => {
        const u = new URL(r.request().url());
        if (u.hostname !== 'game.test') return r.abort();
        const f = path.join(root, u.pathname === '/' ? 'index.html' : u.pathname.slice(1));
        return fs.existsSync(f) ? r.fulfill({ body: u.pathname === '/' ? html : fs.readFileSync(f), contentType: u.pathname === '/' ? 'text/html' : undefined }) : r.abort();
      });
      await p.goto('http://game.test/'); await p.locator('#play').click();await p.locator('#demo').click(); await p.waitForTimeout(300);
      await p.evaluate(() => reviewHost());
      await p.locator('#lobInv').click(); await p.locator('#invModal').waitFor(); await p.locator('#invClose').click();
      const base = await p.locator('#dstart').boundingBox();
      // sam u sobi (kao kad domaćin tek otvori sobu): kad svi likovi ne stanu, jedan od skrivenih mora vidljivo viriti
      await p.evaluate(() => reviewHost(1)); await p.locator('#lobAvatar').click(); await p.waitForTimeout(350);
      {
          const peek = await p.evaluate(() => {
            const g = document.querySelector('#app .av-grid'), b = g.getBoundingClientRect();
            const vis = [...g.querySelectorAll('.av-pick')].map((c) => { const r = c.getBoundingClientRect();
              const w = Math.max(0, Math.min(r.right, b.right) - Math.max(r.left, b.left)), h = Math.max(0, Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top));
              return (w * h) / (r.width * r.height); });
            return { hidden: vis.filter((v) => v < 0.98).length, peek: vis.some((v) => v > 0.2 && v < 0.98) };
          });
          if (peek.hidden && !peek.peek) throw Error(`More avatars exist but none peeks at ${width}x${height}: ${JSON.stringify(peek)}`);
      }
      await p.locator('#lobAvatar').click(); await p.waitForTimeout(350); await p.evaluate(() => reviewHost(-1));
      await p.locator('#lobSettings').click(); await p.waitForTimeout(350); const botIcon=p.locator('.lob-bots .tavern-bot');if(!(await botIcon.count())||!(await botIcon.evaluate(e=>e.complete&&e.naturalWidth>0)))throw Error('Bot icon missing');
      for (let i = 0; i < 3; i++) { const add = p.locator('[data-bots="1"]'); if (await add.isDisabled()) break; await add.click(); await p.waitForTimeout(100); }
      if (await p.locator('#lobSetOv').count()) assert.equal(await p.$eval('#lobSetOv', (e) => getComputedStyle(e).animationName), 'none', 'promjena broja botova ne ponavlja ulaz prozora (ekran ne potamni)');
      for (const label of await p.locator('.len-label').all()) {
        if (await label.evaluate(e => e.scrollWidth > e.clientWidth + 1)) throw Error('Duration label clipped');
      }
      for (const k of ['brza','std','duga']) { await p.locator(`[data-len="${k}"]`).scrollIntoViewIfNeeded(); await p.locator(`[data-len="${k}"]`).click(); if (await p.locator(`[data-len="${k}"]`).getAttribute('aria-checked') !== 'true') throw Error('Duration selection failed'); }
      for (const state of ['settings', 'avatar']) {
        if (state === 'avatar') { await p.locator('#lobSetDone').click(); await p.locator('#lobSetOv').waitFor({ state: 'detached' }); await p.locator('#lobAvatar').click(); await p.waitForTimeout(350); }
        if (state === 'avatar') {
          const portraits = await p.locator('.lob .av-pick .pick-img').evaluateAll(es => es.map(e => ({ width: e.offsetWidth, height: e.offsetHeight })));
          if (!portraits.length || portraits.some(r => Math.abs(r.width - r.height) > 1)) throw Error(`Avatar portrait distorted at ${width}: ${JSON.stringify(portraits)}`);
        }
        const data = await p.evaluate(() => {
          const rect = e => e.getBoundingClientRect(); const app = document.querySelector('#app');
          const controls = ['#lobInv','#lobAvatar','#lobSettings','#leave'].map(s => rect(document.querySelector(s)));
          // „Započni igru” stoji u toku ekrana ispod alata predvorja i ne smije prekriti okrugle tipke (glazba lijevo, zvuk desno)
          const st = rect(document.querySelector('#dstart')), round = ['#mute','#music'].map(s => rect(document.querySelector(s)));
          const startOk = st.top >= 0 && st.bottom <= innerHeight && round.every(r => st.right <= r.left || st.left >= r.right || st.bottom <= r.top || st.top >= r.bottom);
          return { zoom: +app.style.zoom, controls: controls.map(r => [r.top,r.bottom]), startOk, viewport: innerHeight, page: document.documentElement.scrollHeight, soundTop: rect(document.querySelector('#mute')).top };
        });
        const start = await p.locator('#dstart').boundingBox();
        if (Math.abs(start.height - base.height) > 1.5 || data.zoom < .995) throw Error(`Lobby controls resized: ${width} ${state} ${JSON.stringify(data)}`);
        if (data.page > height || !data.startOk || data.controls.some(([t,b]) => t < 0 || b > data.soundTop + 1)) throw Error(`Lobby controls offscreen: ${width} ${state}`);
      }
      console.log(width, 'lobby controls and invitation OK'); await p.close();
    }
  } finally { await browser.close(); }
})();
