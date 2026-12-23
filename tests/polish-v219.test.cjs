const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('v219: mrtve slike su obrisane i uklonjene iz sw.js i styles.css', () => {
  const sw = read('sw.js');
  const css = read('styles.css');
  const seasons = ['christmas', 'newyear', 'valentine', 'carnival', 'easter', 'halloween', 'spring', 'summer', 'autumn', 'winter'];
  for (const s of seasons) {
    assert.equal(fs.existsSync(path.join(root, 'ui/season', s + '.webp')), false, 'ui/season/' + s + '.webp should be removed');
    assert.ok(!sw.includes('ui/season/' + s + '.webp'), 'sw.js should not reference ui/season/' + s + '.webp');
    assert.ok(!css.includes('ui/season/' + s + '.webp'), 'styles.css should not reference ui/season/' + s + '.webp');
  }
  for (const dead of ['ui/btn3-blue.webp', 'ui/panel-purple.webp']) {
    assert.equal(fs.existsSync(path.join(root, dead)), false, dead + ' should be removed');
    assert.ok(!sw.includes(dead), 'sw.js should not reference ' + dead);
    assert.ok(!css.includes(dead), 'styles.css should not reference ' + dead);
  }
});

test('v219: PRELOAD.game sadrži preostale ikone moći (pwm-copy, pwm-oklada, pwm-utjeha)', () => {
  const app = read('app.js');
  for (const k of ['pwm-copy', 'pwm-oklada', 'pwm-utjeha']) {
    assert.ok(app.includes("'" + k + "'"), 'PRELOAD.game missing ' + k);
  }
});

test('v219: season.js koristi varijaciju boje (U+FE0F) za srce i paukovu mrežu', () => {
  const season = read('season.js');
  assert.ok(season.includes("'❤️'"), 'valentinovo should use ❤️');
  assert.ok(season.includes("'🕸️'"), 'vjestice should use 🕸️');
});

test('v219: app.js koristi WebP ikone umjesto sirovih emojija u oznakama i upozorenjima', () => {
  const app = read('app.js');
  for (const raw of ['✖️2', '⚡ Prvi:', '✂️ Pola-pola', '🎲 Oklada:', '💣 Ne diraj', '🕵️ Kopirao', '>♛<', "'👑 Kruna'", "'👑 Vrh'"]) {
    assert.ok(!app.includes(raw), 'app.js still contains raw symbol: ' + raw);
  }
  assert.ok(app.includes('icx(esc(progTxt(d, me)))'), 'progTxt callers should pass through icx(esc(...))');
  assert.ok(!/(?<!icx\()esc\(progTxt\(d, me\)\)/.test(app), 'no raw esc(progTxt(d, me)) should remain');
});

test('v219: styles.css ima z-index za Legende, pomak za obavijest veze, sezonski TV naslov i opći head-crop', () => {
  const css = read('styles.css');
  assert.match(css, /\.lg-wrap\s*\{[^}]*z-index:\s*70\b/, '.lg-wrap should have z-index: 70');
  assert.match(css, /#connectionNotice\s*\{[^}]*bottom:\s*calc\(64px \+/, '#connectionNotice should sit above bottom controls');
  assert.match(css, /#app\.tv > \.tv-top::before\s*\{[^}]*var\(--hdr-plain/, 'TV header should use var(--hdr-plain)');
  assert.match(css, /^span\.mini \.spr-kovac\.m-idle\s*\{/m, 'head-crop rules should apply to span.mini universally');
  assert.match(css, /#app \.mboard \.rank-row \.nm-bs > \.betb\.sh::after/, 'compact board badges should expand tap target via ::after');
  assert.match(css, /body:has\([^)]*\.inv-modal[^)]*\.lg-wrap[^)]*\)\s+\.audio-controls\s*\{\s*visibility:\s*hidden;/, 'audio-controls should hide behind modals and Legends');
});
