'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const NEW_POWERS = ['zrcalo', 'ples', 'sapat'];
const REMOVED = ['duel', 'fitilj', 'zamjena'];
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadBox() {
  const box = vm.createContext({ setTimeout, clearTimeout });
  vm.runInContext(require('./engine-source.cjs'), box);
  return box;
}

test('v228: version strings match across sw.js, app.js, and diagnostics.js', () => {
  const sw = read('sw.js').match(/const CACHE = 'mozgalica-v(\d+)';/);
  const app = read('app.js').match(/home-ver">v(\d+)</);
  const diag = read('diagnostics.js').match(/webVersion:\s*'(\d+)'/);
  assert.ok(sw && app && diag, 'version strings missing');
  assert.equal(sw[1], app[1]);
  assert.equal(sw[1], diag[1]);
});

test('v228/v231: active new power icons exist and are preloaded; removed icons are deleted', () => {
  const sw = read('sw.js');
  const app = read('app.js');
  for (const k of NEW_POWERS) {
    const file = path.join(ROOT, 'ui', `pwm-${k}.webp`);
    assert.ok(fs.existsSync(file), `missing ${file}`);
    assert.ok(fs.statSync(file).size > 5000, `${file} too small`);
    assert.ok(sw.includes(`./ui/pwm-${k}.webp`), `sw.js missing pwm-${k}.webp`);
    assert.ok(app.includes(`'pwm-${k}'`), `app.js PRELOAD missing pwm-${k}`);
  }
  for (const k of REMOVED) {
    assert.ok(!fs.existsSync(path.join(ROOT, 'ui', `pwm-${k}.webp`)), `pwm-${k}.webp should be removed`);
    assert.ok(!sw.includes(`pwm-${k}.webp`), `sw.js should not reference pwm-${k}.webp`);
    assert.ok(!app.includes(`pwm-${k}`), `app.js should not reference pwm-${k}`);
  }
});

test('v228/v231: POWERS registers zrcalo, ples, sapat and excludes duel, fitilj, zamjena', () => {
  const box = loadBox();
  const POWERS = vm.runInContext('POWERS', box);
  for (const k of REMOVED) assert.equal(POWERS[k], undefined, `${k} should be removed`);
  assert.equal(POWERS.zrcalo.atk, true);
  assert.equal(POWERS.ples.atk, true);
  assert.equal(POWERS.sapat.atk, false);
  assert.equal(POWERS.sapat.tg, true);
});

test('v228/v231: engine exposes remaining new powers and privBase forwards sap state', () => {
  const src = read('engine.js');
  for (const k of NEW_POWERS) assert.ok(src.includes(`${k}:`), `engine.js missing ${k}`);
  assert.match(src, /if \(p\.sap && !G\.inFinale/);
  assert.match(src, /ko\.okl \|\| ko\.okr \|\| ko\.sap/);
});
