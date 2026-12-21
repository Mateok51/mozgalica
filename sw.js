// Mozgalica: kod igre (HTML, JS, CSS) uvijek ide preko mreže, a bez interneta se poslužuje zadnja spremljena verzija.
// Slike, zvukovi i fontovi poslužuju se iz predmemorije odmah, a u pozadini se osvježavaju (brže otvaranje na slaboj mreži).
const CACHE = 'mozgalica-v218';
const CORE = ['./', './index.html', './styles.css', './fonts/cinzel-800-latin.woff2', './fonts/cinzel-800-latin-ext.woff2', './fonts/nunito-latin.woff2', './fonts/nunito-latin-ext.woff2', './runtime-config.js', './cloud-transport.js', './diagnostics.js', './season.js', './daily.js', './app.js', './sw-register.js', './engine.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon.svg', './vendor/qrcode.js', './ui/challenge-medal.webp', './ui/bomb-effect.webp', './ui/bug-effect.webp', './ui/bot-medal.webp', './ui/pwm-utjeha.webp'];
// Pitanja (800 KB) treba samo uređaj koji vodi igru ili demo, pa se ne preuzimaju pri instalaciji ni u pozadini za goste.
// Kad domaćin prvi put otvori sobu, spremi ih fetch rukovatelj ispod i dalje rade bez mreže. Popis provjerava tests/offline.test.cjs.
const LAZY = ['./data/questions.js'];
// Ostale datoteke igre (likovi, grafika, zvukovi): ne blokiraju instalaciju, nego se spremaju u pozadini kad stranica to zatraži,
// da instalirana igra radi i bez mreže. Popis mora sadržavati sve iz chars/, ui/ i audio/ (provjerava tests/offline.test.cjs).
const EXTRA = [
  './ui/title3.webp', './ui/bg-tv-christmas.webp', './ui/bg-tv-newyear.webp', './ui/bg-tv-valentine.webp', './ui/bg-tv-carnival.webp', './ui/bg-tv-easter.webp', './ui/bg-tv-spring.webp', './ui/bg-tv-halloween.webp', './ui/bg-tv-winter.webp', './ui/bg-tv-autumn.webp', './ui/bg-tv-summer.webp', './ui/cat/estrada-i-slavne-osobe.webp', './ui/cat/anime-v2.webp', './ui/cat/prijatelji.webp', './ui/cat/slavni-parovi-i-obitelji.webp', './ui/cat/bozic-i-blagdani.webp', './ui/cat/internet-i-memovi.webp', './ui/cat/reklame-i-slogani.webp', './ui/cat/dinosauri-i-prapovijest.webp', './ui/cat/eurosong.webp', './ui/cat/brendovi-i-logotipi.webp', './ui/cat/izumi-i-otkrica.webp', './ui/cat/rekordi-i-superlativi.webp', './ui/cat/biljke-i-priroda.webp', './ui/cat/more-i-oceani.webp', './ui/cat/vrijeme-i-klima.webp', './ui/cat/drustvene-igre-i-igracke.webp', './ui/cat/bajke-i-djecje-price.webp', './ui/cat/serije.webp', './ui/cat/zastave-i-glavni-gradovi.webp', './ui/cat/europa.webp', './ui/cat/hrvatski-obicaji-i-bastina.webp', './ui/cat/hrvatski-gradovi-i-otoci.webp', './ui/cat/tehnologija-i-internet.webp', './ui/cat/superjunaci-i-stripovi.webp', './ui/cat/crtani-filmovi.webp', './ui/cat/automobili-i-promet.webp', './ui/cat/olimpijske-igre.webp', './ui/cat/nogomet.webp', './ui/cat/drevne-civilizacije.webp', './ui/cat/jezici-i-rijeci.webp', './ui/cat/mitologija.webp', './ui/cat/umjetnost.webp', './ui/cat/knjizevnost.webp', './ui/cat/matematika-i-brojevi.webp', './ui/cat/ljudsko-tijelo.webp', './ui/cat/svemir.webp', './ui/cat/opcenito.webp', './ui/cat/hrvatska.webp', './ui/cat/zivotinje.webp', './ui/cat/hrana-i-pice.webp', './ui/cat/glazba.webp', './ui/cat/film-i-tv.webp', './ui/cat/sport.webp', './ui/cat/znanost.webp', './ui/cat/povijest.webp', './ui/cat/geografija.webp', './ui/cat/kemija.webp', './ui/cat/kuhinje-svijeta.webp', './ui/cat/moda.webp', './ui/cat/videoigre.webp',
  './ui/ic-swords.webp', './ui/throne.webp', './ui/shelf.webp', './ui/ic-shield.webp', './ui/ic-crown.webp', './ui/ic-scroll.webp', './ui/ic-trophy.webp', './ui/ic-calendar.webp', './ui/ic-bolt.webp',
  './ui/ic-rope.webp', './ui/ic-scales.webp', './ui/ic-mask.webp', './ui/ic-crowd.webp', './ui/ic-ladder.webp', './ui/mg-medal.webp', './ui/banner.webp', './ui/tile3.webp', './ui/frame3.webp', './ui/ic-check.webp',
  './ui/logo-christmas.webp', './ui/logo-newyear.webp', './ui/logo-valentine.webp', './ui/logo-halloween.webp', './ui/logo-winter.webp', './ui/logo-carnival.webp', './ui/logo-easter.webp', './ui/logo-spring.webp', './ui/logo-summer.webp', './ui/logo-autumn.webp',
  './ui/season/christmas.webp', './ui/season/newyear.webp', './ui/season/valentine.webp', './ui/season/carnival.webp', './ui/season/easter.webp', './ui/season/halloween.webp', './ui/season/spring.webp', './ui/season/summer.webp', './ui/season/autumn.webp', './ui/season/winter.webp',
  './audio/beep.mp3', './audio/boom.mp3', './audio/confirm.mp3', './audio/correct.mp3', './audio/crack.mp3', './audio/fanfare.mp3',
  './audio/freeze.mp3', './audio/music.mp3', './audio/pick.mp3', './audio/pop.mp3', './audio/score.mp3', './audio/splat.mp3', './audio/squish.mp3', './audio/step.mp3',
  './audio/stingDuel.mp3', './audio/stingRise.mp3', './audio/stingSmall.mp3', './audio/stingTension.mp3', './audio/stingUp.mp3', './audio/tap.mp3',
  './audio/tick.mp3', './audio/timeup.mp3', './audio/whoosh.mp3', './audio/wrong.mp3', './audio/zap.mp3', './chars/kovac/attack.webp',
  './chars/kovac/happy.webp', './chars/kovac/idle.webp', './chars/kovac/sad.webp', './chars/kovac/shocked.webp', './chars/kovac/victory.webp',
  './chars/kuhar/attack.webp', './chars/kuhar/happy.webp', './chars/kuhar/idle.webp', './chars/kuhar/sad.webp', './chars/kuhar/shocked.webp',
  './chars/kuhar/victory.webp', './chars/macak/attack.webp', './chars/macak/happy.webp', './chars/macak/idle.webp', './chars/macak/sad.webp',
  './chars/macak/shocked.webp', './chars/macak/victory.webp', './chars/njusko/attack.webp', './chars/njusko/happy.webp', './chars/njusko/idle.webp',
  './chars/njusko/sad.webp', './chars/njusko/shocked.webp', './chars/njusko/victory.webp', './chars/sjena/attack.webp', './chars/sjena/happy.webp',
  './chars/sjena/idle.webp', './chars/sjena/sad.webp', './chars/sjena/shocked.webp', './chars/sjena/victory.webp', './chars/sova/attack.webp',
  './chars/sova/happy.webp', './chars/sova/idle.webp', './chars/sova/sad.webp', './chars/sova/shocked.webp', './chars/sova/victory.webp',
  './chars/zar/attack.webp', './chars/zar/happy.webp', './chars/zar/idle.webp', './chars/zar/sad.webp', './chars/zar/shocked.webp',
  './chars/zar/victory.webp', './chars/zlata/attack.webp', './chars/zlata/happy.webp', './chars/zlata/idle.webp', './chars/zlata/sad.webp',
  './chars/zlata/shocked.webp', './chars/zlata/victory.webp', './icon-maskable-512.png', './ui/ans-blue.webp',
  './ui/ans-green.webp', './ui/ans-red.webp', './ui/ans3-blue.webp', './ui/ans3-gold.webp', './ui/ans3-green.webp', './ui/ans3-red.webp',
  './ui/bg-tv.webp', './ui/bg-tavern.webp', './ui/candle-glow-a.webp', './ui/candle-glow-b.webp', './ui/bg-p.webp', './ui/btn3-blue.webp', './ui/btn3-green.webp', './ui/btn3-neutral.webp', './ui/home-plank.webp', './ui/home-plank2.webp', './ui/home-garl.webp', './ui/home-garl-christmas.webp', './ui/bg-tavern-newyear.webp', './ui/home-garl-newyear.webp', './ui/bg-tavern-valentine.webp', './ui/home-garl-valentine.webp', './ui/bg-tavern-carnival.webp', './ui/home-garl-carnival.webp', './ui/bg-tavern-easter.webp', './ui/home-garl-easter.webp', './ui/bg-tavern-spring.webp', './ui/home-garl-spring.webp', './ui/bg-tavern-halloween.webp', './ui/home-garl-halloween.webp', './ui/bg-tavern-winter.webp', './ui/home-garl-winter.webp', './ui/bg-tavern-autumn.webp', './ui/home-garl-autumn.webp', './ui/bg-tavern-summer.webp', './ui/home-garl-summer.webp', './ui/hdr-winter.webp', './ui/hdr-hang-winter.webp', './ui/hdr-plain-winter.webp', './ui/hdr-plain-hang-winter.webp', './ui/hdr-autumn.webp', './ui/hdr-hang-autumn.webp', './ui/hdr-plain-autumn.webp', './ui/hdr-plain-hang-autumn.webp', './ui/hdr-summer.webp', './ui/hdr-hang-summer.webp', './ui/hdr-plain-summer.webp', './ui/hdr-plain-hang-summer.webp', './ui/hdr-spring.webp', './ui/hdr-hang-spring.webp', './ui/hdr-plain-spring.webp', './ui/hdr-plain-hang-spring.webp', './ui/hdr-halloween.webp', './ui/hdr-hang-halloween.webp', './ui/hdr-plain-halloween.webp', './ui/hdr-plain-hang-halloween.webp', './ui/hdr-carnival.webp', './ui/hdr-hang-carnival.webp', './ui/hdr-plain-carnival.webp', './ui/hdr-plain-hang-carnival.webp', './ui/hdr-easter.webp', './ui/hdr-hang-easter.webp', './ui/hdr-plain-easter.webp', './ui/hdr-plain-hang-easter.webp', './ui/hdr-christmas.webp', './ui/hdr-hang-christmas.webp', './ui/hdr-plain-christmas.webp', './ui/hdr-plain-hang-christmas.webp', './ui/hdr-newyear.webp', './ui/hdr-hang-newyear.webp', './ui/hdr-plain-newyear.webp', './ui/hdr-plain-hang-newyear.webp', './ui/hdr-valentine.webp', './ui/hdr-hang-valentine.webp', './ui/hdr-plain-valentine.webp', './ui/hdr-plain-hang-valentine.webp', './ui/menu-round.webp',
  './ui/btn3-orange.webp', './ui/btn3-purple.webp', './ui/btn3-red.webp', './ui/btn3-wood.webp', './ui/door7-blue.webp', './ui/door7-gold.webp', './ui/door7-green.webp', './ui/door7-red.webp', './ui/logo.webp',
  './ui/panel.webp', './ui/panel-purple.webp', './ui/parch.webp', './ui/pp-medal.webp', './ui/pwm-bomba.webp', './ui/pw-card.webp', './ui/pwm-copy.webp', './ui/pwm-dupli.webp',
  './ui/pwm-grick.webp', './ui/pwm-led.webp', './ui/pwm-oklada.webp', './ui/pwm-pola.webp', './ui/pwm-sluz.webp', './ui/bg-tavern-christmas.webp', './ui/pwm-stit.webp',
  './ui/qpanel3.webp', './ui/round3.webp', './ui/step.webp', './ui/timer2.webp', './ui/bar-top.webp', './ui/bar-track.webp', './ui/sign3.webp', './ui/sign-arc.webp', './ui/pp-card4.webp', './ui/hdr.webp', './ui/hdr-plain.webp', './ui/hdr-top.webp', './ui/hdr-side.webp', './ui/hdr-plain-side.webp', './ui/rosette.webp', './ui/pp-tab.webp', './ui/coin3.webp', './ui/pp-badge.webp', './ui/medal1.webp', './ui/medal2.webp', './ui/medal3.webp', './ui/key4.webp', './ui/pad4.webp', './ui/qnum.webp', './ui/bet-green.webp', './ui/bet-blue.webp', './ui/bet-gold.webp', './ui/bet-red.webp', './ui/bet-silver.webp', './ui/bet-bronze.webp', './ui/win-pod.webp', './ui/win-title.webp', './ui/btn-green4.webp', './ui/row-parch.webp', './ui/row-wood.webp', './ui/rosette1.webp', './ui/rosette2.webp', './ui/rosette3.webp', './ui/lob-card.webp', './ui/lob-card2.webp', './ui/lob-ring.webp', './ui/lob-title.webp', './ui/tag-green.webp', './ui/tag-yellow.webp', './ui/code-plaque.webp', './ui/lob-frame.webp', './ui/btn-avatar.webp', './ui/btn-settings.webp', './ui/btn-invite.webp', './ui/set-sign.webp', './ui/set-panel.webp', './ui/set-minus.webp', './ui/set-plus.webp', './ui/set-counter.webp', './ui/bot-gold.webp', './ui/bot-iron.webp', './ui/set-rope.webp', './ui/rope-plain.webp', './ui/rope-bow.webp', './ui/set-ribbon.webp', './ui/set-orn-l.webp', './ui/set-orn-r.webp', './ui/btn-parch.webp', './ui/btn-red4.webp', './ui/ic-hourglass.webp', './ui/ic-dice.webp', './ui/ic-chain.webp', './ui/ic-bolt2.webp', './ui/ic-xswords.webp', './ui/ic-crown2.webp', './ui/ic-pyramid.webp', './ui/chip-off.webp', './ui/chip-on.webp', './ui/tgl-off.webp', './ui/tgl-on.webp', './ui/hang.webp', './ui/qframe.webp', './ui/mark-ok.webp', './ui/mark-no.webp', './ui/ic-seal.webp', './ui/seal-red.webp', './ui/seal-broken.webp', './ui/scroll-rod.webp',
];
// Objave su česte, a slike, zvukovi i fontovi se rijetko mijenjaju: nova predmemorija preuzima ih iz zadnje starije verzije
// umjesto da ih svaki igrač nakon svake objave ponovno preuzme (oko 4 MB). Prije prijenosa svaka se datoteka provjeri na serveru
// (ETag, odgovor 304 bez sadržaja); promijenjena se preuzme nova, a bez mreže ostaje stara. Bez ETaga se ništa ne prenosi.
const cacheVer = (k) => { const m = /^mozgalica-v(\d+)$/.exec(k); return m ? +m[1] : -1; };
async function carryMedia(c) {
  const mine = cacheVer(CACHE), seen = new Set(), jobs = [];
  // najnovija starija verzija ima prednost; novije (povratak na stariju objavu) i tuđe predmemorije se ne koriste
  const olds = (await caches.keys()).filter((k) => cacheVer(k) >= 0 && cacheVer(k) < mine).sort((a, b) => cacheVer(b) - cacheVer(a));
  for (const k of olds) {
    const old = await caches.open(k);
    for (const req of await old.keys()) {
      if (!MEDIA.test(new URL(req.url).pathname) || seen.has(req.url)) continue;
      seen.add(req.url); jobs.push([req, old]);
    }
  }
  const worker = async () => {
    for (let j = jobs.shift(); j; j = jobs.shift()) {
      const [req, old] = j, res = await old.match(req), tag = res && res.headers && res.headers.get('etag');
      if (!tag) continue;
      let fresh;
      try { fresh = await fetch(req.url, { cache: 'no-store', headers: { 'If-None-Match': tag } }); } catch (e) { await c.put(req, res); continue; }
      if (fresh.status === 304) await c.put(req, res);
      else if (fresh.ok && fresh.status === 200) await c.put(req, fresh);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
}
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await carryMedia(c).catch(() => {});
    const need = [];
    for (const u of CORE) if (!(MEDIA.test(u) && (await c.match(u)))) need.push(u);
    await c.addAll(need);
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Slike, zvukovi i fontovi mijenjaju se rijetko i velike su: prvo predmemorija (odmah), pa tiho osvježavanje u pozadini.
// Verzija predmemorije (CACHE) mijenja se pri svakoj objavi; kod kreće iznova, a mediji se prenose provjereni (carryMedia).
const MEDIA = /\.(?:webp|png|jpe?g|mp3|woff2)$/i;
function refresh(req) {
  return fetch(req, { cache: 'no-cache' }).then((res) => {
    if (res.ok && res.status === 200) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
    return res;
  });
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // sve što igra treba je na vlastitom izvoru
  if (MEDIA.test(url.pathname)) {
    if (req.headers && req.headers.has('range')) return;   // djelomični zahtjevi (mp3 premotavanje) idu izravno na mrežu
    e.respondWith(caches.match(req).then((hit) => {
      if (hit) { e.waitUntil(refresh(req).catch(() => {})); return hit; }
      return refresh(req).catch(() => undefined);
    }));
    return;
  }
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
// Spremanje u pozadini: samo ono što još nije u predmemoriji, po nekoliko datoteka odjednom; pogreška jedne datoteke ne prekida ostale.
let precaching = null;
function precacheExtra() {
  if (precaching) return precaching;
  precaching = caches.open(CACHE).then(async (c) => {
    const queue = [];
    for (const u of EXTRA) { if (!(await c.match(u))) queue.push(u); }
    const worker = async () => { for (let u = queue.shift(); u; u = queue.shift()) { try { const r = await fetch(u); if (r.ok) await c.put(u, r); } catch (e) {} } };
    await Promise.all([worker(), worker(), worker()]);
  }).catch(() => {}).then(() => { precaching = null; });
  return precaching;
}
self.addEventListener('message', (e) => {
  if (e.data && e.data.t === 'precache') e.waitUntil(precacheExtra());
});
