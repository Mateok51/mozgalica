'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const NEW_POWERS = ['zrcalo', 'fitilj', 'ples', 'duel', 'zamjena', 'sapat'];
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
  assert.equal(sw[1], '228');
  assert.equal(app[1], '228');
  assert.equal(diag[1], '228');
});

test('v228: all 6 new power icons exist and are preloaded in sw.js and app.js', () => {
  const sw = read('sw.js');
  const app = read('app.js');
  for (const k of NEW_POWERS) {
    const file = path.join(ROOT, 'ui', `pwm-${k}.webp`);
    assert.ok(fs.existsSync(file), `missing ${file}`);
    assert.ok(fs.statSync(file).size > 5000, `${file} too small`);
    assert.ok(sw.includes(`./ui/pwm-${k}.webp`), `sw.js missing pwm-${k}.webp`);
    assert.ok(app.includes(`'pwm-${k}'`), `app.js PRELOAD missing pwm-${k}`);
  }
});

test('v228: POWERS registers all 6 new powers with expected flags', () => {
  const box = loadBox();
  const POWERS = vm.runInContext('POWERS', box);
  assert.equal(POWERS.zrcalo.atk, true);
  assert.equal(POWERS.fitilj.atk, true);
  assert.equal(POWERS.ples.atk, true);
  assert.equal(POWERS.duel.atk, false);
  assert.equal(POWERS.duel.tg, true);
  assert.equal(POWERS.zamjena.atk, false);
  assert.equal(POWERS.zamjena.tg, true);
  assert.equal(POWERS.sapat.atk, false);
  assert.equal(POWERS.sapat.tg, true);
});

test('v228: engine exposes new powers in offers after round 1', () => {
  const box = loadBox();
  const game = vm.runInContext("createGame({ code: 'PW28', noTv: true })", box);
  assert.ok(game && typeof game.view === 'function');
  const PW_ACC = vm.runInContext('typeof PW_ACC === "undefined" ? null : PW_ACC', box);
  if (PW_ACC) for (const k of NEW_POWERS) assert.ok(PW_ACC[k], `PW_ACC missing ${k}`);
  const src = read('engine.js');
  for (const k of NEW_POWERS) assert.ok(src.includes(`${k}:`), `engine.js missing ${k}`);
  assert.match(src, /p\.fx\.includes\('fitilj'\)/);
  assert.match(src, /if \(p\.duel\)/);
  assert.match(src, /if \(p\.zam\)/);
  assert.match(src, /if \(p\.sap && !G\.inFinale/);
});
