// Snimke ekrana mobitelskog prikaza na tabletu i računalu (i mobitel radi usporedbe), za skill tablet-desktop.
// Pokretanje: CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/wide-shots.cjs [izlazna mapa] [ekrani,odvojeni,zarezom]
// Okolina: SIZES=mobitel,laptop (samo te veličine), CSS=<datoteka> (probni CSS za varijantu, ubacuje se nakon crtanja),
// DUMP=1 (ispiše strukturu #app, za pisanje probnog CSS-a), PROBE=<JS izraz> (ispiše njegovu vrijednost na svakom ekranu).
// Izlaz: <mapa>/<veličina>/<ekran>.png i <mapa>/index.html (svi ekrani po veličinama, za pregled jednim pogledom).
// Stanja dolaze iz jezgre igre (kao u testovima), bez servera i mreže; vanjski zahtjevi se odbijaju.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');
let pw; try { pw = require('playwright'); } catch { pw = require('/workspace/trivia-browsers/node_modules/playwright'); }
const root = path.join(__dirname, '..');
const out = path.resolve(process.argv[2] || path.join(root, 'shots-wide'));
const only = (process.argv[3] || '').split(',').filter(Boolean);

// Veličine vidljivog dijela preglednika (bez adresne trake i traka sustava), približno.
const SIZES = [
  { id: 'mobitel', w: 390, h: 664, n: 'iPhone 13–15 (referenca)' },
  { id: 'mobitel-mali', w: 375, h: 553, n: 'mali mobitel (Safari s trakama)' },
  { id: 'mobitel-visok', w: 412, h: 860, n: 'visok Android' },
  { id: 'mobitel-pwa', w: 412, h: 827, n: 'Android, aplikacija s početnog zaslona' },
  { id: 'mobitel-android', w: 412, h: 893, n: 'Android, preglednik (dugi ekran)' },
  { id: 'tablet-usp', w: 820, h: 1106, n: 'iPad Air uspravno' },
  { id: 'tablet-pol', w: 1180, h: 746, n: 'iPad Air položeno' },
  { id: 'tablet-mali', w: 744, h: 1059, n: 'iPad mini uspravno' },
  { id: 'laptop', w: 1366, h: 657, n: 'laptop 1366×768' },
  { id: 'laptop-mac', w: 1440, h: 789, n: 'MacBook Air 13"' },
  { id: 'desktop', w: 1920, h: 969, n: 'monitor 1920×1080' },
];

let html = require('../tests/page-source.cjs');
html = html.replace('  setInterval(tick, 100);', '  setInterval(tick, 100); window.testUI = (d) => { if (d._mode === "tv") { mode = "host"; applyState(d); tvV(d); return; } PID = "one"; mode = d._mode || "player"; applyState(d); if (d._L) { Object.assign(L, d._L); phoneRender(false); } };');
{ const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map((x) => x[1]).filter((x) => x.trim());
  const hashes = html.split('</head>')[0].match(/sha256-[A-Za-z0-9+/=]+/g);
  hashes.forEach((h, i) => { html = html.replace(h, 'sha256-' + crypto.createHash('sha256').update(scripts[i]).digest('base64')); }); }

const box = vm.createContext({ setTimeout, clearTimeout });
vm.runInContext(require('../tests/engine-source.cjs') + '\nthis.game = createGame({ code: "TEST" });', box);
const g = box.game;
[['one', 'Mateo', 7], ['two', 'Iva', 1], ['p3', 'Marko', 3], ['p4', 'Ana', 4]].forEach(([id, n, a]) => g.addPlayer(id, n, a, false));
Object.assign(g._G, { s: 5, q: { c: 'Videoigre', t: 'Koja je tvrtka napravila igru Minecraft?', o: ['Mojang', 'Valve', 'Nintendo', 'Ubisoft'], a: 0 }, dur: 20000, endsAt: Date.now() + 20000, ev: [] });
const SC = { one: 2122, two: 3522, p3: 4228, p4: 3367 };
const view = (ph, extra) => { g._G.ph = ph; g._G.s++; const d = JSON.parse(JSON.stringify(g.view())); d.P.forEach((p) => { p.sc = SC[p.id]; }); return Object.assign(d, extra || {}); };

const SCREENS = {
  pocetni: { n: 'Početni ekran', home: true },
  predvorje: { n: 'Predvorje (domaćin)', d: () => Object.assign(view('lobby'), { _mode: 'hostp' }) },
  glasanje: { n: 'Glasanje za kategoriju', d: () => Object.assign(view('question'), { ph: 'vote', cats: ['Kemija', 'Kuhinje svijeta', 'Moda', 'Videoigre'] }) },
  pitanje: { n: 'Pitanje (bez TV-a)', d: () => Object.assign(view('question'), { tvq: 0, ntv: 1 }) },
  otkrivanjeHod: { n: 'Otkrivanje: likovi na odgovorima', d: () => { const d = Object.assign(view('reveal'), { tvq: 0, ntv: 1 }); d.ms = Math.max(0, d.dur - 400); return d; } },
  pitanje6: { n: 'Pitanje sa 6 igrača (polica)', d: () => { const d = Object.assign(view('question'), { tvq: 0, ntv: 1 }); const b = d.P.slice(0, 2).map((p, k) => Object.assign(JSON.parse(JSON.stringify(p)), { id: 'x' + k, n: 'Gost ' + (k + 1), a: (p.a + 3 + k) % 8 })); d.P = d.P.concat(b); return d; } },
  ploca: { n: 'Bodovi nakon pitanja', d: () => { const d = view('reveal'); d.ms = Math.max(0, d.dur - 30000); d.P.forEach((p) => { p.g = { one: 120, two: 0, p3: 240, p4: 60 }[p.id]; }); return d; } },
  plocaTron: { n: 'Bodovi nakon pitanja (prijestolje)', d: () => { const d = view('reveal'); d.ms = Math.max(0, d.dur - 30000); d.P.forEach((p) => { p.g = { one: 120, two: 0, p3: 240, p4: 60 }[p.id]; }); d.th = { n: 5, lead: 'p3', cat: 'Povijest' }; d.rw = 1; return d; } },
  plocaSve: { n: 'Bodovi: utjeha, oklada i ulog u istom retku', d: () => { const d = view('reveal'); d.ms = Math.max(0, d.dur - 30000); d.P.forEach((p) => { p.g = { one: 120, two: 0, p3: 1240, p4: 60 }[p.id]; }); d.P[0].ub = 350; d.P[0].br = -1320; d.P[1].oq = -1; d.P[1].br = 2350; d.P[2].ob = 1240; d.P[2].br = 960; d.P[3].ub = 350; d.P[3].ob = 880; return d; } },
  plocaZnacke: { n: 'Bodovi nakon pitanja (prijestolje, značke)', d: () => { const d = view('reveal'); d.ms = Math.max(0, d.dur - 30000); d.P.forEach((p) => { p.g = { one: 120, two: 0, p3: 240, p4: 60 }[p.id]; }); d.th = { n: 5, lead: 'p3', cat: 'Povijest' }; d.rw = 1; d.P.forEach((p, k) => { p.br = [2350, 0, -320, 960][k]; }); return d; } },
  plocaSdna: { n: 'Bodovi: S dna na vrh i ulozi', d: () => { const d = view('reveal'); d.ms = Math.max(0, d.dur - 30000); d.P.forEach((p) => { p.g = { one: 120, two: 0, p3: 240, p4: 60 }[p.id]; }); d.rw = 1; d.P.forEach((p, k) => { p.br = [1980, 0, -780, 660][k]; p.g = [1271, 0, 1172, 1037][k]; }); d.mo = { k: 'COMEBACK_BIG', t: '🏆 S dna na vrh!', a: ['one'] }; return d; } },
  plocaIzazov: { n: 'Bodovi nakon pitanja: izazov vođi', d: () => { const d = view('reveal'); d.ms = Math.max(0, d.dur - 30000); d.P.forEach((p) => { p.g = { one: 120, two: 0, p3: 240, p4: 60 }[p.id]; }); d.rw = 1; d.lc = { a: 'one', b: 'p3', st: 'o', sb: 300, sa: 150, g: 150 }; d.P.forEach((p, k) => { p.ob = [0, 601, 0, 0][k]; }); return d; } },
  plocaIzazovDa: { n: 'Izazov vođi prihvaćen', d: () => { const d = view('reveal'); d.ms = Math.max(0, d.dur - 30000); d.P.forEach((p) => { p.g = { one: 120, two: 0, p3: 240, p4: 60 }[p.id]; }); d.rw = 1; d.lc = { a: 'one', b: 'p3', st: 'y', sb: 300, sa: 150, g: 150 }; d.P.forEach((p, k) => { p.ob = [0, 601, 0, 0][k]; }); return d; } },
  plocaIzazovCeka: { n: 'Izazov vođi: drugi igrač čeka', d: () => { const d = view('reveal'); d.ms = Math.max(0, d.dur - 30000); d.P.forEach((p) => { p.g = { one: 120, two: 0, p3: 240, p4: 60 }[p.id]; }); d.rw = 1; d.lc = { a: 'p4', b: 'p3', st: 'o', sb: 300, sa: 150, g: 150 }; d.P.forEach((p, k) => { p.ob = [0, 601, 0, 0][k]; }); return d; } },
  poredak: { n: 'Mini igra: Poredaj', d: () => Object.assign(view('question'), { ph: 'order', or: { t: 'Planeti po veličini', lo: 'najmanji', hi: 'najveći', it: ['Zemlja', 'Merkur', 'Jupiter', 'Mars'] } }) },
  upute: { n: 'Upute mini igre (prvi put)', d: () => { g._G.ht = { k: 'hilo', first: 1, chal: 1 }; return view('howto'); } },
  uputeSort: { n: 'Upute: Razvrstaj (primjer)', d: () => { g._G.ht = { k: 'sort', first: 1, chal: 1 }; return view('howto'); } },
  pitanjeSlikaOdg: { n: 'Pitanje sa slikom, odgovor zaprimljen', d: () => { const d = Object.assign(view('question'), { tvq: 0, ntv: 1 }); d.q = Object.assign({}, d.q, { c: 'Geografija', t: 'Koji su ovo slapovi na granici SAD-a i Kanade?', o: ['Viktorijini', 'Plitvice', 'Niagara', 'Angelov'], img: { cm: 'a/ab/Niagara.jpg', by: 'Photo (c)2007 Helen Filatova', lic: 'CC BY 2.0' } }); d.P.forEach((p) => { p.ok = p.id === 'one' || p.id === 'two'; }); return d; } },
  // obrati, nove moći i ubrzanje (v232)
  obratPitanje: { n: 'Krčmarev obrat: Munja', d: () => Object.assign(view('question'), { tvq: 0, ntv: 1, tw: { k: 'munja', n: 'Munja', d: '10 s · 2× bodovi' } }) },
  obratPljacka: { n: 'Obrat Pljačka: pitanje', d: () => Object.assign(view('question'), { tvq: 0, ntv: 1, tw: { k: 'pljacka', n: 'Pljačka', d: 'Najbrži točan uzima 250 vodećem' } }) },
  obratPljackaRez: { n: 'Obrat Pljačka: ploča bodova', d: () => { const d = Object.assign(view('reveal'), { tvq: 0, ntv: 1 }); d.ms = Math.max(0, d.dur - 30000); d.P.forEach((p) => { p.g = { one: 1420, two: 0, p3: 0, p4: 900 }[p.id]; p.ch = p.g ? 0 : 1; }); Object.assign(d.P[0], { sb: 150, sn: 3, tp: 250 }); d.P[2].tp = -250; d.tw = { k: 'pljacka', n: 'Pljačka', d: 'Najbrži točan uzima 250 vodećem' }; d.tws = { f: 'p3', t: 'one', a: 250 }; return d; } },
  obratPljackaTv: { n: 'Obrat Pljačka: otkrivanje na TV-u', d: () => Object.assign(SCREENS.obratPljackaRez.d(), { ntv: 0, _mode: 'tv' }) },
  obratIzbor: { n: 'Obrat Čisto znanje: odabrana kategorija', d: () => Object.assign(view('question'), { ph: 'voteResult', ntv: 1, cw: 1, nextPw: 0, tw: { k: 'cisto', n: 'Čisto znanje', d: 'Bez moći na ovom pitanju' }, cats: ['Kemija', 'Kuhinje svijeta', 'Moda', 'Videoigre'] }) },
  moci: { n: 'Odabir moći', d: () => { const d = Object.assign(view('power'), { ntv: 1 }); d.P[0].of = ['zrcalo', 'ples', 'sapat']; return d; } },
  mociMeta: { n: 'Odabir mete (Tihi šapat)', d: () => Object.assign(SCREENS.moci.d(), { _L: { pw: 'sapat' } }) },
  mociTv: { n: 'Odabir moći na TV-u', d: () => Object.assign(view('power'), { _mode: 'tv' }) },
  zrcalo: { n: 'Pitanje pod Zrcalom i Plesačem', d: () => { const d = Object.assign(view('question'), { tvq: 0, ntv: 1 }); d.P[0].fx = ['zrcalo', 'ples']; d.ev = [{ f: 'two', p: 'zrcalo', t: 'one' }, { f: 'p3', p: 'ples', t: 'one' }]; return d; } },
  sapat: { n: 'Pitanje uz Tihi šapat', d: () => Object.assign(view('question'), { tvq: 0, ntv: 1, pv: { note: null, sap: { t: 'two', ch: 2 } } }) },
  zrcaloFinale: { n: 'Piramida pod Zrcalom', d: () => { const d = Object.assign(view('question'), { ph: 'fq', ntv: 1, fin: 1, steps: 13, dur: 10000, ms: 9000 }); d.q = { c: 'Točno ili netočno', t: 'Zagreb je glavni grad Hrvatske.', o: ['Točno', 'Netočno'] }; d.P.forEach((p, k) => { p.st = 3 + k; p.fu = 3 + k; p.fp = 0; p.fr = 1; }); d.P[0].fx = ['zrcalo']; return d; } },
  runda: { n: 'Najava runde', d: () => { g._G.intro = { t: 'Runda 1 · Zagrijavanje', sub: 'Brži točan odgovor donosi više bodova.' }; const d = Object.assign(view('intro'), { ntv: 1, rl: 'Runda 1 · Zagrijavanje', dur: 3500, ms: 1500 }); return d; } },
  dvobojNajava: { n: 'Izazov vođi: najava', d: () => Object.assign(view('question'), { ph: 'duelIntro', ntv: 1, du: { a: 'one', b: 'p3', sa: 150, sb: 300 }, dur: 2600, ms: 1500 }) },
  pobjednik: { n: 'Ekran pobjednika', d: () => view('final') },
  pobjednikIsti: { n: 'Ekran pobjednika, jednaki bodovi dijele mjesto', d: () => { const d = view('final'); d.th = 1; d.win = 'p3'; d.rank = null; d.P.forEach((p) => { p.sc = p.id === 'p3' ? 2500 : 0; }); return d; } },
  plocaIsti: { n: 'Bodovi: jednaki bodovi dijele mjesto', d: () => { const d = view('reveal'); d.ms = Math.max(0, d.dur - 30000); d.P.forEach((p) => { p.sc = p.id === 'p4' ? 1700 : 0; p.g = 0; }); return d; } },
  poredakRez: { n: 'Mini igra: Poredaj, otkrivanje (rješenje)', d: () => Object.assign(view('question'), { ph: 'orderReveal', ntv: 1, dur: 8000, ms: 7800, or: { t: 'Vrhovi po visini', lo: 'najniži', hi: 'najviši', it: ['Sljeme', 'Mont Everest', 'Dinara', 'Mont Blanc'], key: [0, 3, 1, 2], v: ['1033 m', '8849 m', '1831 m', '4806 m'] } }) },
  poredakRezPloca: { n: 'Mini igra: Poredaj, otkrivanje (ploča)', d: () => Object.assign(SCREENS.poredakRez.d(), { ms: 2500 }) },
  poveziRez: { n: 'Mini igra: Poveži, otkrivanje (rješenje)', d: () => Object.assign(view('question'), { ph: 'linkReveal', ntv: 1, dur: 8000, ms: 7800, li: { t: 'Životinja i razred', L: ['Žaba', 'Krokodil', 'Morski pas', 'Orao'], R: ['Riba', 'Ptica', 'Vodozemac', 'Gmaz'], key: [2, 3, 0, 1] } }) },
  poveziRezPloca: { n: 'Mini igra: Poveži, otkrivanje (ploča)', d: () => Object.assign(SCREENS.poveziRez.d(), { ms: 2500 }) },
  razvrstajRez: { n: 'Mini igra: Razvrstaj, otkrivanje (rješenje)', d: () => Object.assign(view('question'), { ph: 'sortReveal', ntv: 1, dur: 8000, ms: 7800, so: { a: 'Afrička država', b: 'Južnoamerička država', it: ['Egipat', 'Peru', 'Nigerija', 'Čile', 'Kenija', 'Kolumbija', 'Maroko', 'Argentina'], key: [0, 1, 0, 1, 0, 1, 0, 1] } }) },
  pobjednikImena: { n: 'Ekran pobjednika, dulja imena', d: () => { const d = view('final'); const N = { one: 'Mateo', two: 'Aleksandra', p3: 'Marko', p4: 'Kristijan' }; d.P.forEach((p) => { p.n = N[p.id]; }); return d; } },
  procjena: { n: 'Krčmareva procjena', d: () => Object.assign(view('question'), { ph: 'num', nm: { k: 'est', n: 'Krčmareva procjena', list: [{ q: 'Koliko je visok Eiffelov toranj?', u: 'm' }] } }) },
  procjenaRez: { n: 'Procjena: otkrivanje', d: () => { const d = view('question'); d.ph = 'numReveal'; d.nm = { k: 'est', n: 'Krčmareva procjena', list: [{ q: 'Koliko je visok Eiffelov toranj?', u: 'm', a: 330 }] }; const G = { one: [300, 2, 200], two: [350, 3, 100], p3: [320, 1, 300], p4: [900, 4, 0] }; d.P.forEach((p) => { const x = G[p.id]; p.na = [[x[0]]]; p.nr = [x[1]]; p.np = [x[2]]; p.g = x[2]; }); return d; } },
  svitakRez: { n: 'Zapečaćeni svitak: otkrivanje', d: () => { const d = view('question'); d.ph = 'svitakReveal'; d.ntv = 1; d.dur = 12000; d.ms = 9000;
    d.sv = { n: 'Zapečaćeni svitak', t: 'Na granici kojih je dviju država [najviši vrh [najvišeg gorja na svijetu] Himalaje]?', ln: 3, l: [{ o: ['Himalaje', 'Alpe', 'Andi', 'Kavkaz'], a: 0, r: 'Himalaje' }, { o: ['K2', 'Mount Everest', 'Lhotse', 'Makalu'], a: 1, r: 'Mount Everest' }, { o: ['Nepala i Kine', 'Butana i Kine', 'Indije i Nepala', 'Pakistana i Kine'], a: 0 }] };
    d.P.forEach((p, k) => { p.g = [250, 600, 100, 0][k]; p.sa = [[0, 1, 1], [0, 1, 0], [0, 2, 3], [1, 0, 2]][k]; p.sp = [[100, 150], [100, 150, 250, 100], [100], []][k]; }); return d; } },
  procjenaTv: { n: 'Procjena: otkrivanje na TV-u', d: () => { const d = view('question'); d.ph = 'numReveal'; d.nm = { k: 'est', n: 'Krčmareva procjena', list: [{ q: 'Koliko je visok Eiffelov toranj?', u: 'm', a: 330 }] }; const G = { one: [300, 2, 200], two: [350, 3, 100], p3: [320, 1, 300], p4: [900, 4, 0] }; d.P.forEach((p) => { const x = G[p.id]; p.na = [[x[0]]]; p.nr = [x[1]]; p.np = [x[2]]; p.g = x[2]; }); d._mode = 'tv'; return d; } },
  procjenaJa4: { n: 'Procjena: otkrivanje, ja četvrti', d: () => { const d = view('question'); d.ph = 'numReveal'; d.nm = { k: 'est', n: 'Krčmareva procjena', list: [{ q: 'Koliko je visok Eiffelov toranj?', u: 'm', a: 330 }] }; const G = { one: [900, 4, 0], two: [350, 3, 100], p3: [320, 1, 300], p4: [300, 2, 200] }; d.P.forEach((p) => { const x = G[p.id]; p.na = [[x[0]]]; p.nr = [x[1]]; p.np = [x[2]]; p.g = x[2]; }); return d; } },
  procjenaJa4Bez: { n: 'Procjena: otkrivanje, ja četvrti, bez TV-a', d: () => { const d = view('question'); d.ph = 'numReveal'; d.nm = { k: 'est', n: 'Krčmareva procjena', list: [{ q: 'Koliko je visok Eiffelov toranj?', u: 'm', a: 330 }] }; const G = { one: [900, 4, 0], two: [350, 3, 100], p3: [320, 1, 300], p4: [300, 2, 200] }; d.P.forEach((p) => { const x = G[p.id]; p.na = [[x[0]]]; p.nr = [x[1]]; p.np = [x[2]]; p.g = x[2]; }); d.ntv = 1; return d; } },
};

(async () => {
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  const names = Object.keys(SCREENS).filter((k) => !only.length || only.includes(k));
  const errors = [];
  try {
    const pick = (process.env.SIZES || '').split(',').filter(Boolean);
    for (const s of SIZES.filter((x) => !pick.length || pick.includes(x.id))) {
      fs.mkdirSync(path.join(out, s.id), { recursive: true });
      for (const k of names) {
        const page = await browser.newPage({ viewport: { width: s.w, height: s.h } });
        page.on('pageerror', (e) => errors.push(s.id + '/' + k + ': ' + e.message));
        await page.addInitScript(() => { localStorage.setItem('mz_pid', 'one'); });
        await page.route('**/*', (r) => {
          const u = new URL(r.request().url());
          if (u.hostname !== 'game.test') return r.abort();
          if (u.pathname === '/') return r.fulfill({ body: html, contentType: 'text/html' });
          const f = path.join(root, decodeURIComponent(u.pathname.slice(1)));
          return f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ body: fs.readFileSync(f) }) : r.abort();
        });
        await page.goto('http://game.test/');
        await page.waitForTimeout(300);
        if (!SCREENS[k].home) await page.evaluate((d) => window.testUI(d), SCREENS[k].d());
        if (process.env.CSS) { await page.addStyleTag({ content: fs.readFileSync(process.env.CSS, 'utf8') }); await page.evaluate(() => window.dispatchEvent(new Event('resize'))); }
        await page.waitForTimeout(+process.env.WAIT || 900);
        if (process.env.DUMP) console.log(s.id + '/' + k + '\n' + await page.evaluate(() => { const walk = (e, d) => d > 6 ? '' : '  '.repeat(d) + e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : '') + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height) + '\n' + [...e.children].map((c) => walk(c, d + 1)).join(''); return walk(document.querySelector('#app'), 0); }));
        if (process.env.PROBE) console.log(s.id + '/' + k + ' ' + await page.evaluate(process.env.PROBE));
        await page.screenshot({ path: path.join(out, s.id, k + '.png') });
        await page.close();
      }
    }
  } finally { await browser.close(); }
  const shown = SIZES.filter((x) => !(process.env.SIZES || '') || process.env.SIZES.split(',').includes(x.id));
  const rows = names.map((k) => '<h2>' + SCREENS[k].n + '</h2><div class="row">' + SIZES.map((s) =>
    '<figure><img src="' + s.id + '/' + k + '.png" style="height:' + Math.round(360 * Math.min(1, 1106 / s.h)) + 'px"><figcaption>' + s.n + ' · ' + s.w + '×' + s.h + '</figcaption></figure>').join('') + '</div>').join('');
  fs.writeFileSync(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><title>Tablet i desktop</title><style>body{font:14px system-ui;background:#222;color:#eee;margin:16px}.row{display:flex;gap:12px;overflow-x:auto;align-items:flex-start}figure{margin:0}img{border:1px solid #555;display:block}figcaption{font-size:12px;color:#aaa;margin-top:4px}</style>' + rows);
  console.log(names.length * shown.length + ' snimki u ' + out + (errors.length ? '\npogreške stranice:\n' + errors.join('\n') : '\npogreške stranice: 0'));
  if (errors.length) process.exitCode = 1;
})();
