'use strict';
// Greške nađene pregledom v216–v231: nevidljiva Pljačka i bonus za niz, Zrcalo bez učinka u piramidi, oznaka runde, najava moći, popis sw.js.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
function make(n = 3) {
  const box = vm.createContext({ setTimeout, clearTimeout });
  vm.runInContext(require('./engine-source.cjs') + '\nthis.game=createGame({code:"AUDT",noTv:true});', box);
  const g = box.game; ['a', 'b', 'c'].slice(0, n).forEach((id, i) => g.addPlayer(id, 'P' + id, i, false)); g.start(); return g;
}
function score(g, tw, ans) {
  Object.assign(g._G, { ph: 'question', dur: 16000, tw, rmult: 1.25, inFinale: false, q: { c: 'T', t: 'Q', o: ['A', 'B', 'C', 'D'], a: 0 } });
  for (const [id, x] of Object.entries(ans)) Object.assign(g._p(id), { score: 0, streak: 0, dbl: false, uc: false, okl: null, cp: 0, ansMs: 4000 }, x);
  g._endPhase(); assert.equal(g._G.ph, 'reveal');
}
test('zbroj dijelova na otkrivanju jednak je promjeni rezultata, i uz Pljačku i uz bonus za niz', () => {
  const g = make();
  try {
    const before = { a: 500, b: 4000, c: 300 };
    score(g, 'pljacka', { a: { score: 500, ans: 0, ansMs: 1000, streak: 2 }, b: { score: 4000, ans: 1 }, c: { score: 300, ans: 0, ansMs: 3000 } });
    const P = Object.fromEntries(plain(g.view()).P.map((p) => [p.id, p]));
    for (const id of ['a', 'b', 'c']) assert.equal(before[id] + (P[id].g || 0) + (P[id].tp || 0), P[id].sc, id);
    assert.equal(P.a.tp, 250); assert.equal(P.b.tp, -250); assert.equal(P.c.tp, undefined);
    assert.equal(P.a.sb, 150); assert.equal(P.a.sn, 3);
    g._G.inFinale = true; const v = plain(g.view());
    assert.equal(v.tws, undefined, 'stara pljačka se ne pojavljuje u finalu');
    assert.ok(v.P.every((p) => p.tp === undefined && p.sb === undefined));
  } finally { g.stop(); }
});
test('Copy: istim vremenom pljačka izvornik, ne onaj tko je kopirao', () => {
  const g = make();
  try {
    score(g, 'pljacka', { a: { score: 0, ans: -1, cp: 1, cpSel: 'c' }, b: { score: 5000, ans: 1 }, c: { score: 0, ans: 0, ansMs: 1500 } });
    assert.equal(plain(g.view()).tws.t, 'c');
  } finally { g.stop(); }
});
test('Čisto znanje ne najavljuje moći; prva runda na TV-u nudi samo osnovne', () => {
  const g = make();
  try {
    Object.assign(g._G, { ph: 'voteResult', bdone: 4, tw: 'cisto' }); assert.equal(g.view().nextPw, 0);
    g._G.tw = 'munja'; assert.equal(g.view().nextPw, 1);
    Object.assign(g._G, { ph: 'power', rnd: 1, tw: null }); assert.deepEqual(plain(g.view()).pb.sort(), ['led', 'pola', 'sluz', 'stit', 'utjeha']);
    g._G.rnd = 2; assert.equal(g.view().pb, undefined);
  } finally { g.stop(); }
});
test('zaglavlje: naslov runde s podnaslovom i dalje pokazuje Runda N/M', () => {
  const src = read('app.js').match(/function hudRound\(rl, nr\) \{.*\}/)[0], f = vm.runInNewContext('(' + src + ')');
  assert.equal(f('Runda 2 · Zaplet', 3), 'Runda 2/3'); assert.equal(f('Runda 1', 4), 'Runda 1/4'); assert.equal(f('Veliko finale', 3), 'Veliko finale');
});
test('sw.js: popisi predmemorije nemaju rupa i svaka datoteka postoji', () => {
  const s = read('sw.js'), pick = (n) => vm.runInNewContext(s.match(new RegExp('const ' + n + ' = (\\[[\\s\\S]*?\\]);'))[1]);
  for (const u of [...pick('CORE'), ...pick('EXTRA')]) {
    assert.equal(typeof u, 'string', 'rupa u popisu');
    if (u !== './') assert.ok(fs.existsSync(path.join(__dirname, '..', u)), u);
  }
});
test('piramida primjenjuje Zrcalo, a glazba se traži sve dok ne krene', () => {
  const a = read('app.js'), fin = a.slice(a.indexOf('function finalePhone'), a.indexOf('function bindPhone'));
  assert.match(fin, /fx-zrcalo/); assert.match(a, /if \(wantMusic \|\| lastWantMusic\)/);
});
