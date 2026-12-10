// Početni zaslon: tri izbora (Igraj, Dnevna tura, Postavke); u izborniku Igraj na mobitelu nema tipke za TV, a solo igra jasno kaže da je solo.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const html = require('./page-source.cjs').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  try {
    const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    for (const [name, opts, tv] of [
      ['iPhone 390', { viewport: { width: 390, height: 844 }, hasTouch: true, userAgent: IPHONE }, false],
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
      await p.goto('http://game.test/'); await p.locator('#play').waitFor();
      // glavni ekran: samo tri izbora (Igraj, Dnevna tura, Postavke); ostalo je u podizbornicima
      // iPhone nema sistemsku ponudu instalacije: tipka (na početnom ekranu) otvara upute za Safari; drugdje je nema bez ponude preglednika
      const ios = /iPhone/.test(opts.userAgent || '');
      assert.deepEqual(await p.locator('.home-actions button').evaluateAll((bs) => bs.map((b) => b.id)), ios ? ['play', 'daily', 'install', 'settings'] : ['play', 'daily', 'settings'], name + ': načini igre, instalacija i postavke');
      assert.equal(await p.locator('#install').count(), ios ? 1 : 0, name + ': instalacija');
      if (ios) {
        await p.locator('#install').click(); await p.locator('#iosInstall').waitFor();
        assert.ok((await p.locator('#iosInstall').innerText()).includes('Dodaj na početni zaslon'), name + ': upute za iPhone');
        await p.keyboard.press('Escape'); assert.equal(await p.locator('#iosInstall').count(), 0, name + ': zatvaranje uputa');
      }
      await p.locator('#settings').click();
      assert.deepEqual(await p.locator('.home-sec button').evaluateAll((bs) => bs.map((b) => b.id)), ['homeSeason', 'homeMusic', 'homeSound', 'homeHaptics', 'homeDiagnostics'], name + ': postavke');
      await p.locator('#homeBack').click(); await p.locator('#play').click(); await p.locator('#demo').waitFor();
      assert.equal(await p.locator('#hostp').count(), 1, name + ': otvori sobu');
      assert.equal(await p.locator('#join').count(), 1, name + ': pridruži se');
      assert.equal(await p.locator('#host').count(), tv ? 1 : 0, name + ': tipka za TV');
      const t = (await p.locator('#demo').innerText()).toLowerCase();
      assert.ok(t.includes('sam') && !t.includes('bot'), name + ': solo igra mora biti jasna: ' + t);
      await ctx.close();
    }
    console.log('home-actions: TV tipka samo na računalu/TV-u, solo igra jasno označena, upute za iPhone OK');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
