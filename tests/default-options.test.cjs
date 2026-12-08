const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const ctx = vm.createContext({ crypto: require('node:crypto').webcrypto, setTimeout, clearTimeout });
vm.runInContext(require('./engine-source.cjs') + ';this.recover=createRecoverableGame;', ctx);

test('nova soba: Krčmarovo prijestolje i bez „Što misli većina” i „Uljeza”', () => {
  const g = ctx.recover({ code: 'DEF1' });
  g.addPlayer('a', 'Ana', 0, false, true);
  const o = g.view().opt;
  assert.equal(o.end, 'throne');
  assert.deepEqual([...o.mgOff].sort(), ['maj', 'uljez']);
});

test('domaćin može vratiti piramidu i uključiti obje mini-igre', () => {
  const g = ctx.recover({ code: 'DEF2' });
  g.addPlayer('a', 'Ana', 0, false, true);
  g.setOpt('end', 'pyr'); g.setOpt('mg', []);
  const o = g.view().opt;
  assert.equal(o.end, 'pyr');
  assert.deepEqual([...o.mgOff], []);
});
