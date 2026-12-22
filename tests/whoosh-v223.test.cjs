const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v223 version strings stay synchronized across sw.js, app.js, and diagnostics.js', () => {
  const sw = read('sw.js').match(/const CACHE = 'mozgalica-v(\d+)';/);
  const app = read('app.js').match(/home-ver">v(\d+)</);
  const diag = read('diagnostics.js').match(/webVersion:\s*'(\d+)'/);
  assert.ok(sw && app && diag, 'version strings must exist');
  assert.equal(sw[1], '223');
  assert.equal(app[1], '223');
  assert.equal(diag[1], '223');
});

test('v223 audio/whoosh.mp3 is replaced with a compact valid MP3 file', () => {
  const file = path.join(root, 'audio/whoosh.mp3');
  const buf = fs.readFileSync(file);
  assert.ok(buf.length > 3000 && buf.length < 15000, `unexpected whoosh.mp3 size: ${buf.length}`);
  // ID3 tag or raw MPEG frame sync
  const isMp3 = buf.slice(0, 3).toString('ascii') === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
  assert.ok(isMp3, 'audio/whoosh.mp3 must be a valid MP3 file');
});
