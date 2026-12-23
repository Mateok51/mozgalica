'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const engineSrc = require('./engine-source.cjs');

function mkGame(n = 3, opts = {}) {
  const box = vm.createContext({ setTimeout, clearTimeout, crypto: require('node:crypto').webcrypto });
  vm.runInContext(engineSrc + `\nthis.game = createGame(Object.assign({ code: 'V235', noTv: true }, ${JSON.stringify(opts)}));`, box);
  const g = box.game;
  for (let i = 0; i < n; i++) g.addPlayer('p' + i, 'Igrač ' + i, i % 8, false);
  g.start();
  return g;
}

test('v235 version sync across sw.js, app.js, and diagnostics.js', () => {
  const swVer = (read('sw.js').match(/const CACHE = 'mozgalica-v(\d+)';/) || [])[1];
  const appVer = (read('app.js').match(/class="home-ver">v(\d+)</) || [])[1];
  const diagVer = (read('diagnostics.js').match(/webVersion: '(\d+)'/) || [])[1];
  assert.ok(Number(swVer) >= 235, `expected >= 235, got ${swVer}`);
  assert.equal(appVer, swVer);
  assert.equal(diagVer, swVer);
});

test('index.html places ambient canvas inside <body>', () => {
  const html = read('index.html');
  const headEnd = html.indexOf('</head>');
  const canvasAt = html.indexOf('<canvas id="ambient"');
  assert.ok(headEnd > 0 && canvasAt > headEnd, 'ambient canvas must appear after </head>');
});

test('styles.css defines btSlam, makes #moNotice clickable, unzooms .lg-wrap, removes dup width', () => {
  const css = read('styles.css');
  assert.match(css, /@keyframes btSlam\s*\{/);
  const moBlock = css.match(/#moNotice\s*\{[^}]*\}/);
  assert.ok(moBlock && /pointer-events:\s*auto/.test(moBlock[0]) && /cursor:\s*pointer/.test(moBlock[0]), '#moNotice must allow pointer-events for onclick dismiss');
  const lgLine = css.split('\n').find((l) => l.trim().startsWith('.lg-wrap {'));
  assert.ok(lgLine && lgLine.includes('zoom: calc(1 / var(--fitz, 1))'), '.lg-wrap must cancel #app zoom');
  const seasonHead = css.split('\n').find((l) => l.trim().startsWith('.season-head {'));
  assert.ok(seasonHead && (seasonHead.match(/\bwidth\s*:/g) || []).length === 1, '.season-head must not duplicate width');
});

test('app.js uses curView() for Legende, fixes audio retry/overlap, MOTION RAF/done, vote count, roulette elapsed, lnkBoard, numPhone, reset', () => {
  const app = read('app.js');
  // Legende TV host fix & ARIA & winner clamp
  assert.match(app, /const curView = \(\) => \(phoneShown\(\) \? S : \(game && game\.view \? game\.view\(\) : S\)\);/);
  assert.match(app, /function legRerender\(\) \{ const v = curView\(\);/);
  assert.match(app, /id="legWrap" role="dialog" aria-modal="true"/);
  assert.match(app, /fillText\('👑 ' \+ \(w \? w\.n : ''\), W \/ 2, y \+ 372, W - 200\)/);
  assert.match(app, /document\.getElementById\('legWrap'\) && tap\('#legClose'\)/);
  assert.match(app, /if \(e\.key === 'Escape' && document\.getElementById\('legWrap'\)\)/);

  // Live isReducedMotion() everywhere
  assert.doesNotMatch(app, /\bconst reduceMotion = /);
  assert.doesNotMatch(app, /[^\w]reduceMotion[^\w]/);

  // Audio retry guards & music overlap cancellation
  assert.match(app, /if \(loading\[n\] \|\| bufs\[n\] === null \|\| AUDIO_FILES\.indexOf\(n\) < 0\) return;/);
  assert.match(app, /if \(mload \|\| mFail \|\| mbuf \|\| !window\.fetch/);
  assert.match(app, /function stopFading\(\)/);
  assert.match(app, /mgain\.gain\.cancelScheduledValues\(cc\.currentTime\); mgain\.gain\.setTargetAtTime\(0, cc\.currentTime, 0\.2\);/);

  // MOTION.after single RAF + done Set
  assert.match(app, /done = new Set\(\)/);
  assert.doesNotMatch(app, /if \(!raf\) raf = requestAnimationFrame\(tick\);\s*if \(starts\.size\) tick\(\);/);

  // TV vote numerator filters connected players
  assert.match(app, /const voted = d\.P\.filter\(\(p\) => p\.c && p\.vt !== undefined\)\.length;/);

  // Modal cleanup in reset() and terminal onError
  assert.match(app, /function closeIosInstall\(restoreFocus = true\)/);
  assert.match(app, /tvFirst = \{ s: -1, id: null \}; lastTickSec = -1; qExtra = undimRv = finExtra = null;/);
  assert.match(app, /const moNotice = document\.getElementById\('moNotice'\); if \(moNotice\) \{ clearTimeout\(moNotice\.timer\); moNotice\.remove\(\); \}/);

  // rouletteSound subtracts elapsed time
  assert.match(app, /const s0 = d\.s, el = Math\.max\(0, d\.dur - d\.ms\)/);

  // lnkBoard shows correct answer for unpaired (-1) items on reveal
  assert.match(app, /const j = pairs\[k\], fb = key \? \(j === key\[k\] \? ' ok' : ' bad'\) : '';/);

  // numPhone guards 000 overflow
  assert.match(app, /if \(st\.buf\.length \+ k\.length > max\) return; st\.buf \+= k;/);

  // #mgOv "Sve" clears stale hint
  assert.match(app, /data-mgall[\s\S]{0,120}\.cat-hint/);
});

test('server/policy.mjs validAvatar matches AV_COUNT = 8 and build-cloud checks CSP directive', async () => {
  const { validAvatar } = await import(path.join(root, 'server/policy.mjs'));
  assert.equal(validAvatar(0), true);
  assert.equal(validAvatar(7), true);
  assert.equal(validAvatar(8), false);
  assert.equal(validAvatar(9), false);

  const worker = read('server/worker.mjs');
  assert.match(worker, /const \{ history: _history, \.\.\.owner \} = value;/);

  const build = read('tools/build-cloud.mjs');
  assert.match(build, /CSP connect-src directive missing from HTML/);
});

test('season.js preserves ?sezona= and set() in memory when localStorage throws', () => {
  const season = require(path.join(root, 'season.js'));
  const html = { dataset: {} };
  const fakeWin = {
    navigator: { webdriver: false },
    location: { search: '?sezona=ljeto' },
    matchMedia: () => ({ matches: true }),
    document: {
      documentElement: html,
      body: { appendChild() {} },
      getElementById: () => null,
      querySelector: () => null,
      createElement: () => ({ dataset: {}, setAttribute() {}, style: { setProperty() {} }, appendChild() {} }),
    },
    get localStorage() { throw new Error('blocked'); },
  };
  assert.equal(season.start(fakeWin), 'ljeto');
  assert.equal(season.pref(), 'ljeto');
  assert.equal(season.set('zima'), 'zima');
  assert.equal(season.pref(), 'zima');
});

test('data/questions.js hilo year entries are quoted with Croatian trailing periods', () => {
  const q = read('data/questions.js');
  assert.doesNotMatch(q, /"va": \d{4}\b/);
  assert.doesNotMatch(q, /"vb": \d{4}\b/);
});

test('engine.js fixes comeback reset, throne wager floor, G.lc clear, G.tLead reset, and lone-active uljez', () => {
  const eng = read('engine.js');
  assert.match(eng, /if \(n >= 3 && now === n && gapNow > \(T\.worst\[k\] \|\| 0\)\) \{\s*T\.worst\[k\] = gapNow;\s*T\.stat\.rise\[k\] = now;/);
  assert.match(eng, /function throneStart\(\) \{\s*G\.throne = true; G\.tq = 0; G\.tieP = null; G\.tieWin = null; G\.tieN = 0; G\.tChg = null; G\.lc = null;/);
  assert.match(eng, /Math\.floor\(p\.score \* \(cfg\.thStake\[p\.trk \|\| 0\] \|\| 0\) \/ 10\) \* 10/);
  assert.match(eng, /if \(!lead\) G\.tLead = null;/);
  assert.match(eng, /if \(!A \|\| A\.bot \|\| !A\.on \|\| A === B/);
  assert.match(eng, /function startUljezVote\(\) \{\s*if \(active\(\)\.length < 2\) return scoreUljez\(\);/);
  assert.match(eng, /const prize = G\.throne \? 'prijestolje' : 'krunu';/);
});

test('engine.js runtime: throne wager floor on score=10 at 50% gives 0 and score=30 gives 10', () => {
  const g = mkGame(2, { finale: 'throne' });
  try {
    Object.assign(g._G, { throne: true, tq: 3, inFinale: true, ph: 'tbet', dur: 15000, q: { c: 'Općenito', t: 'Test?', o: ['a', 'b', 'c', 'd'], a: 0, th: 1 } });
    g._p('p0').score = 10;
    g._p('p1').score = 30;
    g._p('p0').trk = 0; g._p('p1').trk = 0;
    assert.equal(g.setInput('p0', { s: g._G.s, r: 3 }), true);
    assert.equal(g.setInput('p1', { s: g._G.s, r: 3 }), true);
    assert.equal(g._p('p0').tst, 0, 'score=10 at 50% must floor to 0, not round up to 10');
    assert.equal(g._p('p1').tst, 10, 'score=30 at 50% must floor to 10, not round up to 20');
  } finally {
    g.stop();
  }
});
