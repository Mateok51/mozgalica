// Početni zaslon: na mobitelu nema tipke za prikaz na TV-u, a solo igra jasno kaže da je solo.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const html = require('./page-source.cjs').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  try {
    for (const [name, opts, tv] of [
      ['mobitel 390', { viewport: { width: 390, height: 844 }, hasTouch: true }, false],
      ['mobitel 320', { viewport: { width: 320, height: 568 }, hasTouch: true }, false],
      ['računalo/TV', { viewport: { width: 1280, height: 720 } }, true],
    ]) {
      const ctx = await browser.newContext(opts), p = await ctx.newPage();
      await p.route('**/*', (r) => {
        const u = new URL(r.request().url());
        if (u.hostname !== 'game.test') return r.abort();
        const f = path.join(root, u.pathname === '/' ? 'index.html' : u.pathname.slice(1));
        return fs.existsSync(f) ? r.fulfill({ body: u.pathname === '/' ? html : fs.readFileSync(f), contentType: u.pathname === '/' ? 'text/html' : undefined }) : r.abort();
      });
      await p.goto('http://game.test/'); await p.locator('#demo').waitFor();
      assert.equal(await p.locator('#host').count(), tv ? 1 : 0, name + ': tipka za TV');
      const t = (await p.locator('#demo').innerText()).toLowerCase();
      assert.ok(t.includes('sam') && !t.includes('bot'), name + ': solo igra mora biti jasna: ' + t);
      await ctx.close();
    }
    console.log('home-actions: TV tipka samo na računalu/TV-u, solo igra jasno označena OK');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
