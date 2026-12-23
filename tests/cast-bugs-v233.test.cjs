const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const engine = fs.readFileSync(path.join(ROOT, 'engine.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const diag = fs.readFileSync(path.join(ROOT, 'diagnostics.js'), 'utf8');

function extractBlock(src, startRe, endStr) {
  const m = src.match(startRe);
  assert.ok(m, `Could not find ${startRe}`);
  const start = m.index;
  const end = src.indexOf(endStr, start);
  assert.ok(end > start, `Could not find end marker ${endStr}`);
  return src.slice(start, end);
}

test('v233+ version sync across sw.js, app.js, and diagnostics.js', () => {
  const swVer = (sw.match(/const CACHE = 'mozgalica-v(\d+)';/) || [])[1];
  const appVer = (app.match(/class="home-ver">v(\d+)</) || [])[1];
  const diagVer = (diag.match(/webVersion: '(\d+)'/) || [])[1];
  assert.ok(+swVer >= 233, `Expected >= 233, got ${swVer}`);
  assert.equal(swVer, appVer);
  assert.equal(swVer, diagVer);
});

test('CAST defines TRAIL, DRAW, and ARC for every attack power in engine.js', () => {
  const powersBlock = extractBlock(engine, /const POWERS = \{/, '};');
  const atkKeys = [...powersBlock.matchAll(/(\w+):\s*\{[^}]*atk:\s*true/g)].map((m) => m[1]);
  assert.ok(atkKeys.includes('zrcalo') && atkKeys.includes('ples'), 'Expected zrcalo and ples in POWERS');

  const trailBlock = extractBlock(app, /const TRAIL = \{/, '};');
  const drawBlock = extractBlock(app, /const DRAW = \{/, '};');
  const arcBlock = extractBlock(app, /const ARC = \{/, '};');

  for (const k of atkKeys) {
    assert.match(trailBlock, new RegExp(`\\b${k}:`), `TRAIL missing ${k}`);
    assert.match(drawBlock, new RegExp(`\\b${k}:`), `DRAW missing ${k}`);
    assert.match(arcBlock, new RegExp(`\\b${k}:`), `ARC missing ${k}`);
  }
});

test('CAST loop isolates errors, skips draw on dead, and disconnects ResizeObserver', () => {
  const castBlock = extractBlock(app, /const CAST = \(\(\) => \{/, 'return { start };');
  assert.match(castBlock, /let run = 0,.*ro = null;/);
  assert.match(castBlock, /if \(ro\) \{ ro\.disconnect\(\); ro = null; \} looping = false;/);
  assert.match(castBlock, /try \{ e\.step\(dt\); if \(!e\.dead\) e\.draw\(ctx\); \} catch \(err\) \{ e\.dead = 1; \}/);
  assert.match(castBlock, /if \(TRAIL\[k\]\) TRAIL\[k\]\(x, y\);/);
  assert.match(castBlock, /if \(DRAW\[k\]\) DRAW\[k\]\(c, x, y, ang, q\);/);
  assert.match(castBlock, /if \(!DRAW\[k\]\) return;/);
  assert.match(castBlock, /else if \(e\.rb && e\.fz\)/);
  assert.match(castBlock, /evW = \(e\) => \(e\.b && !e\.cap && e\.rb && !e\.fz \? 1\.34/);
  assert.match(castBlock, /if \(ro\) \{ ro\.disconnect\(\); ro = null; \}\s*const my = \+\+run;/);
  assert.match(castBlock, /ro = new ResizeObserver\(fit\); ro\.observe\(el\);/);
});

test('styles.css includes color classes for new powers and prevents cbadge wrap', () => {
  for (const k of ['zrcalo', 'ples', 'sapat']) {
    assert.match(css, new RegExp(`\\.pw-${k}\\s*\\{`), `Missing .pw-${k} color rule`);
  }
  assert.match(css, /\.cbadge\s*\{[^}]*white-space:\s*nowrap;/);
});

test('TV powers legend matches engine.js exclusions for Round 1, Pyramid, and Throne', () => {
  const legendLine = (app.match(/const py = !!\(d\.fin && !d\.th\), fin = !!\(d\.fin \|\| d\.th\);[\s\S]*?const legend = Object\.keys\(POWERS\)\.filter\(([\s\S]*?)\)\.map/) || [])[0];
  assert.ok(legendLine, 'Expected TV powers legend filter using py and fin');
  assert.match(legendLine, /\(!d\.pb \|\| d\.pb\.includes\(k\)\)/);
  assert.match(legendLine, /fin && \(k === 'utjeha' \|\| k === 'copy' \|\| k === 'oklada' \|\| k === 'ples' \|\| k === 'sapat'\)/);
  assert.match(legendLine, /py && \(k === 'pola' \|\| k === 'grick' \|\| k === 'stit'\)/);
  const qRevBlock = extractBlock(app, /case 'question': case 'reveal': \{/, "case 'sort':");
  assert.doesNotMatch(qRevBlock, /if \(rev\) h \+= '<div class="actions"><button class="btn ghost" id="skip">Dalje ▶︎<\/button><\/div>';/);
});

test('prevScore accounts for kb, p.tp, and pljacka twist steal (d.tws)', () => {
  assert.match(app, /const prevScore = \(d, p\) => p\.sc - .* - \(p\.kb \|\| 0\) - \(p\.ob \|\| 0\) - \(p\.tp != null \? p\.tp : \(d\.tws \?/);
  const miniBlock = extractBlock(app, /function miniBoard\(d, gain\)/, 'function applyState');
  assert.match(miniBlock, /prevScore\(d, b\) - prevScore\(d, a\)/);
  assert.match(miniBlock, /data-cu="' \+ prevScore\(d, p\) \+/);
  const revBlock = extractBlock(app, /function revBoard\(d, el, off0\)/, 'function flyPoints');
  assert.match(revBlock, /prevScore\(d, b\) - prevScore\(d, a\)/);
});

test('phone cast guards d.ev, finalePhone applies zrcalo, and ples uses dataset.c', () => {
  assert.match(app, /case 'cast':[\s\S]*?const hits = \(d\.ev \|\| \[\]\)\.filter/);
  const finBlock = extractBlock(app, /function finalePhone\(d, me\)/, 'function bindPhone');
  assert.match(finBlock, /const hasZrcalo = !!\(me\.fx && me\.fx\.includes\('zrcalo'\)\);/);
  assert.match(finBlock, /hasZrcalo && !answered && !expired \? ' fx-zrcalo' : ''/);
  assert.match(app, /document\.querySelectorAll\('\.p-opts \.p-opt'\)\.forEach\(\(el, idx\) => \{ el\.style\.order = String\(\(\(\+\(el\.dataset\.c \?\? idx\)\) \+ sh\) % n\); \}\);/);
});
