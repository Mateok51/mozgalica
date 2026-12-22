const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v224 version strings stay synchronized across sw.js, app.js, and diagnostics.js', () => {
  const sw = read('sw.js').match(/const CACHE = 'mozgalica-v(\d+)';/);
  const app = read('app.js').match(/home-ver">v(\d+)</);
  const diag = read('diagnostics.js').match(/webVersion:\s*'(\d+)'/);
  assert.ok(sw && app && diag, 'version strings must exist');
  assert.equal(sw[1], '224');
  assert.equal(app[1], '224');
  assert.equal(diag[1], '224');
});

test('v224 unifies legacy UI assets and removes dead files', () => {
  const css = read('styles.css');
  // 1. No leftover btn3-red.webp
  assert.ok(!css.includes('btn3-red.webp'));
  // 2. TV Spoji parove solution matches phone chip-off.webp
  assert.ok(css.includes('#app.tv .pair > span:not(.arrow)') && css.includes('border-image: url("ui/chip-off.webp")'));
  // 3. rv-b mboard rows use row-wood.webp
  assert.ok(css.includes('#app.phone .rv-b .mboard .rank-row::before') && css.includes('url("ui/row-wood.webp") 0 45 0 58 fill'));
  // 4. CSS checkmarks unified to mark-ok.webp
  assert.ok(!css.includes('url("ui/ic-check.webp")'));
  // 5. wsv2 winner board badges unified to medal1..3.webp (not rosette1..3.webp)
  assert.ok(!css.includes('rosette1.webp') && !css.includes('rosette2.webp') && !css.includes('rosette3.webp'));
  // 6. Legacy ans-blue/green/red & panel.webp removed
  for (const dead of [
    'ui/ans-blue.webp',
    'ui/ans-green.webp',
    'ui/ans-red.webp',
    'ui/panel.webp',
    'ui/rosette1.webp',
    'ui/rosette2.webp',
    'ui/rosette3.webp',
    'ui/btn3-red.webp',
  ]) {
    assert.ok(!fs.existsSync(path.join(root, dead)), `${dead} should be deleted`);
    assert.ok(!css.includes(dead), `${dead} should not be referenced in styles.css`);
  }
  const app = read('app.js');
  for (const name of ["'panel'", "'rosette1'", "'rosette2'", "'rosette3'", "'ans-blue'", "'ans-green'", "'ans-red'", "'btn3-red'"]) {
    assert.ok(!app.includes(name), `${name} should not be preloaded in app.js`);
  }
});
