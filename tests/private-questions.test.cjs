// Pitanja s odgovorima (data/questions.js) igra ima samo na serveru: online verzija (Cloudflare) i APK ih ne nose,
// a stara adresa na GitHub Pagesu vodi na Cloudflare. Pravi Worker provjerava server/tests/browser-live.cjs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('online verzija ne kopira pitanja i service worker ih ne traži', () => {
  const b = read('tools/build-cloud.mjs');
  const list = b.slice(b.indexOf("for (const name of ["), b.indexOf(']) {'));
  assert.ok(list.includes("'ui'") && !list.includes("'data'"), 'data/ ne smije biti u popisu datoteka za dist');
  assert.match(b, /privatePath of \[[^\]]*'data'/, 'build mora odbiti dist s mapom data');
  assert.ok(b.includes("'const LAZY = [];'"), 'u dist/sw.js LAZY je prazan');
});

test('APK ne nosi pitanja', () => {
  const p = read('android/build.py'), files = p.slice(p.indexOf('files = ['), p.indexOf(']', p.indexOf("'audio'")));
  assert.ok(files.includes("'ui'") && !files.includes("'data'"));
});

test('GitHub Pages preusmjerava na Cloudflare s pozivnicom, ostale adrese ne', () => {
  const src = read('runtime-config.js');
  const run = (hostname, hash) => { const calls = []; const g = { location: { hostname, hash, replace: (u) => calls.push(u) } }; g.globalThis = g; vm.runInNewContext(src, g); return { calls, cloud: g.TAVERN_CLOUD }; };
  assert.deepEqual(run('mateok51.github.io', '#ABCD-0123456789abcdefghijkl').calls, ['https://trivia-tavern.chaos-ballad.workers.dev/#ABCD-0123456789abcdefghijkl']);
  assert.deepEqual(run('mateok51.github.io', '').calls, ['https://trivia-tavern.chaos-ballad.workers.dev/']);
  assert.deepEqual(run('game.test', '').calls, []);
  assert.deepEqual(run('trivia-tavern.chaos-ballad.workers.dev', '').calls, []);
});

test('„Igraj sam” u online verziji otvara sobu na serveru s botovima', () => {
  const a = read('app.js'), demo = a.slice(a.indexOf('  function startDemo() {'), a.indexOf('  function startDemoNow() {'));
  assert.match(demo, /if \(cloudEnabled\(\)\) return startCloudRoom\(true, .+, 3\);/);
  assert.ok(demo.indexOf('cloudEnabled()') < demo.indexOf('ensureData'), 'online verzija ne smije učitavati pitanja');
});
