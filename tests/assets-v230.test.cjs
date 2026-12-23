'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const UPGRADED = [
  'ui/ic-chain.webp',
  'ui/ic-xswords.webp',
  'ui/ic-bolt2.webp',
  'ui/ic-crown2.webp',
  'ui/bot-medal.webp',
  'ui/bot-gold.webp',
  'ui/bot-iron.webp',
  'ui/rosette.webp',
  'ui/pp-medal.webp',
];

test('v230: version strings match across sw.js, app.js, and diagnostics.js', () => {
  const sw = read('sw.js').match(/const CACHE = 'mozgalica-v(\d+)';/);
  const app = read('app.js').match(/home-ver">v(\d+)</);
  const diag = read('diagnostics.js').match(/webVersion:\s*'(\d+)'/);
  assert.ok(sw && app && diag, 'version strings must exist');
  assert.equal(sw[1], app[1]);
  assert.equal(sw[1], diag[1]);
});

test('v230: all 9 upgraded UI assets exist, are valid WebP files, and are non-trivial in size', () => {
  for (const rel of UPGRADED) {
    const file = path.join(ROOT, rel);
    assert.ok(fs.existsSync(file), `missing ${rel}`);
    const buf = fs.readFileSync(file);
    assert.ok(buf.length > 5000, `${rel} too small (${buf.length} bytes)`);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `${rel} missing RIFF header`);
    assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', `${rel} missing WEBP signature`);
  }
});
