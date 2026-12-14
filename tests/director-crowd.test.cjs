// Redatelj igre: Uljez i Što misli većina tek s barem 4 živa igrača (botovi se ne broje);
// u manjem društvu češće Tko sam ja?, Procjena, Koje godine? i Više ili manje.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

function run(humans, bots, offMg) {
  const box = vm.createContext({ setTimeout, clearTimeout });
  vm.runInContext(require('./engine-source.cjs') + '\nthis.game=createGame({code:"DIR",noTv:true,len:"duga",offMg:' + JSON.stringify(offMg) + '});', box);
  const g = box.game;
  for (let i = 0; i < humans; i++) g.addPlayer('h' + i, 'Igrac' + i, i, false);
  for (let i = 0; i < bots; i++) g.addBot('Bot' + i, 10 + i);
  assert.equal(g.view().P.length, humans + bots);
  g.start();
  const out = { chal: g._G.chal.slice(), qv: [...g._G.qvAt.values()] };
  g.stop();
  return out;
}

test('maj and uljez need 4 live players; bots do not count', () => {
  for (let i = 0; i < 40; i++) {
    for (const c of [[2, 3], [3, 2]]) {
      const r = run(c[0], c[1], []);
      assert.ok(!r.chal.includes('maj') && !r.chal.includes('uljez'), JSON.stringify([c, r.chal]));
    }
  }
  let seen = 0;
  for (let i = 0; i < 60; i++) { const r = run(4, 0, []); if (r.chal.includes('maj') || r.chal.includes('uljez')) seen++; }
  assert.ok(seen > 0, 'with 4 live players they can appear');
});

test('small groups lean towards who, est, god, hilo and svitak', () => {
  const count = (h) => { let n = 0, all = 0; for (let i = 0; i < 300; i++) { const r = run(h, 0, ['maj', 'uljez']); for (const k of r.chal.concat(r.qv)) { all++; if (['who', 'est', 'god', 'hilo', 'svitak'].includes(k)) n++; } } return n / all; };
  const small = count(2), big = count(4);
  assert.ok(small > big + 0.05, 'small ' + small.toFixed(2) + ' vs big ' + big.toFixed(2));
});
