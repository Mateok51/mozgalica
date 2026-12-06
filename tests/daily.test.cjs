// Dnevna tura: raspored (server/daily-schedule.json, samo na serveru) i datum u klijentu (daily.js).
// Ocjenu, vrijeme, seriju i ljestvicu provjerava server/tests/daily.test.mjs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..');

const SCHED = path.join(root, 'server', 'daily-schedule.json');
const D = JSON.parse(fs.readFileSync(SCHED, 'utf8'));
function loadModule() {
  const store = new Map();
  const win = {};
  const sandbox = vm.createContext({ window: win, localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) }, Intl, Date, Math, JSON, String, Array, Object, Number, document: {}, navigator: {}, location: { origin: 'https://x.test', pathname: '/' }, setTimeout, clearTimeout, setInterval, clearInterval });
  vm.runInContext(fs.readFileSync(path.join(root, 'daily.js'), 'utf8'), sandbox);
  return win.MZ_DAILY;
}

test('raspored: isti početak u modulu i podacima, svaki dan ima pet ispravnih zadataka', () => {
  const src = fs.readFileSync(path.join(root, 'daily.js'), 'utf8');
  assert.ok(src.includes("const START = '" + D.start + "'"), 'START u daily.js i rasporedu mora biti isti');
  assert.ok(D.days.length >= 180, 'raspored treba pokriti barem pola godine');
  const seen = new Set();
  D.days.forEach((day, n) => {
    assert.equal(day.length, 5, 'dan ' + (n + 1));
    assert.ok(['who', 'emoji'].includes(day[0].k) && day[1].k === 'q' && ['link', 'ulj', 'order'].includes(day[2].k) && day[3].k === 'q' && day[4].k === 'q' && day[4].kr === 1, 'struktura dana ' + (n + 1));
    for (const t of day) {
      assert.ok(!seen.has(t.src), 'sadržaj se ponavlja: ' + t.src + ' (dan ' + (n + 1) + ')'); seen.add(t.src);
      if (t.o) { assert.ok(Number.isInteger(t.a) && t.a >= 0 && t.a < t.o.length, 'točan odgovor ' + t.src); assert.equal(new Set(t.o).size, t.o.length, 'jednaki odgovori ' + t.src); }
      if (t.k === 'who') assert.equal(t.cl.length, 4);
      if (t.k === 'link') { assert.equal(t.p.length, 4); assert.equal(new Set(t.p.map((p) => p[1])).size, 4); }
      if (t.k === 'order') assert.equal(t.p.length, 4);
      if (t.k === 'ulj') assert.equal(t.o.length, 5);
      if (t.k === 'q') { assert.ok(t.t.length <= 120); assert.ok(t.o.every((x) => x.length <= 34)); }
    }
    const qc = [day[1].c, day[3].c, day[4].c]; assert.equal(new Set(qc).size, 3, 'tri različite kategorije, dan ' + (n + 1));
  });
});

test('generator samo nadopunjuje: ponovno pokretanje ne mijenja objavljene dane', () => {
  const before = fs.readFileSync(SCHED, 'utf8');
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'daily-'));
  for (const d of ['data', 'tools', 'server']) fs.mkdirSync(path.join(tmp, d));
  fs.copyFileSync(path.join(root, 'data', 'questions.js'), path.join(tmp, 'data', 'questions.js'));
  fs.copyFileSync(SCHED, path.join(tmp, 'server', 'daily-schedule.json'));
  fs.copyFileSync(path.join(root, 'tools', 'daily-gen.cjs'), path.join(tmp, 'tools', 'daily-gen.cjs'));
  require('node:child_process').execFileSync(process.execPath, [path.join(tmp, 'tools', 'daily-gen.cjs')], { stdio: 'ignore' });
  assert.equal(fs.readFileSync(path.join(tmp, 'server', 'daily-schedule.json'), 'utf8'), before);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('odgovori se ne poslužuju igračima: raspored nije u igri ni u predmemoriji', () => {
  assert.ok(!fs.existsSync(path.join(root, 'data', 'daily.js')));
  for (const f of ['sw.js', 'index.html', 'daily.js', 'tools/build-cloud.mjs']) assert.ok(!fs.readFileSync(path.join(root, f), 'utf8').includes('daily-schedule'), f);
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
