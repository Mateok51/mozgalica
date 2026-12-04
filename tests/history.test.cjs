const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const ctx = vm.createContext({ crypto: require('node:crypto').webcrypto, setTimeout, clearTimeout });
vm.runInContext(require('./engine-source.cjs') + ';this.recover=createRecoverableGame; this.data=DATA;', ctx);

const POOLS = { sort: 'sort', link: 'link', tf: 'tf', order: 'order', hilo: 'hilo', uljez: 'ulj', maj: 'maj', who: 'who', emoji: 'emoji' };
// "Prva večer": prvih 30 stavki svakog popisa označeno kao igrano.
function firstNight() {
  const g = ctx.recover({ code: 'HIST' });
  g.addPlayer('a', 'Ana', 0, false, true);
  for (const c of Object.keys(ctx.data.cats)) for (let i = 0; i < 30; i++) g._G.used.q.add(c + '|' + i);
  for (const k in POOLS) { g._G.used[k] = g._G.used[k] || new Set(); for (let i = 0; i < 30; i++) g._G.used[k].add(i); }
  const keys = g.usedKeys(); g.stop(); return keys;
}
function secondNight(history) {
  const g = ctx.recover({ code: 'HIST', history });
  g.addPlayer('a', 'Ana', 0, false, true); g.start();
  return g;
}

test('usedKeys covers questions and mini games', () => {
  const keys = firstNight();
  assert.ok(keys.length >= 0.95 * 30 * (Object.keys(ctx.data.cats).length + 9));
  assert.equal(new Set(keys).size, keys.length);
});

test('a new night treats remembered content as used, never more than 60% of a pool', () => {
  const keys = firstNight();
  const g = secondNight(keys);
  try {
    for (const k in POOLS) { const n = g._G.used[k].size; assert.ok(n > 0 && n <= Math.floor(ctx.data[POOLS[k]].length * 0.6), k + ' ' + n); }
    for (const c of Object.keys(ctx.data.cats)) {
      const n = [...g._G.used.q].filter((x) => x.startsWith(c + '|')).length;
      assert.ok(n <= Math.floor(ctx.data.cats[c].length * 0.6), c);
    }
    // seeded stavke se ne bilježe kao ponovno odigrane
    assert.ok(g.usedKeys().length < 5);
  } finally { g.stop(); }
});

test('history is journaled so replay seeds the same pools', () => {
  const keys = firstNight();
  const g = secondNight(keys);
  const journal = JSON.parse(JSON.stringify(g.checkpoint())); g.stop();
  assert.equal(JSON.stringify(journal.history), JSON.stringify(keys));
  const b = ctx.recover({ code: 'HIST' }, journal);
  const c = secondNight(keys);
  try { assert.equal(JSON.stringify([...b._G.used.tf].sort((x, y) => x - y)), JSON.stringify([...c._G.used.tf].sort((x, y) => x - y))); assert.ok(b._G.used.tf.size > 0); } finally { b.stop(); c.stop(); }
});

test('without history the game behaves as before', () => {
  const g = secondNight([]);
  try { assert.equal(g.checkpoint().history, undefined); assert.ok(g.usedKeys().length < 5); } finally { g.stop(); }
});

test('svi ključevi povijesti zadovoljavaju format koji server prihvaća pri stvaranju sobe', () => {
  const keys = firstNight();
  assert.ok(keys.length > 100);
  for (const k of keys) assert.match(k, /^[a-z0-9]{1,16}$/);
  // Cloud: niz od najviše 600 ključeva mora stati u validHistory.
  return import('../server/policy.mjs').then((p) => {
    assert.ok(p.validHistory(keys.slice(-600).join(' ')));
    assert.deepEqual(p.historyList(keys.join(' ')).length, Math.min(600, keys.length));
  });
});
