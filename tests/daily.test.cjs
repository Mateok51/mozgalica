// Dnevna tura: datum u klijentu (daily.js) i to da odgovori ne stižu do igrača. Slaganje dana provjerava server/tests/daily.test.mjs.
// Ocjenu, vrijeme, seriju i ljestvicu provjerava server/tests/daily.test.mjs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..');

const D = JSON.parse(fs.readFileSync(path.join(root, 'server', 'daily-fixed.json'), 'utf8'));
function loadModule() {
  const store = new Map();
  const win = {};
  const sandbox = vm.createContext({ window: win, localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) }, Intl, Date, Math, JSON, String, Array, Object, Number, document: {}, navigator: {}, location: { origin: 'https://x.test', pathname: '/' }, setTimeout, clearTimeout, setInterval, clearInterval });
  vm.runInContext(fs.readFileSync(path.join(root, 'daily.js'), 'utf8'), sandbox);
  return win.MZ_DAILY;
}

test('početak ture je isti u klijentu i na serveru', () => {
  const src = fs.readFileSync(path.join(root, 'daily.js'), 'utf8');
  assert.ok(src.includes("const START = '" + D.start + "'"), 'START u daily.js i server/daily-fixed.json mora biti isti');
});

test('odgovori se ne poslužuju igračima: raspored nije u igri ni u predmemoriji', () => {
  assert.ok(!fs.existsSync(path.join(root, 'data', 'daily.js')));
  // rasporeda s odgovorima nema u repozitoriju: server slaže i sprema dane sam (server/daily-gen.mjs)
  assert.ok(!fs.existsSync(path.join(root, 'server', 'daily-schedule.json')) && !fs.existsSync(path.join(root, 'tools', 'daily-gen.cjs')));
  for (const f of ['sw.js', 'index.html', 'daily.js', 'tools/build-cloud.mjs']) { const t = fs.readFileSync(path.join(root, f), 'utf8'); assert.ok(!/daily-(schedule|fixed|gen)/.test(t), f); }
});

test('broj ture prati ponoć po hrvatskom vremenu (i ljetno računanje vremena)', () => {
  const M = loadModule();
  const n = (iso) => M._test.dayNo(new Date(iso));
  assert.equal(n('2026-12-06T10:00:00+01:00'), 1);
  assert.equal(n('2026-12-06T23:59:00+01:00'), 1);
  assert.equal(n('2026-12-07T00:00:30+01:00'), 2);
  assert.equal(n('2026-12-06T23:30:00Z'), 2, '23:30 UTC je već 00:30 u Zagrebu');
  assert.equal(n('2027-07-01T22:30:00Z') - n('2027-07-01T21:30:00Z'), 1, 'ljeti je ponoć u 22:00 UTC');
  const ms = M._test.msToNext(new Date('2026-12-06T22:00:00+01:00'));
  assert.ok(Math.abs(ms - 2 * 3600e3) <= 1000, 'do ponoći 2 h');
});

test('klijent i server jednako broje ture i vrijeme do ponoći', async () => {
  const M = loadModule(), srv = await import('../server/daily.mjs');
  for (let t = Date.parse('2026-12-05T20:00:00Z'); t < Date.parse('2027-11-05T00:00:00Z'); t += 3 * 3600e3 + 77e3) {
    assert.equal(M._test.dayNo(t), srv.dayNo(t), new Date(t).toISOString());
    assert.equal(M._test.msToNext(t), srv.msToNext(t), new Date(t).toISOString());
  }
});
