
//#engine-start
// ---------- Mozgalica: logika igre (bez DOM-a; vodi je uređaj domaćina) ----------
// DATA (pitanja) je u data/questions.js; testovi ga spajaju preko tests/engine-source.cjs

const POWERS = {
  led:   { n: 'Led',          atk: true,  d: 'Zaledi protivniku odgovore. Mora razbiti led tapkanjem.' },
  sluz:  { n: 'Sluz',         atk: true,  d: 'Zalij protivniku ekran sluzi. Mora je obrisati prstom.' },
  grick: { n: 'Grickalice',   atk: true,  d: 'Gladne bubice pojedu dio slova u protivnikovim odgovorima.' },
  bomba: { n: 'Bomba',        atk: true,  d: 'Bombe lete preko odgovora. Tko dotakne bombu, nakratko ne vidi ništa.' },
  dupli: { n: 'Dupli bodovi', atk: false, d: 'Točan odgovor vrijedi dvostruko.' },
  pola:  { n: 'Pola-pola',    atk: false, d: 'Uklanja dva netočna odgovora s tvog ekrana.' },
  stit:  { n: 'Štit',         atk: false, d: 'Odbija sve napade na tebe u ovom pitanju.' },
  oklada: { n: 'Oklada',      atk: false, tg: true, d: 'Kladi se na igrača. Ako oboje točno odgovorite, dobivaš i njegove bodove.' },
  utjeha: { n: 'Novčić utjehe', atk: false, d: 'Za pogrešan odgovor dobivaš 250 bodova. Bez odgovora nema bonusa.' },
  copy: { n: 'Copy', atk: false, tg: true, d: 'Biraš igrača i tajno preuzimaš njegov odgovor. Nitko ne zna čiji.' },
};
const POWER_KEYS = Object.keys(POWERS);
const BUFF_KEYS = POWER_KEYS.filter((k) => !POWERS[k].atk);
const AV_COUNT = 8;

const CFG = {
  // Vrijeme za odluke: faze završavaju čim svi odaberu, pa dulji rok ne usporava igru; dobiva ga samo tko čita prvi put.
  // Mjerilo: igrač mora stići pročitati sve na ekranu (oko 2 riječi u sekundi) i još odlučiti.
  intro: 3.5, vote: 15, voteShow: 3, roul: 2.6, power: 18, cast: 1.25, fpower: 18, fstart: 11, startCap: 3, fqCrown: 20,
  // piramida: 12 jednakih stepenica, točan +1 (dupli +2); različiti bodovi daju različite početke do 6. stepenice.
  pyrReq: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], pyrMaxStart: 6, pyrFxCap: 2, q: 20, reveal: null,
  sort: 40, link: 40, chReveal: 8, fq: 10, fr: 5,
  steps: 13, finaleMax: 20, maxPlayers: 6, nameMax: 12,
  // poštenost: mobitel sam javlja vrijeme odgovora, ali ono smije biti najviše ansGrace ms kraće od trenutka kad je odgovor stigao domaćinu
  // (pokriva kašnjenje mreže); inMax je najveća veličina jedne poruke s unosom u znakovima
  ansGrace: 3000, inMax: 4000,
  // štit: nikad dva puta zaredom; u piramidi, kad je štit jedina osobna moć (vodeći i tko je pri vrhu ne dobivaju dupli),
  // nudi se samo s vjerojatnošću pyrShieldTop, inače je ponuda bez osobne moći
  pyrShieldTop: 0.35,
  // Tavern Director: trajanje trenutaka, dvoboja i tajnih događaja
  // upute: nema odbrojavanja, kreće kad svi potvrde; howtoMax je samo nevidljiva sigurnosna granica (npr. netko ode od mobitela)
  howto: 7, howtoShort: 3.5, howtoMax: 180, order: 25, hilo: 45, blitz: 30, maj: 18, majReveal: 6, majN: 3, ulj: 25, uljVote: 20, uljReveal: 7, hiloN: 8, blitzN: 24,
  chal: null, chalN: 2, varMax: 2,
  // Smart Game Director (raspored, nikad ishod): udio mini-igara u regularnom dijelu, početak bez posebnih bitaka (udio),
  // najviše posebnih u zadnjih fcLast, broj posebnih bitaka, pomak izazova unutar runde, slabije ponavljanje iste skupine/vrste, težine vrsta
  sgd: { on: true, share: 0.3, open: 0.2, finalMax: 1, varMin: 1, varMax: 2, moveChal: 0.5, sameCat: 0.35, sameType: 0.1,
    w: { who: 1, emoji: 1, order: 1, hilo: 1, sort: 1, link: 1, blitz: 1, maj: 1, uljez: 1 } },
  // tempo otkrivanja odgovora (jedno mjesto za podešavanje): w = šetnja likova, s = kolo, t = cijela faza (s)
  // n = obično, t = napeto, d = dramatično; trenutak krčme dodaje paceMo sekundi
  // reveal: ako je postavljen (npr. u testovima), otkrivanje ima to fiksno trajanje bez prilagodbe tempa
  pace: { n: { w: 1150, s: 1700, t: 6.4 }, t: { w: 1250, s: 2700, t: 7.8 }, d: { w: 1300, s: 3500, t: 9.2 } }, paceMo: 1, paceClose: 250, paceNear: 300,
  // rivalski obračun: ulog po igraču (točno pitanje vrijedi 500–1000, pa 200 znači zamah od 400 — osjeti se, ali ne odlučuje partiju),
  // od kojeg pitanja, koliko prihvaćenih po partiji, pokušaja po igraču, trajanje ponude (s)
  // posljednji poziv: koliko zadnjih običnih pitanja prije piramide prikazuje projekciju početka
  fcLast: 3,
  // Krčmarovo prijestolje: broj pitanja, najveći bodovi po pitanju (zadnje), ulozi, trajanje uvoda / odluke, najviše pitanja za izjednačenje
  thN: 5, thMax: 1500, thStake: [0, 0.1, 0.25, 0.5], thCap: [0.25, 0.25, 0.5, 0.5, 0.5], tstart: 8, tbet: 15, thTieMax: 3,
  rcStake: 200, rcAfter: 5, rcMax: 2, rcSends: 2, rcOffer: 20,
  // krčmarove tajne ponude: dobitak / gubitak (točan odgovor vrijedi 500–1000, pa je oklada osjetna, ali ne odlučuje partiju;
  // očekivani dobitak je ≈ 0 kad meta griješi u ~40 % pitanja), od kojeg pitanja (nakon after odigranih), najviše prihvaćenih
  // po partiji, najviše ponuda po partiji, vjerojatnost ponude na prikladnom glasanju, najmanji razmak (pitanja) između ponuda
  // Social Flow: Vrijeme za dogovore nakon tih odigranih pitanja (atBot u testnom načinu s botovima), trajanje (s),
  // nevidljiva sigurnosna granica kad je jedini čovjek u testnom načinu (nema odbrojavanja), najviše dolaznih ponuda za pakt po igraču
  // offerQ: koliko odigranih običnih pitanja ponuda (pakt, obračun) čeka odgovor — dovoljno mirnog vremena između pitanja
  // Krčmar 2.0: sigurnosna granica čekanja na ploči bodova (s)
  kr: { wait: 45,
    // ponude: od kojeg pitanja, vjerojatnost po ploči (kad nema ponude pakta), najviše po partiji; zadatak: dobitak / gubitak
    offFrom: 2, offChance: 0.35, offMax: 4, taskWin: 400, taskLoss: 200,
    // izazov vođi: od kojeg odigranog pitanja, najmanji zaostatak, vrijeme za odluku (s), ulozi, obrana krune, trajanje konopa (s), prednost za pobjedu prije kraja
    chFrom: 5, chGap: 800, chWait: 16, chStakeA: 150, chStakeB: 300, chGuard: 150, rope: 20, ropeWin: 7, ropeN: 40 },
  sf: { on: true, at: [], atBot: [], dur: 20, soloMax: 600, inMax: 2, offerQ: 2 },
  tk: { win: 150, loss: 100, after: 5, perGame: 2, offers: 3, chance: 0.5, gap: 2 },
  moment: 2.4, duelIntro: 2.6, duel: 10, duelRes: 3.5, duelBonus: 300, secret: 12, secret2: 10, secretBonus: 200, helpBonus: 150,
};

// Prekidači za nove sustave (mogu se mijenjati i po igri preko createGame({ flags }))
const FLAGS = {
  ENABLE_TAVERN_DIRECTOR: true,
  ENABLE_RIVALRIES: true,
  ENABLE_DUELS: false,   // krčmar više ne nameće dvoboje rivalima; dvoboj postoji samo kao izazov vođi
  ENABLE_SECRET_EVENTS: true,
  ENABLE_SECRET_TARGET: true,
  ENABLE_SECRET_HELP: false,
  DEBUG_TAVERN_DIRECTOR: false,
};

const PLAN = [
  { t: 'intro', title: 'Runda 1', sub: 'Glasajte za kategoriju i bacajte moći!' },
  { t: 'battle' }, { t: 'battle' }, { t: 'battle' },
  { t: 'challenge' },
  { t: 'intro', title: 'Runda 2', sub: 'Tri nova pitanja' }, { t: 'battle' }, { t: 'battle' }, { t: 'battle' },
  { t: 'challenge' },
  { t: 'intro', title: 'Runda 3', sub: 'Zadnja prilika za bodove prije finala' }, { t: 'battle' }, { t: 'battle' }, { t: 'battle' },
  { t: 'intro', title: 'Veliko finale', sub: 'Utrka do vrha piramide' }, { t: 'finale' },
];
// Trajanje partije: runde (r), obična pitanja po rundi (q), posebni izazovi (c, nakon prvih c rundi) i prilagodbe mehanika.
// Standardna nema prilagodbi: raspored i pravila su točno dosadašnji. Pojedinačni timeri, bodovanje, moći i mini-igre se ne mijenjaju.
const LENS = {
  brza: { r: 2, q: 2, c: 1, fcLast: 2, secretMax: 1, sgd: { varMin: 0, varMax: 1 },
    kr: { offFrom: 1, offMax: 2, chFrom: 2 } },
  std: { r: 3, q: 3, c: 2 },
  duga: { r: 4, q: 4, c: 3, secretMax: 3, sgd: { varMin: 2, varMax: 3 },
    kr: { offFrom: 3, offMax: 5, chFrom: 7 } },
};
const NUM_W = ['', 'Jedno', 'Dva', 'Tri', 'Četiri', 'Pet'];
function makePlan(k) {
  const L = LENS[k] || LENS.std, out = [];
  for (let r = 1; r <= L.r; r++) {
    const sub = r === 1 ? 'Glasajte za kategoriju i bacajte moći!' : r === L.r ? 'Zadnja prilika za bodove prije finala' : (NUM_W[L.q] || L.q) + ' nova pitanja';
    out.push({ t: 'intro', title: 'Runda ' + r, sub });
    for (let i = 0; i < L.q; i++) out.push({ t: 'battle' });
    if (r <= L.c && r < L.r) out.push({ t: 'challenge' });
  }
  // više izazova nego međurundi (ne događa se u zadanim načinima): ostatak prije zadnje runde
  for (let n = out.filter((x) => x.t === 'challenge').length; n < L.c; n++) out.splice(out.map((x) => x.title).lastIndexOf('Runda ' + L.r), 0, { t: 'challenge' });
  out.push({ t: 'intro', title: 'Veliko finale', sub: 'Utrka do vrha piramide' }, { t: 'finale' });
  return out;
}

const INPUT_PHASES = { tbet: 1, rope: 1, deal: 1, vote: 1, power: 1, question: 1, sort: 1, link: 1, fq: 1, duel: 1, secret: 1, secret2: 1, order: 1, hilo: 1, blitz: 1, maj: 1, uljez: 1, uljezVote: 1 };
// Mini-igre: objašnjenje prije prve igre (kratak podsjetnik kad se ponovi)
const HOWTO = {
  // Upute su kratke namjerno: jedan redak što radiš, jedan što donosi bodove. Treći redak samo kad bez njega igra nije jasna.
  who: { n: 'Tko sam ja?', i: '🕵️', r: ['Tragovi stižu jedan po jedan.', 'Raniji pogodak nosi više bodova. Imaš jedan pokušaj!'] },
  emoji: { n: 'Emoji zagonetka', i: '🤔', r: ['Emojiji opisuju film, seriju ili bajku.', 'Odaberi što opisuju. Brže = više bodova.'] },
  sort: { n: 'Razvrstavanje', i: '🗂️', r: ['Povuci karticu ili dodirni košaru.', 'Svaki točan pojam nosi bodove.', 'Završi tipkom „Pošalji rješenje”.'] },
  link: { n: 'Spajanje parova', i: '🔗', r: ['Dodirni dva pojma koja čine par.', 'Svaki točan par nosi bodove.', 'Završi tipkom „Pošalji rješenje”.'] },
  order: { n: 'Poredaj', i: '🔢', r: ['Dodiruj pojmove traženim redom.', 'Četvrti odabir šalje rješenje.', 'Svaki točan položaj donosi bodove.'] },
  hilo: { n: 'Više ili manje', i: '⚖️', r: ['Odgovaraj na pitanja redom.', 'Prva greška završava tvoj krug.', 'Bodovi za točne odgovore ostaju.'] },
  blitz: { n: 'Munjeviti krug', i: '⚡', r: ['Riješi što više tvrdnji u 30 sekundi.', 'Točno +100, netočno −50.'] },
  maj: { n: 'Što misli većina?', i: '🗳️', r: ['Nema točnog odgovora.', 'Bodove dobiva tko odabere isto kao većina.'] },
};
const CHALLENGES = ['sort', 'link', 'order', 'hilo', 'blitz', 'maj'];
// skupine izazova po osjećaju igre (Smart Game Director izmjenjuje skupine)
const KIND = { who: 'assoc', emoji: 'assoc', order: 'logic', hilo: 'logic', sort: 'logic', link: 'logic', blitz: 'fast', maj: 'social' };
const DATA_KEY = { who: 'who', emoji: 'emoji', order: 'order', hilo: 'hilo', blitz: 'tf', maj: 'maj', sort: 'sort', link: 'link' };
HOWTO.uljez = { n: 'Uljez u krčmi', i: '🎭', r: ['Svi znaju temu osim uljeza.', 'Odaberite dva pojma; uljez se pokušava uklopiti.', 'Pogodite uljeza. Uljez pobjeđuje ako ostane neotkriven.'] };
KIND.uljez = 'social'; DATA_KEY.uljez = 'ulj'; CHALLENGES.push('uljez');
const MG_ALL = CHALLENGES.concat(['who', 'emoji']);
const SKIPPABLE = { fstart: 1, tstart: 1, intro: 1, voteResult: 1, reveal: 1, sortReveal: 1, linkReveal: 1, fr: 1, moment: 1, duelIntro: 1, duelResult: 1, howto: 1, orderReveal: 1, hiloReveal: 1, blitzReveal: 1, majReveal: 1, uljezReveal: 1 };

// Vrijeme za čitanje: dulji tekst dobiva pola sekunde po riječi iznad osam (najdulja tvrdnja piramide ima 16 riječi → +4 s).
function readSecs(base, text, allowance = 8) {
  return base + Math.max(0, String(text || '').trim().split(/\s+/).length - allowance) * 0.5;
}
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const CODE_LETTERS = 'ABCDEFGHJKLMNPRSTUVZ';
function makeCode() {
  let s = '';
  for (let i = 0; i < 4; i++) s += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
  return s;
}
function createGame(o) {
  const Math = Object.create(globalThis.Math);
  if (o.random) Math.random = o.random;
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // Saved v1 journals used the original uneven pyramid and speed/streak bonuses.
  // Keep their replay deterministic; new rooms use the larger, uniform pyramid.
  const pyramidRules = o.pyramidRules === 1 ? 1 : 2;
  const legacyPyramid = pyramidRules === 1;
  const cfg = Object.assign({}, CFG, legacyPyramid ? { pyrReq: [1, 1, 1, 2, 2, 2, 2], pyrMaxStart: 4, pyrRankW: 0.3, pyrStreak: 3 } : {}, o.cfg || {});
  cfg.steps = cfg.pyrReq.length + 1;   // zadnji red piramide je kruna (pobjeda)
  const F = Object.assign({}, FLAGS, o.flags || {});
  const planBase = (o.plan || PLAN).slice(), plan = planBase.slice();
  // trajanje: zadani raspored testova (o.plan) se ne dira; vrijednosti iz o.cfg uvijek imaju prednost pred prilagodbom načina
  const fixedPlan = !!o.plan, oc = o.cfg || {}, CB = { fcLast: cfg.fcLast, secretMax: cfg.secretMax, sgd: cfg.sgd, kr: cfg.kr };
  function applyLen(k) {
    const L = fixedPlan ? {} : LENS[k] || LENS.std;
    if (!fixedPlan) { planBase.splice(0, planBase.length, ...makePlan(k)); if (G.opt && G.opt.end === 'throne') { const fi = planBase.findIndex((it) => it.t === 'intro' && it.title === 'Veliko finale'); if (fi >= 0) planBase[fi] = { t: 'intro', title: 'Krčmarovo prijestolje', sub: 'Svaki bod vrijedi. Pobjeđuje najbogatiji.' }; } }
    plan.splice(0, plan.length, ...planBase);
    for (const key of ['fcLast', 'secretMax']) cfg[key] = oc[key] !== undefined || L[key] === undefined ? CB[key] : L[key];
    // načinske vrijednosti preko zadanih, a ono što test/poziv izričito zada (o.cfg) ima prednost po ključu
    cfg.sgd = L.sgd ? Object.assign({}, CFG.sgd, L.sgd, oc.sgd || {}) : CB.sgd;
    cfg.kr = L.kr ? Object.assign({}, CFG.kr, L.kr, oc.kr || {}) : CB.kr;
    G.nr = planBase.filter((it) => it.t === 'intro' && /^Runda \d+$/.test(it.title)).length || 1;
  }
  const D = o.data || DATA;
  const now = o.now || (() => Date.now());
  const onChange = o.onChange || (() => {});
  const R = new Map();
  let timers = [];
  const G = {
    code: o.code, ph: 'lobby', s: 0, endsAt: 0, dur: 0, startedAt: 0, pi: -1, rl: '',
    intro: null, cats: null, cw: -1, q: null, qn: 0, ev: [], so: null, li: null,
    win: null, finalRank: null, fact: '', inFinale: false, fqn: 0,
    seenTasks: new Set(), readyIntro: false,
    used: { q: new Set(), sort: new Set(), link: new Set(), tf: new Set() }, catRec: [],
    opt: { cm: !!o.cm, clips: !!o.clips, rc: false, tk: false, bs: o.bs !== undefined ? !!o.bs : false, len: LENS[o.len] ? o.len : 'std', end: o.end === 'throne' ? 'throne' : 'pyr', off: [], offMg: [], tvq: !o.noTv && o.tvq !== false }, pacts: [], offers: [], btq: [],
    rc: { offers: [], act: null, res: null, n: 0, seq: 0 },
    tk: { cur: null, res: null, n: 0, offered: 0, seq: 0, lastBn: -9, got: {}, log: [] },
  };
  const rnd = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rnd(a.length)];
  const list = () => [...R.values()];
  const active = () => list().filter((p) => p.on);
  const later = (fn, ms) => { timers.push((o.schedule || setTimeout)(fn, ms)); };
  const clear = () => { timers.forEach(o.cancel || clearTimeout); timers = []; };
  const isInt = (n) => Number.isInteger(n);
  const tkHold = (p) => !!(G.tk && G.tk.cur && G.tk.cur.st === 'OFFERED' && G.tk.cur.f === p.pid && G.ph === 'vote');
  const allDone = () => { const a = active(); return a.length > 0 && !(G.ph === 'vote' && G.ppHeld) && a.every((p) => p.done && !tkHold(p)); };

  // ----- igrači -----
  function cleanName(raw) { return String(raw || '').replace(/[\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, cfg.nameMax); }
  function uniqueName(name, pid) {
    let n = name, i = 2;
    const taken = () => list().some((p) => p.pid !== pid && p.name.toLowerCase() === n.toLowerCase());
    while (taken()) { const suf = ' ' + i; n = name.slice(0, cfg.nameMax - suf.length) + suf; i++; }
    return n;
  }
  // human: pravi igrači mogu uzeti lika kojeg drži bot (bot se premjesti)
  function avFree(av, pid, human) { return isInt(av) && av >= 0 && av < AV_COUNT && !list().some((p) => p.pid !== pid && p.av === av && !(human && p.bot)); }
  function firstFreeAv(pid, human) {
    for (let i = 0; i < AV_COUNT; i++) if (avFree(i, pid)) return i;
    for (let i = 0; i < AV_COUNT; i++) if (avFree(i, pid, human)) return i;
    return 0;
  }
  function randFreeAv(pid) { const f = []; for (let i = 0; i < AV_COUNT; i++) if (avFree(i, pid)) f.push(i); return f.length ? pick(f) : firstFreeAv(pid); }
  // bot koji drži lika pravog igrača dobiva drugog slobodnog
  function bumpBots(human) {
    for (const b of list()) if (b.bot && b.pid !== human.pid && b.av === human.av) b.av = randFreeAv(b.pid);
  }
  const BOT_NAMES = ['Ana', 'Marko', 'Iva', 'Luka', 'Petra', 'Toni', 'Mia', 'Filip'];
  let botSeq = 0;
  const botList = () => list().filter((p) => p.bot);
  function setBots(n) {
    if (G.ph !== 'lobby' || !isInt(n)) return;
    const humans = list().length - botList().length;
    n = Math.max(0, Math.min(n, cfg.maxPlayers - humans));
    let b = botList();
    if (b.length === n) return;
    while (b.length > n) R.delete(b.pop().pid);
    while (b.length < n) {
      const nm = BOT_NAMES.find((x) => !list().some((p) => p.name.toLowerCase() === x.toLowerCase())) || 'Bot';
      if (!makePlayer('bot-' + (++botSeq), nm, randFreeAv(null), true)) break;
      b = botList();
    }
    onChange();
  }

  function makePlayer(pid, name, av, bot, local) {
    if (R.has(pid)) return R.get(pid);
    if (G.ph !== 'lobby') return null;
    if (R.size >= cfg.maxPlayers) {
      // pravi igrač ima prednost: zamijeni jednog bota
      const b = !bot && botList().pop();
      if (!b) return null;
      R.delete(b.pid);
    }
    const nm = cleanName(name);
    if (!nm) return null;
    // pravi igrač ima prednost i na ime: bot s istim imenom dobiva drugo
    if (!bot) for (const b of botList()) if (b.name.toLowerCase() === nm.toLowerCase()) {
      b.name = BOT_NAMES.find((x) => x.toLowerCase() !== nm.toLowerCase() && !list().some((q) => q.name.toLowerCase() === x.toLowerCase())) || uniqueName('Bot', b.pid);
    }
    const p = {
      pid, name: uniqueName(nm, pid), av: avFree(av, pid, !bot) ? av : firstFreeAv(pid, !bot), local: !!local,
      score: 0, gained: 0, on: true, bot: !!bot, done: false, lastIn: '',
      vote: -1, offers: [], pw: null, fx: [], dbl: false, pola: false, sh: false, uc: false, ub: 0, hide: null,
      ans: -1, ansMs: 0, ch: -1, sortA: null, linkA: null, cnt: 0, fstep: 0, mv: 0, fst: 0, lastPw: '', betRes: 0, cp: 0, cpT: null, cpSel: null, cpOffers: 0, cpLastOff: null,
    };
    R.set(pid, p);
    if (!bot) bumpBots(p);
    return p;
  }
  function addPlayer(pid, name, av, bot, local) { const p = makePlayer(pid, name, av, bot, local); if (p) onChange(); return p; }
  function addBot(name, av) { return addPlayer('bot-' + name, name, av, true); }
  function setAvatar(pid, av) {
    const p = R.get(pid);
    if (!p || G.ph !== 'lobby' || !avFree(av, pid, !p.bot) || p.av === av) return;
    p.av = av; if (!p.bot) bumpBots(p); onChange();
  }

  // ----- unosi -----
  // Vrijeme odgovora: prijavljeno vrijeme vrijedi samo unutar prozora [stiglo − ansGrace, stiglo], pa lažno "0 ms" ne donosi puni bonus za brzinu.
  function ansTime(inp) {
    const el = Math.max(0, now() - G.startedAt);
    const t = Number.isFinite(inp.t) ? inp.t : el;
    return Math.max(0, el - cfg.ansGrace, Math.min(t, el));
  }
  function accept(p, inp) {
    if (!inp || typeof inp !== 'object' || inp.s !== G.s || p.done || !p.on) return false;
    switch (G.ph) {
      case 'fstart': case 'tstart':
        if (!G.readyIntro) return false;
      case 'howto':
        if (inp.ok !== 1) return false;
        break;
      case 'tbet':
        // ulog u prijestolju: indeks u cfg.thStake, najviše do granice za ovo pitanje
        if (!isInt(inp.r) || inp.r < 0 || inp.r >= cfg.thStake.length || cfg.thStake[inp.r] > thCap()) return false;
        p.trk = inp.r; break;
      case 'deal':
        if (inp.ok !== 1) return false;
        break;
      case 'reveal':
        if (inp.ok !== 1 || !krCanGo(p)) return false;
        break;
      case 'vote':
        if (!isInt(inp.v) || inp.v < 0 || inp.v >= G.cats.length) return false;
        if (G.ppv && G.ppv.pid !== p.pid) break;   // pick je već iskorišten: ostali više ne biraju
        if (G.ppv && G.ppv.pid === p.pid && inp.v !== G.ppv.c) return false;
        if (inp.pp && p.pp !== 0 && !G.ppv && !G.inFinale) { p.pp = 0; p.ppc = inp.v; G.ppv = { pid: p.pid, c: inp.v }; ppLock(); }
        p.vote = inp.v; break;
      case 'power': {
        if (inp.p === '' || inp.p == null) { p.pw = null; break; }
        if (!p.offers.includes(inp.p)) return false;
        if (POWERS[inp.p].atk || POWERS[inp.p].tg) {
          const t = R.get(inp.t);
          if (!t || t.pid === p.pid) return false;
          p.pw = { k: inp.p, t: t.pid };
        } else p.pw = { k: inp.p };
        break;
      }
      case 'question': case 'fq': {
        if (G.tieP && G.ph === 'question' && !G.tieP.includes(p.pid)) return false;
        const c = inp.c;
        if (!isInt(c) || c < 0 || c >= G.q.o.length) return false;
        if (p.hide && p.hide.includes(c)) return false;
        p.ans = c; p.ansMs = ansTime(inp);
        break;
      }
      case 'duel': {
        if (!G.du || (p.pid !== G.du.a && p.pid !== G.du.b)) return false;
        const c = inp.c;
        if (!isInt(c) || c < 0 || c >= G.q.o.length) return false;
        p.ans = c; p.ansMs = ansTime(inp);
        break;
      }
      case 'secret': {
        if (!G.se || p.pid !== G.se.p) return false;
        const t = R.get(inp.x);
        if (!t || t.pid === p.pid || !t.on) return false;
        G.se.x = t.pid; break;
      }
      case 'secret2': {
        if (!G.se || p.pid !== G.se.x) return false;
        G.se.ok = inp.y ? 1 : 0; break;
      }
      case 'order': {
        const a = inp.r;
        if (!Array.isArray(a) || a.length !== 4 || !a.every((x) => isInt(x) && x >= -1 && x < 4)) return false;
        const used = a.filter(x => x >= 0);
        if (new Set(used).size !== used.length) return false;
        p.ordA = a.slice();
        if (inp.p === 1) { p.lastIn = ''; return 'partial'; }
        break;
      }
      case 'hilo': {
        const a = inp.r;
        if (!Array.isArray(a) || a.length > G.hl.list.length || !a.every((x) => x === 0 || x === 1)) return false;
        p.hlA = a.slice();
        if (inp.p === 1) { p.lastIn = ''; return 'partial'; }
        break;
      }
      case 'rope': {
        // nadvlačenje konopa: odgovori stižu usput; domaćin broji (točno vuče, netočno vraća)
        if (!G.du || (p.pid !== G.du.a && p.pid !== G.du.b)) return false;
        const a = inp.r;
        if (!Array.isArray(a) || a.length > G.rp.list.length || !a.every((x) => x === 0 || x === 1)) return false;
        if (!p.rpA || a.length >= p.rpA.length) p.rpA = a.slice();
        ropeTally();
        if (Math.abs(G.rp.pa - G.rp.pb) >= cfg.kr.ropeWin) { const s0 = G.s; later(() => { if (G.s === s0) endPhase(); }, 0); }
        onChange();
        p.lastIn = ''; return 'partial';
      }
      case 'blitz': {
        // munjeviti krug: mobitel šalje odgovore usput; konačno tek kad su svi odgovoreni ili je stiglo f
        const a = inp.r;
        if (!Array.isArray(a) || a.length > G.bz.list.length || !a.every((x) => x === 0 || x === 1)) return false;
        if (!p.bzA || a.length >= p.bzA.length) p.bzA = a.slice();
        if (!(inp.f || a.length >= G.bz.list.length)) { p.lastIn = ''; return 'partial'; }
        break;
      }
      case 'uljez': {
        const a = inp.v, n = G.ul.terms.length;
        if (!Array.isArray(a) || a.length !== 2 || !a.every((x) => isInt(x) && x >= 0 && x < n) || a[0] === a[1]) return false;
        p.ulP = a.slice(); break;
      }
      case 'uljezVote': {
        if (typeof inp.v !== 'string' || inp.v === p.pid || !active().some((q) => q.pid === inp.v)) return false;
        p.ulV = inp.v; break;
      }
      case 'maj': {
        if (!isInt(inp.v) || inp.v < 0 || inp.v >= G.mj.q.o.length) return false;
        p.mjV = inp.v; break;
      }
      case 'sort': {
        const a = inp.r;
        if (!Array.isArray(a) || a.length !== G.so.items.length || !a.every((x) => x === -1 || x === 0 || x === 1)) return false;
        p.sortA = a.slice();
        if (inp.p === 1) { p.lastIn = ''; return 'partial'; }
        break;
      }
      case 'link': {
        const a = inp.r;
        if (!Array.isArray(a) || a.length !== G.li.L.length || !a.every((x) => isInt(x) && x >= -1 && x < G.li.R.length)) return false;
        p.linkA = a.slice();
        if (inp.p === 1) { p.lastIn = ''; return 'partial'; }
        break;
      }
      default: return false;
    }
    p.done = true;
    return true;
  }
  function setInput(pid, inp) {
    const p = R.get(pid);
    const r = p ? accept(p, inp) : false;
    if (r === 'partial') return true;
    if (!r) return false;
    if ((INPUT_PHASES[G.ph] || G.ph === 'howto' || G.readyIntro) && allDone()) endPhase(); else if (krReady()) endPhase(); else onChange();
    return true;
  }

  // peers: [{pid, name, av, in}] — svi igrači spojeni preko sobe
  function syncPeers(peers) {
    const seen = new Set();
    let changed = false;
    // Free absent lobby seats before admitting replacements from this snapshot.
    if (G.ph === 'lobby') {
      const incoming = new Set(peers.filter(x => x && typeof x.pid === 'string' && x.pid.length <= 40).map(x => x.pid));
      for (const [id, p] of R) if (!p.bot && !p.local && !incoming.has(id)) { R.delete(id); changed = true; }
    }
    for (const x of peers) {
      if (!x || typeof x.pid !== 'string' || x.pid.length > 40) continue;
      seen.add(x.pid);
      let p = R.get(x.pid);
      if (!p) { p = makePlayer(x.pid, x.name, x.av, false); if (!p) continue; changed = true; }
      else {
        if (!p.on) { p.on = true; changed = true; }
        if (G.ph === 'lobby' && x.av !== p.av && avFree(x.av, p.pid, true)) { p.av = x.av; bumpBots(p); changed = true; }
      }
      if (x.in) {
        let k = ''; try { k = JSON.stringify(x.in); } catch (e) { k = ''; }
        if (!k || k.length > cfg.inMax) continue;   // prevelik ili neispravan unos se odbacuje prije obrade
        if (k !== p.lastIn) { p.lastIn = k; const r = accept(p, x.in); if (r === 'partial') p.lastIn = k; else if (r) changed = true; }
      }
    }
    for (const p of list()) if (!p.bot && !p.local && p.on && !seen.has(p.pid)) { p.on = false; changed = true; tkGone(p); }
    if (G.ph === 'lobby') for (const [id, p] of R) if (!p.on) { R.delete(id); changed = true; }
    if ((INPUT_PHASES[G.ph] || G.ph === 'howto' || G.readyIntro) && allDone()) return endPhase();
    if (krReady()) return endPhase();
    if (changed) onChange();
  }

  // ----- faze -----
  function setPhase(ph, secs) {
    clear();
    if (G.rc && !RC_WIN[ph] && !sfOn()) { for (const o of G.rc.offers) note(R.get(o.f), '⚔️ Izazov nije prihvaćen.', 'no'); G.rc.offers = []; }
    G.ph = ph; G.s += 1;
    G.readyIntro = (ph === 'fstart' || ph === 'tstart') && active().some(p => !p.bot);
    if (G.readyIntro) secs = cfg.howtoMax;
    G.dur = Math.round(secs * 1000);
    G.startedAt = now(); G.endsAt = G.startedAt + G.dur;
    for (const p of list()) p.done = false;
    const s = G.s;
    later(() => { if (G.s === s && now() >= G.endsAt - 5) endPhase(); }, G.dur + (INPUT_PHASES[ph] ? 400 : 0));
    if (G.readyIntro) for (const p of list()) if (p.bot) p.done = true;
    if (INPUT_PHASES[ph]) botsAct();
    onChange();
  }

  function endPhase() {
    switch (G.ph) {
      case 'intro': return next();
      case 'deal': return afterDeal();
      case 'vote': return resolveVote();
      case 'voteResult': return afterCategory();
      case 'howto': return afterHowto();
      case 'clip': return setPhase('question', questionSecs(cfg.q)); // stara faza isječka (sobe spremljene prije v103)
      case 'order': return scoreOrder();
      case 'hilo': return scoreHilo();
      case 'blitz': return scoreBlitz();
      case 'maj': return scoreMaj();
      case 'uljez': return startUljezVote();
      case 'uljezVote': return scoreUljez();
      case 'uljezReveal': return afterReveal();
      case 'majReveal': return nextMaj();
      case 'orderReveal': case 'hiloReveal': case 'blitzReveal': return afterReveal();
      case 'bet': return startPower();   // stara faza kladionice (sobe spremljene prije v112)
      case 'power': return resolvePower();
      case 'cast': return afterPower();
      case 'fstart': return startFinaleQ();
      case 'question': return G.throne ? scoreThrone() : scoreQuestion();
      case 'reveal': krOfferEnd(); krChallengeEnd(); return afterReveal();
      case 'sort': return scoreSort();
      case 'link': return scoreLink();
      case 'sortReveal': case 'linkReveal': return afterReveal();
      case 'moment': return afterMoment();
      case 'duelIntro': return startDuel();
      case 'duel': return scoreDuel();
      case 'rope': return scoreRope();
      case 'duelResult': return next();
      case 'secret': return afterSecret();
      case 'secret2': return startPower();
      case 'fq': return scoreFinale();
      case 'fr': return afterFinaleQ();
      case 'tstart': return throneNext();
      case 'tbet': return throneBegin();
      case 'trisk': return throneQ(false);   // stara faza rizika (sobe spremljene prije v112)
    }
  }

  // Pamćenje među večerima: ključevi sadržaja (ne indeksi, pa ostaju valjani nakon izmjene popisa pitanja).
  const hsh = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); };
  const POOLS = { sort: 'sort', link: 'link', tf: 'tf', order: 'order', hilo: 'hilo', uljez: 'ulj', maj: 'maj', who: 'who', emoji: 'emoji' };
  const itemKey = (k, it) => k + hsh(k === 'tf' ? it[0] : k === 'sort' ? it.a + '|' + it.b : k === 'hilo' ? it.q + '|' + it.a + '|' + it.b : k === 'who' ? it.o[0] : k === 'emoji' ? it.e + it.o[it.a] : it.t || it.q);
  const qKey = (q) => 'q' + hsh(q.q + '|' + q.o[q.a]);
  const history = Array.isArray(o.history) ? o.history.filter((x) => typeof x === 'string').slice(-4000) : [];
  // Ono što je već igrano zadnjih večeri računa se kao iskorišteno, ali najviše 60% popisa, da ništa ne ostane prazno.
  let seeded = new Set();
  function seedHistory() {
    seeded = new Set();
    if (!history.length) return;
    const rank = new Map(history.map((x, i) => [x, i]));
    const fill = (set, n, entries) => {
      const seen = entries.filter(([, key]) => rank.has(key)).sort((a, b) => rank.get(b[1]) - rank.get(a[1]));
      const cap = Math.floor(n * 0.6);
      for (const [idx, key] of seen) { if (set.size >= cap) break; set.add(idx); seeded.add(key); }
    };
    for (const k in POOLS) { const arr = D[POOLS[k]] || []; if (G.used[k]) fill(G.used[k], arr.length, arr.map((it, i) => [i, itemKey(k, it)])); else { G.used[k] = new Set(); fill(G.used[k], arr.length, arr.map((it, i) => [i, itemKey(k, it)])); } }
    for (const c in D.cats) {
      const qs = D.cats[c], tmp = new Set();
      fill(tmp, qs.length, qs.map((q, i) => [i, qKey(q)]));
      for (const i of tmp) G.used.q.add(c + '|' + i);
      for (const [i, key] of qs.map((q, i) => [i, qKey(q)])) if (tmp.has(i)) seeded.add(key);
    }
  }
  function usedKeys() {
    const out = [], push = (x) => { if (!seeded.has(x)) out.push(x); };
    for (const key of G.used.q) { const j = key.lastIndexOf('|'), q = (D.cats[key.slice(0, j)] || [])[+key.slice(j + 1)]; if (q) push(qKey(q)); }
    for (const k in POOLS) { const arr = D[POOLS[k]] || []; if (G.used[k]) for (const i of G.used[k]) if (arr[i]) push(itemKey(k, arr[i])); }
    return out;
  }

  // Izbor kategorija: nedavno ponuđene i upravo odigrane kategorije rjeđe se vraćaju; uz postavku „povezane kategorije”
  // pobjednička kategorija povećava šansu srodnih (najviše 2 od 4 ponuđene), ostale ostaju nasumične.
  const CAT_GROUPS = [
    ['Film i TV', 'Serije', 'Crtani filmovi', 'Superjunaci i stripovi', 'Anime', 'Glazba', 'Estrada i slavne osobe', 'Slavni parovi i obitelji', 'Eurosong'],
    ['Sport', 'Nogomet', 'Olimpijske igre', 'Rekordi i superlativi', 'Automobili i promet'],
    ['Znanost', 'Kemija', 'Matematika i brojevi', 'Ljudsko tijelo', 'Svemir', 'Izumi i otkrića', 'Tehnologija i internet', 'Vrijeme i klima'],
    ['Životinje', 'Biljke i priroda', 'More i oceani', 'Dinosauri i prapovijest', 'Vrijeme i klima'],
    ['Povijest', 'Drevne civilizacije', 'Mitologija', 'Umjetnost', 'Književnost', 'Bajke i dječje priče', 'Jezici i riječi'],
    ['Geografija', 'Europa', 'Zastave i glavni gradovi', 'Hrvatska', 'Hrvatski gradovi i otoci', 'Hrvatski običaji i baština', 'Božić i blagdani'],
    ['Hrana i piće', 'Kuhinje svijeta', 'Hrvatski običaji i baština', 'Božić i blagdani'],
    ['Videoigre', 'Internet i memovi', 'Tehnologija i internet', 'Anime', 'Društvene igre i igračke', 'Brendovi i logotipi', 'Reklame i slogani', 'Moda', 'Eurosong', 'Film i TV'],
  ];
  function catKin(c) { const out = new Set(); for (const g of CAT_GROUPS) if (g.indexOf(c) >= 0) for (const x of g) if (x !== c) out.add(x); return out; }
  function catWeight(c) {
    let w = 1; const r = G.catRec || [];
    for (let k = 0; k < r.length; k++) {
      const round = r[r.length - 1 - k];
      if (round.w === c) w *= k === 0 ? 0.05 : 0.3;
      else if (round.o.indexOf(c) >= 0) w *= k === 0 ? 0.3 : k === 1 ? 0.6 : 0.8;
    }
    return w;
  }
  function sampleCats(pool, n) {
    const left = pool.slice(), out = [];
    while (out.length < n && left.length) {
      const ws = left.map(catWeight), sum = ws.reduce((a, b) => a + b, 0);
      let r = Math.random() * sum, i = 0;
      for (; i < left.length - 1; i++) { r -= ws[i]; if (r <= 0) break; }
      out.push(left.splice(i, 1)[0]);
    }
    return out;
  }
  function offerCats(avail) {
    let out = [];
    const last = G.catRec && G.catRec.length ? G.catRec[G.catRec.length - 1].w : null;
    if (G.opt.cm && last) { const kin = catKin(last), pool = avail.filter((c) => kin.has(c)); out = sampleCats(pool, Math.min(2, pool.length)); }
    return shuffle(out.concat(sampleCats(avail.filter((c) => out.indexOf(c) < 0), 4 - out.length)));
  }
  function pickCat(cats) { const c = sampleCats(cats, 1)[0]; catRecord([c], c); return c; }
  function catRecord(offered, won) { G.catRec.push({ o: offered.slice(), w: won }); if (G.catRec.length > 3) G.catRec.shift(); }

  function start() {
    if (G.ph !== 'lobby' || active().length < 1) return;
    for (const p of list()) { p.score = 0; p.gained = 0; p.fstep = 0; p.uc = false; p.ub = 0; }
    for (const k in G.used) G.used[k].clear();
    seedHistory();
    G.catRec = [];
    G.pi = -1; G.qn = 0; G.inFinale = false; G.throne = false; G.tq = 0; G.tieP = null; G.tieWin = null; G.tLead = null; G.tChg = null; G.win = null; G.finalRank = null; G.leg = null; G.crownWin = null; G.bdone = 0;
    G.bn = -1;
    applyLen(G.opt.len);
    const nb = plan.filter((it) => it.t === 'battle').length;
    for (const p of list()) { p.betRes = 0; p.cpOffers = 0; p.cpLastOff = null; p.xb = 0; p.rx = 0; p.rcSent = 0; p.rcWon = false; p.tb = 0; }
    G.tk = { cur: null, res: null, n: 0, offered: 0, seq: 0, lastBn: -9, got: {}, log: [] };
    G.rc = { offers: [], act: null, res: null, n: 0, seq: 0 };
    // mini-igre: nasumično koji izazovi i koje posebne bitke, da nije svaka partija ista
    const nCh = plan.filter((it) => it.t === 'challenge').length;
    const pool0 = CHALLENGES.filter((k) => ((k !== 'maj' && k !== 'uljez') || active().length >= 3) && (D[DATA_KEY[k]] || []).length);
    const pool = pool0.filter(mgOn).length ? pool0.filter(mgOn) : pool0;
    G.qvAt = new Map(); G.ci = 0;
    if (cfg.sgd && cfg.sgd.on && !cfg.chal && !cfg.qv) sgdPlan(nb, pool);
    else {
      // stari raspored (testovi s točno zadanim izazovima, ili kad je Smart Game Director isključen)
      G.chal = (cfg.chal || shuffle(pool)).slice(0, Math.max(nCh, cfg.chal ? cfg.chal.length : 0));
      const slots = shuffle(Array.from({ length: Math.max(0, nb - 1) }, (_, i) => i + 1));
      const wantV = [['who', cfg.qv ? cfg.qv.who : rnd(cfg.varMax + 1)], ['emoji', cfg.qv ? cfg.qv.emoji : rnd(cfg.varMax + 1)]];
      for (const [k, n] of wantV) for (let j = 0; j < n && slots.length; j++) if ((D[DATA_KEY[k]] || []).length && mgOn(k)) G.qvAt.set(slots.shift(), k);
    }
    // Jedno pitanje po igri je rezervirano za sliku: ponude se samo kategorije koje imaju slike (ne prva runda, ne mjesto izazova-varijante)
    G.imgAt = -1; G.imgR = 0;
    if (!fixedPlan && !G.opt.clips && nb > 0 && imgCats().length) {
      const taken = new Set(G.qvAt ? [...G.qvAt.keys()] : []), qpr = Math.max(1, Math.round(nb / (G.nr || 1))), first = nb > qpr ? qpr : 0;
      const ok = Array.from({ length: nb }, (_, b) => b).filter((b) => !taken.has(b) && b >= first);
      if (ok.length) G.imgAt = pick(ok);
    }
    G.seenHow = new Set(); G.seenTasks = new Set();
    TD.reset();
    krReset();
    sfReset();
    next();
  }

  // ===================== SMART GAME DIRECTOR =====================
  // Na početku partije domaćin složi raspored (jednom; ponovno spajanje ga ne mijenja). Upravlja samo time KOJA vrsta
  // izazova dolazi i GDJE — nikad bodovima, pitanjima ni težinom, i ne gleda tko vodi.
  function sgdPlan(nb, pool) {
    const SG = cfg.sgd, W = SG.w || {};
    // 1) izazovi nisu uvijek nakon istih pitanja: unutar runde mogu doći pitanje ranije (nikad na početku runde)
    plan.splice(0, plan.length, ...planBase);   // planBase je već raspored odabranog trajanja
    for (let i = 2; i < plan.length; i++) if (plan[i].t === 'challenge' && plan[i - 1].t === 'battle' && plan[i - 2].t === 'battle' && Math.random() < SG.moveChal) { const t = plan[i]; plan[i] = plan[i - 1]; plan[i - 1] = t; }
    // redoslijed mjesta regularnog dijela: B = obično pitanje (bitka), C = izazov
    const slots = []; let bn = 0;
    for (const it of plan) { if (it.t === 'battle') slots.push({ k: 'B', bn: bn++ }); else if (it.t === 'challenge') slots.push({ k: 'C' }); }
    const nC = slots.filter((x) => x.k === 'C').length;
    const vars = ['who', 'emoji'].filter((k) => (D[DATA_KEY[k]] || []).length && mgOn(k));
    // 2) koliko posebnih bitaka: ciljani udio mini-igara ± 1, u granicama
    let nV = Math.round(slots.length * SG.share) - nC + rnd(3) - 1;
    nV = vars.length ? Math.max(SG.varMin, Math.min(SG.varMax, nV)) : 0;
    // 3) gdje: ne u uvodnom dijelu, ne do drugog izazova, najviše finalMax u zadnjih fcLast; ako nema mjesta, pravila se blaže
    const openN = Math.max(1, Math.ceil(nb * SG.open)), finFrom = Math.max(0, nb - (cfg.fcLast || 3));
    const si = (b) => slots.findIndex((x) => x.k === 'B' && x.bn === b);
    const nearMini = (b, chosen) => { const i = si(b); return [i - 1, i + 1].some((j) => slots[j] && (slots[j].k === 'C' || chosen.includes(slots[j].bn))); };
    const chosen = [];
    for (const strict of [2, 1, 0]) {
      while (chosen.length < nV) {
        const ok = Array.from({ length: nb }, (_, b) => b).filter((b) => !chosen.includes(b) && b >= (strict ? openN : 1) &&
          (!strict || !nearMini(b, chosen)) && (strict < 2 || b < finFrom || chosen.filter((x) => x >= finFrom).length + slots.slice(si(finFrom)).filter((x) => x.k === 'C').length < SG.finalMax));
        if (!ok.length) break;
        chosen.push(ok[rnd(ok.length)]);
      }
    }
    chosen.sort((a, b) => a - b);
    // 4) vrste: ponderirani izbor, slabije ista skupina kao prethodna mini-igra i ista vrsta; bez potpunih zabrana
    const used = {}; let last = null;
    const pick = (cands) => {
      const wt = cands.map((k) => (W[k] != null ? W[k] : 1) * (last && KIND[last] === KIND[k] ? SG.sameCat : 1) * (used[k] ? SG.sameType : 1));
      let r = Math.random() * wt.reduce((a, b) => a + b, 0);
      for (let i = 0; i < cands.length; i++) { r -= wt[i]; if (r <= 0) return cands[i]; }
      return cands[cands.length - 1];
    };
    G.chal = [];
    for (const sl of slots) {
      if (sl.k === 'C') {
        const c = pool.filter((k) => !G.chal.includes(k)); const k = pick(c.length ? c : pool.length ? pool : ['sort']);
        G.chal.push(k); used[k] = (used[k] || 0) + 1; last = k;
      } else if (chosen.includes(sl.bn) && vars.length) {
        const k = pick(vars); G.qvAt.set(sl.bn, k); used[k] = (used[k] || 0) + 1; last = k;
      }
    }
  }
  function next() {
    G.pi += 1;
    const it = plan[G.pi];
    if (!it) return finish();
    if (it.t === 'intro') { G.intro = { t: it.title, sub: it.sub }; G.rl = it.title; return setPhase('intro', cfg.intro); }
    if (it.t === 'battle') return startVote();
    if (it.t === 'sort') return startSort();
    if (it.t === 'link') return startLink();
    if (it.t === 'challenge') { const k = G.chal[G.ci++] || 'sort'; return startHowto(k); }
    if (it.t === 'finale') return startFinale();
    return next();
  }

  function ppLock() {
    const s0 = G.s;
    G.ppHeld = 1;
    later(() => { if (G.s === s0 && G.ph === 'vote') endPhase(); }, 40);
  }
  function startVote() {
    if (sfDeal()) return;
    startVote0();
  }
  function startVote0() {
    const avail = enabledCats().filter((c) => D.cats[c].some((_, i) => plain(c, i)));
    if (!avail.length) return next();
    G.bn = (G.bn == null ? -1 : G.bn) + 1;
    G.qv = G.qvAt && G.qvAt.get(G.bn) || null;
    if (G.qv) { G.cats = null; G.cw = -1; return startHowto(G.qv); }
    const imgA = G.bn === G.imgAt && !G.opt.clips ? imgCats() : [];
    G.imgR = imgA.length ? 1 : 0;
    G.cats = G.imgR ? shuffle(sampleCats(imgA, 4)) : offerCats(avail);
    G.cw = -1;
    for (const p of list()) { p.vote = -1; p.ppc = -1; }
    G.ppv = null; G.ppw = null; G.ppHeld = 0;
    setPhase('vote', cfg.vote);
    tkOffer();
  }
  function resolveVote() {
    tkLock();
    const counts = G.cats.map(() => 0);
    for (const p of active()) if (p.vote >= 0) counts[p.vote]++;
    const max = Math.max(...counts);
    const best = counts.map((c, i) => (c === max ? i : -1)).filter((i) => i >= 0);
    G.cw = pick(best);
    G.ppw = null;
    if (G.ppv && G.ppv.c >= 0 && G.ppv.c < G.cats.length) { G.cw = G.ppv.c; best.length = 0; best.push(G.cw); G.ppw = G.ppv.pid; }
    { const fv = active().find((p) => p.kf && p.vote >= 0); if (fv) { G.cw = fv.vote; fv.kf = 0; G.tie = 0; G.tb = null; best.length = 0; best.push(fv.vote); note(fv, '🗳️ Krčmar je poslušao tvoj glas.', 'pact'); } }
    catRecord(G.cats, G.cats[G.cw]);
    G.tie = best.length > 1 ? 1 : 0;
    // neriješeno: svjetlo kruži preko izjednačenih vrata (ruleta) prije otkrivanja
    G.tb = best.length > 1 ? best : null;
    TD.onVote();
    setPhase('voteResult', cfg.voteShow + (G.tb ? cfg.roul : 0) + (G.ppw ? (cfg.ppShow === undefined ? 2.4 : cfg.ppShow) : 0));
  }

  // Pravedna podjela moći: tko zaostaje češće dobiva štit, dupli i pola-pola, a vodeći ih dobiva rijetko.
  // Posljednja korištena moć rjeđe se ponavlja (štit i dupli nikad zaredom), a u finalu dupli ne dobiva vodeći ni tko je blizu vrha.
  function powerWeight(k, t, p) {
    if (POWERS[k].atk) return 1;
    if (k === 'stit') return 0.3 + 0.9 * t;
    if (k === 'pola') return 0.4 + 1.0 * t;
    if (k === 'copy') return COPY_W;
    if (k === 'dupli') {
      if (G.inFinale && !G.throne && (t === 0 || p.fstep >= cfg.steps - 2)) return 0;
      return 0.3 + 1.4 * t;
    }
    return 1;
  }
  const COPY_W = 0.4;
  function weightedPick(keys, wf) {
    const ws = keys.map(wf), sum = ws.reduce((a, b) => a + b, 0);
    if (sum <= 0) return null;
    let r = Math.random() * sum;
    for (let i = 0; i < keys.length; i++) { r -= ws[i]; if (r <= 0 && ws[i] > 0) return keys[i]; }
    return keys[keys.length - 1];
  }
  // Copy se nudi rijetko: samo igraču čiji je glas za kategoriju izgubio (utjeha), istom igraču najviše dvaput po igri i ne u dva pitanja zaredom; nikad u finalu
  function copyEligible(p) {
    return !G.inFinale && !G.qv && active().length >= 3 && (p.cpOffers || 0) < 2 && (G.bdone || 0) - (p.cpLastOff == null ? -9 : p.cpLastOff) >= 2 && G.cw >= 0 && p.vote >= 0 && p.vote !== G.cw;
  }
  function offersFor(p, t, multi) {
    // u finalu (točno/netočno) pola-pola i grickalice nemaju smisla
    let pool = (multi ? POWER_KEYS : BUFF_KEYS).filter((k) => !(G.inFinale && (k === 'utjeha' || (G.throne ? k === 'oklada' : k === 'pola' || k === 'grick' || k === 'oklada'))) && !(k === 'oklada' && !multi) && !(k === 'copy' && !copyEligible(p)));
    // Posljednja korištena moć rjeđe se ponavlja; dupli i štit se nikad ne nude dva puta zaredom.
    const wf = (k) => powerWeight(k, t, p) * (k === p.lastPw ? (k === 'dupli' || k === 'stit' ? 0 : 0.2) : 1) * (k === 'oklada' && (p.lastOf || []).includes('oklada') ? 0 : 1);
    // Piramida: vodećem i onome pri vrhu dupli nije dostupan, pa bi im "uvijek jedna osobna moć" značilo štit u svakoj ponudi.
    // Kad je štit jedina moguća osobna moć, nudi se samo povremeno; ostale ponude su bez obrane, da se vodećeg može sustići.
    const buffs = pool.filter((k) => !POWERS[k].atk && wf(k) > 0);
    if (multi && G.inFinale && !G.throne && buffs.length === 1 && buffs[0] === 'stit' && Math.random() >= cfg.pyrShieldTop) pool = pool.filter((k) => k !== 'stit');
    const out = [];
    if (multi) { const a = weightedPick(pool.filter((k) => POWERS[k].atk), wf); if (a) out.push(a); }
    // Uvijek ponudi i osobnu korist ili obranu kad je dostupna.
    const b = weightedPick(pool.filter((k) => !POWERS[k].atk), wf); if (b) out.push(b);
    while (out.length < 3) {
      const k = weightedPick(pool.filter((x) => !out.includes(x)), wf);
      if (!k) break;
      out.push(k);
    }
    return shuffle(out);
  }
  // 0 = vodeći, 1 = zadnji (prema bodovima, u finalu prema stepenici pa bodovima)
  function standing() {
    const ps = active();
    const val = (p) => (G.inFinale && !G.throne ? (p.fu || 0) * 1e6 : 0) + p.score;
    const vs = ps.map(val), hi = Math.max(...vs), lo = Math.min(...vs);
    const m = new Map();
    for (const p of ps) m.set(p.pid, hi === lo ? 0.5 : (hi - val(p)) / (hi - lo));
    if (G.inFinale && !G.throne) { const top = Math.max(...ps.map((p) => p.fu || 0)); for (const p of ps) if ((p.fu || 0) === top) m.set(p.pid, 0); }
    return m;
  }
  function startPower() {
    const multi = active().length > 1, st = standing(), firstQ = !G.inFinale && !(G.bdone > 0);
    for (const p of list()) {
      p.pw = null; p.fx = []; p.dbl = false; p.pola = false; p.sh = false; p.uc = false; p.ub = 0; p.hide = null; p.okl = null; p.ob = 0; p.oq = 0; p.okr = null; p.cp = 0; p.cpT = null; p.cpSel = null;
      p.lastOf = p.offers || [];
      p.offers = firstQ ? [] : offersFor(p, st.has(p.pid) ? st.get(p.pid) : 0.5, multi);
      if (p.offers.includes('copy')) { p.cpOffers = (p.cpOffers || 0) + 1; p.cpLastOff = G.bdone || 0; }
    }
    if (firstQ) { G.ev = []; return afterPower(); }
    setPhase('power', decisionSecs(G.inFinale ? 'fpower' : 'power', G.inFinale ? cfg.fpower : cfg.power, G.inFinale ? 18 : 25));
  }
  function resolvePower() {
    G.ev = [];
    for (const p of list()) if (p.pw && p.pw.k === 'stit') p.sh = true;
    // Nasumičan redoslijed napada sprječava prednost ranijeg pridruživanja.
    const ps = list(), attackers = shuffle(ps.filter((p) => p.pw && POWERS[p.pw.k].atk));
    // Copy: najviše jedan igrač na dvoje ostalih, da uvijek ima tko odgovara
    let copiers = 0; const maxCopy = Math.max(1, Math.floor((active().length - 1) / 2));
    for (const p of ps.filter((p) => !p.pw || !POWERS[p.pw.k].atk).concat(attackers)) {
      p.lastPw = p.pw ? p.pw.k : '';
      if (!p.pw) continue;
      const k = p.pw.k;
      if (POWERS[k].atk) {
        const t = R.get(p.pw.t);
        if (!t) continue;
        if (t.sh) G.ev.push({ f: p.pid, p: k, t: t.pid, b: 1 });
        else if (t.fx.length >= cfg.pyrFxCap) G.ev.push({ f: p.pid, p: k, t: t.pid, b: 1, cap: 1 });   // najviše dva napada na igrača u svim načinima
        else { t.fx.push(k); G.ev.push({ f: p.pid, p: k, t: t.pid }); }
      } else {
        if (k === 'dupli') p.dbl = true;
        if (k === 'pola') p.pola = true;
        if (k === 'utjeha') p.uc = true;
        if (k === 'oklada') p.okl = p.pw.t;
        if (k === 'copy') { if (copiers >= maxCopy) { p.pw = null; note(p, '🕵️ Copy ovaj put nije moguć: netko ga je već uzeo.', 'no'); continue; } copiers++; p.cp = 1; p.cpSel = p.pw.t; }
        G.ev.push({ f: p.pid, p: k });
      }
    }
    TD.onPower();
    // prikaz bacanja: prvo štitovi, zatim ostale pomoći, zatim napadi
    const rank = (e) => (e.p === 'stit' ? 0 : e.t ? 2 : 1);
    G.ev.sort((a, b) => rank(a) - rank(b));
    if (cfg.cast <= 0) return afterPower();
    // svi su odabrali prije isteka vremena, a nema vidljivih moći: kratki predah umjesto naglog prijelaza
    if (!G.ev.length) return now() < G.endsAt - 800 ? setPhase('cast', 1.2) : afterPower();
    setPhase('cast', Math.min(10, 2 + G.ev.length * cfg.cast));
  }

  function afterPower() { return G.inFinale ? beginFinaleQ() : startQuestion(); }
  // Pitanja sa slikom (kadar iz filma) dolaze samo kroz postavku 'samo slike'; drugdje bi ostala bez slike.
  function plain(c, i) { return !G.used.q.has(c + '|' + i) && !D.cats[c][i].img; }
  // kategorije koje još imaju neiskorištenih pitanja sa slikom
  function imgCats() { return enabledCats().filter((c) => D.cats[c].some((q, i) => q.img && !G.used.q.has(c + '|' + i))); }
  function imgCands() { const out = []; for (const c of Object.keys(D.cats)) D.cats[c].forEach((q, i) => { if (q.img && !G.used.q.has(c + '|' + i)) out.push([c, i]); }); return out; }
  function startQuestion() {
    if (G.qv) return startVariantQ();
    let cat = G.cats[G.cw];
    // Način 'samo slike' (test, ključ 'clips'): uzima pitanja sa slikom iz svih kategorija.
    const imgPick = G.opt.clips ? imgCands() : [];
    if (imgPick.length) cat = pick(imgPick)[0];
    const imgRound = G.imgR && !imgPick.length;
    G.imgR = 0;
    let pool = imgPick.length ? imgPick.filter((x) => x[0] === cat).map((x) => x[1]) : D.cats[cat].map((q, i) => i).filter((i) => plain(cat, i));
    if (imgRound) { const ip = D.cats[cat].map((q, i) => i).filter((i) => D.cats[cat][i].img && !G.used.q.has(cat + '|' + i)); if (ip.length) pool = ip; }
    const qi = pick(pool);
    G.used.q.add(cat + '|' + qi);
    const q = D.cats[cat][qi];
    const order = shuffle([0, 1, 2, 3]);
    G.q = { c: cat, t: q.q, o: order.map((i) => q.o[i]), a: order.indexOf(q.a) };
    if (q.img) G.q.img = q.img.cm ? { cm: q.img.cm, by: q.img.by, lic: q.img.lic, fit: q.img.fit === 'contain' || q.img.fit === 'logo' ? q.img.fit : undefined } : { v: q.img.v, f: q.img.f, z: typeof q.img.z === 'number' ? q.img.z : undefined };
    G.qn += 1; G.sxDone = null;
    for (const p of list()) {
      p.ans = -1; p.ansMs = 0; p.gained = 0; p.ch = -1;
      if (p.pola) p.hide = shuffle([0, 1, 2, 3].filter((i) => i !== G.q.a)).slice(0, 2);
    }
    setPhase('question', questionSecs(cfg.q));
    markCopiers();
  }
  // koliko običnih pitanja (bitaka) još nije odigrano; projekcija samo ako partija ima piramidu
  const fcTotal = () => plan.filter((it) => it.t === 'battle').length;
  const fcLeft = () => Math.max(0, fcTotal() - (G.bdone || 0));
  const fcOn = () => plan.some((it) => it.t === 'finale') && !G.inFinale && G.ph !== 'lobby' && G.ph !== 'final' && (G.bdone || 0) >= 1 && fcLeft() <= cfg.fcLast && fcLeft() >= 1;   // nakon zadnjeg pitanja nema projekcije: stvarni raspored ostaje iznenađenje piramide
  // projekcija: trenutni javni (već obračunati) bodovi kroz isti izračun kao stvarni početak; bez skrivenih riznica
  function fcProj() {
    const ps = list(), U = pyrUnitsOf(ps.map((p) => p.score)), o = {};
    ps.forEach((p, i) => { const so = stepOf(U[i]); o[p.pid] = [so.s, so.p, so.r, U[i]]; });
    return o;
  }
  // Copy: igrač tajno bira metu i ne odgovara sam (već je 'gotov'); na kraju pitanja preuzima metin odgovor
  function markCopiers() { for (const p of list()) if (p.cp) p.done = true; }
  function applyCopies() {
    const cps = list().filter((p) => p.cp);
    for (const p of cps) { p.ans = -1; p.ansMs = 0; p.cpT = null; }
    for (const p of cps) {
      const t = R.get(p.cpSel);
      // ako meta nije odgovorila (ili i sama kopira), kopirač ne dobiva ništa
      if (!t || t.pid === p.pid || !t.on || t.cp || t.ans < 0) continue;
      // kopija nosi iste bodove kao izvornik (isti odgovor, isto vrijeme)
      p.ans = t.ans; p.ansMs = t.ansMs; p.cpT = t.pid;
    }
  }
  function scoreQuestion() {
    G.bdone = (G.bdone || 0) + 1;
    applyCopies();
    const before = paceSnap();
    G.q.cnt = [0, 0, 0, 0];
    for (const p of list()) {
      p.ch = p.ans;
      if (p.ans >= 0) G.q.cnt[p.ans]++;
      if (p.ans === G.q.a) {
        const ratio = Math.min(1, Math.max(0, 1 - p.ansMs / G.dur));
        p.gained = Math.round(500 + 500 * ratio) * (p.dbl ? 2 : 1);
        p.score += p.gained;
      } else p.gained = 0;
      // Utjeha nije točan odgovor ni osnovna nagrada za pitanje.
      p.ub = p.uc && p.ans >= 0 && p.ans !== G.q.a ? 250 : 0;
      p.score += p.ub;
      p.betRes = 0;
    }
    for (const p of list()) {
      p.ob = 0; p.oq = 0; p.okr = null;
      if (!p.okl) continue;
      const X = R.get(p.okl), mine = p.ans === G.q.a, theirs = !!X && X.ans === G.q.a && X.gained > 0;
      if (X && mine && theirs) { p.ob = X.gained; p.score += p.ob; p.oq = 1; }
      else p.oq = -1;
      p.okr = { t: p.okl, w: p.ob, why: p.oq > 0 ? '' : (!mine ? 'me' : 'x') };
    }
    resolveSecret();
    rcResolve();
    tkResolve();
    sfExpireQ();
    krTaskSettle();
    krOfferMaybe();
    krChallengeMaybe();
    TD.afterQuestion();
    // tempo: domaćin procijeni važnost iz javnih rezultata ovog pitanja (koji se upravo otkrivaju)
    G.pace = paceOf(before);
    const pc = cfg.pace && cfg.pace[G.pace];
    // trenutak iz krčme prikazuje se ispod poretka, pa otkrivanje traje malo dulje
    const mo = G.pend && G.pend.mo ? (cfg.paceMo != null ? cfg.paceMo : 1) : 0;
    const rb = (pc ? pc.t : cfg.reveal != null ? cfg.reveal : 10.5) + mo;
    setPhase('reveal', rb + (cfg.kr ? cfg.kr.wait : 0));
    krRevealStart(rb);
  }
  // ----- tempo otkrivanja: jednostavna pravila, najviša razina pobjeđuje (ne zbrajaju se) -----
  function paceSnap() { return list().filter((p) => p.on !== false).map((p) => ({ pid: p.pid, sc: p.score })); }
  function paceOf(before) {
    if (!cfg.pace || cfg.reveal != null) return '';
    const cur = new Map(list().map((p) => [p.pid, p.score]));
    const b = before.filter((x) => cur.has(x.pid));
    if (b.length < 2) return 'n';
    const a = b.map((x) => ({ pid: x.pid, sc: cur.get(x.pid) }));
    const sortS = (arr) => arr.slice().sort((x, y) => y.sc - x.sc);
    const B = sortS(b), A = sortS(a);
    const rB = new Map(B.map((x, i) => [x.pid, i])), rA = new Map(A.map((x, i) => [x.pid, i]));
    const changed = a.some((x) => x.sc !== b.find((y) => y.pid === x.pid).sc);
    if (!changed) return 'n';                       // nitko nije osvojio ni izgubio bodove: brzo dalje
    const gapB = B[0].sc - B[1].sc, gapA = A[0].sc - A[1].sc;
    const lead = B[0].sc > 0 && A[0].pid !== B[0].pid && A[0].sc > cur.get(B[0].pid);
    let rise = 0; for (const x of a) rise = Math.max(rise, rA.has(x.pid) ? rB.get(x.pid) - rA.get(x.pid) : 0);
    const n = a.length;
    const mo = G.pend && G.pend.mo ? G.pend.mo.k : '';
    const lastQ = !plan.slice(G.pi + 1).some((it) => it.t === 'battle' || it.t === 'challenge') && !G.inFinale;
    const close = cfg.paceClose || 250, near = cfg.paceNear || 300;
    // DRAMATIČNO: odlučena tijesna borba za vodstvo, veliki preokret, povratak večeri, novo vodstvo uoči piramide
    if (lead && (gapB <= close || gapA <= close)) return 'd';
    if (mo === 'COMEBACK_BIG' || (n >= 4 && rise >= 3)) return 'd';
    if (lastQ && lead) return 'd';
    const lv = G.pend && G.pend.mo && G.pend.mo.k !== 'FINAL_CALL' ? G.pend.mo.lv || 0 : 0;
    if (lv >= 3) return 'd';
    // NAPETO: promjena vodstva, tijesan vrh, skok u poretku, prekinut niz, rivali, zadnje pitanje prije piramide
    if (lead) return 't';
    if (A[0].sc > 0 && gapA <= near && gapB <= near) return 't';
    if (rise >= 2) return 't';
    if (['COMEBACK', 'CB_RISE', 'STREAK_BROKEN', 'STREAK5', 'RIVAL_LEAD', 'RIVALRY', 'RIVAL_AGAIN', 'RIVAL_SWAP', 'REVENGE', 'POWER_REVENGE', 'THRONE'].includes(mo)) return 't';
    if (lastQ) return 't';
    if (lv >= 2) return 't';
    if (G.rc && G.rc.res && G.rc.res.k === 'win') return 't';
    if (G.tk && G.tk.res && G.tk.res.k !== 'off') return 't';
    return 'n';
  }

  // ----- mini-igre -----
  function afterCategory() { return maybeSecret() || startPower(); }
  function startHowto(k) {
    const first = !G.seenHow.has(k); G.seenHow.add(k);
    G.ht = { k, first: first ? 1 : 0, chal: CHALLENGES.includes(k) ? 1 : 0 };
    G.rl = G.ht.chal ? 'Izazov' : G.rl;
    // igra samo s botovima (npr. gleda se na TV-u): nema koga čekati, upute ostaju vidljive kao prije
    if (!list().some((p) => !p.bot && p.on)) return setPhase('howto', first ? cfg.howto : cfg.howtoShort);
    setPhase('howto', cfg.howtoMax || 180);
    // botovi potvrđuju odmah; ljudi tipkom na mobitelu
    const s0 = G.s;
    for (const p of list()) if (p.bot) p.done = true;
    if (G.s === s0 && allDone()) return endPhase();
    onChange();
  }
  function afterHowto() {
    const k = G.ht.k;
    if (k === 'who' || k === 'emoji') return afterCategory();
    if (k === 'sort') return startSort();
    if (k === 'link') return startLink();
    if (k === 'order') return startOrder();
    if (k === 'hilo') return startHilo();
    if (k === 'blitz') return startBlitz();
    if (k === 'maj') return startMaj();
    if (k === 'uljez') return startUljez();
    return next();
  }
  function startVariantQ() {
    const k = G.qv, arr = D[DATA_KEY[k]];
    const set = G.used[k] || (G.used[k] = new Set());
    const it = arr[unusedIndex(arr, set)];
    const order = shuffle([0, 1, 2, 3]);
    G.q = { k, c: k === 'who' ? 'Tko sam ja?' : 'Emoji · ' + it.c, t: k === 'who' ? it.c : it.e, cl: k === 'who' ? it.cl : null, o: order.map((i) => it.o[i]), a: order.indexOf(it.a) };
    G.qn += 1; G.sxDone = null;
    for (const p of list()) {
      p.ans = -1; p.ansMs = 0; p.gained = 0; p.ch = -1;
      if (p.pola) p.hide = shuffle([0, 1, 2, 3].filter((i) => i !== G.q.a)).slice(0, 2);
    }
    setPhase('question', cfg.q);
    markCopiers();
  }
  function scoreRun(key, rf) {
    for (const p of list()) { p.gained = rf(p); p.score += p.gained; }
    TD.afterScores();
    setPhase(key, cfg.chReveal);
  }
  function decisionSecs(key, base, first) {
    const seen = G.seenTasks.has(key); G.seenTasks.add(key);
    return seen ? base : Math.max(base, first);
  }
  function questionSecs(base) {
    return readSecs(base, G.q.t + ' ' + G.q.o.join(' '), 24);
  }
  function startOrder() {
    const set = G.used.order || (G.used.order = new Set());
    const it = D.order[unusedIndex(D.order, set)];
    const idx = shuffle([0, 1, 2, 3]);
    G.or = { t: it.t, lo: it.lo, hi: it.hi, items: idx.map((i) => it.p[i]), v: it.v ? idx.map((i) => it.v[i]) : null, key: idx.slice() };
    for (const p of list()) { p.ordA = null; p.gained = 0; p.cnt = 0; }
    setPhase('order', decisionSecs('order', cfg.order, 30));
  }
  function scoreOrder() {
    scoreRun('orderReveal', (p) => {
      p.cnt = p.ordA ? p.ordA.filter((x, i) => x === G.or.key[i]).length : 0;
      return p.cnt * 150 + (p.cnt === 4 ? 200 : 0);
    });
  }
  function startHilo() {
    const set = G.used.hilo || (G.used.hilo = new Set());
    const list0 = [];
    for (let i = 0; i < cfg.hiloN && i < D.hilo.length; i++) {
      const it = D.hilo[unusedIndex(D.hilo, set)];
      const sw = Math.random() < 0.5;
      list0.push({ q: it.q, a: sw ? [it.b, it.a] : [it.a, it.b], w: sw ? 1 : 0, v: it.va ? (sw ? [it.vb, it.va] : [it.va, it.vb]) : null });
    }
    G.hl = { list: list0 };
    for (const p of list()) { p.hlA = null; p.gained = 0; p.cnt = 0; }
    setPhase('hilo', decisionSecs('hilo', cfg.hilo, 60));
  }
  function scoreHilo() {
    scoreRun('hiloReveal', (p) => {
      let n = 0; const a = p.hlA || [];
      while (n < a.length && a[n] === G.hl.list[n].w) n++;
      p.cnt = n;
      return n * 120 + (n === G.hl.list.length ? 200 : 0);
    });
  }
  function startBlitz() {
    const set = G.used.tf;
    const list0 = [];
    for (let i = 0; i < cfg.blitzN && i < D.tf.length; i++) { const t = D.tf[unusedIndex(D.tf, set)]; list0.push([t[0], t[1] ? 1 : 0]); }
    G.bz = { list: list0 };
    for (const p of list()) { p.bzA = null; p.gained = 0; p.cnt = 0; p.bad = 0; }
    setPhase('blitz', cfg.blitz);
  }
  function scoreBlitz() {
    scoreRun('blitzReveal', (p) => {
      const a = p.bzA || [];
      p.cnt = a.filter((x, i) => x === G.bz.list[i][1]).length; p.bad = a.length - p.cnt;
      return Math.max(0, p.cnt * 100 - p.bad * 50);
    });
  }
  // ----- Uljez u krčmi: jedna osoba ne zna temu; svi biraju dva pojma, zatim glasaju tko je uljez -----
  function startUljez() {
    const act = active();
    if (!act.length) return next();
    const set = G.used.uljez || (G.used.uljez = new Set());
    const it = D.ulj[unusedIndex(D.ulj, set)];
    const terms = shuffle(it.y.map((w) => ({ w, ok: 1 })).concat(it.n.map((w) => ({ w, ok: 0 }))));
    G.ul = { th: it.t, terms, imp: act[rnd(act.length)].pid, cnt: {}, caught: false };
    for (const p of list()) { p.gained = 0; p.ulP = null; p.ulV = null; }
    setPhase('uljez', cfg.ulj);
  }
  function startUljezVote() { setPhase('uljezVote', decisionSecs('uljezVote', cfg.uljVote, 25)); }
  function scoreUljez() {
    const cnt = {}, imp = G.ul.imp;
    for (const p of list()) cnt[p.pid] = 0;
    for (const p of active()) if (p.ulV && cnt[p.ulV] !== undefined) cnt[p.ulV]++;
    const ic = cnt[imp] || 0;
    const caught = ic > 0 && Object.keys(cnt).every((k) => k === imp || cnt[k] < ic);
    G.ul.cnt = cnt; G.ul.caught = caught;
    for (const p of list()) {
      p.gained = p.pid === imp ? (caught ? 0 : 400) : (p.ulV === imp ? 250 : 0);
      p.score += p.gained;
    }
    TD.afterScores();
    setPhase('uljezReveal', cfg.uljReveal);
  }
  function ulPriv(pid) {
    const p = R.get(pid);
    if (!p || p.bot || !G.ul || (G.ph !== 'uljez' && G.ph !== 'uljezVote')) return null;
    return G.ul.imp === pid ? { imp: 1 } : { th: G.ul.th };
  }
  function ulBotPick(b) {
    const T = G.ul.terms, idx = T.map((_, i) => i);
    if (b.pid === G.ul.imp) { const f = rnd(2); const same = shuffle(idx.filter((i) => T[i].ok === f)); return same.slice(0, 2); }
    const good = shuffle(idx.filter((i) => T[i].ok)), bad = shuffle(idx.filter((i) => !T[i].ok));
    return Math.random() < 0.1 ? [good[0], bad[0]] : good.slice(0, 2);
  }
  function ulBotVote(b) {
    const others = active().filter((q) => q.pid !== b.pid);
    if (b.pid !== G.ul.imp) {
      const sus = others.filter((q) => q.ulP && q.ulP.some((i) => !G.ul.terms[i].ok));
      if (sus.length) return pick(sus).pid;
    }
    return pick(others).pid;
  }
  function startMaj() {
    const set = G.used.maj || (G.used.maj = new Set());
    G.mj = { qs: [], i: 0 };
    for (let i = 0; i < cfg.majN && i < D.maj.length; i++) G.mj.qs.push(D.maj[unusedIndex(D.maj, set)]);
    for (const p of list()) { p.gained = 0; p.mjSum = 0; }
    askMaj();
  }
  function askMaj() {
    G.mj.q = G.mj.qs[G.mj.i];
    for (const p of list()) { p.mjV = -1; }
    setPhase('maj', cfg.maj);
  }
  function scoreMaj() {
    const cnt = G.mj.q.o.map(() => 0);
    for (const p of active()) if (p.mjV >= 0) cnt[p.mjV]++;
    const max = Math.max(...cnt);
    G.mj.cnt = cnt; G.mj.win = max >= 2 ? cnt.map((c, i) => (c === max ? i : -1)).filter((i) => i >= 0) : [];
    for (const p of list()) {
      p.gained = G.mj.win.includes(p.mjV) ? 300 : 0;
      p.score += p.gained; p.mjSum += p.gained;
    }
    G.mj.last = G.mj.i === G.mj.qs.length - 1;
    if (G.mj.last) { for (const p of list()) p.gained = p.mjSum; TD.afterScores(); }
    setPhase('majReveal', cfg.majReveal);
  }
  function nextMaj() {
    if (G.mj.last) return afterReveal();
    G.mj.i++; askMaj();
  }

  function unusedIndex(arr, set) {
    const pool = arr.map((_, i) => i).filter((i) => !set.has(i));
    const i = pool.length ? pick(pool) : rnd(arr.length);
    set.add(i);
    return i;
  }

  function startSort() {
    const set = D.sort[unusedIndex(D.sort, G.used.sort)];
    const items = shuffle(set.A.map((x) => [x, 0]).concat(set.B.map((x) => [x, 1])));
    G.so = { a: set.a, b: set.b, items: items.map((x) => x[0]), key: items.map((x) => x[1]) };
    for (const p of list()) { p.sortA = null; p.gained = 0; p.cnt = 0; }
    setPhase('sort', decisionSecs('sort', cfg.sort, 50));
  }
  function scoreSort() {
    for (const p of list()) {
      p.cnt = p.sortA ? p.sortA.filter((x, i) => x === G.so.key[i]).length : 0;
      p.gained = p.cnt * 150;
      p.score += p.gained;
    }
    TD.afterScores();
    setPhase('sortReveal', cfg.chReveal);
  }

  function startLink() {
    const set = D.link[unusedIndex(D.link, G.used.link)];
    const lo = shuffle([0, 1, 2, 3]), ro = shuffle([0, 1, 2, 3]);
    G.li = { t: set.t, L: lo.map((i) => set.p[i][0]), R: ro.map((i) => set.p[i][1]), key: lo.map((i) => ro.indexOf(i)) };
    for (const p of list()) { p.linkA = null; p.gained = 0; p.cnt = 0; }
    setPhase('link', decisionSecs('link', cfg.link, 50));
  }
  function scoreLink() {
    for (const p of list()) {
      p.cnt = p.linkA ? p.linkA.filter((x, i) => x === G.li.key[i]).length : 0;
      p.gained = p.cnt * 200;
      p.score += p.gained;
    }
    TD.afterScores();
    setPhase('linkReveal', cfg.chReveal);
  }

  // ----- piramida -----
  const pyrTop = () => cfg.pyrReq.reduce((a, b) => a + b, 0);
  // jedinice napretka → stepenica, napredak unutar nje i koliko treba za sljedeću
  function stepOf(u) { let st = 0, acc = 0; while (st < cfg.pyrReq.length && acc + cfg.pyrReq[st] <= u) { acc += cfg.pyrReq[st]; st++; } return { s: st, p: u - acc, r: st < cfg.pyrReq.length ? cfg.pyrReq[st] : 0 }; }
  // Početni položaj koristi poredak i bodovne razlike; izjednačeni dijele isti.
  // Nova pravila ostavljaju barem jednu cijelu stepenicu između različitih rezultata.
  // bodovi svih igrača → početne jedinice napretka (isti redoslijed); koristi je i projekcija "Posljednjeg poziva"
  function pyrUnitsOf(sc) {
    if (!legacyPyramid) {
      const scores = sc.map(x => Number.isFinite(x) ? Math.max(0, x) : 0);
      const top = Math.max(0, ...scores);
      if (!top) return scores.map(() => 0);
      const distinct = [...new Set(scores)].sort((a, b) => a - b), max = Math.max(0, Math.floor(cfg.pyrMaxStart));
      const extra = max - (distinct.length - 1);
      // Reserve one step per distinct score, then use remaining space for score
      // proportions. With six seats and starts 0–6, unequal scores never collapse.
      return scores.map(x => extra >= 0 ? distinct.indexOf(x) + Math.round(x / top * extra)
        : Math.round(distinct.indexOf(x) / Math.max(1, distinct.length - 1) * max));
    }
    const n = sc.length, top = Math.max(0, ...sc);
    return sc.map((x) => {
      const better = sc.filter((y) => y > x).length, same = sc.filter((y) => y === x).length;
      const rn = n > 1 ? 1 - (better + (same - 1) / 2) / (n - 1) : 1, gn = top > 0 ? x / top : 0;
      return top > 0 ? Math.max(0, Math.min(cfg.pyrMaxStart, Math.round((cfg.pyrRankW * rn + (1 - cfg.pyrRankW) * gn) * cfg.pyrMaxStart))) : 0;
    });
  }
  function pyrStart() {
    const ps = list(), U = pyrUnitsOf(ps.map((p) => p.score));
    for (const [i, p] of ps.entries()) {
      p.fu = U[i];
      p.fstep = stepOf(p.fu).s; p.fst = p.fstep; p.fsc = p.score; p.fstr = 0; p.ug = 0; p.sk = 0; p.cf = 0;
    }
  }
  function startFinale() {
    for (const p of list()) { p.kt = null; p.kf = 0; p.ko = null; p.kb = 0; p.xb = 0; p.rx = 0; p.tb = 0; }   // nedovršeni zadaci i usluge prestaju (bez promjene bodova)
    rcCancelAll('počinje veliko finale.');
    G.inFinale = true; G.fqn = 0;
    if (G.opt.end === 'throne' && !fixedPlan) return throneStart();
    pyrStart();
    for (const p of list()) { p.mv = 0; p.lastPw = ''; }
    setPhase('fstart', cfg.fstart);
  }
  function startFinaleQ() {
    const pool = D.tf.map((_, i) => i).filter((i) => !G.used.tf.has(i));
    if (!pool.length || G.fqn >= cfg.finaleMax) return finish();
    startPower();
  }
  function beginFinaleQ() {
    G.crown = list().filter((p) => p.fu >= pyrTop()).map((p) => p.pid);
    if (G.crown.length) {
      const cats = enabledCats().filter((c) => D.cats[c].some((_, i) => plain(c, i)));
      if (cats.length) {
        const cat = pickCat(cats), qi = pick(D.cats[cat].map((_, i) => i).filter((i) => plain(cat, i)));
        G.used.q.add(cat + '|' + qi);
        const q = D.cats[cat][qi], order = shuffle([0, 1, 2, 3]);
        G.q = { c: '👑 Pitanje za krunu · ' + cat, t: q.q, o: order.map((i) => q.o[i]), a: order.indexOf(q.a), crown: 1 };
        G.fqn += 1;
        for (const p of list()) { p.ans = -1; p.ansMs = 0; p.mv = 0; p.ch = -1; p.hide = null; }
        return setPhase('fq', questionSecs(cfg.fqCrown));
      }
    }
    const pool = D.tf.map((_, i) => i).filter((i) => !G.used.tf.has(i));
    if (!pool.length) return finish();
    const i = pick(pool);
    G.used.tf.add(i);
    G.q = { c: 'Točno ili netočno?', t: D.tf[i][0], o: ['Točno', 'Netočno'], a: D.tf[i][1] ? 0 : 1 };
    G.fqn += 1;
    for (const p of list()) { p.ans = -1; p.ansMs = 0; p.mv = 0; p.ch = -1; p.hide = null; }
    setPhase('fq', readSecs(cfg.fq, G.q.t));
  }
  function scoreFinale() {
    const TOP = pyrTop(), crown = new Set(G.crown || []);
    // Svaka nova stepenica traži jedan točan odgovor; dupli daje još jednu.
    // Stari zapisi zadržavaju izvorne bonuse radi točne obnove partije.
    const right = list().filter((p) => !crown.has(p.pid) && p.ans === G.q.a);
    const fastest = !legacyPyramid || G.q.crown ? null : right.slice().sort((a, b) => a.ansMs - b.ansMs)[0];
    for (const p of list()) {
      p.ch = p.ans; p.mv = 0; p.ug = 0; p.sk = 0; p.fb = '';
      if (crown.has(p.pid)) { if (p.ans !== G.q.a) { p.cf++; p.fstr = 0; } continue; }
      if (p.ans !== G.q.a) { p.fstr = 0; continue; }
      p.fstr++;
      let g = 1 + (p === fastest ? 1 : 0) + (p.dbl ? 1 : 0);
      if (legacyPyramid && p.fstr % cfg.pyrStreak === 0) { g++; p.sk = 1; }
      p.fb = (p === fastest ? 'f' : '') + (p.dbl ? 'd' : '') + (p.sk ? 's' : '');   // samo za prikaz: odakle je bonus
      const before = p.fstep, beforeUnits = p.fu;
      p.fu = Math.min(TOP, p.fu + g); p.ug = legacyPyramid ? g : p.fu - beforeUnits;
      p.fstep = stepOf(p.fu).s; p.mv = p.fstep - before;
    }
    // kruna: tko je bio na vrhu i točno odgovori, pobjeđuje; ako ih je više, brži (vlastito vrijeme odgovora), pa više bodova
    const win = list().filter((p) => crown.has(p.pid) && p.ans === G.q.a).sort((a, b) => a.ansMs - b.ansMs || b.score - a.score || (a.name < b.name ? -1 : 1))[0];
    if (win) { win.mv = cfg.steps - win.fstep; win.fstep = cfg.steps; G.crownWin = win.pid; }
    if (!list().some((p) => p.fstep >= cfg.steps)) {
      TD.afterFinale();
      // novi na vrhu: krčma to javlja svima
      const up = list().filter((p) => p.fu >= TOP && p.ug > 0);
      if (up.length && !(G.pend && G.pend.mo)) { G.pend = G.pend || {}; G.pend.mo = { t: '👑 Na vrhu piramide!', s: up.map((p) => p.name).join(' i ') + ' — još jedno pitanje dijeli od krune!', a: up.map((p) => p.pid), pose: up.map(() => 'victory'), snd: 'stingUp' }; }
    } else G.pend = null;
    setPhase('fr', cfg.fr + (G.pend && G.pend.mo ? 1 : 0));
  }
  function afterFinaleQ() {
    if (list().some((p) => p.fstep >= cfg.steps)) return finish();
    G.pend = null;
    startFinaleQ();
  }

  // ===================== LEGENDE OVE KRČME =====================
  // Počasne nagrade iz stvarnih događaja (bez bodova). Domaćin ih sastavi jednom, pri proglašenju pobjednika.
  const LEG_T = { rc: ['⚔️', 'Pobjednik obračuna'], cb: ['🔥', 'Povratak večeri'], rv: ['⚔️', 'Rivalstvo večeri'], rev: ['🔁', 'Osveta večeri'], tk: ['🍺', 'Krčmarov miljenik'], bet: ['💰', 'Majstor rizika'], fast: ['⚡', 'Munja večeri'], acc: ['🎯', 'Oko sokolovo'], st: ['🏹', 'Najduži niz'] };
  const LEG_ORDER = Object.keys(LEG_T);
  // hrvatska množina: 1 napad, 2 napada, 5 napada
  const plN = (n, one, few, many) => { const a = Math.abs(n) % 100, b = a % 10; return n + ' ' + (b === 1 && a !== 11 ? one : b >= 2 && b <= 4 && (a < 12 || a > 14) ? few : many); };
  const fmtN = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  // broj bodova s ispravnim oblikom: 1 bod, 3 boda, 5 bodova, 4.483 boda
  const bodN = (n) => { const r = Math.round(Math.abs(n)), a = r % 100, b = a % 10; return fmtN(n) + ' ' + (b === 1 && a !== 11 ? 'bod' : b >= 2 && b <= 4 && (a < 12 || a > 14) ? 'boda' : 'bodova'); };
  function buildLegends() {
    const T = TD.state, ps = list();
    if (!T || !ps.length) return null;
    const S = T.stat, nmL = (id) => (R.get(id) || {}).name || '?', n = ps.length, aw = [];
    const add = (k, score, who, line, num, story) => aw.push({ k, score, who, line, num: num || '', story: story || k + ':' + who.slice().sort().join('|') });
    // povratak: bio zadnji s velikim zaostatkom, kasnije među prva dva (nikad onome tko je stalno vodio)
    for (const p of ps) {
      const w = T.worst[p.pid] || 0, best = S.rise[p.pid];
      if (n >= 3 && T.lowRank[p.pid] === n && best && best <= 2 && w >= 800)
        add('cb', 70 + w / 60 + (best === 1 ? 25 : 0), [p.pid], best === 1 ? 'S posljednjeg mjesta sve do vrha ljestvice!' : 'S posljednjeg mjesta do ' + best + '. mjesta!', 'Najveći zaostatak: ' + bodN(w));
    }
    // rivalstvo: zamjene mjesta, međusobni napadi, dvoboj, ocjena rivalstva krčme
    for (const key in T.pairs) {
      const P = T.pairs[key], [a, b] = key.split('|');
      if (!R.get(a) || !R.get(b)) continue;
      const du = S.duels.filter((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)).length;
      const sw = P.all || 0;
      if (!(sw >= 3 || P.ev >= 3 || (sw >= 2 && P.ev >= 2) || (du && sw + P.ev >= 2))) continue;
      const sc = sw * 1.5 + P.sw + P.ev * 1.5 + (T.rival[key] || 0) * 0.3 + du * 3;
      const bits = [];
      if (sw) bits.push(plN(sw, 'zamjena mjesta', 'zamjene mjesta', 'zamjena mjesta'));
      if (P.ev) bits.push(plN(P.ev, 'međusobni napad', 'međusobna napada', 'međusobnih napada'));
      if (du) bits.push('dvoboj');
      add('rv', 50 + sc * 3, [a, b], ['Cijelu večer ne daju jedno drugom mira.', 'Krčma je cijelu večer gledala samo njih dvoje.'][(P.ev + P.sw) % 2], bits.join(' · '), 'pair:' + key);
    }
    // osveta (krčma ju je zapamtila tijekom igre)
    const rv = T.leg.rev;
    if (rv && rv.av && rv.at && R.get(rv.av) && R.get(rv.at)) add('rev', 62 + Math.min(20, rv.v * 2), [rv.av, rv.at], nmL(rv.av) + ' vraća udarac: ' + nmL(rv.at), rv.bt ? 'Osveta za izdaju' : rv.du ? 'Osveta u dvoboju' : 'Nakon ' + plN(rv.v, 'napada', 'napada', 'napada'), 'pair:' + [rv.av, rv.at].sort().join('|'));
    // rivalski obračun: pobjednik najvećeg (po prenesenim bodovima)
    { const won = S.rc.filter((x) => x.k === 'win' && R.get(x.w)).sort((x, y) => y.t - x.t || (x.w < y.w ? -1 : 1))[0];
      if (won) { const l = won.w === won.a ? won.b : won.a; add('rc', 58 + won.t / 20 + (won.rev && won.w === won.a ? 10 : 0), [won.w, l], nmL(won.w) + ' pobjeđuje u obračunu: ' + nmL(won.w) + ' vs ' + nmL(l), '+' + bodN(won.t) + ' iz protivnikova uloga', 'pair:' + [won.w, l].sort().join('|')); } }
    // tajna ponuda: najzanimljivija uspješna (kraj velikog niza, rival)
    { const w = (S.tk || []).filter((x) => R.get(x.f) && R.get(x.t)).map((x) => ({ x, v: 44 + (x.why === 'st' ? 6 + x.n * 2 : 0) + (x.rv ? 8 : 0) })).sort((a, b) => b.v - a.v)[0];
      if (w) { const x = w.x; add('tk', w.v, [x.f], x.why === 'st' ? 'Predviđa kraj niza od ' + x.n + ': ' + nmL(x.t) : x.rv ? 'Predviđa pogrešku svog rivala: ' + nmL(x.t) : 'Tajna oklada protiv krčmara: ' + nmL(x.t) + ' griješi', '+' + bodN(cfg.tk.win) + ' iz tajne ponude'); } }
    // kladionica: stvarni neto rezultat (dobici − gubici)
    for (const pid in S.betNet) if (S.betNet[pid] >= 300 && R.get(pid)) add('bet', 45 + S.betNet[pid] / 40, [pid], 'Neto dobitak iz uloga: +' + bodN(S.betNet[pid]));
    // munja: najbrži točan odgovor u običnim pitanjima
    { let best = null; for (const pid in S.fast) if (R.get(pid) && (!best || S.fast[pid] < S.fast[best] || (S.fast[pid] === S.fast[best] && pid < best))) best = pid;
      if (best && S.fast[best] < 4000) add('fast', 32 + Math.max(0, 4000 - S.fast[best]) / 150, [best], 'Točan odgovor za ' + (S.fast[best] / 1000).toFixed(1).replace('.', ',') + ' s'); }
    // točnost: najmanje 4 pitanja i 60 % pitanja partije; izjednačenje: više točnih, pa brži, pa abeceda
    { const min = Math.max(4, Math.ceil(S.qn * 0.6));
      const c = ps.filter((p) => (S.ans[p.pid] || 0) >= min).map((p) => ({ pid: p.pid, ok: S.ok[p.pid] || 0, n: S.ans[p.pid] }));
      c.sort((x, y) => y.ok / y.n - x.ok / x.n || y.ok - x.ok || (S.fast[x.pid] || 9e9) - (S.fast[y.pid] || 9e9) || (x.pid < y.pid ? -1 : 1));
      if (c[0] && c[0].ok / c[0].n >= 0.7) add('acc', 30 + (c[0].ok / c[0].n) * 25, [c[0].pid], c[0].ok + ' od ' + c[0].n + ' točno (' + Math.round((c[0].ok / c[0].n) * 100) + ' %)'); }
    // najdulji niz
    { let best = null; for (const pid in S.maxSt) if (R.get(pid) && (!best || S.maxSt[pid] > S.maxSt[best] || (S.maxSt[pid] === S.maxSt[best] && pid < best))) best = pid;
      if (best && S.maxSt[best] >= 4) add('st', 34 + S.maxSt[best] * 4, [best], plN(S.maxSt[best], 'točan', 'točna', 'točnih') + ' odgovora zaredom'); }
    // izbor: najvažnije prvo; ista priča samo jednom; isti igrač najviše dvaput (uz krunu)
    aw.sort((x, y) => y.score - x.score || LEG_ORDER.indexOf(x.k) - LEG_ORDER.indexOf(y.k) || (x.who.join() < y.who.join() ? -1 : 1));
    const W = G.win, picked = [], stories = new Set(), feat = {};
    if (W) feat[W] = 1;
    for (const x of aw) {
      if (picked.length >= 5) break;
      if (stories.has(x.story) || picked.some((p) => p.k === x.k)) continue;
      if (x.who.some((id) => (feat[id] || 0) >= 2)) continue;
      picked.push(x); stories.add(x.story); for (const id of x.who) feat[id] = (feat[id] || 0) + 1;
    }
    // pobjednik: poruka prema stvarnom tijeku završnice (ne uzrocima)
    const wp = R.get(W), sorted = ps.slice().sort((a, b) => b.fstep - a.fstep || (b.fu || 0) - (a.fu || 0) || b.score - a.score);
    let wl = 'Osvaja krunu krčme!';
    if (wp) {
      const second = sorted.find((p) => p.pid !== W), maxStart = Math.max(...ps.map((p) => p.fst || 0));
      if (G.crownWin === W && (wp.fst || 0) < maxStart) wl = 'Kreće s niže stepenice, a ipak osvaja krunu!';
      else if (G.crownWin === W && second && second.fstep >= cfg.steps - 1) wl = 'Osvaja krunu nakon napete završnice!';
      else if (G.crownWin === W) wl = 'Osvaja krunu na pitanju za krunu!';
      else if ((T.leadTurns[W] || 0) >= Math.max(3, T.turn * 0.7)) wl = 'Vodi gotovo cijelu večer i ne ispušta krunu!';
    }
    if (wp && G.throne) wl = G.tieWin === W ? 'Osvaja prijestolje u izjednačenju!' : (wp.tq0r || 1) > 1 ? 'Preuzima Krčmarovo prijestolje u završnom obračunu!' : 'Čuva Krčmarovo prijestolje do kraja!';
    // kratka priča iz odabranih događaja (predlošci; nikad ne tvrdi uzrok pobjede)
    const by = (k) => picked.find((x) => x.k === k), v = (T.turn + n) % 2;
    const ev = [];
    const c1 = by('cb'), r1 = by('rv'), k1 = by('bet'), q1 = by('st') || by('acc');
    if (r1 && ev.length < 3) ev.push(nmL(r1.who[0]) + ' i ' + nmL(r1.who[1]) + ' cijelu večer ne daju jedno drugom mira.');
    if (c1 && ev.length < 3) ev.push(c1.line.indexOf('vrha') >= 0 ? nmL(c1.who[0]) + ' se s dna penje sve do vrha ljestvice.' : nmL(c1.who[0]) + ' kreće s dna, ali ne odustaje.');
    if (k1 && ev.length < 3) ev.push(nmL(k1.who[0]) + ' riskira i odnosi zlato iz uloga.');
    if (q1 && ev.length < 2) ev.push(nmL(q1.who[0]) + ' odgovara kao da zna pitanja unaprijed.');
    let story;
    if (!wp) story = 'Još jedna večer u krčmi je za nama.';
    else if (ev.length >= 2) story = [['Večer je počela mirno, ali nije dugo ostala takva.', 'Od prvog pitanja krčma je brujala.'][v]].concat(ev, [(wl.indexOf('napete') >= 0 ? 'Nakon napete završnice krunu nosi ' : 'Krunu na kraju nosi ') + wp.name + '.',
      ['Ova krčma dugo će pamtiti večerašnje goste!', 'Jedni su tražili slavu, drugi zlato, a neki su samo pokušavali preživjeti.'][v]]).join(' ');
    else if (ev.length === 1) story = ev[0] + ' Krunu na kraju nosi ' + wp.name + '. ' + ['Ova krčma dugo će pamtiti ovu večer!', 'Krčmar briše šank i smiješi se.'][v];
    else story = 'Još jedna napeta večer u krčmi! Krunu nosi ' + wp.name + ', ali ostali pružaju ozbiljan otpor.';
    let kl = '';
    if (wp) {
      const sec2 = sorted.find((p) => p.pid !== W), v2 = (T.turn + n) % 2;
      const cb2 = n >= 3 && T.lowRank[W] === n && (T.worst[W] || 0) >= 800;
      const tight2 = G.throne ? !!(sec2 && wp.score - sec2.score <= 1500) || !!G.tieWin : G.crownWin === W || (sec2 && wp.fstep - sec2.fstep <= 1);
      const dom2 = (T.leadTurns[W] || 0) >= Math.max(3, T.turn * 0.7);
      kl = (cb2 ? ['S dna do krune. Ovo će se prepričavati uz pivo.', 'Krčmar je otpisao ovu pobjedu prije polovice večeri. Ispričava se, ali ne u novcu.']
        : tight2 ? ['Razlika je bila tanja od pjene na pivu. Krčmar još broji, za svaki slučaj.', 'Kruna je pala za dlaku. Krčma još hvata dah.']
        : dom2 ? ['Vodstvo je cijelu večer ostalo na istom mjestu. Krčmar je prestao pratiti da ne ispadne pristran.', 'Večer je bila monolog, a ostali su bili publika s pivom.']
        : ['Kruna je pronašla vlasnika. Krčmar je već naručio sljedeću turu.', 'Večer je gotova, kruna ima novog vlasnika, a šank je ostao pun.'])[v2];
    }
    return {
      id: G.s, kl, w: wp ? { pid: W, line: wl, num: bodN(wp.score) } : null,
      aw: picked.map((x) => ({ k: x.k, ic: LEG_T[x.k][0], t: LEG_T[x.k][1], who: x.who, line: x.line, num: x.num })),
      story,
    };
  }
  // ===================== KRČMAROVO PRIJESTOLJE =====================
  // Svi bodovi iz regularne igre ostaju. 5 pitanja (do 1500, zadnje do 3000), prije zadnjeg tajni ulog; pobjeđuje najviše bodova.
  function thLeader() { const ps = list().slice().sort((a, b) => b.score - a.score || (a.tq0r || 0) - (b.tq0r || 0)); return ps.length && ps[0].score > 0 ? ps[0].pid : null; }
  function throneStart() {
    G.throne = true; G.tq = 0; G.tieP = null; G.tieWin = null; G.tieN = 0; G.tChg = null;
    const ps = list().slice().sort((a, b) => b.score - a.score);
    ps.forEach((p, i) => { p.tq0 = p.score; p.tq0r = i + 1; p.kb = 0; p.xb = 0; p.rx = 0; p.tb = 0; p.trk = 0; p.tst = 0; p.tok = 0; p.mv = 0; p.lastPw = ''; p.pw = null; p.fx = []; p.dbl = false; p.pola = false; p.sh = false; p.uc = false; p.ub = 0; p.hide = null; p.offers = []; p.okl = null; p.ob = 0; p.oq = 0; p.okr = null; p.cp = 0; p.cpT = null; p.cpSel = null; });
    G.ev = [];
    G.tq0 = Object.fromEntries(list().map((p) => [p.pid, p.score]));
    G.tLead = thLeader();
    setPhase('tstart', cfg.tstart);
  }
  const thCap = () => cfg.thCap[Math.max(0, Math.min(cfg.thCap.length - 1, (G.tq || 1) - 1))];
  function throneNext() {
    if (G.tieP) return throneTieQ();
    if (G.tq >= cfg.thN) return throneEnd();
    throneQ(false);
  }
  // pitanje se bira unaprijed, ali se prije ulaganja pokazuje samo kategorija (tema)
  function throneQ(tie) {
    const cats = enabledCats().filter((c) => D.cats[c].some((_, i) => plain(c, i)));
    if (!cats.length) return finish();
    const cat = pickCat(cats), qi = pick(D.cats[cat].map((_, i) => i).filter((i) => plain(cat, i)));
    G.used.q.add(cat + '|' + qi);
    const q = D.cats[cat][qi], order = shuffle([0, 1, 2, 3]);
    if (!tie) G.tq += 1;
    G.q = { c: cat, t: q.q, o: order.map((i) => q.o[i]), a: order.indexOf(q.a), th: 1, last: !tie && G.tq === cfg.thN ? 1 : 0, tie: tie ? 1 : 0 };
    G.rl = tie ? 'Prijestolje · izjednačenje' : 'Prijestolje ' + G.tq + '/' + cfg.thN;
    G.qn += 1; G.sxDone = null;
    for (const p of list()) { p.ans = -1; p.ansMs = 0; p.gained = 0; p.ch = -1; p.betRes = 0; p.trk = 0; p.tst = 0; p.hide = null; }
    if (tie) return throneBegin();
    setPhase('tbet', cfg.tbet);
  }
  function throneBegin() {
    const tie = !!(G.q && G.q.tie);
    // zaključavanje uloga: tko nije odabrao = 0; ulog nikad veći od vlastitih bodova
    for (const p of list()) p.tst = tie ? 0 : Math.min(p.score, Math.round(p.score * (cfg.thStake[p.trk || 0] || 0) / 10) * 10);
    setPhase('question', questionSecs(cfg.q));
    if (tie) { for (const p of list()) if (!G.tieP.includes(p.pid)) p.done = true; }
  }
  function scoreThrone() {
    const max = cfg.thMax, before = paceSnap(), lead0 = G.tLead;
    G.q.cnt = [0, 0, 0, 0];
    for (const p of list()) {
      p.ch = p.ans; if (p.ans >= 0) G.q.cnt[p.ans]++;
      const ok = p.ans === G.q.a;
      if (G.q.tie) { p.gained = 0; continue; }
      if (ok) {
        const ratio = Math.min(1, Math.max(0, 1 - p.ansMs / G.dur));
        p.gained = Math.round(max / 2 + (max / 2) * ratio); p.score += p.gained; p.tok = (p.tok || 0) + 1;
      } else p.gained = 0;
      p.betRes = 0;
      if (p.tst > 0) { p.betRes = ok ? p.tst : -p.tst; p.score = Math.max(0, p.score + p.betRes); }
    }
    G.pend = null; G.tChg = null;
    if (G.q.tie) {
      // izjednačenje: pobjeđuje najbrži točan odgovor među izjednačenima (bez slučajnosti)
      const right = list().filter((p) => G.tieP.includes(p.pid) && p.ans === G.q.a).sort((a, b) => a.ansMs - b.ansMs || (a.name < b.name ? -1 : 1));
      G.tieN = (G.tieN || 0) + 1;
      if (right.length) G.tieWin = right[0].pid;
      else if (G.tieN >= cfg.thTieMax) G.tieWin = throneTieFallback(G.tieP);
      if (G.tieWin) G.pend = { mo: { k: 'THRONE_TIE', lv: 3, t: '👑 Prijestolje je odlučeno!', s: (R.get(G.tieWin) || {}).name + ' pobjeđuje u izjednačenju', a: [G.tieWin], pose: ['victory'], snd: 'stingLeader' } };
    } else {
      TD.afterQuestion();
      const lead = thLeader();
      if (lead && lead !== lead0) {
        G.tLead = lead; G.tChg = { to: lead, from: lead0 };
        const N = (R.get(lead) || {}).name, O = lead0 ? (R.get(lead0) || {}).name : '';
        const ln = [['👑 ' + N + ' preuzima prijestolje!', O ? O + ' se vraća među izazivače' : 'Krčmar briše stolicu za novog vladara'],
          ['👑 Smjena na prijestolju!', N + ' sjeda gore, a ' + (O || 'netko') + ' traži novu stolicu']][(G.tq || 0) % 2];
        G.pend = { mo: { k: 'THRONE_TAKE', lv: 3, t: ln[0], s: ln[1], a: lead0 ? [lead, lead0] : [lead], pose: lead0 ? ['victory', 'shocked'] : ['victory'], vs: lead0 ? 1 : 0, snd: 'stingLeader' } };
      }
    }
    G.pace = paceOf(before);
    const pc = cfg.pace && cfg.pace[G.pace];
    const rb = (pc ? pc.t : cfg.reveal != null ? cfg.reveal : 10.5) + (G.pend && G.pend.mo ? (cfg.paceMo != null ? cfg.paceMo : 1) : 0);
    setPhase('reveal', rb + (cfg.kr ? cfg.kr.wait : 0));
    krRevealStart(rb);
  }
  function throneTieFallback(ids) {
    // pošteno i unaprijed poznato: više točnih u finalu, pa više bodova prije finala, pa abeceda
    return ids.map((id) => R.get(id)).filter(Boolean).sort((a, b) => (b.tok || 0) - (a.tok || 0) || (b.tq0 || 0) - (a.tq0 || 0) || (a.name < b.name ? -1 : 1))[0].pid;
  }
  function throneEnd() {
    const ps = active(), top = Math.max(0, ...ps.map((p) => p.score)), tied = ps.filter((p) => p.score === top).map((p) => p.pid);
    if (tied.length > 1 && !G.tieWin) { G.tieP = tied; return throneTieQ(); }
    finish();
  }
  function throneTieQ() {
    if (G.tieWin) { G.tieP = null; return finish(); }
    throneQ(true);
  }
  function throneBotStake(b) {
    // vođa igra oprezno; tko kasni, ulaže više što je razlika veća u odnosu na ono što preostala pitanja mogu donijeti
    const ps = active().slice().sort((x, y) => y.score - x.score), lead = ps[0], cap = thCap();
    const allowed = cfg.thStake.map((v, i) => i).filter((i) => cfg.thStake[i] <= cap), top = allowed[allowed.length - 1];
    if (!lead || b.score <= 0 || !top) return 0;
    if (b === lead) { const r = Math.random(); return r < 0.4 ? 0 : r < 0.8 ? Math.min(1, top) : Math.min(2, top); }
    const left = Math.max(1, cfg.thN - G.tq + 1), need = (lead.score - b.score) / (left * cfg.thMax * 0.9 + b.score * cap * 0.5 + 1);
    const r = Math.random();
    if (need > 0.7) return r < 0.7 ? top : Math.max(0, top - 1);
    if (need > 0.35) return r < 0.6 ? Math.max(0, top - 1) : Math.min(2, top);
    return r < 0.3 ? 0 : Math.min(1, top);
  }
  function finish() {
    clear();
    const ranked = G.throne ? list().slice().sort((a, b) => (b.pid === G.tieWin) - (a.pid === G.tieWin) || b.score - a.score || (b.tok || 0) - (a.tok || 0) || (b.tq0 || 0) - (a.tq0 || 0) || (a.name < b.name ? -1 : 1))
      : list().slice().sort((a, b) => b.fstep - a.fstep || (b.fu || 0) - (a.fu || 0) || b.score - a.score);
    G.finalRank = ranked.map((p) => p.pid);
    G.win = ranked.length ? ranked[0].pid : null;
    G.fact = pick(D.facts);
    // legende: sastave se jednom i ne mijenjaju se do nove partije (isti pregled pri ponovnom otvaranju i spajanju)
    try { G.leg = buildLegends(); } catch (e) { G.leg = null; }
    G.ph = 'final'; G.s += 1; G.dur = 0; G.endsAt = now();
    onChange();
  }

  function restart() {
    if (G.ph !== 'final') return;
    clear();
    for (const [id, p] of R) if (!p.on) R.delete(id);
    for (const p of list()) { p.score = 0; p.gained = 0; p.fstep = 0; p.done = false; p.uc = false; p.ub = 0; }
    G.ph = 'lobby'; G.s += 1; G.pi = -1; G.inFinale = false; G.throne = false; G.tq = 0; G.tieP = null; G.tieWin = null; G.tLead = null; G.tChg = null; G.win = null; G.finalRank = null; G.rl = ''; G.leg = null; G.crownWin = null; TD.reset(); krReset();
    onChange();
  }
  function skip() { if (SKIPPABLE[G.ph]) endPhase(); }

  // ===================== TAVERN DIRECTOR =====================
  // Prati što se događa u partiji i povremeno pretvara zanimljive trenutke u kratki "show" (bez promjene pravila igre).
  // Sve je lokalno i determinističko iz stanja igre; pamti se samo unutar trenutne partije.
  const PW_ACC = { oklada: 'Okladu', led: 'Led', sluz: 'Sluz', grick: 'Grickalice', bomba: 'Bombu', dupli: 'Dupli bodove', pola: 'Pola-pola', stit: 'Štit', utjeha: 'Novčić utjehe', copy: 'Copy' };
  const TD = (() => {
    let T = null;
    const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
    const inc = (o, k, n) => { o[k] = (o[k] || 0) + (n || 1); return o[k]; };
    const nm = (pid) => (R.get(pid) || {}).name || '?';
    const human = (pid) => { const p = R.get(pid); return p && !p.bot; };
    // {X} {A} {B} {N} {O} {T} {V} = imena; {K} {G} {H} {L} {R} = brojevi. Sve rečenice izbjegavaju padeže imena i rod.
    const TL = {
      NEW_LEADER: [['👑 Krčma ima novog vođu!', 'Na vrhu je sada {N}'], ['👑 Promjena na vrhu', '{N} preuzima čelo stola'], ['👑 Novi vođa', '{N} preuzima vodstvo']],
      LEAD_HABIT: [['🔄 Vrh se opet ljulja', '{N} preuzima vodstvo — zasad'], ['🔄 Tko će koga?', 'Vodstvo opet mijenja vlasnika: {N}'], ['🔄 Stolica se ne stigne ohladiti', 'Na vrhu je opet {N}']],
      THRONE: [['🔥 Kraj jedne vladavine!', '{O} dugo drži vrh, a sada ga preuzima {N}'], ['🍻 Netko je pomaknuo stolac!', 'Duga vladavina je gotova: {N} ispred, {O} iza'], ['👑 Smjena vlasti', 'Nakon duge potjere {N} preuzima vrh']],
      RIVAL_LEAD: [['⚔️ Još jedna izmjena vodstva', '{A} i {B} ne daju jedno drugom disati'], ['⚔️ Opet njih dvoje na vrhu', '{A} i {B} razmjenjuju krunu']],
      RIVAL_SWAP: [['🍻 Ovo rivalstvo nikako da završi!', '{A} i {B} opet mijenjaju mjesta'], ['⚔️ I opet!', '{A} i {B}: već {K}. zamjena mjesta']],
      RIVAL_FIRST: [['⚔️ Prva krv', '{A} → {B}: krčma je to zapamtila'], ['⚔️ Netko traži nevolju', '{A} prvi put cilja: {B}']],
      REPEAT_TARGET: [['🔥 Omiljena meta?', '{A} opet cilja istu osobu: {B}'], ['🔥 Opet ista meta', '{A} → {B}, već {K}. put']],
      REVENGE: [['⚔️ {B} uzvraća udarac!', '{A} sada plaća za svoje napade'], ['⚔️ Osveta!', 'Nakon {K} napada {B} prestiže napadača: {A}'], ['⚔️ Tko se zadnji smije…', '{B} je sada ispred, a {A} gleda u leđa']],
      POWER_REVENGE: [['⚔️ {B} vraća milo za drago!', '{A} dobiva vlastiti lijek'], ['⚔️ Uzvrat!', '{B} napokon cilja natrag: {A}']],
      CB_RISE: [['🔥 {X} se vraća iz mrtvih!', 'Zaostatak se topi: {G} → {H}. Ostali, oprez!'], ['🔥 Povratak se zahuktava', '{X} topi zaostatak: {G} → {H}']],
      COMEBACK: [['🔥 Povratak u igru!', '{X}: {L}. → {R}.'], ['🔥 Netko je otpisan prerano', '{X} skače s {L}. na {R}. mjesto']],
      COMEBACK_BIG: [['🏆 OD POSLJEDNJEG DO PRVOG!', '{X} upravo piše legendu ove krčme'], ['🏆 Povratak večeri!', '{X}: s dna ravno na vrh']],
      STREAK3: [['🔥 U formi!', '{X} — 3 točna zaredom'], ['🎯 Zagrijavanje je gotovo', '{X} niže treći točan zaredom']],
      STREAK5: [['⚡ Nezaustavljiv niz!', '{X} — 5 točnih zaredom'], ['⚡ Netko zove krčmara?', '{X} ima 5 zaredom i ne staje']],
      STREAK_BROKEN: [['🧊 Niz je stao', '{X} ({K} zaredom) · nakon napada: {A}'], ['🧊 Kraj niza', '{A} prekida niz od {K}: {X}']],
      BET_WIN: [['🎲 Rizik se isplatio!', '{X} uzima +{K} iz uloga'], ['🎲 Hrabri piju besplatno', '{X}: ulog donosi +{K}']],
      RIVALRY: [['⚔️ Rivalstvo se zakuhava', '{A} vs {B}'], ['⚔️ Krčma ima novi par za gledati', '{A} vs {B}']],
      RIVAL_AGAIN: [['⚔️ Opet njih dvoje', '{A} → {B}'], ['⚔️ Stari računi', '{A} opet cilja: {B}']],
      FINAL_CALL: [['🏆 Posljednji poziv!', 'Još {K} do piramide! Svaki bod može promijeniti početni položaj!']],
      PJ_LEAD: [['🏆 {X} preuzima prednost!', 'Prema trenutačnim bodovima: najbolji početak na piramidi'], ['🏆 Nova prednost za piramidu', 'Najbolja projicirana početna pozicija: {X}']],
      PJ_UP: [['🔥 {X} se penje!', 'Prema trenutačnim bodovima: {K}. stepenica na piramidi'], ['🔥 Važan korak prema vrhu', '{X} sada kreće s {K}. stepenice — zasad']],
      PJ_TIE: [['⚔️ Borba za prednost!', '{A} i {B} krenuli bi s iste stepenice'], ['⚔️ {A} i {B} su izjednačeni!', 'Ista projicirana početna pozicija na piramidi']],
      PJ_LAST: [['⚔️ Posljednja prilika!', 'Još jedno pitanje prije završnog uspona!']],
    };
    // Krčmar 3.0: duhovit, malo sarkastičan; nove replike dolaze ispred starih, sve bez padeža i roda
    { const N = {
      STREAK3: [['🎯 {X} ne griješi', 'Krčmar sumnjičavo provjerava ima li špijunke u rukavu']],
      STREAK5: [['📚 {X} zna cijelu enciklopediju', 'Pet zaredom. Krčmar više ne nudi pomoć, nego se boji']],
      WRONG3: [['🍺 {X} danas pije za hrabrost', 'Tri pogrešna zaredom. Krčma suosjeća, ali ne previše'], ['🫗 {X} pije za utjehu', 'Tri pogrešna zaredom. Krčmar već priprema račun za žalovanje']],
      STREAK_BROKEN: [['🧊 {X} spušten na zemlju', 'Niz od {K} prekinut. Žao nam je. Zapravo ne baš']],
      NEW_LEADER: [['👑 Stolica je promijenila stražnjicu', '{N} sjeda na vrh, a prethodno sjedenje se još hladi']],
      THRONE: [['👑 Stolica je promijenila stražnjicu', '{N} sjeda na vrh, a {O} se još grije od prethodnog sjedenja']],
      RIVAL_SWAP: [['⚔️ {A} opet pretiče {B}', 'Već {K}. put ove večeri. {B} počinje to shvaćati osobno']],
      COMEBACK_BIG: [['🧟 Mrtvi su ustali', 'Dno je ostalo iza, a {X} je na vrhu. Krčmar je upravo promijenio okladu']],
      COMEBACK: [['🧟 Mrtvi su ustali', '{X} skače s {L}. na {R}. mjesto. Krčmar je upravo promijenio okladu']],
      RIVALRY: [['⚔️ {A} i {B} imaju stari račun', 'Krčma je prestala brojati. Računi ne staju']],
    }; for (const k in N) TL[k] = N[k].concat(TL[k] || []); }
    // rečenica koja se nije čula nedavno; izbor je determinističan (ne troši generator slučajnih brojeva igre,
    // pa krčma ni posredno ne mijenja pitanja, ponude moći ni odgovore botova)
    function say(type, map) {
      const arr = TL[type]; if (!arr) return null;
      const fresh = arr.map((_, i) => i).filter((i) => !(T.lineAt[type + i] != null && T.turn - T.lineAt[type + i] < 8));
      const pool = fresh.length ? fresh : arr.map((_, j) => j), i = pool[(T.turn * 7 + T.moSeq * 3 + type.length) % pool.length];
      const f = (x) => x.replace(/\{(\w)\}/g, (_, k) => (map && map[k] != null ? map[k] : ''));
      return { t: f(arr[i][0]), s: f(arr[i][1]), li: type + i };
    }
    // kandidat s rečenicom iz TL (zadržava postojeće ključeve, ocjene i poze)
    function cand(type, score, key, map, a, pose, extra) {
      const l = say(type, map); if (!l) return null;
      return Object.assign({ type, score, key, t: l.t, s: l.s, li: l.li, a, pose }, extra || {});
    }
    // legende ove krčme: samo najveći primjer po vrsti (ograničeno, za budući završni pregled)
    function legend(k, v, rec) { if (!T.leg[k] || v > T.leg[k].v) T.leg[k] = Object.assign({ v, turn: T.turn }, rec); }
    function pairOf(a, b) { const k = pairKey(a, b); return T.pairs[k] || (T.pairs[k] = { sw: 0, last: null, ev: 0, revAt: -99 }); }
    function reset() {
      T = {
        turn: 0, leader: null, prevLeader: null, leaderChanges: 0, leadHist: [],
        streak: {}, wrongStreak: {}, lowRank: {}, highRank: {}, prevRank: {}, rank: {},
        attacks: {}, attackedBy: {}, powerUse: {}, targeted: {}, bugs: {}, catVotes: {}, fastest: {},
        threat: {}, rival: {}, activeRival: null, lastMajor: -99, lastAny: -99, shown: {}, history: [],
        duels: 0, secrets: {}, secretTotal: 0, lastSecretBn: -9,
        // TD 2.0: parovi (zamjene mjesta, osvete), povratci, vladavina, izdaje, ponavljanje rečenica, legende
        pjPrev: null, fcAnn: 0,
        pairs: {}, worst: {}, leadTurns: {}, chase: {}, lineAt: {}, typeAt: {}, feat: {}, moSeq: 0,
        leg: { cb: null, rv: null, rev: null, bet: null, lead: null },
        // za legende: pitanja, točni, najbrži točan (obična pitanja), najdulji niz, neto kladionica, najbolje mjesto nakon dna, dvoboji
        stat: { qn: 0, ans: {}, ok: {}, fast: {}, maxSt: {}, betNet: {}, rise: {}, duels: [], rc: [], tk: [] },
      };
      G.pend = null; G.du = null; G.se = null; G.mo = null;
    }
    function onVote() {
      if (!T) return;
      const cat = G.cats[G.cw];
      for (const p of active()) if (p.vote >= 0) { const c = G.cats[p.vote]; T.catVotes[p.pid] = T.catVotes[p.pid] || {}; inc(T.catVotes[p.pid], c); }
      T.lastCat = cat;
    }
    function onPower() {
      if (!T) return;
      T.threat = {};
      for (const e of G.ev) {
        T.powerUse[e.f] = T.powerUse[e.f] || {}; inc(T.powerUse[e.f], e.p);
        if (!e.t) continue;
        T.attacks[e.f] = T.attacks[e.f] || {}; inc(T.attacks[e.f], e.t);
        T.attackedBy[e.t] = T.attackedBy[e.t] || {}; inc(T.attackedBy[e.t], e.f);
        inc(T.targeted, e.t);
        if (e.p === 'grick' && !e.b) inc(T.bugs, e.t);
        if (F.ENABLE_RIVALRIES) {
          inc(T.rival, pairKey(e.f, e.t), 2);
          if (T.attacks[e.t] && T.attacks[e.t][e.f] && !T['mut' + pairKey(e.f, e.t)]) { T['mut' + pairKey(e.f, e.t)] = 1; inc(T.rival, pairKey(e.f, e.t), 2); }
        }
        if (!e.b && (T.streak[e.t] || 0) >= 3) T.threat[e.t] = e.f;
        pairOf(e.f, e.t).ev++;
      }
    }
    // napadi ovog pitanja kao priča (prikazuje se tek nakon pitanja, ispod poretka)
    function powerCands(cands) {
      for (const e of G.ev || []) {
        if (!e.t || e.b) continue;
        const n = (T.attacks[e.f] && T.attacks[e.f][e.t]) || 0, back = (T.attacks[e.t] && T.attacks[e.t][e.f]) || 0;
        const P = pairOf(e.f, e.t);
        // uzvrat moću: napadnuti napokon cilja onoga tko ga je više puta napao
        const before = (T.attacks[e.t] && T.attacks[e.t][e.f]) || 0;
        if (n === 1 && before >= 2 && T.turn - P.revAt > 3) {
          const c = cand('POWER_REVENGE', 7, 'pr:' + pairKey(e.f, e.t) + ':' + T.turn, { A: nm(e.t), B: nm(e.f) }, [e.f, e.t], ['attack', 'shocked'], { vs: 1, snd: 'stingRival', onShow: () => { P.revAt = T.turn; legend('rev', before, { av: e.f, at: e.t }); } });
          if (c) cands.push(c);
        } else if (n === 1 && !back && human(e.f) && human(e.t)) {
          const c = cand('RIVAL_FIRST', 3, 'fb:' + pairKey(e.f, e.t), { A: nm(e.f), B: nm(e.t) }, [e.f, e.t], ['attack', 'shocked'], { vs: 1 });
          if (c) cands.push(c);
        }
      }
    }
    function ranks() {
      const ps = active().slice().sort((a, b) => b.score - a.score || (T.prevRank[a.pid] || 9) - (T.prevRank[b.pid] || 9));
      const r = {}; ps.forEach((p, i) => { r[p.pid] = i + 1; });
      return { r, ps };
    }
    // nakon promjene bodova: poredak, vođa, comeback i rivalstvo iz poretka
    function updateRanks(cands) {
      const { r, ps } = ranks(), n = ps.length;
      T.prevRank = T.rank; T.rank = r;
      if (n < 2) return;
      const lead = ps[0].pid;
      if (ps[0].score > 0 && lead !== T.leader) {
        const old = T.leader;
        T.prevLeader = old; T.leader = lead;
        if (old) {
          T.leaderChanges++; T.leadHist.push(T.turn);
          const swap = T.prevRank[lead] === 2 && r[old] === 2;
          if (swap && F.ENABLE_RIVALRIES) inc(T.rival, pairKey(lead, old), 2);
          const recent = T.leadHist.filter((t) => t >= T.turn - 3).length;
          const ruled = T.leadTurns[old] || 0, chased = T.chase[lead] || 0, gap = ps[0].score - ps[1].score;
          let c;
          // velika smjena: stari vođa je dugo vladao ili je novi dugo bio u potjeri (ali nije stalna izmjena)
          if (recent < 3 && (ruled >= Math.max(4, T.turn / 2) || chased >= 4)) c = cand('THRONE', 8, 'th:' + lead + ':' + T.leaderChanges, { N: nm(lead), O: nm(old) }, [lead, old], ['happy', 'shocked'], { snd: 'stingLeader', vs: 1 });
          else if (T.activeRival === pairKey(lead, old)) c = cand('RIVAL_LEAD', 4, 'rl', { A: nm(lead), B: nm(old) }, [lead, old], ['happy', 'shocked'], { snd: 'stingRival' });
          else if (recent >= 3) c = cand('LEAD_HABIT', 3, 'lh', { N: nm(lead) }, [lead], ['happy'], { snd: 'stingSmall' });
          else c = cand('NEW_LEADER', 7, 'nl:' + lead + ':' + T.leaderChanges, { N: nm(lead) }, [lead], ['happy'], { snd: 'stingLeader' });
          if (c) cands.push(c);
          legend('lead', ruled + chased, { pid: lead, from: old });
        }
      }
      if (n >= 2 && ps[0].score > 0) inc(T.leadTurns, lead);
      for (const p of ps) { const k = p.pid; if (r[k] === 2 || r[k] === 3) inc(T.chase, k); else T.chase[k] = 0; }
      // zamjene mjesta među bliskim igračima: razvoj rivalstva i osveta (napadnuti prestiže napadača)
      if (Object.keys(T.prevRank).length) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const A = ps[i], B = ps[j];   // A je sada ispred B
        const pa = T.prevRank[A.pid], pb = T.prevRank[B.pid];
        if (!pa || !pb || pa < pb) continue;
        const P = pairOf(A.pid, B.pid), close = A.score - B.score <= 500;
        P.all = (P.all || 0) + 1; if (close) { P.sw++; P.last = A.pid; }
        const key = pairKey(A.pid, B.pid);
        legend('rv', P.sw + P.ev, { a: A.pid, b: B.pid });
        const hits = (T.attacks[B.pid] && T.attacks[B.pid][A.pid]) || 0;
        if (hits >= 2 && T.turn - P.revAt > 3) {
          const c = cand('REVENGE', 8.5, 'rg:' + key + ':' + T.turn, { A: nm(B.pid), B: nm(A.pid), K: hits }, [A.pid, B.pid], ['happy', 'shocked'], { vs: 1, snd: 'stingRival', onShow: () => { P.revAt = T.turn; legend('rev', hits, { av: A.pid, at: B.pid }); } });
          if (c) cands.push(c);
        } else if (close && P.sw >= 3 && A.pid !== lead) {
          const c = cand('RIVAL_SWAP', 5, 'sw:' + key + ':' + P.sw, { A: nm(A.pid), B: nm(B.pid), K: P.sw }, [A.pid, B.pid], ['happy', 'shocked'], { vs: 1, snd: 'stingRival' });
          if (c) cands.push(c);
        }
      }
      for (const p of ps) {
        const k = p.pid, now = r[k];
        if (T.lowRank[k] == null || now > T.lowRank[k]) T.lowRank[k] = now;
        if (T.highRank[k] == null || now < T.highRank[k]) T.highRank[k] = now;
        const low = T.lowRank[k], was = T.prevRank[k], gapNow = ps[0].score - p.score;
        if (n >= 3 && now === n) T.worst[k] = Math.max(T.worst[k] || 0, gapNow);
        if (n >= 3 && T.lowRank[k] === n && (T.stat.rise[k] == null || now < T.stat.rise[k])) T.stat.rise[k] = now;
        const worst = T.worst[k] || 0, big = worst >= Math.max(800, ps[0].score * 0.3);
        if ((T.cbN || 0) >= 3) continue;
        const done = () => { T.cbN = (T.cbN || 0) + 1; legend('cb', worst, { pid: k, low, now }); };
        if (n >= 3 && low === n && now === 1 && was !== 1 && big && !T.shown['cb2:' + k]) {
          const c = cand('COMEBACK_BIG', 10, 'cb2:' + k, { X: nm(k) }, [k], ['victory'], { snd: 'stingComeback', onShow: done }); if (c) cands.push(c);
        } else if (n >= 3 && big && low === n && now < n && gapNow <= worst * 0.35 && (T.streak[k] >= 2 || (was && was - now >= 2)) && !T.shown['cbr:' + k]) {
          const c = cand('CB_RISE', 8, 'cbr:' + k, { X: nm(k), G: worst, H: Math.max(0, gapNow) }, [k], ['happy'], { snd: 'stingComeback', onShow: done }); if (c) cands.push(c);
        } else if (n >= 3 && low >= n - 1 && now <= 2 && was > 2 && big && !T.shown['cb:' + k] && !T.shown['cbr:' + k]) {
          const c = cand('COMEBACK', 8, 'cb:' + k, { X: nm(k), L: low, R: now }, [k], ['happy'], { snd: 'stingComeback', onShow: done }); if (c) cands.push(c);
        }
      }
      if (F.ENABLE_RIVALRIES) for (let i = 0; i + 1 < n; i++) {
        const a = ps[i], b = ps[i + 1];
        if (a.score > 0 && a.score - b.score < 300) inc(T.rival, pairKey(a.pid, b.pid), 1);
      }
    }
    function rivalryCands(cands) {
      if (!F.ENABLE_RIVALRIES) return;
      if (!T.activeRival) {
        let best = null;
        for (const k in T.rival) if (T.rival[k] >= 8 && (!best || T.rival[k] > T.rival[best])) best = k;
        if (best) {
          const [a, b] = best.split('|');
          if (R.get(a) && R.get(b) && R.get(a).on && R.get(b).on) {
            const last = G.ev.find((e) => e.t && ((e.f === a && e.t === b) || (e.f === b && e.t === a)));
            const pose = last ? (last.f === a ? ['attack', 'shocked'] : ['shocked', 'attack']) : ['idle', 'idle'];
            const c = cand('RIVALRY', 9, 'rv:' + best, { A: nm(a), B: nm(b) }, [a, b], pose, { vs: 1, snd: 'stingRival', onShow: () => { T.activeRival = best; } }); if (c) cands.push(c);
          }
        }
      } else {
        const [a, b] = T.activeRival.split('|');
        const hit = G.ev.find((e) => e.t && ((e.f === a && e.t === b) || (e.f === b && e.t === a)));
        if (hit) { const c = cand('RIVAL_AGAIN', 4, 'ra', { A: nm(hit.f), B: nm(hit.t) }, [hit.f, hit.t], ['attack', 'shocked'], { vs: 1, snd: 'stingRival' }); if (c) cands.push(c); }
      }
    }
    // "krčma pamti": kratke opaske iz stvarnih događaja (male važnosti, dugi razmak)
    function memoryCands(cands) {
      for (const f in T.attacks) for (const t in T.attacks[f]) if (T.attacks[f][t] >= 3 && G.ev.some((e) => e.f === f && e.t === t))
        { const c = cand('REPEAT_TARGET', 4, 'rt:' + f + t, { A: nm(f), B: nm(t), K: T.attacks[f][t] }, [f, t], ['attack', 'shocked']); if (c) cands.push(c); }
      const tg = Object.entries(T.targeted).sort((x, y) => y[1] - x[1]);
      if (tg[0] && tg[0][1] >= 4 && (!tg[1] || tg[0][1] - tg[1][1] >= 2)) cands.push({ type: 'MOST_TARGETED', score: 4, key: 'mt:' + tg[0][0], t: 'Krčma pamti', s: nm(tg[0][0]) + ' je danas svima omiljena meta', a: [tg[0][0]], pose: ['shocked'] });
      for (const k in T.bugs) if (T.bugs[k] >= 2 && G.ev.some((e) => e.t === k && e.p === 'grick' && !e.b)) cands.push({ type: 'BUGS', score: 3, key: 'bg:' + k, t: 'Krčma pamti', s: nm(k) + ' stvarno nema sreće s bubama', a: [k], pose: ['shocked'] });
      for (const k in T.fastest) if (T.fastest[k] >= 3 && T.lastFast === k) cands.push({ type: 'FASTEST', score: 3, key: 'fs:' + k, t: 'Krčma pamti', s: nm(k) + ' opet prvi reagira', a: [k], pose: ['happy'] });
      for (const k in T.powerUse) for (const pw in T.powerUse[k]) if (T.powerUse[k][pw] >= 3 && G.ev.some((e) => e.f === k && e.p === pw)) cands.push({ type: 'POWER_HABIT', score: 2, key: 'ph:' + k, t: 'Krčma pamti', s: nm(k) + ' očito voli ' + PW_ACC[pw], a: [k], pose: ['idle'] });
      for (const k in T.catVotes) for (const c in T.catVotes[k]) if (T.catVotes[k][c] >= 3 && T.lastCat === c && R.get(k) && R.get(k).vote >= 0 && G.cats && G.cats[R.get(k).vote] === c) cands.push({ type: 'CATEGORY_HABIT', score: 2, key: 'ch:' + k, t: 'Krčma pamti', s: nm(k) + ' se opet vraća: ' + c, a: [k], pose: ['idle'] });
    }
    function duelCand(cands) {
      if (!F.ENABLE_DUELS || T.duels >= 1 || G.inFinale || active().length < 3) return;
      const nb = plan.filter((it) => it.t === 'battle').length;
      const left = plan.slice(G.pi + 1).some((it) => it.t === 'battle');
      if (!left || G.bn < 3) return;
      let pair = null;
      if (T.activeRival && T.shownAt && T.turn - T.shownAt >= 1) pair = T.activeRival.split('|');
      else if (!T.activeRival && G.bn >= Math.max(5, nb - 4)) {
        const ps = ranks().ps;
        let bd = Infinity;
        for (let i = 0; i + 1 < ps.length; i++) { const d = ps[i].score - ps[i + 1].score; if (d < bd && d < 400) { bd = d; pair = [ps[i].pid, ps[i + 1].pid]; } }
      }
      if (!pair || !pair.every((x) => R.get(x) && R.get(x).on)) return;
      cands.push({ type: 'DUEL', score: 9, key: 'duel', duel: pair, a: pair });
    }
    function pickMoment(cands) {
      const turn = T.turn;
      const ok = cands.filter((c) => {
        if (T.shown[c.key] != null && (c.key.length <= 3 ? turn - T.shown[c.key] < 6 : true)) return false;
        const gap = turn - T.lastAny;
        if (G.throne) return ['NEW_LEADER', 'THRONE', 'LEAD_HABIT', 'RIVAL_LEAD', 'COMEBACK', 'COMEBACK_BIG', 'CB_RISE', 'STREAK3', 'STREAK5'].includes(c.type) && gap >= 1;
        if (G.inFinale) return ['CLOSE_RACE', 'RIVAL_LEAD', 'RIVALRY', 'COMEBACK', 'COMEBACK_BIG'].includes(c.type) && gap >= 2;
        if (c.score >= 9) return gap >= 1;
        if (c.score >= 7) return gap >= 2;
        if (c.score >= 5) return gap >= 2;
        return gap >= 3;
      });
      // prednost ljudskim pričama kad je važnost slična
      const val = (c) => {
        let v = c.score + (c.a && c.a.some(human) ? 0.6 : 0);
        if (c.score < 9) {
          if (T.typeAt[c.type] != null && turn - T.typeAt[c.type] < 4) v -= 2;                         // ista vrsta nedavno
          if ((c.a || []).some((x) => T.feat[x] != null && turn - T.feat[x] < 2)) v -= 1.5;           // isti igrač stalno u fokusu
        }
        return v;
      };
      ok.sort((x, y) => val(y) - val(x));
      // tišina je bolja od nepotrebnog komentara
      while (ok.length && val(ok[0]) < 2.5) ok.shift();
      // ista priča, konkretniji nastavak: osveta istog para ima prednost pred općom najavom rivalstva (rivalstvo se svejedno bilježi)
      if (ok[0] && ok[0].type === 'RIVALRY') {
        const pair = (ok[0].a || []).slice().sort().join('|');
        const rv = ok.find((c) => /REVENGE/.test(c.type) && (c.a || []).slice().sort().join('|') === pair);
        if (rv) { const r0 = ok[0]; if (r0.onShow) r0.onShow(); T.shown[r0.key] = turn; ok.splice(ok.indexOf(rv), 1); ok.unshift(rv); }
      }
      if (F.DEBUG_TAVERN_DIRECTOR) { try { console.log('[TavernDirector] potez ' + turn, cands.map((c) => ({ type: c.type, score: c.score })), '→', ok[0] ? ok[0].type : 'ništa'); } catch (e) {} }
      const c = ok[0];
      if (!c) return null;
      T.shown[c.key] = turn; T.lastAny = turn; if (c.score >= 7) T.lastMajor = turn;
      T.typeAt[c.type] = turn; for (const x of c.a || []) T.feat[x] = turn; if (c.li) T.lineAt[c.li] = turn;
      if (c.onShow) c.onShow();
      if (c.type === 'RIVALRY') T.shownAt = turn;
      T.history.push({ turn, type: c.type });
      return c;
    }
    function finalizePend(c) {
      if (!c) { G.pend = null; return; }
      if (c.type === 'DUEL') { T.duels++; G.pend = { duel: c.duel }; return; }
      G.pend = { mo: { id: ++T.moSeq, k: c.type, lv: c.score >= 9 ? 3 : c.score >= 7 ? 2 : 1, t: c.t, s: c.s, a: c.a, pose: c.pose, vs: c.vs ? 1 : 0, snd: c.snd || 'stingSmall' } };
    }
    function afterQuestion() {
      if (!T || !F.ENABLE_TAVERN_DIRECTOR) { G.pend = null; return; }
      T.turn++;
      const cands = [];
      const right = active().filter((p) => p.ans === G.q.a);
      { const S = T.stat; S.qn++;
        for (const p of active()) {
          inc(S.ans, p.pid); if (p.ans === G.q.a) inc(S.ok, p.pid);
          // najbrži točan: samo obična pitanja (isto vrijeme za odgovor, bez posebnih bitaka)
          if (p.ans === G.q.a && !G.qv && !p.cp && p.ansMs > 0 && (S.fast[p.pid] == null || p.ansMs < S.fast[p.pid])) S.fast[p.pid] = p.ansMs;
          if (p.betRes) S.betNet[p.pid] = (S.betNet[p.pid] || 0) + p.betRes;
        } }
      const fast = right.slice().sort((a, b) => a.ansMs - b.ansMs)[0];
      T.lastFast = fast && right.length > 1 ? fast.pid : null;
      if (T.lastFast) inc(T.fastest, T.lastFast);
      for (const p of active()) {
        const k = p.pid;
        if (p.ans === G.q.a) {
          const st = inc(T.streak, k); T.wrongStreak[k] = 0;
          if (st > (T.stat.maxSt[k] || 0)) T.stat.maxSt[k] = st;
          const c = st === 5 ? cand('STREAK5', 7, 's5:' + k + ':' + T.turn, { X: p.name }, [k], ['happy'], { snd: 'stingStreak' })
            : st === 3 ? cand('STREAK3', 5, 's3:' + k + ':' + T.turn, { X: p.name }, [k], ['happy'], { snd: 'stingStreak' }) : null;
          if (c) cands.push(c);
        } else {
          const had = T.streak[k] || 0; T.streak[k] = 0; const wsN = inc(T.wrongStreak, k);
          if (wsN === 3) { const wc = cand('WRONG3', 4, 'w3:' + k + ':' + T.turn, { X: p.name }, [k], ['sad'], { snd: 'stingSmall' }); if (wc) cands.push(wc); }
          const by = T.threat[k];
          if (had >= 3 && by) {
            if (F.ENABLE_RIVALRIES) inc(T.rival, pairKey(k, by), 2);
            const c = cand('STREAK_BROKEN', 6, 'sb:' + k + ':' + T.turn, { X: p.name, K: had, A: nm(by) }, [by, k], ['attack', 'sad'], { snd: 'stingRival' }); if (c) cands.push(c);
          }
        }
      }
      // kladionica: veliki uspjeh (srednja važnost)
      for (const p of active()) if (p.betRes >= 500) {
        const c = cand('BET_WIN', 5, 'bw:' + p.pid + ':' + T.turn, { X: p.name, K: p.betRes }, [p.pid], ['happy'], { snd: 'stingSmall', onShow: () => legend('bet', p.betRes, { pid: p.pid }) }); if (c) cands.push(c);
      }
      powerCands(cands);
      updateRanks(cands);
      fcCands(cands);
      if (G.sx) cands.push(G.sx);
      rivalryCands(cands);
      memoryCands(cands);
      duelCand(cands);
      if ((G.rc && G.rc.res) || (G.tk && G.tk.res)) { const c = pickMoment(cands.filter((x) => x.score >= 9)); finalizePend(c); return; }
      finalizePend(pickMoment(cands));
    }
    function afterScores() {
      if (!T || !F.ENABLE_TAVERN_DIRECTOR) { G.pend = null; return; }
      T.turn++;
      const cands = [];
      updateRanks(cands);
      rivalryCands(cands);
      if (T.fcAnn) fcCands(cands);
      finalizePend(pickMoment(cands.filter((c) => c.type !== 'DUEL')));
    }
    function afterFinale() {
      G.pend = null;
      if (!T || !F.ENABLE_TAVERN_DIRECTOR) return;
      T.turn++;
      const ps = active().slice().sort((a, b) => b.fstep - a.fstep);
      const cands = [];
      if (ps.length >= 2 && !T.shown.close) {
        const a = ps[0], b = ps[1];
        if (a.fstep >= cfg.steps - 2 && a.fstep - b.fstep <= 1 && (!ps[2] || ps[2].fstep < b.fstep))
          cands.push({ type: 'CLOSE_RACE', score: 8, key: 'close', t: 'Sve se odlučuje između njih', s: a.name + ' vs ' + b.name, a: [a.pid, b.pid], pose: ['idle', 'idle'], vs: 1, snd: 'stingRival' });
      }
      finalizePend(pickMoment(cands));
    }
    // tajni događaji: najviše 2 po partiji, 1 po igraču, nikad dvije bitke zaredom
    // posljednji poziv: najava pri aktivaciji, zatim samo stvarne promjene projicirane stepenice
    const numW = (n) => (n === 1 ? 'jedno pitanje' : n === 2 ? 'dva pitanja' : n === 3 ? 'tri pitanja' : n + ' pitanja');
    function fcCands(cands) {
      if (!fcOn()) { T.pjPrev = null; return; }
      const pj = fcProj(), prev = T.pjPrev, left = fcLeft();
      T.pjPrev = pj;
      if (!T.fcAnn) {
        // najava se ponavlja dok se stvarno ne prikaže (može je nadjačati samo veći događaj)
        const c = cand('FINAL_CALL', 9.2, 'fc', { K: numW(left) }, list().slice().sort((a, b) => b.score - a.score).slice(0, 2).map((p) => p.pid), ['idle', 'idle'], { snd: 'stingLeader', vs: 0, onShow: () => { T.fcAnn = 1; } });
        if (c && G.opt && G.opt.end === 'throne') { c.t = '👑 Posljednji poziv!'; c.s = 'Još ' + numW(left) + ' do Krčmarova prijestolja! Svaki bod nosiš u finale.'; }
        if (c) cands.push(c);
        return;
      }
      // bez komentara o projiciranim stepenicama (početne pozicije su iznenađenje piramide)
      if (left === 1) { const c = cand('PJ_LAST', 4.5, 'pjlast', {}, [], [], { snd: 'stingSmall' }); if (c && G.opt && G.opt.end === 'throne') c.s = 'Još jedno pitanje prije borbe za prijestolje!'; if (c) cands.push(c); }
    }
    // dvoboj: kratka napomena iz povijesti para (bez utjecaja na pravila)
    function duelNote(a, b) {
      if (!T) return '';
      const key = pairKey(a, b), ab = (T.attacks[a] || {})[b] || 0, ba = (T.attacks[b] || {})[a] || 0;
      if (T.activeRival === key || (T.rival[key] || 0) >= 8) return 'Rivali se napokon sukobljavaju licem u lice!';
      if (ab + ba >= 3) return 'Ovo dvoje imaju neraščišćenih računa.';
      return '';
    }
    // rivalski obračun: rečenica za ishod (osveta je samo kontekst), pamćenje za legende
    function onShowdown(r) {
      if (!T) return;
      const A = nm(r.a), B = nm(r.b);
      if (r.k === 'win') {
        const W = nm(r.w), L = nm(r.w === r.a ? r.b : r.a);
        r.line = r.rev && r.w === r.a ? '🔥 Osveta je slatka! ' + W + ' naplaćuje stare račune!' : r.rev ? '🍻 ' + W + ' opet nadmudruje izazivača!' : [W + ' pobjeđuje, a ' + L + ' plaća skupu lekciju!', 'Krčma nazdravlja: ' + W + ' uzima ulog!'][T.turn % 2];
        if (r.rev && r.w === r.a) legend('rev', 12, { av: r.a, at: r.b, rc: 1 });
        pairOf(r.a, r.b).ev++;
      } else if (r.k === 'tie') r.line = '🍻 Izgleda da će ovaj račun ipak ostati otvoren!';
      else r.line = 'Obračun je otkazan — netko je izgubio vezu prije odgovora.';
      if (T.stat.rc.length < 4) T.stat.rc.push({ a: r.a, b: r.b, w: r.w, t: r.t, rev: r.rev ? 1 : 0, k: r.k });
    }
    // tajna ponuda: rečenica prema povijesti (niz, rival); isti igrač ne dobiva odmah i trenutak krčme
    function onTk(r) {
      if (!T) return;
      const F0 = nm(r.f), X = nm(r.t);
      if (r.k === 'win') {
        r.h = '💰 ' + F0 + ' nadmudruje krčmara!';
        r.line = r.why === 'st' && r.n >= 3 ? '🔥 ' + F0 + ' predviđa kraj velikog niza: ' + X + ' griješi!' : r.why === 'rv' ? '⚔️ ' + F0 + ' očito dobro poznaje svog rivala!'
          : r.to ? '⏳ ' + X + ' ne stiže odgovoriti — ' + F0 + ' ipak naplaćuje!' : ['Krčmar plaća: ' + F0 + ' zna kako će ovo završiti!','Krčmar plaća, a ' + F0 + ' se smije: ' + X + ' griješi!'][T.turn % 2];
        if (T.stat.tk.length < 4) T.stat.tk.push({ f: r.f, t: r.t, why: r.why, n: r.n, rv: r.why === 'rv' ? 1 : 0 });
      } else if (r.k === 'lose') {
        r.h = '🍺 Krčmar pobjeđuje!';
        r.line = r.why === 'st' ? '🍻 ' + X + ' nastavlja niz, a ' + F0 + ' ostaje bez zlata!' : ['Ovaj put ' + X + ' ne griješi. Krčmar naplaćuje!', F0 + ' podcjenjuje protivnika — krčmar naplaćuje!'][T.turn % 2];
      } else { r.h = '🍺 Tajna ponuda je poništena'; r.line = 'Veza je pukla prije odgovora — bodovi se ne mijenjaju.'; }
      T.feat[r.f] = T.turn;
    }
    function duelOut(w, a, b) {
      if (T && T.stat.duels.length < 4) T.stat.duels.push({ a, b, w: w || null });
      if (!T || !w) return '';
      const l = w === a ? b : a, hits = (T.attacks[l] || {})[w] || 0;
      if (hits >= 2) { legend('rev', hits, { av: w, at: l, du: 1 }); return '⚔️ Osveta je slatka: ' + nm(w) + ' pobjeđuje napadača!'; }
      if (T.activeRival === pairKey(a, b)) return 'Rivalstvo dobiva novo poglavlje.';
      return T.turn % 2 ? '🪢 Konop je pao, ponos nije: ' + nm(l) + ' traži alibi u nogama.' : '';
    }
    function secretPick() {
      if (!F.ENABLE_TAVERN_DIRECTOR || !F.ENABLE_SECRET_EVENTS || !T || G.inFinale) return null;
      const kinds = [];
      if (F.ENABLE_SECRET_TARGET) kinds.push('target');
      if (F.ENABLE_SECRET_HELP) kinds.push('help');
      const ps = active();
      if (!kinds.length || ps.length < 3 || G.bn < 2 || T.secretTotal >= (cfg.secretMax || 2) || fcLeft() < 1 || G.bn - T.lastSecretBn < 2) return null;
      if (Math.random() > (cfg.secretChance != null ? cfg.secretChance : 0.3)) return null;
      const kind = pick(kinds);
      const { r } = ranks();
      let pool = ps.filter((p) => !T.secrets[p.pid]);
      if (kind === 'help') pool = pool.filter((p) => r[p.pid] >= ps.length - 1);
      if (!pool.length) return null;
      const humans = pool.filter((p) => !p.bot);
      const who = pick(humans.length && Math.random() < 0.75 ? humans : pool);
      T.secrets[who.pid] = 1; T.secretTotal++; T.lastSecretBn = G.bn;
      return { k: kind, p: who.pid, x: null, ok: 0 };
    }
    return { reset, onTk, onVote, onPower, afterQuestion, afterScores, afterFinale, secretPick, onShowdown, duelNote, duelOut, get state() { return T; } };
  })();

  // trenutci se prikazuju na ekranu s poretkom (v.mo); poseban ekran ima samo dvoboj
  function afterReveal() {
    const pd = G.pend;
    G.pend = null;
    if (G.throne) return throneNext();
    if (pd && pd.duel) return startDuelIntro(pd.duel, pd.rope);
    next();
  }
  function afterMoment() {
    G.mo = null;
    if (G.inFinale) return startFinaleQ();
    next();
  }
  // ----- dvoboj: samo dva igrača odgovaraju, brži točan dobiva bonus, nitko ne gubi bodove -----
  function startDuelIntro(pair, rope) {
    G.du = { a: pair[0], b: pair[1], w: null, n: TD.duelNote(pair[0], pair[1]), rope: rope ? 1 : 0 };
    setPhase('duelIntro', cfg.duelIntro);
  }
  function startDuel() {
    if (G.du && G.du.rope) return startRope();
    const cats = enabledCats().filter((c) => D.cats[c].some((_, i) => plain(c, i)));
    if (!cats.length) { G.du = null; return next(); }
    const cat = pickCat(cats);
    const pool = D.cats[cat].map((q, i) => i).filter((i) => plain(cat, i));
    const qi = pick(pool);
    G.used.q.add(cat + '|' + qi);
    const q = D.cats[cat][qi], order = shuffle([0, 1, 2, 3]);
    G.q = { c: cat, t: q.q, o: order.map((i) => q.o[i]), a: order.indexOf(q.a) };
    for (const p of list()) { p.ans = -1; p.ansMs = 0; p.ch = -1; p.hide = null; p.fx = []; p.dbl = false; p.sh = false; }
    setPhase('duel', cfg.duel);
    for (const p of list()) if (p.pid !== G.du.a && p.pid !== G.du.b) p.done = true;
    if (allDone()) endPhase();
  }
  function scoreDuel() {
    const A = R.get(G.du.a), B = R.get(G.du.b);
    const right = [A, B].filter((p) => p && p.ans === G.q.a).sort((x, y) => x.ansMs - y.ansMs);
    for (const p of [A, B]) if (p) p.ch = p.ans;
    G.du.w = right.length ? right[0].pid : null;
    G.du.bonus = right.length ? cfg.duelBonus : 0;
    if (right.length) right[0].score += cfg.duelBonus;
    G.du.ms = [A, B].map((p) => (p && p.ans >= 0 ? p.ansMs : -1));
    G.du.o = TD.duelOut(G.du.w, G.du.a, G.du.b);
    setPhase('duelResult', cfg.duelRes);
  }
  // ----- tajni događaji (privatna odluka na mobitelu jednog igrača) -----
  function maybeSecret() {
    const se = TD.secretPick();
    if (!se) return false;
    G.se = se;
    setPhase('secret', cfg.secret);
    for (const p of list()) if (p.pid !== se.p) p.done = true;
    if (allDone()) endPhase();
    return true;
  }
  function afterSecret() {
    const se = G.se;
    if (!se || !se.x) { if (se) se.none = 1; else G.se = null; return startPower(); }   // neiskorišten plan otkriva se na ploči
    if (se.k === 'help') {
      setPhase('secret2', cfg.secret2);
      for (const p of list()) if (p.pid !== se.x) p.done = true;
      if (allDone()) endPhase();
      return;
    }
    startPower();
  }
  // nakon pitanja: tajna meta / tajna pomoć daju bonus; posljedica postaje javna tek kad se bonus dodijeli
  function resolveSecret() {
    G.sx = null;
    for (const p of list()) p.xb = 0;
    const se = G.se;
    if (!se) return;
    if (!se.x) { G.sxDone = Object.assign({}, se, { none: 1 }); G.se = null; return; }
    const A = R.get(se.p), X = R.get(se.x);
    if (A && X && se.k === 'target') {
      se.res = X.ans !== G.q.a ? 1 : 0;
      if (se.res) {
        A.score += cfg.secretBonus; A.xb = cfg.secretBonus;
        G.sx = { type: 'SECRET_TARGET', score: 8, key: 'st:' + A.pid, t: 'Tajna meta!', s: A.name + ' je potajno ciljao/la: ' + X.name + ' · +' + cfg.secretBonus, a: [A.pid, X.pid], pose: ['happy', 'shocked'], vs: 1, snd: 'stingUp' };
      }
    }
    if (A && X && se.k === 'help' && se.ok) {
      se.res = A.ans === G.q.a && X.ans === G.q.a ? 1 : 0;
      if (se.res) {
        A.score += cfg.helpBonus; X.score += cfg.helpBonus; A.xb = X.xb = cfg.helpBonus;
        G.sx = { type: 'SECRET_HELP', score: 8, key: 'sh:' + A.pid, t: 'Tajni savez!', s: A.name + ' i ' + X.name + ' · oboje +' + cfg.helpBonus, a: [A.pid, X.pid], pose: ['happy', 'happy'], snd: 'stingUp' };
      }
    }
    G.sxDone = se; G.se = null;
  }

  const FC_PH = { deal: 1, vote: 1, voteResult: 1, power: 1, cast: 1, reveal: 1, bet: 1, intro: 1, howto: 1, sortReveal: 1, linkReveal: 1, orderReveal: 1, hiloReveal: 1, blitzReveal: 1, majReveal: 1, uljezReveal: 1, duelResult: 1, moment: 1 };
  // ===================== RIVALSKI OBRAČUN =====================
  // Dobrovoljno, samo ljudi, najviše rcMax prihvaćenih po partiji; ponude samo između pitanja; ishod na sljedećem običnom pitanju.
  const RC_WIN = { deal: 1, vote: 1, voteResult: 1, power: 1, cast: 1, reveal: 1, bet: 1 };
  const rcOn = () => !!G.opt.rc;
  function rcClean() {
    const t = now();
    G.rc.offers = G.rc.offers.filter((o) => {
      const f = R.get(o.f), to = R.get(o.t);
      const live = sfOn() ? o.until > t && f && to && !G.rc.act && !G.inFinale : o.until > t && f && to && f.on && to.on && RC_WIN[G.ph] && !G.rc.act;
      if (!live && f) note(f, '⚔️ Izazov nije prihvaćen.', 'no');   // ista poruka za odbijanje, istek i prekid (nikoga ne posramljuje)
      return live;
    });
  }
  function rcCanSend(p) {
    return rcOn() && !!p && !p.bot && p.on && !G.inFinale && RC_WIN[G.ph] && G.qn >= cfg.rcAfter && !G.rc.act && G.rc.n < cfg.rcMax &&
      !p.rcWon && (p.rcSent || 0) < cfg.rcSends && p.score >= cfg.rcStake && !G.rc.offers.some((o) => o.f === p.pid || o.t === p.pid);
  }
  function rcOk(t, p) { return !!t && t !== p && !t.bot && t.on && t.score >= cfg.rcStake && !G.rc.offers.some((o) => o.t === t.pid || o.f === t.pid); }
  // osveta: onaj koji izaziva bio je meta barem dva napada izazvanoga (samo kontekst, bez bonusa)
  function rcRev(a, b) { const T = TD.state; return !!(T && T.attacks[b] && (T.attacks[b][a] || 0) >= 2); }
  function rcRival(a, b) { const T = TD.state; if (!T) return false; const k = a < b ? a + '|' + b : b + '|' + a; const P = T.pairs && T.pairs[k]; return T.activeRival === k || (T.rival[k] || 0) >= 8 || !!(P && (P.all || 0) >= 2); }
  function rcAction(p, a) {
    rcClean();
    switch (a.k) {
      case 'rcOffer': {
        const t = R.get(a.to);
        if (!rcCanSend(p) || !rcOk(t, p)) return false;
        G.rc.offers.push({ id: ++G.rc.seq, f: p.pid, t: t.pid, until: sfOn() ? Infinity : now() + cfg.rcOffer * 1000, born: G.dealN || 0, bq: G.bdone || 0, rev: rcRev(p.pid, t.pid) ? 1 : 0, riv: rcRival(p.pid, t.pid) ? 1 : 0 });
        p.rcSent = (p.rcSent || 0) + 1; return true;
      }
      case 'rcCancel': { const n = G.rc.offers.length; G.rc.offers = G.rc.offers.filter((o) => o.f !== p.pid); return G.rc.offers.length !== n; }
      case 'rcDecline': {
        const o = G.rc.offers.find((x) => x.t === p.pid && x.f === a.from); if (!o) return false;
        G.rc.offers = G.rc.offers.filter((x) => x !== o); note(R.get(o.f), '⚔️ Izazov nije prihvaćen.', 'no'); return true;
      }
      case 'rcAccept': {
        const o = G.rc.offers.find((x) => x.t === p.pid && x.f === a.from), f = o && R.get(o.f);
        if (!o || !f || !RC_WIN[G.ph] || G.inFinale || G.rc.act || G.rc.n >= cfg.rcMax || f.score < cfg.rcStake || p.score < cfg.rcStake || !f.on) return false;
        G.rc.offers = [];
        G.rc.act = { id: o.id, a: f.pid, b: p.pid, stake: cfg.rcStake, rev: o.rev, riv: o.riv, at: G.qn };
        G.rc.n++; f.rcWon = true;
        note(f, '⚔️ ' + p.name + ' prihvaća izazov! Obračun je na sljedećem pitanju.', 'pact'); note(p, '⚔️ Izazov prihvaćen. Obračun je na sljedećem pitanju.', 'pact');
        news(o.rev ? '🔥 ' + f.name + ' traži osvetu: ' + f.name + ' vs ' + p.name + '!' : '⚔️ Rivalski obračun: ' + f.name + ' vs ' + p.name + '!');
        return true;
      }
    }
    return false;
  }
  // ishod na običnom pitanju (posebne bitke i mini-igre se preskaču); domaćin sve računa, klijent ništa ne šalje
  function rcResolve() {
    const A0 = G.rc.act; G.rc.res = null;
    for (const p of list()) p.rx = 0;
    if (!A0 || G.qv) return;
    G.rc.act = null;
    const A = R.get(A0.a), B = R.get(A0.b);
    const res = { id: A0.id, a: A0.a, b: A0.b, rev: A0.rev, riv: A0.riv, w: null, t: 0, k: 'tie' };
    if (!A || !B || (!A.on && A.ans < 0) || (!B.on && B.ans < 0)) res.k = 'off';   // izgubljena veza bez odgovora: otkazano, nitko ne gubi
    else {
      const ra = A.ans === G.q.a, rb = B.ans === G.q.a;
      // oboje točno = neriješeno: vrijeme odgovora šalje mobitel i ovisi o mreži, pa nije pošten sudac
      if (ra !== rb) {
        const W = ra ? A : B, L = ra ? B : A, t = Math.min(A0.stake, Math.max(0, L.score));
        L.score -= t; W.score += t; W.rx = t; L.rx = -t;
        res.w = W.pid; res.t = t; res.k = 'win';
      }
    }
    G.rc.res = res;
    TD.onShowdown(res);
  }
  function rcCancelAll(why) {
    rcClean();
    for (const o of G.rc.offers) note(R.get(o.f), '⚔️ Izazov nije prihvaćen.', 'no');
    G.rc.offers = [];
    if (G.rc.act) { const A0 = G.rc.act; G.rc.act = null; for (const id of [A0.a, A0.b]) note(R.get(id), '⚔️ Obračun je otkazan: ' + why, 'no'); }
  }
  // ===================== KRČMAROVE TAJNE PONUDE =====================
  // Domaćin je jedini koji odlučuje: kome, o kome, iznosi, ishod. Klijent šalje samo tkAccept/tkDecline s ID-om ponude
  // (kroz isti provjereni kanal kao paktovi). Ponudu vidi samo primatelj (priv); javno se vidi tek ishod na otkrivanju.
  const tkOn = () => !!G.opt.tk;
  // dopušteni prijelazi stanja
  const TK_NEXT = { OFFERED: { ACCEPTED: 1, DECLINED: 1, EXPIRED: 1, CANCELLED: 1 }, ACCEPTED: { SETTLED: 1, CANCELLED: 1 } };
  function tkSet(o, st) { if (!o || !TK_NEXT[o.st] || !TK_NEXT[o.st][st]) return false; o.st = st; return true; }
  function tkDone(o) { G.tk.cur = null; if (G.tk.log.length < 8) G.tk.log.push({ id: o.id, f: o.f, t: o.t, st: o.st, k: o.k }); }
  const TK_LINE = {
    st: '🔥 {X}: {K} zaredom. Misliš li da će niz napokon puknuti?',
    rv: '⚔️ Znaš li svog rivala dovoljno dobro? Hoće li {X} pogriješiti?',
    cb: '🍻 {X} se vraća u igru. Ali može li nastaviti ovim tempom?',
    ld: '👑 {X} sjedi na vrhu stola. Hoće li se napokon spotaknuti?',
    gen: '🍺 {X} djeluje nešto previše samouvjereno. Hoće li se spotaknuti na sljedećem pitanju?',
  };
  // jesu li dvoje vezani drugim aktivnim dogovorom (rivalski obračun)
  function tkTied(a, b) {
    const r = G.rc && G.rc.act; return !!(r && ((r.a === a.pid && r.b === b.pid) || (r.a === b.pid && r.b === a.pid)));
  }
  // zašto je meta zanimljiva — samo iz povijesti partije (nikad iz pitanja ili odgovora koji tek dolaze)
  function tkWhy(f, t) {
    const T = TD.state; if (!T) return { k: 'gen', w: 1 };
    const st = T.streak[t.pid] || 0;
    if (st >= 3) return { k: 'st', w: 3 + st, n: st };
    if (rcRival(f.pid, t.pid)) return { k: 'rv', w: 5 };
    const ps = active().length, low = T.lowRank[t.pid], now = T.rank[t.pid];
    if (ps >= 3 && low === ps && now && now <= 2) return { k: 'cb', w: 4 };
    if (now === 1) return { k: 'ld', w: 2 };
    return { k: 'gen', w: 1 };
  }
  // poziva se odmah nakon početka glasanja; ništa ne radi ako uvjeti nisu ispunjeni (bez nove faze)
  function tkOffer() {
    const K = cfg.tk, X = G.tk;
    const nb = G.ph === 'deal' ? G.bn + 1 : G.bn, qv = G.ph === 'deal' ? !!(G.qvAt && G.qvAt.get(nb)) : !!G.qv;
    if (!tkOn() || !K || (G.ph !== 'vote' && G.ph !== 'deal') || G.inFinale || qv || X.cur) return;
    if ((G.bdone || 0) < K.after || X.n >= K.perGame || X.offered >= K.offers || nb - X.lastBn < K.gap) return;
    const ps = active(); if (ps.length < 2) return;
    // primatelj: čovjek, spojen, još nije dobio ponudu, može platiti gubitak
    const fs = ps.filter((p) => !p.bot && !X.got[p.pid] && p.score >= K.loss);
    if (!fs.length) return;
    if (Math.random() >= K.chance) return;
    const opts = [];
    for (const f of fs) for (const t of ps) if (t !== f && !tkTied(f, t)) { const w = tkWhy(f, t); opts.push({ f, t, w }); }
    if (!opts.length) return;
    const best = Math.max(...opts.map((x) => x.w.w)), top = opts.filter((x) => x.w.w === best), c = top[rnd(top.length)];
    const nn = c.w.n || 0, a10 = nn % 100, b10 = a10 % 10, map = { X: c.t.name, K: nn + (b10 >= 2 && b10 <= 4 && (a10 < 12 || a10 > 14) ? ' točna' : ' točnih') };
    X.cur = { id: ++X.seq, f: c.f.pid, t: c.t.pid, s: G.s, bn: G.bn, k: c.w.k, n: c.w.n || 0, win: K.win, loss: K.loss, st: 'OFFERED',
      line: TK_LINE[c.w.k].replace(/\{(\w)\}/g, (_, k) => (map[k] != null ? map[k] : '')) };
    X.got[c.f.pid] = 1; X.offered++; X.lastBn = nb;
    onChange();
  }
  // glasanje je gotovo: neodgovorena ponuda je odbijena (istekla); prihvaćena se zaključava za pitanje koje tek slijedi
  function tkLock() {
    const o = G.tk && G.tk.cur; if (!o) return;
    if (o.st === 'OFFERED') { tkSet(o, 'EXPIRED'); tkDone(o); }
  }
  function tkAction(p, a) {
    const o = G.tk.cur;
    if (!tkOn() || !o || typeof a.id !== 'number' || a.id !== o.id || o.f !== p.pid || o.st !== 'OFFERED') return false;
    if ((G.ph !== 'vote' && G.ph !== 'deal') || now() >= G.endsAt) return false;
    if (a.k === 'tkAccept') {
      const t = R.get(o.t);
      if (!t || G.tk.n >= cfg.tk.perGame || p.score < o.loss || tkTied(p, t)) { tkSet(o, 'CANCELLED'); tkDone(o); return true; }
      tkSet(o, 'ACCEPTED'); G.tk.n++; return true;
    }
    if (a.k === 'tkDecline') { tkSet(o, 'DECLINED'); tkDone(o); return true; }
    return false;
  }
  function tkGone(p) { const o = G.tk && G.tk.cur; if (o && o.st === 'ACCEPTED' && o.t === p.pid && !(p.ans >= 0 && G.ph === 'question')) o.off = 1; }
  // nakon redovnog bodovanja: pogrešno ili bez odgovora = dobitak; točno = gubitak; meta bez odgovora i bez veze = poništeno
  function tkResolve() {
    G.tk.res = null;
    for (const p of list()) p.tb = 0;
    const o = G.tk.cur;
    if (!o || o.st !== 'ACCEPTED') return;
    const F0 = R.get(o.f), T0 = R.get(o.t);
    const res = { id: o.id, f: o.f, t: o.t, k: 'off', d: 0, why: o.k, n: o.n };
    if (!F0 || !T0 || G.qv || (T0.ans < 0 && (o.off || !T0.on))) tkSet(o, 'CANCELLED');
    else {
      tkSet(o, 'SETTLED');
      if (T0.ans === G.q.a) { const d = Math.min(o.loss, Math.max(0, F0.score)); F0.score -= d; res.k = 'lose'; res.d = -d; }
      else { F0.score += o.win; res.k = 'win'; res.d = o.win; res.to = T0.ans < 0 ? 1 : 0; }
      F0.tb = res.d;
    }
    tkDone(o);
    G.tk.res = res;
    TD.onTk(res);
  }
  // privatno: samo primatelj vidi ponudu i svoju zaključanu okladu
  function tkPriv(p) {
    if (!tkOn() || !p) return null;
    const o = G.tk.cur;
    if (!o || o.f !== p.pid) return null;
    const t = R.get(o.t);
    const r = { id: o.id, t: o.t, x: t ? t.name : '?', line: o.line, win: o.win, loss: o.loss, st: o.st === 'OFFERED' ? 'o' : 'a' };
    if (o.st === 'OFFERED') { r.ms = Math.max(0, G.endsAt - now()); r.dur = G.dur; }
    return r;
  }
  // ===================== TAVERN SOCIAL FLOW 2.0 =====================
  const sfOn = () => !!(cfg.sf && cfg.sf.on);
  const bsOn = () => !!G.opt.bs;   // testni način s botovima (izričito uključen u predvorju)
  // dok se odgovara (pitanje, mini-igra, dvoboj, tajni događaj) nema slanja ni prihvaćanja ponuda
  const SF_BUSY = { question: 1, fq: 1, duel: 1, sort: 1, link: 1, order: 1, hilo: 1, blitz: 1, maj: 1, uljez: 1, uljezVote: 1, secret: 1, secret2: 1 };
  const sfBusy = (p) => (G.ph === 'duel' || G.ph === 'rope' ? !!(G.du && p && (p.pid === G.du.a || p.pid === G.du.b)) : !!SF_BUSY[G.ph]);
  const SF_LINES = ['🍻 Vrijeme je da vidimo tko s kim pije, a tko kome radi iza leđa!', '🍻 Krčmar briše šank i pravi se da ništa ne čuje…', '🍻 Krigle gore — i uši otvorene!'];
  function sfReset() {
    G.dealN = 0; G.dealI = 0; G.dl = null; G.sfSeq = G.sfSeq || 0; G.scn = null;
  }
  // ima li stvarne društvene odluke (inače se faza ne otvara)
  function sfRelevant() {
    const hs = list().filter((p) => !p.bot && p.on);
    if (!hs.length) return false;
    if (rcOn() && !G.rc.act && G.rc.n < cfg.rcMax && G.qn >= cfg.rcAfter) {
      if (G.rc.offers.length) return true;
      const can = hs.filter((h) => !h.rcWon && (h.rcSent || 0) < cfg.rcSends && h.score >= cfg.rcStake);
      if (can.some((h) => list().some((q) => q !== h && !q.bot && q.on && q.score >= cfg.rcStake))) return true;
    }
    return false;
  }
  // otvara Vrijeme za dogovore kad je na redu (po rasporedu); vraća true ako je faza počela
  function sfDeal() {
    if (!sfOn() || G.inFinale) return false;
    const at = bsOn() ? cfg.sf.atBot : cfg.sf.at, done = G.bdone || 0;
    let due = false;
    while (G.dealI < at.length && at[G.dealI] <= done) { G.dealI++; due = true; }
    if (!due || !sfRelevant()) return false;
    G.dealN++;
    const solo = bsOn() && list().filter((p) => !p.bot && p.on).length === 1;
    G.dl = { n: G.dealN, solo: solo ? 1 : 0, line: SF_LINES[(G.dealN - 1) % SF_LINES.length] };
    setPhase('deal', solo ? cfg.sf.soloMax : cfg.sf.dur);
    const s0 = G.s;
    for (const p of list()) if (p.bot) p.done = true;
    tkOffer();
    if (G.s === s0 && allDone()) { endPhase(); return true; }
    onChange();
    return true;
  }
  function sfExpireQ() {
    if (!sfOn()) return;
    const n = G.bdone || 0, q = cfg.sf.offerQ || 2;
    let any = false;
    for (const o of G.rc.offers) if (n - (o.bq || 0) >= q) { o.until = 0; any = true; }
    if (any) rcClean();
  }
  // kraj faze: istječu ponude obračuna koje su čekale cijelo jedno Vrijeme za dogovore
  function afterDeal() {
    const n = G.dealN;
    for (const o of G.rc.offers) if ((o.born || 0) < n) o.until = 0;
    rcClean();
    G.dl = null;
    startVote0();
  }
  // ----- testni scenariji: samo lokalni domaćin (nije dostupno preko mreže), samo u testnom načinu; postavljaju SLJEDEĆI
  // valjan događaj kroz ista pravila (nikad ne mijenjaju bodove ni ishode izravno) -----
  function sfScenario(pid, k) {
    const p = R.get(pid);
    if (!bsOn() || !p || p.bot) return { ok: 0, msg: 'Testni scenariji rade samo u testnom načinu s botovima.' };
    if (G.ph === 'lobby' || G.ph === 'final' || G.inFinale) return { ok: 0, msg: 'Scenariji su dostupni tijekom regularnog dijela partije.' };
    const K = cfg.kr, when = (n) => ((G.bdone || 0) < n ? ' (od ' + n + '. odigranog pitanja)' : ' (na sljedećoj ploči bodova)');
    switch (k) {
      case 'challenge':
        if (G.lcDone) return { ok: 0, msg: 'Izazov vođi već je bio u ovoj partiji (jednom po partiji).' };
        G.scn = { k, pid }; return { ok: 1, msg: 'Krčmar će te pitati da izazoveš vođu' + when(K.chFrom) + '.' };
      case 'task': case 'fav':
        if (k === 'task' && (p.kt || p.koGot.task)) return { ok: 0, msg: 'Tajni zadatak već si dobio u ovoj partiji.' };
        if (k === 'fav' && (p.kf || p.koGot.fav)) return { ok: 0, msg: 'Uslugu već si dobio u ovoj partiji.' };
        G.scn = { k, pid }; return { ok: 1, msg: 'Krčmar će ti ponuditi ' + (k === 'task' ? 'tajni zadatak' : 'uslugu (biraš kategoriju)') + when(K.offFrom) + '.' };
    }
    return { ok: 0, msg: 'Nepoznat scenarij.' };
  }
  // ===================== KRČMAR 2.0 =====================
  // ploča bodova nakon pitanja: animacija (rb) pa čekanje da svi dodirnu Nastavi
  function krRevealStart(rb) {
    G.revMin = G.startedAt + Math.round(rb * 1000);
    for (const p of list()) if (p.bot) p.done = true;
    const s0 = G.s;
    later(() => { if (G.s === s0 && krReady()) endPhase(); }, Math.round(rb * 1000) + 30);
    if (G.lc && G.lc.st === 'o') later(() => { if (G.s === s0 && G.lc && G.lc.st === 'o') { G.lc.st = 'n'; G.lc.auto = 1; if (krReady()) endPhase(); else onChange(); } }, Math.round((rb + cfg.kr.chWait) * 1000));
    onChange();
  }
  // može li igrač potvrditi Nastavi (kasnije: tko ima otvorenu odluku krčmara, prvo odlučuje)
  function krCanGo(p) { return !(G.lc && G.lc.st === 'o' && G.lc.a === p.pid) && !(p.ko && p.ko.st === 'o'); }
  // ----- krčmarove ponude -----
  function krOfferMaybe() {
    const K = cfg.kr;
    for (const p of list()) p.ko = null;
    if (G.inFinale || G.koN >= K.offMax || (G.bdone || 0) < K.offFrom || fcLeft() < 1) return;
    const forced = G.scn && (G.scn.k === 'task' || G.scn.k === 'fav') ? G.scn : null;
    if (!forced && Math.random() >= K.offChance) return;
    const ps = active(), lead = ps.slice().sort((a, b) => b.score - a.score)[0];
    const cand = [];
    for (const p of ps.filter((x) => !x.bot)) {
      if (forced && p.pid !== forced.pid) continue;
      if (!p.kt && !p.koGot.task && (!forced || forced.k === 'task')) cand.push([p, 'task']);
      // usluga „tvoj glas bira kategoriju” zamijenjena je power pickom na glasanju
    }
    if (!cand.length) return;
    if (forced) G.scn = null;
    const [p, k] = pick(cand);
    p.koGot[k] = 1; G.koN++;
    if (k === 'fav') { p.ko = { id: ++G.sfSeq, k, st: 'o', line: 'Sljedeću kategoriju biraš ti — tvoj glas tajno odlučuje.' }; return; }
    // zadatak: 3 točna zaredom ili brži točan odgovor od vođe (vođi: od drugog) na sljedećem pitanju
    const others = ps.filter((x) => x !== p).sort((a, b) => b.score - a.score), vs = others[0];
    const kind = vs && (Math.random() < 0.5 || fcLeft() < 3) ? 'fast' : fcLeft() < 3 ? null : 'st3';
    if (!kind) { p.koGot[k] = 0; G.koN--; return; }   // zadatak od 3 pitanja ne stane prije piramide
    const line = kind === 'st3' ? 'Odgovori točno na sljedeća 3 pitanja zaredom.' : 'Odgovori točno. Ako ' + vs.name + ' pogodi, odgovori brže.';
    p.ko = { id: ++G.sfSeq, k, st: 'o', kind, vs: kind === 'fast' ? vs.pid : null, line, win: K.taskWin, loss: K.taskLoss };
  }
  function krOfferAnswer(p, yes) {
    const o = p.ko;
    if (!o || o.st !== 'o' || G.ph !== 'reveal') return false;
    o.st = yes ? 'a' : 'n';
    if (yes && o.k === 'fav') p.kf = 1;
    if (yes && o.k === 'task') p.kt = { kind: o.kind, vs: o.vs, n: 0, line: o.line, win: o.win, loss: o.loss, from: G.bdone || 0 };
    return true;
  }
  function krOfferEnd() { for (const p of list()) if (p.ko && p.ko.st === 'o') p.ko.st = 'n'; }
  // obračun zadataka nakon redovnog bodovanja pitanja (samo pitanja nakon prihvaćanja)
  function krTaskSettle() {
    for (const p of list()) p.kb = 0;
    for (const p of list()) {
      const t = p.kt; if (!t || (G.bdone || 0) <= t.from) continue;
      if (!p.on && p.ans < 0) { p.kt = null; note(p, '📜 Zadatak je poništen (prekid veze).', 'no'); continue; }
      const right = p.ans === G.q.a;
      let done = null;
      if (t.kind === 'st3') { if (!right) done = false; else if (++t.n >= 3) done = true; }
      else { const X = R.get(t.vs); done = right && (!X || X.ans !== G.q.a || p.ansMs < X.ansMs); }
      if (done === null) continue;
      p.kt = null;
      if (done) { p.score += t.win; p.kb = t.win; note(p, '📜 Zadatak izvršen! +' + t.win, 'tre'); }
      else { const d = Math.min(t.loss, Math.max(0, p.score)); p.score -= d; p.kb = -d; note(p, '📜 Zadatak nije uspio. −' + d, 'no'); }
    }
  }
  function krOfferPriv(p) {
    const r = {};
    if (p.ko && p.ko.st === 'o' && G.ph === 'reveal') r.ko = { id: p.ko.id, k: p.ko.k, line: p.ko.line, win: p.ko.win, loss: p.ko.loss };
    if (p.kt) r.kt = { line: p.kt.line, n: p.kt.n, kind: p.kt.kind, win: p.kt.win };
    if (p.kf) r.kf = 1;
    if (p.okl && !G.inFinale && (G.ph === 'cast' || G.ph === 'question')) r.okl = p.okl;
    if (p.okr && G.ph === 'reveal') r.okr = p.okr;
    return r;
  }
  // ----- izazov vođi -----
  function krChallengeMaybe() {
    const K = cfg.kr; G.lc = null;
    if (G.lcDone || G.inFinale || (G.bdone || 0) < K.chFrom || list().some((p) => p.ko && p.ko.st === 'o')) return;
    if (!plan.slice(G.pi + 1).some((it) => it.t === 'battle')) return;   // mora postojati još pitanja nakon izazova
    const ps = active().slice().sort((a, b) => b.score - a.score);
    if (ps.length < 2) return;
    const forced = G.scn && G.scn.k === 'challenge';
    let B = ps[0], A = ps[ps.length - 1];
    if (forced) { A = R.get(G.scn.pid); B = ps[0] !== A ? ps[0] : ps[1]; }
    if (!A || A.bot || A === B || (!forced && B.score - A.score < K.chGap)) return;
    if (forced) G.scn = null;
    G.lcDone = true;
    G.lc = { id: ++G.sfSeq, a: A.pid, b: B.pid, st: 'o', sa: K.chStakeA, sb: K.chStakeB, g: K.chGuard };
  }
  function krChallengeAnswer(p, yes) {
    const o = G.lc;
    if (!o || o.st !== 'o' || G.ph !== 'reveal' || o.a !== p.pid) return false;
    o.st = yes ? 'y' : 'n';
    return true;
  }
  function krChallengeEnd() {
    const o = G.lc; if (!o) return;
    if (o.st === 'o') o.st = 'n';
    if (o.st === 'y') G.pend = Object.assign(G.pend || {}, { duel: [o.a, o.b], rope: 1 });
  }
  function startRope() {
    const set = G.used.tf, list0 = [];
    for (let i = 0; i < cfg.kr.ropeN && i < D.tf.length; i++) { const t = D.tf[unusedIndex(D.tf, set)]; list0.push([t[0], t[1] ? 1 : 0]); }
    G.rp = { list: list0, pa: 0, pb: 0 };
    for (const p of list()) p.rpA = null;
    setPhase('rope', cfg.kr.rope);
    for (const p of list()) if (p.pid !== G.du.a && p.pid !== G.du.b) p.done = true;
    // bot u dvoboju: odgovara redom, ~72 % točno (isto kao u munjevitom krugu)
    for (const id of [G.du.a, G.du.b]) {
      const b = R.get(id); if (!b || !b.bot) continue;
      const s0 = G.s, r = [];
      const step = () => { if (G.s !== s0 || r.length >= G.rp.list.length) return; r.push(Math.random() < 0.72 ? G.rp.list[r.length][1] : 1 - G.rp.list[r.length][1]); accept(b, { s: s0, r: r.slice() }); later(step, 900 + rnd(700)); };
      later(step, 1200 + rnd(600));
    }
  }
  function ropeTally() {
    const L0 = G.rp.list, f = (p) => { const a = (p && p.rpA) || []; let n = 0; a.forEach((x, i) => { n += x === L0[i][1] ? 1 : -1; }); return n; };
    G.rp.pa = f(R.get(G.du.a)); G.rp.pb = f(R.get(G.du.b));
  }
  function scoreRope() {
    ropeTally();
    const A = R.get(G.du.a), B = R.get(G.du.b), K = cfg.kr, d = G.rp.pa - G.rp.pb;
    G.du.w = d > 0 ? G.du.a : d < 0 ? G.du.b : null; G.du.bonus = 0; G.du.ms = null;
    G.du.rr = { pa: G.rp.pa, pb: G.rp.pb, t: 0, g: 0 };
    if (A && B && G.du.w === G.du.a) { const t = Math.min(K.chStakeB, Math.max(0, B.score)); B.score -= t; A.score += t; G.du.rr.t = t; }
    else if (A && B && G.du.w === G.du.b) { const t = Math.min(K.chStakeA, Math.max(0, A.score)); A.score -= t; B.score += t + K.chGuard; G.du.rr.t = t; G.du.rr.g = K.chGuard; }
    G.du.o = TD.duelOut(G.du.w, G.du.a, G.du.b);
    setPhase('duelResult', cfg.duelRes + 1);
  }
  const krReady = () => G.ph === 'reveal' && G.revMin && now() >= G.revMin && allDone();
  function krReset() {
    G.koN = 0; G.lc = null; G.lcDone = false; G.news = null; G.newsSeq = 0;
    for (const p of list()) { p.ko = null; p.kt = null; p.kf = 0; p.kb = 0; p.koGot = {}; p.pp = 1; p.ppc = -1; p.note = null; }
    G.ppv = null; G.ppw = null;
  }
  function news(t) { G.news = { id: ++G.newsSeq, t, at: now() }; }
  function note(p, t, k) { if (p) p.note = { id: ++G.newsSeq, t, k: k || '' }; }
  // jedina ulazna točka za akcije paktova; sve se provjerava
  function pactAction(pid, a) {
    const p = R.get(pid);
    if (!p || p.bot || !a || typeof a !== 'object' || typeof a.k !== 'string') return false;
    // New clients bind each decision to the offer they saw. Keep untagged
    // legacy clients compatible; a supplied ID must never target a later offer.
    if (['krOff', 'krCh'].includes(a.k) && Object.prototype.hasOwnProperty.call(a, 'id')) {
      const offer = a.k === 'krOff' ? p.ko : G.lc;
      if (!Number.isSafeInteger(a.id) || !offer || a.id !== offer.id) return false;
    }
    if (sfOn() && sfBusy(p) && a.k.slice(0, 2) !== 'tk') return false;   // nitko ne odlučuje dok odgovara
    if (a.k === 'krCh') { const r = krChallengeAnswer(p, !!a.yes); if (r) { if (krReady()) endPhase(); else onChange(); } return r; }
    if (a.k === 'krOff') { const r = krOfferAnswer(p, !!a.yes); if (r) { if (krReady()) endPhase(); else onChange(); } return r; }
    return false;   // ostalo (stari paktovi, obračun i dogovori koji nisu uključeni) se odbija
  }
  // privatno stanje: samo za tog igrača
  function priv(pid) {
    const pr0 = privBase(pid), p0 = R.get(pid), ul = ulPriv(pid);
    let pr = ul ? Object.assign(pr0 || { can: false, used: false, inv: [], out: null, note: p0.note }, { ul }) : pr0;
    // Only the authenticated player's accepted input, never an answer key or
    // another player's choices. A discarded/reloaded tab resumes this step.
    const fields = { sort: 'sortA', link: 'linkA', order: 'ordA', hilo: 'hlA', blitz: 'bzA', rope: 'rpA' };
    const answers = p0 && !p0.bot && fields[G.ph] && p0[fields[G.ph]];
    if (Array.isArray(answers)) pr = Object.assign(pr || { can: false, used: false, inv: [], out: null, note: p0.note }, { progress: { s: G.s, ph: G.ph, r: answers.slice() } });
    if (p0 && p0.cp && G.ph === 'reveal') pr = Object.assign(pr || { can: false, used: false, inv: [], out: null, note: p0.note }, { cpt: p0.cpT || '' });
    if (p0 && p0.cp && (G.ph === 'cast' || G.ph === 'question')) pr = Object.assign(pr || { can: false, used: false, inv: [], out: null, note: p0.note }, { cps: p0.cpSel || '' });
    if (p0 && G.throne && (G.ph === 'tbet' || G.ph === 'question' || G.ph === 'reveal')) return Object.assign(pr || { can: false, used: false, inv: [], out: null, note: p0.note }, { trk: p0.trk || 0, tst: p0.tst || 0 });
    return pr;
  }
  function privBase(pid) {
    const p = R.get(pid), b0 = priv0(pid), t = p && !p.bot ? tkPriv(p) : null;
    const ko = p && !p.bot ? krOfferPriv(p) : {}, any = ko.ko || ko.kt || ko.kf || ko.okl || ko.okr;
    const b = any ? Object.assign(b0 || { can: false, used: false, inv: [], out: null, note: p.note }, ko) : b0;
    if (!t) return b;
    return Object.assign(b || { can: false, used: false, inv: [], out: null, note: p.note }, { tk: t });
  }
  function priv0(pid) {
    const p = R.get(pid);
    if (!p || p.bot || !rcOn()) return null;
    return Object.assign({ can: false, used: false, inv: [], out: null, note: p.note }, sfOn() ? { sf: 1, dl: G.ph === 'deal' ? 1 : 0 } : {}, rcPriv(p));
  }
  function rcPriv(p) {
    if (!rcOn()) return {};
    const r = { st: cfg.rcStake };
    if (rcCanSend(p)) {
      r.can = 1;
      r.cand = list().filter((q) => rcOk(q, p)).map((q) => ({ id: q.pid, rev: rcRev(p.pid, q.pid) ? 1 : 0, riv: rcRival(p.pid, q.pid) ? 1 : 0 }));
      if (!r.cand.length) delete r.can;
    }
    const inv = G.rc.offers.filter((x) => x.t === p.pid).map((x) => (sfOn() ? { f: x.f, id: x.id, dl: 1, rev: x.rev, riv: x.riv } : { f: x.f, ms: Math.max(0, x.until - now()), dur: cfg.rcOffer * 1000, rev: x.rev, riv: x.riv }));
    if (inv.length) r.inv = inv;
    const out = G.rc.offers.find((x) => x.f === p.pid);
    if (out) r.out = sfOn() ? { t: out.t, dl: 1 } : { t: out.t, ms: Math.max(0, out.until - now()) };
    return { rc: r };
  }
  function mgOn(k) { return !(G.opt && G.opt.offMg && G.opt.offMg.indexOf(k) >= 0); }
  function enabledCats() { const all = Object.keys(D.cats), off = G.opt && G.opt.off ? G.opt.off : []; const on = all.filter((c) => off.indexOf(c) < 0); return on.length >= 4 ? on : all; }
  function setOpt(k, v) { if (G.ph !== 'lobby') return; if (k === 'mg') { if (!Array.isArray(v)) return; const off = MG_ALL.filter((c) => v.indexOf(c) >= 0); if (!CHALLENGES.some((c) => off.indexOf(c) < 0 && (D[DATA_KEY[c]] || []).length)) return; G.opt.offMg = off; onChange(); return; } if (k === 'cats') { if (!Array.isArray(v)) return; const off = Object.keys(D.cats).filter((c) => v.indexOf(c) >= 0); G.opt.off = off; onChange(); return; } if (k === 'end' && (v === 'pyr' || v === 'throne')) { G.opt.end = v; applyLen(G.opt.len); onChange(); return; } if (k === 'len' && LENS[v]) { G.opt.len = v; applyLen(v); onChange(); return; } if (k === 'cm') { G.opt.cm = !!v; onChange(); } if (k === 'clips') { G.opt.clips = !!v; onChange(); } if (k === 'bs') { G.opt.bs = !!v; onChange(); }
    // pitanje samo na TV-u: odlučuje domaćin, i samo kad igru vodi TV (u igri s mobitela opcija ne postoji)
    if (k === 'tvq' && !o.noTv) { G.opt.tvq = !!v; onChange(); } }

  // ----- botovi -----
  function botDelay() {
    switch (G.ph) {
      case 'vote': return 1200 + rnd(3500);
      case 'power': return 1500 + rnd(5000);
      case 'tbet': return 1500 + rnd(4000);
      case 'question': return 2500 + rnd(cfg.q * 550);
      case 'sort': case 'link': return 6000 + rnd(cfg.sort * 450);
      case 'order': return 5000 + rnd(cfg.order * 500);
      case 'hilo': return 8000 + rnd(cfg.hilo * 500);
      case 'blitz': return Math.max(500, cfg.blitz * 1000 - 1500);
      case 'maj': return 1500 + rnd(cfg.maj * 600);
      case 'uljez': return 2500 + rnd(cfg.ulj * 500);
      case 'uljezVote': return 1500 + rnd(cfg.uljVote * 500);
      case 'fq': return 900 + rnd(cfg.fq * 450);
      case 'duel': return 1500 + rnd(cfg.duel * 500);
      case 'secret': case 'secret2': return 1200 + rnd(2500);
    }
    return 2000;
  }
  function botInput(b) {
    const s = G.s;
    switch (G.ph) {
      case 'vote': { const o = { s, v: rnd(G.cats.length) }; if (b.pp !== 0 && !G.ppv && !G.inFinale && (G.bdone || 0) >= 1 && Math.random() < 0.2) o.pp = 1; return o; }
      case 'power': {
        if (Math.random() < 0.15) return { s, p: '' };
        const k = pick(b.offers);
        if (!POWERS[k].atk && !POWERS[k].tg) return { s, p: k };
        const others = active().filter((p) => p.pid !== b.pid);
        if (!others.length) return { s, p: '' };
        const leader = others.slice().sort((x, y) => y.score - x.score)[0];
        return { s, p: k, t: (Math.random() < 0.6 ? leader : pick(others)).pid };
      }
      case 'secret': {
        const others = active().filter((p) => p.pid !== b.pid);
        if (!others.length) return null;
        // tajna meta: bot cilja nekoga tko je nedavno griješio; tajna pomoć: nasumični saveznik
        const st = TD.state;
        const w = (p) => 1 + (st && st.wrongStreak[p.pid] ? st.wrongStreak[p.pid] : 0);
        return { s, x: G.se && G.se.k === 'target' ? weightedPick(others, w).pid : pick(others).pid };
      }
      case 'secret2': return { s, y: Math.random() < 0.75 ? 1 : 0 };
      case 'tbet': return { s, r: throneBotStake(b) };
      case 'deal': return { s, ok: 1 };
      case 'duel':
      case 'question': case 'fq': {
        const opts = G.q.o.map((_, i) => i).filter((i) => !(b.hide && b.hide.includes(i)));
        const wrong = opts.filter((i) => i !== G.q.a);
        const right = Math.random() < (G.ph === 'fq' ? 0.7 : G.ph === 'duel' ? 0.66 : 0.62) || !wrong.length;
        // primljeni šapat saveznika (stigao prije bototovog odgovora) bot ponekad posluša — kao čovjek; ne zna je li točan
        return { s, c: right ? G.q.a : pick(wrong), t: now() - G.startedAt };
      }
      case 'order': return { s, r: Math.random() < 0.45 ? G.or.key.slice() : shuffle(G.or.key.slice()) };
      case 'hilo': { const r = []; for (const x of G.hl.list) { const ok = Math.random() < 0.72; r.push(ok ? x.w : 1 - x.w); if (!ok) break; } return { s, r }; }
      case 'blitz': { const n = Math.min(G.bz.list.length, 9 + rnd(10)); return { s, f: 1, r: G.bz.list.slice(0, n).map((x) => (Math.random() < 0.72 ? x[1] : 1 - x[1])) }; }
      case 'maj': return { s, v: rnd(G.mj.q.o.length) };
      case 'uljez': return { s, v: ulBotPick(b) };
      case 'uljezVote': return { s, v: ulBotVote(b) };
      case 'sort': return { s, r: G.so.key.map((k) => (Math.random() < 0.75 ? k : 1 - k)) };
      case 'link': return { s, r: G.li.key.map((k) => (Math.random() < 0.7 ? k : rnd(4))) };
    }
    return null;
  }
  function botsAct() {
    for (const b of list().filter((p) => p.bot && p.on)) {
      const s = G.s;
      // botovi pogođeni moćima odgovaraju sporije
      const extra = G.ph === 'question' ? b.fx.length * 2500 : G.ph === 'fq' ? b.fx.length * 1500 : 0;
      later(() => {
        if (G.s !== s || b.done) return;
        if (accept(b, botInput(b))) { if (allDone()) endPhase(); else onChange(); }
      }, Math.min(botDelay() + extra, G.dur - 200));
    }
  }

  // ----- stanje za prikaz -----
  function view() {
    const ph = G.ph;
    const v = {
      v: 3, code: G.code, ph, s: G.s, ms: Math.max(0, G.endsAt - now()), dur: G.dur,
      rl: G.rl, nr: G.nr || 3, len: G.opt.len, max: cfg.maxPlayers, steps: cfg.steps,
    };
    if (G.readyIntro) v.readyIntro = true;
    if (o.noTv) v.ntv = 1;
    v.P = list().map((p) => {
      const e = { id: p.pid, n: p.name, a: p.av, sc: p.score, c: p.on ? 1 : 0, ok: p.done && !tkHold(p) ? 1 : 0 };
      if (p.bot) e.b = 1;
      if ((ph === 'vote' && p.done && !tkHold(p)) || (ph === 'voteResult' && p.vote >= 0)) e.vt = p.vote;
      if (ph === 'power') e.of = p.offers;
      if ((ph === 'question' || ph === 'reveal') && p.cp) e.cp = 1;
      if (ph === 'question' || ph === 'fq') {
        if (p.fx.length) e.fx = p.fx;
        if (p.dbl) e.d = 1;
        if (p.sh) e.sh = 1;
        if (p.uc) e.uc = 1;
        if (p.hide) e.h = p.hide;
      }
      if (ph === 'reveal') { e.ch = p.ch; e.g = p.gained; if (p.dbl) e.d = 1; if (p.ub) e.ub = p.ub; }
      if (ph === 'sortReveal' || ph === 'linkReveal' || ph === 'orderReveal' || ph === 'hiloReveal' || ph === 'blitzReveal') { e.g = p.gained; e.k = p.cnt; }
      if (ph === 'blitzReveal') e.x = p.bad;
      if (ph === 'majReveal') { e.mv = p.mjV; e.g = p.gained; }
      if (ph === 'uljezReveal') e.g = p.gained;
      if (G.throne && ph === 'reveal' && p.tst > 0) e.ts = p.tst;
      if (G.inFinale && !G.throne) { e.st = p.fstep; const so = stepOf(p.fu || 0); e.fu = p.fu || 0; e.fp = so.p; e.fr = so.r; if ((p.fu || 0) >= pyrTop() && p.fstep < cfg.steps) e.top = 1; if (ph === 'fr') { e.ug = p.ug; if (p.fb) e.fb = p.fb; if (p.sk) e.sk = 1; if (p.cf) e.cf = p.cf; } if (ph === 'fstart') e.fsc = p.fsc; }
      if (ph === 'reveal' && p.betRes) e.br = p.betRes;
      if (ph === 'fstart') e.fs = p.fst;
      if (ph === 'fr') { e.ch = p.ch; e.mv = p.mv; }
      if (ph === 'reveal' && p.xb) e.xb = p.xb;
      if (ph === 'reveal' && p.rx) e.rx = p.rx;
      if (ph === 'reveal' && p.tb) e.tb = p.tb;
      if (ph === 'reveal' && p.kb) e.kb = p.kb;
      if (ph === 'reveal' && p.ob) e.ob = p.ob;
      if (ph === 'reveal' && p.oq) e.oq = p.oq;
      e.pa = p.pp === 0 ? 0 : 1;
      if ((ph === 'vote' || ph === 'voteResult') && p.ppc >= 0) e.pk = 1;
      if (ph === 'duelResult' && G.du && (p.pid === G.du.a || p.pid === G.du.b)) e.ch = p.ch;
      return e;
    });
    if (ph === 'intro') v.it = G.intro;
    if (ph === 'deal' && G.dl) v.dl = { n: G.dl.n, solo: G.dl.solo, t: G.dl.line };
    if (bsOn() && G.ph !== 'lobby') v.bs = 1;
    if (ph === 'vote' || ph === 'voteResult') { v.cats = G.cats; if (G.imgR) v.ir = 1; }
    if (ph === 'voteResult') { v.cw = G.cw; v.tie = G.tie; if (G.tb) { v.tb = G.tb; v.rd = Math.round(cfg.roul * 1000); } }
    if (ph === 'question' || ph === 'reveal' || ph === 'fq' || ph === 'fr') {
      v.q = { c: G.q.c, t: G.q.t, o: G.q.o, n: G.qn };
      if (G.q.img && (ph === 'question' || ph === 'reveal')) v.q.img = G.q.img;
      if (G.q.k && (ph === 'question' || ph === 'reveal')) { v.q.k = G.q.k; if (G.q.cl) v.q.cl = G.q.cl; }
    }
    if (ph === 'howto' && G.ht) v.ht = Object.assign({ kd: KIND[G.ht.k] || '' }, G.ht, HOWTO[G.ht.k]);
    if (ph === 'order' || ph === 'orderReveal') v.or = { t: G.or.t, lo: G.or.lo, hi: G.or.hi, it: G.or.items };
    if (ph === 'orderReveal') { v.or.key = G.or.key; if (G.or.v) v.or.v = G.or.v; }
    if (ph === 'hilo' || ph === 'hiloReveal') v.hl = { list: G.hl.list };
    if (ph === 'blitz' || ph === 'blitzReveal') v.bz = { list: G.bz.list };
    if (G.ul && (ph === 'uljez' || ph === 'uljezVote' || ph === 'uljezReveal')) {
      v.ul = { t: G.ul.terms.map((x) => x.w) };
      if (ph !== 'uljez') { v.ul.pk = {}; for (const p of list()) if (p.ulP) v.ul.pk[p.pid] = p.ulP; }
      if (ph === 'uljezReveal') {
        v.ul.th = G.ul.th; v.ul.ok = G.ul.terms.map((x) => x.ok); v.ul.imp = G.ul.imp; v.ul.caught = G.ul.caught ? 1 : 0; v.ul.cnt = G.ul.cnt; v.ul.vt = {};
        for (const p of list()) if (p.ulV) v.ul.vt[p.pid] = p.ulV;
      }
    }
    if (ph === 'maj' || ph === 'majReveal') v.mj = { q: G.mj.q, i: G.mj.i, n: G.mj.qs.length };
    if (ph === 'majReveal') { v.mj.cnt = G.mj.cnt; v.mj.win = G.mj.win; v.mj.last = G.mj.last ? 1 : 0; }
    if (ph === 'cast' || ph === 'question' || ph === 'reveal' || ph === 'fq') v.ev = G.ev;
    if (G.throne) v.th = { n: cfg.thN, q: G.tq || 0, lead: G.tLead || null, last: G.tq >= cfg.thN ? 1 : 0, tie: G.tieP ? G.tieP.slice() : null, tw: G.tieWin || null, stk: cfg.thStake, cap: thCap(), ch: G.tChg || null, t0: G.tq0 || null };
    if (G.throne && ph === 'tbet' && G.q) v.th.cat = G.q.c;
    if (G.inFinale && !G.throne) { v.fin = 1; v.pyrRules = pyramidRules; v.ftop = pyrTop(); v.req = cfg.pyrReq; if ((ph === 'fq' || ph === 'fr') ? (G.q && G.q.crown) : (ph === 'power' || ph === 'cast') && list().some((p) => (p.fu || 0) >= pyrTop())) v.crown = 1; }
    if (ph === 'reveal' || ph === 'fr') { v.cor = G.q.a; if (G.q.cnt) v.cnt = G.q.cnt; }
    if (ph === 'reveal' && G.pace && cfg.pace && cfg.pace[G.pace]) { const pc = cfg.pace[G.pace]; v.pc = G.pace; v.tl = [pc.w, pc.s]; }
    if (ph === 'sort' || ph === 'sortReveal') v.so = { a: G.so.a, b: G.so.b, it: G.so.items };
    if (ph === 'sortReveal') v.so.key = G.so.key;
    if (ph === 'link' || ph === 'linkReveal') v.li = { t: G.li.t, L: G.li.L, R: G.li.R };
    if (ph === 'linkReveal') v.li.key = G.li.key;
    if (ph === 'final') { v.win = G.win; v.rank = G.finalRank; v.fact = G.fact; if (G.leg) v.lg = G.leg; }
    if (ph === 'moment' && G.mo) v.mo = G.mo;
    if (G.news && now() - G.news.at < 9000) v.news = { id: G.news.id, t: G.news.t };
    if (!o.noTv && G.opt.tvq) v.tvq = 1;
    if (G.ph === 'lobby') v.opt = { cm: G.opt.cm ? 1 : 0, clips: G.opt.clips ? 1 : 0, bs: G.opt.bs ? 1 : 0, tvq: !o.noTv ? (G.opt.tvq ? 1 : 0) : -1, len: G.opt.len, end: G.opt.end, off: G.opt.off.slice(), all: Object.keys(D.cats), mgOff: G.opt.offMg.slice(), mg: MG_ALL.filter((k) => (D[DATA_KEY[k]] || []).length).map((k) => [k, HOWTO[k].i, HOWTO[k].n, CHALLENGES.indexOf(k) >= 0 ? 1 : 0]) };
    if (G.rc && G.rc.act && G.ph !== 'lobby') v.rc = { a: G.rc.act.a, b: G.rc.act.b, st: G.rc.act.stake, rev: G.rc.act.rev };
    if (ph === 'reveal' && G.rc && G.rc.res) v.rcr = G.rc.res;
    if (ph === 'reveal' && G.tk && G.tk.res) v.tkr = G.tk.res;
    if (ph === 'reveal' && G.lc) v.lc = { id: G.lc.id, a: G.lc.a, b: G.lc.b, st: G.lc.st, sa: G.lc.sa, sb: G.lc.sb, g: G.lc.g };
    if (ph === 'rope' && G.rp) v.rp = { pa: G.rp.pa, pb: G.rp.pb, m: cfg.kr.ropeWin, list: G.rp.list };
    if (ph === 'reveal' && G.revMin) { v.rw = 1; v.rmin = Math.max(0, G.revMin - now()); }
    // posljednji poziv: projekcija samo između pitanja (nikad tijekom odgovaranja)
    if ((ph === 'reveal' || ph === 'sortReveal' || ph === 'linkReveal' || ph === 'fr') && G.pend && G.pend.mo) v.mo = G.pend.mo;
    if ((ph === 'duelIntro' || ph === 'duel' || ph === 'rope' || ph === 'duelResult') && G.du) {
      v.du = { a: G.du.a, b: G.du.b, bonus: cfg.duelBonus };
      if (G.du.rope) { v.du.rope = 1; v.du.sa = cfg.kr.chStakeA; v.du.sb = cfg.kr.chStakeB; v.du.g = cfg.kr.chGuard; if (G.du.rr) v.du.rr = G.du.rr; }
      if (G.du.n) v.du.n = G.du.n;
      if (ph === 'duelResult') { v.du.w = G.du.w; v.du.ms = G.du.ms; if (G.du.o) v.du.o = G.du.o; }
    }
    if (ph === 'duel' || ph === 'duelResult') { v.q = { c: G.q.c, t: G.q.t, o: G.q.o, n: 0 }; if (ph === 'duelResult') v.cor = G.q.a; }
    // tajni događaj: javno se zna samo da "netko nešto planira"; tko je odabran zna samo njegov mobitel (p/x), izbor se ne šalje
    if ((ph === 'secret' || ph === 'secret2') && G.se) v.se = { k: G.se.k, p: ph === 'secret' ? G.se.p : null, x: ph === 'secret2' ? G.se.x : null, by: ph === 'secret2' ? G.se.p : null, bonus: G.se.k === 'help' ? cfg.helpBonus : cfg.secretBonus };
    if (ph === 'reveal' && G.sxDone) { const x = G.sxDone; v.sxr = { k: x.k, p: x.p, x: x.x, ok: x.ok, res: x.res ? 1 : 0, none: x.none ? 1 : 0 }; }
    return v;
  }

  // samo za testove
  function _score(pid, n) { const p = R.get(pid); if (p) p.score = n; }
  return { refresh: () => { rcClean(); }, sfScenario, pactAction, priv, setOpt, addPlayer, addBot, setBots, setAvatar, setInput, syncPeers, start, skip, restart, view, usedKeys, _offerCats: offerCats, stop: clear, _score, _td: () => TD.state, _tdf: () => TD, _p: (pid) => R.get(pid), _pyrUnits: (sc) => pyrUnitsOf(sc), _plan: () => plan.slice(), _startQ: startQuestion, _startPower: startPower, _throneStart: throneStart, _endPhase: endPhase, _G: G };
}
// Versioned local journal: replay restores closures, timers and seeded random choices.
function createRecoverableGame(options, saved) {
  if (saved && (saved.version !== 1 || (saved.pyramidRules !== undefined && ![1, 2].includes(saved.pyramidRules)) || !Number.isInteger(saved.seed) || !Number.isFinite(saved.created) || !Number.isFinite(saved.time) || saved.time < saved.created || !Array.isArray(saved.events) || saved.events.length > 100000)) throw new Error('Neispravan zapis partije');
  const pyramidRules = saved ? (saved.pyramidRules === undefined ? 1 : saved.pyramidRules) : options.pyramidRules === 1 ? 1 : 2;
  const history = saved ? (Array.isArray(saved.history) ? saved.history : []) : (Array.isArray(options.history) ? options.history.slice(-4000) : []);
  const seed = saved ? saved.seed : crypto.getRandomValues(new Uint32Array(1))[0];
  let randomState = seed, replaying = !!saved, logical = saved ? saved.created : Date.now();
  let offset = Date.now() - logical, seq = 0, engine;
  const pending = new Map(), events = saved ? saved.events.slice() : [];
  const created = logical;
  const random = () => { randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0; return randomState / 4294967296; };
  const time = () => replaying ? logical : Date.now() - offset;
  const checkpoint = () => { if (!replaying && options.onCheckpoint) options.onCheckpoint(Object.assign({ version: 1, pyramidRules, seed, created, time: time(), events }, history.length ? { history } : {})); };
  const arm = (id, task) => { task.handle = setTimeout(() => {
    if (!pending.has(id)) return;
    pending.delete(id); logical = time(); events.push({ timer: id, at: logical });
    task.fn(); checkpoint();
  }, Math.max(0, task.at - time())); };
  const schedule = (fn, ms) => { const id = ++seq, task = { fn, at: time() + Math.max(0, ms), handle: null }; pending.set(id, task); if (!replaying) arm(id, task); return id; };
  const cancel = (id) => { const task = pending.get(id); if (task) clearTimeout(task.handle); pending.delete(id); };
  engine = createGame(Object.assign({}, options, { pyramidRules, history, random, now: time, schedule, cancel, onChange: () => { if (!replaying && options.onChange) options.onChange(); } }));
  const calls = ['refresh', 'addPlayer', 'addBot', 'setBots', 'setAvatar', 'setInput', 'syncPeers', 'start', 'skip', 'restart', 'setOpt', 'pactAction', 'sfScenario'];
  if (saved) {
    for (const event of events) {
      if (!Number.isFinite(event.at) || event.at < logical || event.at > saved.time) throw new Error('Neispravno vrijeme zapisa');
      logical = event.at;
      if (event.timer !== undefined) {
        const task = pending.get(event.timer); if (!task) throw new Error('Nepodudaranje vremenskih događaja');
        pending.delete(event.timer); task.fn();
      } else {
        if (!calls.includes(event.method) || !Array.isArray(event.args)) throw new Error('Neispravna radnja');
        engine[event.method](...event.args);
      }
    }
    logical = saved.time; offset = Date.now() - logical; replaying = false;
    for (const [id, task] of pending) arm(id, task);
  }
  const api = Object.assign({}, engine);
  for (const method of calls) api[method] = (...args) => {
    // Heartbeats need cleanup, but empty offer lists cannot mutate game state.
    // Keep refresh in the replay whitelist so older journals remain valid.
    if (method === 'refresh' && engine._G.rc.offers.length === 0) return engine.refresh();
    const copy = JSON.parse(JSON.stringify(args));
    const event = { method, args: copy, at: time() };
    events.push(event);
    const result = engine[method](...args);
    if (options.discardRejected && (method === 'setInput' || method === 'pactAction') && result === false) {
      const index = events.indexOf(event); if (index >= 0) events.splice(index, 1);
      return result;
    }
    checkpoint(); return result;
  };
  api.checkpoint = () => Object.assign({ version: 1, pyramidRules, seed, created, time: time(), events: JSON.parse(JSON.stringify(events)) }, history.length ? { history } : {});
  return api;
}

//#engine-end
