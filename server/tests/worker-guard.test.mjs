import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build as buildEngine } from '../build.mjs';
await buildEngine();
const worker = (await import('../worker.mjs')).default;
const { sameSecret } = await import('../worker.mjs');

test('ograničenje zahtjeva: 429 kad ograničivač odbije, zdravlje uvijek prolazi, bez veze nema ograničenja', async () => {
  const keys = [];
  const env = (success) => ({ ALLOWED_ORIGINS: '', API_LIMIT: { limit: async ({ key }) => { keys.push(key); return { success }; } } });
  const req = (path, ip) => new Request('https://x.example' + path, { method: 'POST', headers: { 'Content-Type': 'text/plain', ...(ip ? { 'CF-Connecting-IP': ip } : {}) }, body: '{}' });
  let r = await worker.fetch(req('/api/daily/state', '203.0.113.7'), env(false));
  assert.equal(r.status, 429); assert.equal((await r.json()).reason, 'rate'); assert.equal(r.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.deepEqual(keys, ['203.0.113.7']);
  r = await worker.fetch(new Request('https://x.example/api/health'), env(false));
  assert.equal(r.status, 200, 'provjera zdravlja ne troši ograničenje');
  r = await worker.fetch(req('/api/daily/state'), env(true));
  assert.equal(r.status, 400, 'propušten zahtjev ide dalje (ovdje neispravno tijelo)');
  const broken = { API_LIMIT: { limit: async () => { throw Error('down'); } } };
  assert.equal((await worker.fetch(req('/api/daily/state'), broken)).status, 400, 'kvar ograničivača ne blokira igru');
  assert.equal((await worker.fetch(req('/api/daily/state'), {})).status, 400, 'bez veze API_LIMIT nema ograničenja');
});

test('tajne se uspoređuju točno', () => {
  assert.equal(sameSecret('a'.repeat(22), 'a'.repeat(22)), true);
  assert.equal(sameSecret('a'.repeat(22), 'a'.repeat(21) + 'b'), false);
  assert.equal(sameSecret('a'.repeat(22), 'a'.repeat(21)), false);
  assert.equal(sameSecret(undefined, 'a'), false);
  assert.equal(sameSecret('č'.repeat(2), 'č'.repeat(2)), true);
});
