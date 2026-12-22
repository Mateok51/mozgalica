const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v221 version strings stay synchronized across sw.js, app.js, and diagnostics.js', () => {
  const sw = read('sw.js').match(/const CACHE = 'mozgalica-v(\d+)';/);
  const app = read('app.js').match(/home-ver">v(\d+)</);
  const diag = read('diagnostics.js').match(/webVersion:\s*'(\d+)'/);
  assert.ok(sw && app && diag, 'version strings must exist');
  assert.equal(sw[1], '221');
  assert.equal(app[1], '221');
  assert.equal(diag[1], '221');
});

test('v221 critical and high CSS alignment invariants', () => {
  const css = read('styles.css');

  // 1. Throne king keeps position: absolute (not overridden to relative)
  assert.ok(!css.includes('.th-king, .th-ch .th-av { position: relative; }'));
  assert.ok(css.includes('.th-ch .th-av { position: relative; }'));

  // 3. Power Pick badge text vertically centered without line-height overflow
  assert.ok(!css.includes('clamp(0.56rem, 2.6vw, 0.78rem)/2.05'));
  assert.ok(css.includes('.pp-tag .pp-tx { position: absolute; left: 28%; right: 25%; top: 34.5%; height: auto; transform: translateY(-50%);'));

  // 4. TV seasonal header keeps full 96px height and avoids clipping .ring
  assert.ok(css.includes('html[data-season] #app.tv > .tv-top::before { background-size: 100% 96px, 100% auto; }'));
  assert.ok(css.includes('#app.tv > .tv-top .ring { flex: 0 0 220px; width: auto; aspect-ratio: auto; height: 96px; margin: 14px 0 -36px; display: block; }'));

  // 5. Phone landscape keeps gap synced with --g
  assert.ok(css.includes('#app.phone { --g: 16px; gap: var(--g); }'));
  assert.ok(css.includes('@media (max-height: 650px) { #app.phone { --g: 8px; } }'));

  // 6. Double transform on target picker avatars removed
  assert.ok(!css.includes('.phone .targets .target .mini > * { transform: scale(1.15) translateY(8%); }'));

  // 7. Season modal [aria-pressed="true"] overrides chip-off.webp
  const offIdx = css.indexOf('.inv-modal .season-card .season-mode, .inv-modal .season-card .season-tile {');
  const onIdx = css.indexOf('.inv-modal .season-card .season-mode[aria-pressed="true"], .inv-modal .season-card .season-tile[aria-pressed="true"] {');
  assert.ok(offIdx > 0 && onIdx > offIdx, 'season [aria-pressed="true"] rule must come after chip-off rule');

  // 10. Proportional .pw-card .pw-ico (no fixed 70px or 44px overrides)
  assert.ok(!css.includes('.pw-card .pw-ico { width: 70px; height: 70px; }'));
  assert.ok(!css.includes('.phone .pw-step .pw-card .pw-ico { width: 44px; height: 44px; }'));

  // 11. Lobby ring vertical alignment on 3-column grid
  assert.ok(css.includes('#app.phone .lob.waiting-room .lob-players .lob-row::before { top: -43px; width: 64px; height: 64px; }'));
  assert.ok(css.includes('#app.phone .lob.waiting-room .lob-players .lob-row::before { top: -37px; width: 58px; height: 58px; }'));
  assert.ok(css.includes('#app.phone .lob.waiting-room .lob-players .lob-row::before { top: -30px; width: 48px; height: 48px; }'));

  // 15. Symmetric btn-green4.webp slices
  assert.ok(!css.includes('0 125 0 110 fill'));
});
