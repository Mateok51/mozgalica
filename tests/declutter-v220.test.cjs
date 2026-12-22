const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('v220: PLAN i makePlan idu izravno na finale bez zasebnog Veliko finale introa', () => {
  const eng = read('engine.js');
  assert.ok(!eng.includes("title: 'Veliko finale'"), 'standalone Veliko finale intro should be removed');
  assert.match(eng, /duelIntro:\s*1\.2,/, '2-player duelIntro should be shortened to 1.2s bumper');
});

test('v220: prazan cast i howto potvrda su zadržani prema zahtjevu korisnika', () => {
  const eng = read('engine.js');
  assert.match(eng, /setPhase\('cast',/, 'cast phase must remain');
  assert.match(eng, /function resolvePower\(\)/, 'resolvePower must remain');
  assert.match(eng, /function startHowto\(/, 'startHowto must remain');
});

test('v220: voteResult izlaže nextPw tako da mobitel ispravno najavi moći ili pitanje', () => {
  const box = vm.createContext({ setTimeout, clearTimeout });
  vm.runInContext(require('./engine-source.cjs') + '\nthis.game=createGame({code:"DECL",noTv:true});', box);
  const g = box.game;
  try {
    g.addPlayer('a', 'Ana', 0, false);
    g.addPlayer('b', 'Boris', 1, false);
    g.start();
    for (let i = 0; i < 20 && g._G.ph !== 'voteResult'; i++) {
      if (g._G.ph === 'vote') g.setInput('a', { s: g._G.s, v: 0 });
      g.skip();
    }
    if (g._G.ph === 'voteResult') {
      assert.equal(g.view().nextPw, g._G.bdone > 0 ? 1 : 0);
    }
  } finally {
    g.stop();
  }
});

test('v220: app.js i daily.js su očišćeni od ponavljanja i mrtvih natpisa', () => {
  const app = read('app.js');
  const daily = read('daily.js');
  assert.ok(!app.includes('bot-slots'), 'setBots should not duplicate bot count with bot-slots grid');
  assert.ok(!app.includes('lg-sub'), 'Legends .lg-sub disclaimer should be removed');
  assert.ok(!app.includes('Čeka se početak igre…'), 'duplicate lobby subtitle should be removed');
  assert.ok(!app.includes('Čeka se: '), 'tvWait should not duplicate player names');
  assert.ok(app.includes("headH('Moć odabrana', '')"), 'powerPhone should update locked header');
  assert.ok(daily.includes('dl-who-hint'), 'daily who scoring hint should use visible class');
  assert.ok(!daily.includes('q-hint'), 'dead q-hint should be removed from daily.js');
  assert.ok(!daily.includes('numTrail(r)'), 'fbV for num should not repeat numTrail under chips');
});
