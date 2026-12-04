const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const ctx = vm.createContext({ crypto: require('node:crypto').webcrypto, setTimeout, clearTimeout });
vm.runInContext(require('./engine-source.cjs') + ';this.recover=createRecoverableGame; this.data=DATA;', ctx);

function game(cm) {
  const g = ctx.recover({ code: 'CATS', cm });
  g.addPlayer('a', 'Ana', 0, false, true);
  return g;
}
const all = () => Object.keys(ctx.data.cats);

test('four distinct categories are offered', () => {
  const g = game(false);
  try { for (let i = 0; i < 200; i++) { const o = g._offerCats(all()); assert.equal(o.length, 4); assert.equal(new Set(o).size, 4); } } finally { g.stop(); }
});

test('recently offered and just-played categories return rarely', () => {
  const g = game(false);
  try {
    g._G.catRec = [{ o: ['Sport', 'Nogomet', 'Film i TV', 'Glazba'], w: 'Sport' }];
    let sport = 0, other = 0, n = 2000;
    for (let i = 0; i < n; i++) { const o = g._offerCats(all()); if (o.includes('Sport')) sport++; if (o.includes('Povijest')) other++; }
    assert.ok(sport < other * 0.2, `Sport ${sport} vs Povijest ${other}`);
  } finally { g.stop(); }
});

test('linked categories are boosted but never take over the whole offer', () => {
  const g = game(true);
  try {
    g._G.catRec = [{ o: ['Sport', 'Povijest', 'Životinje', 'Hrana i piće'], w: 'Sport' }];
    const kin = new Set(['Nogomet', 'Olimpijske igre', 'Rekordi i superlativi', 'Automobili i promet']);
    let withKin = 0, allKin = 0, n = 1000;
    for (let i = 0; i < n; i++) { const o = g._offerCats(all()); const k = o.filter((c) => kin.has(c)).length; if (k >= 1) withKin++; if (k === 4) allKin++; assert.equal(o.length, 4); }
    assert.ok(withKin > n * 0.95, 'srodna kategorija gotovo uvijek ponuđena: ' + withKin);
    assert.ok(allKin < n * 0.02, 'zaključavanje u jednu skupinu: ' + allKin);
    // nasumične kategorije izvan skupine i dalje se pojavljuju
    const seen = new Set(); for (let i = 0; i < 300; i++) for (const c of g._offerCats(all())) if (!kin.has(c)) seen.add(c);
    assert.ok(seen.size > 15);
  } finally { g.stop(); }
});

test('every category named in the links exists', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'engine.js'), 'utf8');
  const block = src.slice(src.indexOf('const CAT_GROUPS'), src.indexOf('function catKin'));
  for (const m of block.matchAll(/'([^']+)'/g)) assert.ok(ctx.data.cats[m[1]], 'nepoznata kategorija: ' + m[1]);
});
