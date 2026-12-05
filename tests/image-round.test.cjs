// Jedno pitanje po igri je rezervirano za sliku, uz ponudu samo kategorija sa slikama.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const context = vm.createContext({ setTimeout, clearTimeout, console });
vm.runInContext(require('./engine-source.cjs') + '\nthis.createGame = createGame; this.DATA = DATA;', context);
const withImg = new Set(Object.keys(context.DATA.cats).filter((c) => context.DATA.cats[c].some((q) => q.img)));
const mk = (len = 'std') => { const g = context.createGame({ code: 'TEST', noTv: true, len }); ['a', 'b', 'c'].forEach((id, i) => g.addPlayer(id, id, i, false)); g.start(); return g; };

test('image round: exactly one reserved question slot, never in the first round', () => {
  for (const len of ['brza', 'std', 'duga']) {
    for (let i = 0; i < 40; i++) {
      const g = mk(len);
      try {
        const G = g._G, nb = g._plan().filter((x) => x.t === 'battle').length, qpr = Math.round(nb / G.nr);
        assert.ok(G.imgAt >= qpr && G.imgAt < nb, len + ': slot ' + G.imgAt + ' of ' + nb);
        assert.ok(!G.qvAt.has(G.imgAt), 'does not replace a variant question');
      } finally { g.stop(); }
    }
  }
});

test('image round: that vote offers only categories with pictures and the question has a picture; others stay plain', () => {
  for (let run = 0; run < 12; run++) {
    const g = mk('std');
    try {
      const G = g._G; let imgQs = 0, plainQs = 0, guard = 0;
      while (G.ph !== 'final' && guard++ < 400) {
        if (G.ph === 'vote') {
          const v = g.view();
          if (G.bn === G.imgAt) { assert.equal(v.ir, 1, 'the vote is marked'); assert.ok(v.cats.length >= 1 && v.cats.every((c) => withImg.has(c)), 'only picture categories: ' + v.cats); }
          else assert.equal(v.ir, undefined);
        }
        if (G.ph === 'question' && !G.throne && !G.qv && !G.q.tie) {
          if (G.q.img) { imgQs++; assert.ok(withImg.has(G.q.c)); } else plainQs++;
        }
        g._endPhase();
      }
      assert.equal(imgQs, 1, 'exactly one picture question per game');
      assert.ok(plainQs >= 3);
    } finally { g.stop(); }
  }
});

test('image round: skipped when no enabled category has pictures', () => {
  const data = vm.runInContext('JSON.parse(JSON.stringify(DATA))', context);
  for (const c of Object.keys(data.cats)) data.cats[c] = data.cats[c].filter((q) => !q.img);
  const g = context.createGame({ code: 'TEST', noTv: true, data }); ['a', 'b', 'c'].forEach((id, i) => g.addPlayer(id, id, i, false)); g.start();
  try { assert.equal(g._G.imgAt, -1); } finally { g.stop(); }
});
