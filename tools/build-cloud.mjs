import { cp, mkdir, readFile, rm, writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root, 'dist');
const { build } = await import('../server/build.mjs');
if (typeof build === 'function') await build();
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const name of ['index.html', 'styles.css', 'app.js', 'engine.js', 'diagnostics.js', 'season.js', 'daily.js', 'cloud-transport.js',
  'sw.js', 'sw-register.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  // data/ (pitanja s odgovorima) namjerno nije ovdje: igra ih ima samo na serveru (generated/engine.mjs)
  'icon.svg', 'og.jpg', 'audio', 'chars', 'fonts', 'ui', 'vendor']) {
  await cp(path.join(root, name), path.join(out, name), { recursive: true });
}
await writeFile(path.join(out, 'runtime-config.js'),
  '// Public endpoints only; never put credentials here.\n' +
  'globalThis.TAVERN_CLOUD = Object.freeze({apiOrigin:location.origin,publicUrl:location.origin+"/"});\n');
await writeFile(path.join(out, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  X-Frame-Options: DENY
/runtime-config.js
  Cache-Control: no-store
/sw.js
  Cache-Control: no-cache
`);
// u online verziji pitanja nikad ne stižu u preglednik, pa ih service worker ni ne traži
const swPath = path.join(out, 'sw.js'), sw = await readFile(swPath, 'utf8');
if (!sw.includes("const LAZY = ['./data/questions.js'];")) throw new Error('sw.js LAZY changed');
await writeFile(swPath, sw.replace("const LAZY = ['./data/questions.js'];", 'const LAZY = [];'));
// Brže prvo otvaranje: kod i stil u dist/ su smanjeni (oko 25 % manje i nakon Brotli kompresije).
// Bez spajanja datoteka i bez preimenovanja globalnih imena: skripte i dalje dijele globalni opseg kao i izvor.
// Izvor ostaje čitljiv; testovi u pregledniku rade na izvoru, a smanjeni dist/ provjerava CI posao cloud (pravi Worker).
const { transform } = await import('esbuild');
for (const f of ['styles.css', 'app.js', 'engine.js', 'diagnostics.js', 'season.js', 'daily.js', 'cloud-transport.js', 'sw-register.js', 'vendor/qrcode.js']) {
  const p = path.join(out, f), src = await readFile(p, 'utf8');
  const { code } = await transform(src, { loader: f.endsWith('.css') ? 'css' : 'js', minify: true, target: 'esnext', legalComments: 'none' });
  if (code.length < 0.25 * src.length) throw new Error('Minified output suspiciously small: ' + f);
  await writeFile(p, code);
}
let index = await readFile(path.join(out, 'index.html'), 'utf8');
if (!/connect-src [^;]+;/.test(index)) throw new Error('CSP connect-src directive missing from HTML');
index = index.replace(/connect-src [^;]+;/, "connect-src 'self' wss://*.workers.dev;");
await writeFile(path.join(out, 'index.html'), index);
if (!index.includes('runtime-config.js') || !index.includes('cloud-transport.js')) throw new Error('Cloud transport missing from HTML');
for (const privatePath of ['server', '.git', '.env', 'android', 'package.json', 'data']) {
  try { await access(path.join(out, privatePath)); throw new Error('Private source copied: ' + privatePath); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
}
console.log('Cloudflare static assets prepared in dist; authoritative server configured.');
