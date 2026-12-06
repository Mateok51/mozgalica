// Dnevna tura: raspored (data/daily.js) i pravila (datum, ocjena, serija) iz daily.js.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..');

const ctx = {}; new Function('window', fs.readFileSync(path.join(root, 'data', 'daily.js'), 'utf8'))(ctx);
const D = ctx.MZ_DAILY_DATA;
function loadModule() {
  const store = new Map();
  const win = {};
  const sandbox = vm.createContext({ window: win, localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) }, Intl, Date, Math, JSON, String, Array, Object, Number, document: {}, navigator: {}, location: { origin: 'https://x.test', pathname: '/' }, setTimeout, clearTimeout, setInterval, clearInterval });
  vm.runInContext(fs.readFileSync(path.join(root, 'daily.js'), 'utf8'), sandbox);
  return win.MZ_DAILY;
}

test('raspored: isti početak u modulu i podacima, svaki dan ima pet ispravnih zadataka', () => {
  const src = fs.readFileSync(path.join(root, 'daily.js'), 'utf8');
  assert.ok(src.includes("const START = '" + D.start + "'"), 'START u daily.js i data/daily.js mora biti isti');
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
  const before = fs.readFileSync(path.join(root, 'data', 'daily.js'), 'utf8');
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'daily-'));
  // generator čita i piše data/daily.js; radimo na kopiji repozitorijskih datoteka koje trebaju
  fs.mkdirSync(path.join(tmp, 'data')); fs.mkdirSync(path.join(tmp, 'tools'));
  fs.copyFileSync(path.join(root, 'data', 'questions.js'), path.join(tmp, 'data', 'questions.js'));
  fs.copyFileSync(path.join(root, 'data', 'daily.js'), path.join(tmp, 'data', 'daily.js'));
  fs.copyFileSync(path.join(root, 'tools', 'daily-gen.cjs'), path.join(tmp, 'tools', 'daily-gen.cjs'));
  require('node:child_process').execFileSync(process.execPath, [path.join(tmp, 'tools', 'daily-gen.cjs')], { stdio: 'ignore' });
  assert.equal(fs.readFileSync(path.join(tmp, 'data', 'daily.js'), 'utf8'), before);
  fs.rmSync(tmp, { recursive: true, force: true });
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

test('ocjena: točno, djelomično, netočno', () => {
  const g = loadModule()._test.grade;
  const who = { k: 'who', a: 2 };
  assert.equal(g(who, { pick: 2, cl: 1 }), 2); assert.equal(g(who, { pick: 2, cl: 2 }), 2);
  assert.equal(g(who, { pick: 2, cl: 3 }), 1); assert.equal(g(who, { pick: 1, cl: 1 }), 0); assert.equal(g(who, { pick: -1, cl: 4 }, true), 0);
  assert.equal(g({ k: 'q', a: 1 }, { pick: 1 }), 2); assert.equal(g({ k: 'q', a: 1 }, { pick: -1 }, true), 0);
  const link = { k: 'link' };
  assert.equal(g(link, { m: [0, 1, 2, 3] }), 2); assert.equal(g(link, { m: [0, 1, 3, 2] }), 1); assert.equal(g(link, { m: [1, 0, -1, -1] }, true), 0);
  assert.equal(g(link, { m: [0, 1, -1, -1] }, true), 1, 'djelomični napredak pri isteku vremena se priznaje');
  const ord = { k: 'order' };
  assert.equal(g(ord, { seq: [0, 1, 2, 3] }), 2); assert.equal(g(ord, { seq: [0, 1, 3, 2] }), 1); assert.equal(g(ord, { seq: [3, 2, 1, 0] }), 0);
  assert.equal(g(ord, { seq: [0, 1] }, true), 1);
});

test('serija: uzastopni dani, zamrzavanje nakon 7 dana pokriva jedan propušteni dan', () => {
  const M = loadModule(); M._test.reset();
  let s;
  const close = (d) => JSON.parse(JSON.stringify(M._test.closeDay(d)));
  for (let d = 1; d <= 7; d++) s = close(d);
  assert.deepEqual(s, { cur: 7, max: 7, frz: 1 });
  s = close(9); assert.deepEqual(s, { cur: 8, max: 8, frz: 0 }, 'dan 8 propušten, zamrzavanje potrošeno');
  s = close(11); assert.equal(s.cur, 1, 'bez zamrzavanja serija kreće ispočetka'); assert.equal(s.max, 8);
  s = close(11); assert.equal(s.cur, 1, 'isti dan se ne broji dvaput');
});
