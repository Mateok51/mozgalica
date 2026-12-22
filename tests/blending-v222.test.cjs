const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v222 version strings stay synchronized across sw.js, app.js, and diagnostics.js', () => {
  const sw = read('sw.js').match(/const CACHE = 'mozgalica-v(\d+)';/);
  const app = read('app.js').match(/home-ver">v(\d+)</);
  const diag = read('diagnostics.js').match(/webVersion:\s*'(\d+)'/);
  assert.ok(sw && app && diag, 'version strings must exist');
  assert.equal(sw[1], '222');
  assert.equal(app[1], '222');
  assert.equal(diag[1], '222');
});

test('v222 uses warm candlelit umber drop-shadows and tavern toning', () => {
  const css = read('styles.css');
  assert.ok(css.includes('rgba(14, 6, 1,'), 'warm umber shadow color must be used');
  assert.ok(!/drop-shadow\(\s*0\s+2px\s+2px\s+rgba\(\s*0\s*,\s*0\s*,\s*0\s*,/.test(css), 'no leftover harsh 0 2px 2px black drop-shadow');
  assert.ok(!/drop-shadow\(\s*0\s+3px\s+3px\s+rgba\(\s*0\s*,\s*0\s*,\s*0\s*,/.test(css), 'no leftover harsh 0 3px 3px black drop-shadow');
  assert.ok(css.includes('#app.phone .wsv2 .mboard .rank-row.rk-m::before { filter: brightness(0.95) saturate(0.92) sepia(0.06); }'));
  assert.ok(css.includes('#app.phone .winscr .mboard .rank-row.rk2::before { filter: sepia(0.14) brightness(0.93) saturate(0.9); }'));
});

test('v222 de-haloed WebP assets remain present and non-empty', () => {
  for (const rel of [
    'ui/bar-track.webp',
    'ui/tag-green.webp',
    'ui/sign3.webp',
    'ui/chip-on.webp',
    'ui/rosette.webp',
    'ui/hang.webp',
    'ui/set-panel.webp',
    'chars/zar/happy.webp',
    'chars/kovac/happy.webp',
  ]) {
    const st = fs.statSync(path.join(root, rel));
    assert.ok(st.size > 1000, `${rel} should be non-empty (${st.size} bytes)`);
  }
});
