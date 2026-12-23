# Objava Trivia Taverna (provjeren postupak)

Dopunjuje `AGENTS.md`. Provjereno 22. 11. 2026. (v92) Wranglerom prijavljenim kao vlasnik računa; nije ispravno pretpostavljati ništa što ovdje nije navedeno kao provjereno.

## Što je provjereno

- **Worker postoji i dostupan je:** `trivia-tavern`, javna adresa `https://trivia-tavern.chaos-ballad.workers.dev/`. `npx wrangler deployments list --name trivia-tavern` prikazuje njegove objave.
- **Spajanje u `main` automatski objavljuje produkciju.** Za sva četiri spajanja (#18, #19, #20, #21) Cloudflare je 22 do 39 sekundi nakon spajanja objavio verziju bez poruke. Drugi alat je uz neke od njih ručno objavio isti commit s porukom; to nije bilo potrebno.
- **Grane PR-ova objavljuju samo preglede:** za njih nastaju verzije (`versions list`) bez produkcijske objave (`deployments list`).
- **Provjeravaju se tri stvari:** `/api/health` vraća `{"ok":true,"protocol":1}`; `app.js` sadrži oznaku `home-ver">vNN`; `sw.js` sadrži `mozgalica-vNN`. Iste oznake poslužuje i GitHub Pages (`https://mateok51.github.io/mozgalica/`), koji se također objavljuje iz `main`, ali s malim zakašnjenjem.

## Što NIJE provjereno

- **Na koju je granu Git build izričito vezan.** Prava prijave (`account:read`, `user:read`, `workers_scripts:write`) ne dopuštaju čitanje postavki Workers Builds. Da je to `main` zaključuje se iz vremena objava i korisnik je to potvrdio, ali ovdje nije očitano.
- **Broj aktivnih soba.** `/api/health` ga ne javlja, pa se prije objave ne može znati prekida li ona partiju koja je u tijeku. Nova verzija Workera može prekinuti žive sobe.
- **Povratak na prethodnu verziju** (`npx wrangler rollback`) nije isproban.

## Prijava (jednom po okruženju; ne ostaje između sesija)

1. `npx wrangler whoami`. Ako piše da nisi prijavljen:
2. `npx wrangler login --device --browser=false --scopes account:read user:read workers_scripts:write`
3. Korisnik u 5 minuta otvori `https://dash.cloudflare.com/oauth2/device/verify` i upiše ispisani kod. Nikad ne traži lozinku ni token u razgovoru.
4. Wrangler uvijek dodaje i `offline_access` (trajni token). Zapis je u `~/.config/.wrangler/`, izvan repozitorija; ne kopiraj ga u Git ni u razgovor. Opoziv: `npx wrangler logout`.

## Postupak kad korisnik izričito zatraži objavu

1. **Provjeri prijavu** (gore).
2. **Testovi lokalno:** `node --test tests/*.test.cjs`, `npm run build`, `npm run test:server`, a za promjene prikaza i browser testove iz `AGENTS.md`.
3. **Verzija:** `CACHE` u `sw.js` i oznaka `home-ver` u `app.js` podignuti i jednaki (`tests/version.test.cjs`).
4. **Pull request i zelen CI** na zadnjem commitu: `test`, `browser`, `webkit`, `cloud`. Crven CI se ne zaobilazi.
5. **Spoji u `main`.** Time počinje automatska objava; ne pokreći `wrangler deploy` ispod toga.
6. **Pričekaj automatsku objavu:** `npx wrangler deployments list --name trivia-tavern` mora pokazati novu objavu oko 30 sekundi nakon spajanja (`git log -1 --format=%cI` daje vrijeme spajanja; Git ispisuje lokalno vrijeme, Cloudflare UTC). Ako je nema nakon 3 minute, build nije automatski: tek tada, i samo uz izričit zahtjev, iz čistog `origin/main` na točnom commitu: `npm ci && npm run build && npx wrangler deploy --message "Trivia Tavern vNN: <opis> (<sha>)"`.
7. **Potvrdi aktivnu verziju:** `curl https://trivia-tavern.chaos-ballad.workers.dev/api/health`, zatim `home-ver` u `app.js` i `mozgalica-v` u `sw.js` na toj adresi i na GitHub Pages. Sve mora biti nova verzija; Pages može kasniti nekoliko minuta.
8. **Sažetak:** što je spojeno, što je objavljeno i gdje, koje provjere prolaze i što nije provjereno na stvarnim uređajima.

## CI, testovi i predmemorija (stanje v94)

- **CI** (`.github/workflows/checks.yml`, oko 3 min): `pull_request` pokreće sve; `push` samo na `main`; promjene samo `*.md` i `.claude/**` ne pokreću GitHub Actions; novi push otkazuje zastarjelu provedbu. `browser` ide u 4 dijela (`browser-shards`, skripte po rednom broju), `webkit` u 2 (`webkit-shards`; **nova WebKit skripta mora u matricu**). Zbirni poslovi `browser` i `webkit` zadržavaju imena provjera.
- **Spajanje:** `expectedHeadSha` mora biti pun SHA (`git rev-parse HEAD`), skraćeni ili izmišljeni se odbijaju. Jedan upit `wrangler deployments list` po objavi; češći daju ograničenje (kod 971, čekaj Retry-After).
- **Nestabilan test:** dosad je uzrok bio fiksni `waitForTimeout` uz odgođeni mjerač u aplikaciji (npr. `retrySoon` od 1500 ms nakon `visibilitychange`). Prije nego kriviš svoju izmjenu: pokreni test 14× s `taskset -c 0`, istodobno s istim testom iz `git worktree` na `origin/main`; jednak broj padova znači staru nestabilnost. Ne ponavljaj CI bez uzroka. Opterećenje 4 istodobna testa na 2 jezgre preoštro je za WebKit (preko 40% lažnih padova); za procjenu rizika u CI-ju pokreći jedan test odjednom na 2 jezgre (`taskset -c 0,1`).
- **WebKit lokalno** (motor Safarija, ne pravi iOS): `PLAYWRIGHT_BROWSERS_PATH=<scratchpad>/pw-webkit npx playwright install webkit`, zatim `npx playwright install-deps webkit` (apt, root); pokretanje `BROWSER=webkit node tests/<skripta>.cjs`. Chromium: `CHROMIUM_PATH=/opt/pw-browsers/chromium`. Instalacija nestaje s kontejnerom. Naredbe koje čitaju `dist/` odbijaju se (`.claude/settings.json`).
- **Test cijele večeri:** `CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/soak-game.cjs 45` odigra demo partiju uz lažni sat (oko 14 min stvarnog vremena za 45 simuliranih) i mjeri slušatelje, DOM čvorove i JS hrpu. Zadnje mjerenje (v94, Chromium, 390x664): bez pogrešaka, hrpa 3,8 do 5,6 MB, slušatelji 68 do 78 bez trenda. Ne pokriva mrežu (P2P/cloud), WebKit ni pravi iPhone.
- **Prijelazi ekrana** (od v179, `SCENE` u `app.js`): svaki ekran (i izbornici, pridruživanje, dnevna tura) ide kroz `SCENE.swap(html, fresh, ključ)`. Stara scena ostaje kao kopija (`.scene-ghost-box`, oznake `g-…`, zaustavljene animacije, kopirana `#app` pravila) i izblijedi tek kad je nova nacrtana; zatvoreni `.inv-modal` izblijedi. Provjera: `CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/scene-ghost.cjs [min] [š] [v]` (i `TV=1`), svaki prijelaz ispod 3 % i nijedan „bez prijelaza” (otvaranje prozora mora imati vlastiti ulazak iz prozirnog). Testovi neka traže elemente u `#app …`, jer kopija stare scene nakratko postoji uz novu (strogi lokatori inače nađu dva).
- **Service worker** (`sw.js`): kod (HTML, JS, CSS) mreža-prvo; slike, zvukovi i fontovi predmemorija-prvo uz osvježavanje u pozadini; `data/questions.js` je u `LAZY` (samo domaćin ga treba). Podizanje `CACHE` i `home-ver` osvježava kod; slike, zvukove i fontove nova verzija pri instalaciji preuzima iz zadnje starije predmemorije, ali tek nakon provjere na serveru (ETag, 304), pa promijenjena datoteka istog imena stigne nova (`carryMedia`, od v189; `tests/offline.test.cjs`).

## Pitanja samo na serveru (od v157)

- `data/questions.js` (pitanja s odgovorima) ne ide u `dist/` ni u APK (`tools/build-cloud.mjs`, `android/build.py`; provjerava `tests/private-questions.test.cjs`). Igra ih ima samo u `server/generated/engine.mjs`. U `dist/sw.js` je `LAZY` prazan.
- „Igraj sam” u online verziji otvara sobu na Workeru s 3 bota (`startCloudRoom(true, ime, 3)`). Lokalni demo radi samo bez `TAVERN_CLOUD` (testovi, lokalni razvoj).
- GitHub Pages je ugašen (od 7. 12. 2026. vraća 404, repozitorij je privatan); `runtime-config.js` i dalje preusmjerava github.io na Worker ako se Pages vrati. Korak 7 provjerava samo Worker. Auto-objava iz `main` radi i s privatnim repozitorijem (v158: 55 s nakon spajanja). Repozitorij je bio privatan 7. 12. 2026. nekoliko sati (CI tada nije pokretao poslove, vjerojatno zbog ograničenja minuta Actions za privatne repozitorije), a zatim je ponovno javan. P2P način (PeerJS, javni MQTT, lokalna obnova domaćina `mz_recovery_v1`) uklonjen je u v158: igra s više uređaja ide samo preko Workera; bez `TAVERN_CLOUD` soba i pridruživanje javljaju da rade samo online. Kad Pages nestane, korak 7 provjerava samo Worker.
- `server/tests/browser-live.cjs` (CI posao `cloud`) provjerava na pravom Workeru da `/data/questions.js` vraća 404 i da „Igraj sam” radi bez pitanja u pregledniku.

## Zaštita servera (pregled v192)

- **Ograničenje zahtjeva:** veza `API_LIMIT` (Workers Rate Limiting, `ratelimits` u `wrangler.jsonc`, 100 zahtjeva u 60 s po adresi iz `CF-Connecting-IP`) za sve `/api/*` osim `/api/health`; poruke unutar otvorenog WebSocketa se ne broje (one imaju vlastito ograničenje u `GameRoom`). Brojač drži Cloudflare kratko, mi adresu ne spremamo. Bez veze ili kad ona zakaže, zahtjev prolazi (`overLimit` u `server/worker.mjs`, test `server/tests/worker-guard.test.mjs`). `wrangler dev` je simulira: više od 100 ručnih zahtjeva u minuti lokalno daje 429, a `test:cloud-browser` treba oko 20.
- Tajna sobe i ključ igrača uspoređuju se u stalnom vremenu (`sameSecret`); API odgovori nose `X-Content-Type-Options: nosniff`. Postotak po zadatku dnevne ture zbraja SQLite (`taskStats`, `json_extract`; broj se u SQL veže kao realni broj, pa se JSON putanja slaže u JS-u).
- Ime igrača kroz cijelu partiju ostaje tekst: `tests/browser-hostile-name.cjs`.
- **Prihvaćena ograničenja:** (1) igrač može odigrati dnevnu turu, obrisati podatke ili otvoriti novi preglednik i igrati ponovno pod novim nadimkom (novi igrač bez ukupnih bodova i prijatelja); (2) do 2000 novih igrača dnevno može potrošiti netko tko namjerno stvara igrače (tada novi igrači čekaju sutra, postojeći igraju normalno); (3) kod sobe od 4 slova uz poznat kod pušta u predvorje (tako je zamišljeno); pogađanje koda usporava ograničenje zahtjeva; (4) objekti se zovu kroz `fetch`, ne RPC (radi, prepisivanje nema koristi za igrače).

## Ograničenja

- Ne stvaraj novi Worker, ne mijenjaj hosting, ne briši Durable Objects ni spremljene sobe.
- Ne mijenjaj `migrations` ni `durable_objects` u `wrangler.jsonc` bez izričitog zahtjeva: pogrešna migracija može obrisati klase i sobe.
- Vjerodajnice se ne spremaju u Git, a ni u dokumentaciju.

## Odluka korisnika o samostalnom spajanju (22. 11. 2026.)

Korisnik je potvrdio da sesija i dalje smije sama spajati u `main` kad je CI zelen (pravilo u `AGENTS.md`), znajući da svako spajanje objavljuje produkciju, uključujući promjene samo dokumentacije (nova verzija Workera s istim sadržajem igre). Nakon svakog spajanja provjeri objavu (koraci 6 i 7) i u sažetku jasno navedi da je objavljeno. Spajanje i objava mogu prekinuti partiju koja je u tijeku, a to se ne može unaprijed provjeriti.

## Koji model za koji posao (štedi tokene)

Pokreni sesiju s modelom koji odgovara zadatku (`/model` u Claude Code-u). Prije početka posla Claude kaže koji model preporučuje.

| Posao | Model |
|---|---|
| Čitanje CI rezultata, spajanje zelenih PR-ova, opisi PR-ova, podizanje oznake verzije, pregled logova | Haiku |
| Redovita izmjena s testom (tekst, ekran, CSS, stavka u popisu pitanja) | Sonnet |
| Pravila igre, ravnoteža, poštenost, server, Cloudflare objava, protokol | Opus ili Fable |
| Vizualni pregled na više veličina mobitela | Sonnet ili jači |

Velike datoteke ne čitaj cijele: `app.js` (~4400 redaka), `styles.css` (~2800), `engine.js`, `data/questions.js` (800 KB). Traži `grep`-om i čitaj raspone. `dist/` i `node_modules/` su isključeni čitanju (`.claude/settings.json`). Browser testove pokreći po dijelovima tijekom rada, a cijeli skup prije PR-a. Nakon završenog zadatka pokreni novu sesiju (`/clear`) umjesto da nastavljaš dugi razgovor.

## Sadržaj pitanja

Nova pitanja o aktualnim događajima i pop kulturi (godine 2025. i dalje) prije dodavanja provjeri web-pretragom; ne oslanjaj se na pamćenje. Tekstovi ne smiju biti duži od najdužih postojećih u istom popisu (raspored na mobitelu). Alati za reviziju (duplikati, curenje odgovora) nisu u repozitoriju; barem pokreni `node --test tests/*.test.cjs`.

## Čekanje na CI i spajanje (stalna uputa korisnika, 5. 12. 2026.)

Ne čekaj beskonačno. Prije nego počneš čekati CI:
- Provjeri `gh api repos/mateok51/mozgalica/pulls/N --jq .mergeable_state`. Ako je `dirty`, CI se ne pokreće: odmah spoji `origin/main` u granu (nakon squash spajanja razilaze se i konflikt je obično samo oznaka verzije u `sw.js` i `app.js`), pokreni testove i pushaj.
- Nakon pusha provjeri unutar 60 s da su `test`, `browser`, `webkit` i `cloud` stvarno krenuli (`check-runs` za puni SHA). Ako nisu, traži uzrok umjesto da čekaš.
- Monitor mora imati rok i izaći i kad nema napretka (nema provjera, `dirty`, neuspjeh), ne samo kad sve završi. Ako se ništa ne događa, javi korisniku što si našao.

## Dnevna tura i ljestvica (od v136)

- Klijent `daily.js` (mode `daily` u `app.js`); server `server/daily.mjs` (Durable Object `DailyBoard`, binding `DAILY`, migracija `v2`, SQLite tablice `players` i `runs`), rute `POST /api/daily/(state|name|start|clue|guess|answer|board|forget|invite|peek|join|unfriend)`. Testovi: `server/tests/daily.test.mjs`, `tests/daily.test.cjs`, `tests/browser-daily.cjs` (lažni server iz iste jezgre, i u WebKit matrici, zaseban dio jer traje ~9 min).
- Server daje zadatke bez odgovora, mjeri vrijeme (uz 3,5 s tolerancije), ocjenjuje i vodi seriju; jedan pokušaj po igraču i danu. Igrač je tajni ključ iz `localStorage` (`mz_daily_sec`, na serveru samo SHA-256) i nadimak (2–16 znakova, filtar psovki, ne mora biti jedinstven). IP se ne sprema. „Obriši moje podatke” briše igrača, ture, prijateljstva i pozivnicu.
- Privatnost ljestvice (od v160): nadimke vide samo prijatelji iz „Moje krčme” (pozivnica: kod od 8 znakova ili poveznica `#krcma-KOD`, prijateljstvo je uzajamno, najviše 50, 20 pogrešnih kodova dnevno). Prema svima ostalima igrač vidi samo svoj položaj (danas, tjedan, ukupno), bez ukupnog broja igrača. Postotak po zadatku („X % je ovo znalo”) broji i nedovršene ture, pokazuje se tek od 20 igrača i zaokružen je na 5. Titule krčme (Šegrt 0 … Legenda krčme 1200) računaju se iz ukupnih bodova (`TITLES` u `server/daily.mjs` i `daily.js`, moraju biti jednaki). Nove tablice (`friends`, `invites`, `joinfails`) nastaju s `CREATE TABLE IF NOT EXISTS`, bez nove migracije. Stari igrači zadržavaju `key` iz vremena jedinstvenih nadimaka; novi i preimenovani imaju `key = id`.
- GitHub Pages nema servera: klijent zove `https://trivia-tavern.chaos-ballad.workers.dev` (u CSP `connect-src` u `index.html`; Worker dopušta podrijetlo iz `ALLOWED_ORIGINS`). Tura zato treba internet.
- Rasporeda s odgovorima nema u repozitoriju (od v156). Server složi turu kad je prvi put zatraži (`server/daily-gen.mjs`, `crypto.getRandomValues`) i spremi je u tablicu `days` u `DailyBoard`; svi igrači dobiju isto, a složeni dan se nikad ne mijenja. Ture #1 i #2 (već objavljene) su u `server/daily-fixed.json`. Pitanja Worker predaje iz `generated/engine.mjs` (`DATA`). Prednost ima sadržaj koji još nije bio, a kad ponestane, onaj koji je najdavnije bio. Ručno produživanje nije potrebno. `START` (6. 12. 2026.) se ne smije mijenjati. Stari javni raspored (210 dana) ostaje u povijesti Gita i više se ne koristi.
- Pripremljene ture (od v163): tura za dan n je tajna Workera `DAILY_DAY_<n>` (JSON, 5 zadataka u formatu iz `server/daily-fixed.json`; zadnje je pitanje za krunu). Odgovori nisu u repozitoriju. Server je čita samo dok dan još nije složen (`planDay` u `server/daily.mjs` provjerava oblik; neispravna se preskače i dan se složi iz baze), pa je treba postaviti prije ponoći (po zagrebačkom vremenu) dana n. Postavljanje: JSON u datoteci izvan repozitorija (scratchpad), `npx wrangler secret put DAILY_DAY_<n> --name trivia-tavern < datoteka`; to odmah objavljuje novu verziju Workera. Nacrt korisnik pregleda prije postavljanja. Ako `secret put` javi da najnovija verzija nije objavljena (push grane stvara verziju za pregled), svaku turu dodaj s `npx wrangler versions secret put DAILY_DAY_<n> --name trivia-tavern < datoteka`, provjeri `versions view` (kod iz istog commita kao `main`) i objavi jednom: `npx wrangler versions deploy <id>@100% --name trivia-tavern --yes`. Aktualne činjenice provjeri web-pretragom.
- Ograničenje: repozitorij i `data/questions.js` su javni, pa igrač može potražiti odgovor dok teče vrijeme. Server sprječava lažne rezultate, ponavljanje, varanje s vremenom i tragovima, ali ne to.
- Krčmareva procjena u običnoj partiji (od v207): jedno pitanje po rundi, jedan odgovor bez pomoći, bodovi po blizini (najbliži +300, drugi +200, treći +100, `NUM_RANK` u `engine.js`; jednaka udaljenost dijeli mjesto); otkrivanje pokazuje točan broj i poredak (na mobitelu prva tri i moj redak). Test: `tests/num-games.test.cjs`.
- Krčmareva procjena u dnevnoj turi (od v199, prije i u običnoj partiji): 3 pokušaja, nakon svakog server javlja smjer (⬆️⬇️) i blizinu (🎯 ±2 god. ili 5 %, 🔥 ±5 god. ili 15 %, 🌡️ ±20 god. ili 50 %, inače 🧊); `NUM_HEAT` mora biti isti u `engine.js` i `server/daily.mjs` (provjerava `server/tests/daily.test.mjs`). U dnevnoj turi je četvrti logički zadatak (`['link','ulj','order','num'][(n-1)%4]`, naizmjence godine i brojevi), 30 s, akcija `guess`, pokušaji u tablici `guesses` (`CREATE TABLE IF NOT EXISTS`); bodovi 2 za pogodak, 1 ako je zadnji pokušaj 🔥. Prijedlog dana (`DAILY_DAY_<n>`) može imati i `{ k:'num', nk:'god'|'est', t, u, a }`.
- Duh prijatelja (od v200): na uvodu igrač bira prijatelja iz Moje krčme koji je današnju turu već završio (zadano najbliži na tjednoj ljestvici; `start` s `gh` = oznaka prijatelja, samo prije prvog zadatka). Prijateljev odgovor (`last.gh`: odabir, bodovi, vrijeme, tragovi ili parovi) server šalje tek u odgovoru na moj zaključani odgovor, a njegov rezultat (`v.gh.res`) tek kad je moja tura gotova. Odabiri su u tablici `picks` (`CREATE TABLE IF NOT EXISTS`, JSON `{ gh, p: { i: { a, cl, ms } } }`), brišu se s „Obriši moje podatke” i nakon 7 dana. Pozivnica nosi samo „Dvoboj za šankom X:Y”, bez prijateljeva imena. Bodovi se ne mijenjaju.
- Bez novog sadržaja ture se počnu ponavljati: „Tko sam ja?” ima najmanje zapisa (jedan svaki drugi dan); logički zadatak se od v203 vrti u krugu od pet dana (`['link','ulj','order','num','sv'][(n-1)%5]`, procjena naizmjence `Math.floor((n-1)/5)%2`).

## Oklada publike i Redatelj prema živim igračima (od v202)

- Izazov vođi: dok traje najava (`duelIntro`, `cfg.duelBet` = 5,5 s kad ima publike, inače `cfg.duelIntro`), igrači izvan dvoboja jednom biraju pobjednika (`setInput` s `{ o: pid }`). Pogodak donosi `cfg.kr.crowdBonus` (150) u `scoreRope`; neriješeno ne donosi ništa, a bodovi ne dolaze od dvojice u dvoboju. Botovi u publici biraju nasumce. Pogled: `du.bet`, `du.fa`/`du.fb` (tko je za koga, javno), `du.cw` (tko je pogodio). Test: `tests/rope-flow.test.cjs`.
- Uljez i Što misli većina igraju se tek s `cfg.crowdMin` (4) živih igrača; botovi se ne broje. S manje igrača Redatelj (`sgdPlan`) množi težine `cfg.sgd.small` (Tko sam ja?, Procjena, Koje godine?, Više ili manje ×2). Test: `tests/director-crowd.test.cjs`.
- TV ekrani izazova vođi (najava, konop, rezultat) su u drvenom okviru `ui/frame3` (`.du-tvp`), bez tamnog vela trenutka.
- iPhone, uski stupac (v202): `fitScreen` širinu uzima iz rasporeda stranice (`documentElement.clientWidth`); sumnjivo malu širinu `visualViewport` zanemari i ponovi mjerenje, `ResizeObserver` na stranici ponovno mjeri, a `#app.phone` ima `min-width: min(100%, 300px)`. Prije je jedan trenutak s pogrešnom širinom (npr. aplikacija s početnog zaslona pri povratku iz pozadine) ostavio ekran na ~120 px do sljedećeg `resize`.
- Regresijski test za to: `tests/browser-viewport-glitch.cjs` (početni ekran, izbornici i prozori postavki, Otvori sobu, Igraj sam, predvorje igrača i domaćina s pozivnicom, postavkama igre, kategorijama i mini igrama, spajanje, izbornik u igri s potvrdom izlaza, prekid veze s pomoći, svi ekrani partije na mobitelu, cijela dnevna tura; bez ispravka iz v202 pada na svakom od njih; i u WebKit matrici, zaseban dio jer traje ~9 min) i `tests/browser-viewport-glitch-tv.cjs` (isti ekrani partije na TV-u na mobitelu položeno 844×390 i na najmanjem mobitelu 320×568), zajednički dio `tests/viewport-glitch-lib.cjs`. Na svakom ekranu `visualViewport` na trenutak javi 150 px širine ili 120 px visine pa se vrati bez događaja; ekran mora ostati širok barem ~300 px i vratiti se na punu širinu i isto mjerilo. Stanja partije dolaze iz jezgre (`_endPhase` kroz zadani plan sa svih 10 mini igara (svitak i nakon prvog i drugog pečata), Tko sam ja?, emojijem, izazovom vođi s okladom, piramidom; prijestolje kratkom partijom). Nova vrsta ekrana koja ne ide kroz `#app` i `fitScreen` mora dobiti vlastitu provjeru.
- `browser-daily` u WebKitu (stara nestabilnost): lokatori su kliktali kopiju stare scene ili prozora (`.scene-ghost-box`, `#modal-ghost`) dok blijedi. Svi lokatori u tom testu imaju prefiks `G` (`:not(.scene-ghost-box *):not(#modal-ghost *)`); novi testovi neka rade isto ili traže u `#app …`.
- `browser-daily` u WebKitu, druga stara nestabilnost (v199–v203, i na svakom pushu na `main`): WebKit za Linux (Playwright, WPE) sruši se u vlastitoj niti `ThreadedCompositor` (`segfault at 0 … in libWPEWebKit`, vidi se u `dmesg`). Playwright to javlja kao „Target page, context or browser has been closed”, a ponekad samo kao istek čekanja (klik visi 30 s). Nije do igre: pada jednako i bez zvuka (`AudioContext`), s `WEBKIT_DISABLE_COMPOSITING_MODE=1`, s `WEBKIT_SKIA_ENABLE_CPU_RENDERING=1` i s novim preglednikom za svaki kontekst. Test zato dijelove scenarija vrti kroz `step()`: nakon pada preglednika ili stranice (događaj `crash`/`disconnected` ili ta poruka) dio se ponovi u novom pregledniku, najviše 4 puta; neuspjela provjera bez pada i dalje odmah ruši test. Na pravom iPhoneu to nije viđeno (drugi WebKit, bez WPE).

## Zapečaćeni svitak (od v203)

- Vlastita igra (ne preslika postojeće): rečenica s dvije ugniježđene zagrade `A [B [C] D] E?`. Igrač otvara pečate iznutra prema van: za najdublju zagradu bira 1 od 4, njezin tekst zamijeni se točnim odgovorom sloja (`r`), zadnji sloj je cijelo pitanje. Odgovor sloja igrač dobiva tek nakon svog odabira, pa se svitak odmotava i kad pogriješi.
- Sadržaj: `DATA.svitak` u `data/questions.js` (`{ t, l: [{ o, a, r }, { o, a, r }, { o, a }] }`, `a` je indeks, odgovori se miješaju na serveru). Oblik provjerava `tests/svitak.test.cjs` (zagrade, 3 sloja, 4 različita odgovora, duljine do 30 znakova, tekst do 140). Zamjena teksta: `svStage` u `engine.js` i `server/daily.mjs` (moraju raditi isto); otvoreni dio je u `{ }`, zatvoreni u `[ ]`.
- Obična partija: faza `svitak`/`svitakReveal`, 45 s, unos `{ i: sloj, c: 0–3 }` vraća `'fb'` do trećeg sloja, botovi šalju `{ r: [c0, c1, c2] }`. Bodovi 100/150/250 + 100 za sva tri (najviše 600). Priv `svF` (`i`, `t`, `o`, `h: [[odabir, točno, točan tekst]]`); javni pogled tijekom igre samo zapečaćena rečenica. Redatelj: skupina `know`, u `sgd.small` ×2.
- Slike: `ui/ic-seal.webp` (ikona igre), `ui/seal-red.webp` (zatvoren pečat), `ui/seal-broken.webp` (otvoren; složen iz `seal-red` da amblem bude isti), `ui/scroll-rod.webp` (štapovi iznad i ispod pergamenta, `border-image` s kapama od 110 px). Sve su u predmemoriji `sw.js`. Lom pečata svira `crack`.
- Dnevna tura: zadatak `k: 'sv'`, 45 s, akcija `guess` s `{ i, g: 0–3 }` po sloju (spremljeno u `guesses`), ocjena 2 za tri točna, 1 za dva; istek vremena boduje otvorene pečate. Pripremljena tura može imati `{ k:'sv', src, t, l }` (provjera `validTask`). Dijeljenje dodaje `📜 Svitak: ✅❌✅`.

## TV u stilu mobitela (od v203)

- Pozadina TV-a je zid od dasaka kao na mobitelu: `ui/bg-tv.webp` i prigodne `ui/bg-tv-<sezona>.webp` (u `EXTRA` u `sw.js`). Složene su iz `ui/bg-tavern*.webp` (odsječci dasaka između fuga; donja traka s ukrasima zrcaljena od sredine, pa nijedan ukras nije prerezan). Stara slika krčme `ui/bg-l.webp` je uklonjena. Prava naslikana 1920×1080 verzija može zamijeniti složenu pod istim imenom.
- Jedno odbrojavanje: broj u krugu (`.ring`) u zaglavlju; traka `.timer` na TV-u se ne prikazuje (`#app.tv > .timer`).
- Zaglavlje je daska od ruba do ruba (`hdr-top`/`hdr-plain`, kao na mobitelu), sadržaj je stupac najviše 1180 px u sredini, a likovi (`.lineup`, pozornica moći `.cast-row`) stoje na polici `ui/shelf.webp`, imena i bodovi na njezinu rubu. `fitScreen` na TV-u postavlja `min-height`, pa je polica uvijek na dnu, a sadržaj između zaglavlja i police okomito u sredini.
- Provjera izgleda: snimke svih TV ekrana iz stanja jezgre na 1920×1080 i 1280×720 (alat u scratchpadu, nije u repozitoriju), uz `tests/browser-viewport-glitch-tv.cjs`.

## Tablet i računalo (od v206)

- Ekran mobitela (`#app.phone`) se na tabletu i računalu (`innerWidth >= 700`, `innerHeight >= 600`) poveća koliko stane, najviše 1,7× (`fitScreen`, klasa `.up`; zaglavlje, odbrojavanje, polica i tipke tada rastu s ekranom, bez protu-zooma). Dnevna tura zadržava svoje povećanje (do 1,45×, od 900 px).
- Položeni tablet i računalo (`wideQ()`: širina ≥ 1000, visina ≥ 600, širina > 1,2 × visina): `questionPhone` doda omotače `.q-main > .q-l / .q-r`, a `fitScreen` klasu `.two-col` (stupac 1040 px, najviše 1,35×): pitanje lijevo, odgovori i natpis desno, polica u sredini. Na mobitelu omotača nema (i kad postoje, `display: contents`).
- `fitGuard` uspoređuje u pikselima zaslona (`clientHeight × zoom` kad je zoom > 1); prije je povećan ekran dobivao `fit-scroll` i odrezano zaglavlje.
- Položeni tablet i računalo imaju zid od dasaka kao TV (`ui/bg-tv.webp`); `ui/bg-desk.webp` je uklonjen. Započni igru na niskom širokom ekranu je najviše 340 px u sredini.
- Provjera: `tests/browser-wide-screens.cjs` (Chromium), snimke `tools/wide-shots.cjs` i skill `tablet-desktop`.

## Sitnice v207

- Legende (`buildLegends` u `engine.js`): uvod, rečenice događaja, kruna i završetak biraju se nasumce iz više varijanti.
- Power Pick bota: animacija i zvuk `pick` samo jednom po odabiru (`ppSeen` u `app.js`, ključ igrač + kategorije), i kad se faza promijeni.
- Natrag na početnom ekranu (preglednik i PWA) otvara „Izaći iz igre?” (`openExitConfirm`); Natrag iz Otvori sobu i Pridruži se vraća na izbornik Igraj (`homeReturn`). APK ima vlastitu potvrdu (`MainActivity`).
- `focusout` poništava zapamćeno mjerilo (`resetViewportFit`) samo nakon polja za unos: tipka koja se nakon dodira onemogući (Nastavi na ploči) gubila je fokus, pa je ploča nakon klika narasla.
- Prazna polica na otkrivanju (`.bar-row.rv-hold`) ostaje vidljiva; `shelf-off` dobiva samo kad bi daska bila preko tipke (`.kr-go`, `.win-cta`, `.kr-wait`, `.actions .btn`; `shelfClear` u `fitScreen`, od v208). U v207 se skrivala čim je sadržaj došao do nje, pa je nestajala na gotovo svakom otkrivanju.

## Sitnice v208

- Izlaz iz igre (zamijenjeno u v209, vidi niže): „Izađi” u prozoru vraćao je na donji zapis i tražio još jedan „natrag”.
- Ploča bodova: značke (ulog, niz, kockica, utjeha) su u retku s dobitkom (`.gain.has-b`), ne u trećem retku ispod imena; redak ostaje u dvije linije unutar daske.
- Izazov vođi (`krChallenge`, `.pk-inv.kr-ch`): drveni okvir `ui/set-panel.webp` kao prozori igre umjesto tamnocrvene kartice.
- Snimke za provjeru: `tools/wide-shots.cjs` (`plocaZnacke`, `plocaIzazov`, `plocaTron`, `procjenaRez`, `procjenaTv`; drugi argument je popis zaslona odvojen zarezom).

## Sitnice v209

- Izlaz s početnog ekrana (preglednik i PWA): bez prozora „Izaći iz igre?”, jer se igra ne može zatvoriti iz koda, pa bi potvrda svejedno tražila još jedan „natrag”. Prvi „natrag” pokaže „Pritisni natrag još jednom za izlaz” (`exitHint` u `BACK`, stranica ostaje na `mzBase` bez čuvara), drugi odmah izlazi; nakon 2,6 s čuvar se vraća. APK i dalje ima vlastitu potvrdu (`MainActivity`), koja izlazi odmah. Test: `tests/browser-game-menu.cjs`.
- Izazov vođi (`krChallenge`): kratka kartica (naslov, „A → B”, dvije pločice s ulogom: izazivaču Pobjeda/Poraz, ostalima Izazivač/Vođa); pravila konopa objašnjava najava dvoboja. Dok izazivač odlučuje, Nastavi nema (prije je nevidljiva tipka držala mjesto i stiskala ploču), nakon odluke gumbi nestaju. Ploča u `mb-scroll` ima visinu od cijelih redaka i pomiče se po retku (`__pitch` u `fitScreen`). Protu-zoom kartice je najviše 1,15 (`.phone .kr-card`), inače se na malom mobitelu ekran smanjivao do najmanjeg mjerila. Snimke: `tools/wide-shots.cjs` `plocaIzazov`, `plocaIzazovDa`, `plocaIzazovCeka`.
- Ploča bodova: redak sa značkama (`.gain.has-b`) ima bodove gore uz ime, a dobitak i značke cijelom širinom donjeg reda (prije su se „S dna na vrh” i ulog rezali na stupcu bodova).
- Natpis kategorije na mobitelu: skriveni broj odbrojavanja (`#tnum`) je izvan toka, pa se natpis ne pomiče dok se broj mijenja ili nestane.
- Isto pitanje zadržava mjerilo i dok je otvoreno (`questionFit` vrijedi za `question` i `reveal`; smije se samo smanjiti): odgovori su rasli kad bi nestao natpis „Brže = više bodova!”.
- Odabir moći i mete: bez police s likovima.
- Otkrivanje mini igre (`chalReveal`, Što misli većina, Poveži/Razvrstaj): ploča bodova u istim drvenim retcima kao nakon pitanja (`.rv-b.mg-b`, bez odgođenog ulaska). Zapečaćeni svitak: retci s brojem, točnim odgovorom, tragom u jednom retku i mojim ishodom (✓ +bodovi / ✗) svijetlim slovima.
- Polica na mobitelu (bez `.up`/`.two-col`) podignuta 34 px iznad svijeća donjeg ukrasa (klasa `shelf-up`; od v210 ovisi samo o visini ekrana, vidi niže) i ima meku sjenu na zidu ispod daske.
- `tools/wide-shots.cjs`: `WAIT=<ms>` (čekanje prije snimke, zadano 900), zasloni `plocaSdna`, `svitakRez`.


## Sitnice v210

- Polica na mobitelu stoji na istom mjestu cijelu partiju: `shelf-up` (podignuta 34 px iznad svijeća) ovisi samo o visini ekrana (`available >= 720` u `fitScreen`), ne o sadržaju. U v209 se odlučivala po sadržaju, pa je polica skakala na pitanju, dok likovi hodaju i na otkrivanju. Provjera: `tools/wide-shots.cjs` zaslon `otkrivanjeHod` s `PROBE` na `#app > .bar-row`.
- Otkrivanje pitanja: prazna polica (`.bar-row.rv-hold::before`) nestane zajedno s odgovorima, kad dođe ploča bodova (`rvOut`, isti `--el`/`--rvo` kao `.rv-a`, postavljeni u `barRow`).
- Ploča bodova: od Krčmarovih komentara ostaju samo vatrica za niz (🔥×3/×5) i rival (⚔️); Novi vođa, Odbijanac i ostali komentari nemaju značku (`moBadge`), a nema ni retka „Novo vodstvo” ispod ploče na mobitelu. Bodovi izvan dobitka imaju samo ikonu (`pxBadge` u `miniBoard`, klasa `.pxb`): utjeha `ui/pwm-utjeha`, oklada `ui/pwm-oklada` (neuspjela siva), ulog prijestolja `ui/ic-dice` (zeleni ili crveni rub); dodir otvori `#moNotice` s objašnjenjem i brojem bodova. Klasa za dobiveni ulog je `won`, ne `pos` (`.rank-row .pos` je medalja mjesta). Snimka: `tools/wide-shots.cjs` `plocaSve`.
- „Brže = više bodova!” nije više ispod odgovora na mobitelu (`.phone .waiting.q-hint` skriven); napomena je u podnaslovu najave prve runde (`ANN_SUB['Runda 1']`).

## Sitnice v211

- Polica na mobitelu (bez `.up`/`.two-col`) je podignuta na svakoj visini ekrana (`shelf-up` bez uvjeta `available >= 720` iz v210, koji na Androidu 412×827 kao aplikaciji s početnog zaslona nije vrijedio, pa je daska stajala na svijećama) i stoji u sredini (`padding` 40 px s obje strane; prije pomaknuta ulijevo zbog tipke zvuka, koja je sada ispod nje). Snimke: `tools/wide-shots.cjs` veličina `mobitel-pwa` (412×827).
- Svijeće na mobitelu trepere: `ui/candle-glow-a.webp` (velika lijeva i desna) i `ui/candle-glow-b.webp` (mala lijeva) u `.candles` (u `index.html` prije `#app`), ista geometrija kao `bg-tavern*` (`center bottom / cover`), nepravilna `opacity` animacija; bez animacije uz smanjeno kretanje. Plamenovi su na istom mjestu u svim sezonskim pozadinama.
- Prijelazi ekrana brži: `OUT` 170 ms, `IN` 120 ms (`SCENE`), isto u `sceneOut`/`sceneBgOut`/`sceneIn`. `tools/scene-ghost.cjs` prati izbornike od v207 (Natrag iz Pridruži se i Nova igra vodi na Igraj).
- Ikone na ploči (`pxBadge`) nose `data-xt`/`data-xs`, ne `data-t`: `[data-t]` su tipke mete moći (`sendInput`), pa je dodir na novčić utjehe slao unos („Čekamo ostale…”).
- Poruka nakon odgovora (`.waiting[data-bk="qwait"]`, „Odgovor zaprimljen”, istek vremena, bombe) je na mobitelu (`questionPhone`, bez `wideQ`) unutar `.q-area`, apsolutno ispod odgovora, izvan toka. Prije je odgovor mijenjao mjerilo (412×827: 1 → 0,94) ili spuštao policu za 10–15 px. Provjera: mjerilo, položaj odgovora i police prije i nakon odgovora jednaki (demo, 412×827, 390×664, 360×640). Poznato, nije popravljeno: s retkom pojačanja (`.buffs`, npr. ×2, Štit) pitanje i otkrivanje nisu iste visine, pa se na otkrivanju sadržaj pomakne.

## Sitnice v212

- Otkrivanje pitanja na mobitelu ima isti raspored kao pitanje: razmak u `.rv.wheel > .rv-a` je `inherit` od `#app` (prije `--question-gap` 16 px, a `#app` na visinama 700–820 px 8–10 px, pa su odgovori skočili 6 px dolje), a redak pojačanja i napada (`.buffs`, `hit`) ostaje i na otkrivanju (`qExtra` u `app.js`, ključ je tekst pitanja; `L` se briše na svakom koraku).
- Kopija stare scene (`SCENE`, prijelaz) dobiva klase koje postavlja `fitScreen` (`SCENE.sync()` u `finish`): prije je uzimala klase iz trenutka crtanja, bez `shelf-up`, pa je polica u kopiji stajala 34 px niže i prijelaz pitanje → otkrivanje skakao (scene-ghost 6,9 %, sad 0 skokova na 412×815, 390×664, 360×640).
- Pitanje → otkrivanje na mobitelu (bez `.up`/`.two-col`) ide bez novog prijelaza: `CONT['p:question>p:reveal']` (funkcija s klasama stare scene), bez duha i bez ulaznih animacija; pitanje, odgovori i polica ostaju na mjestu. Neodabrani odgovori bili su zatamnjeni, a moj zlatno obrubljen: to se vraća WAAPI animacijom od 420 ms samo s `opacity` i `box-shadow` (animacija `filter` s `currentTime` rušila je WebKit WPE u `browser-game-ui`, 5 od 6 pokretanja) (`undimRv`, nastavlja se i nakon ponovnog crtanja). Snimke s lažnim satom (`page.clock`) animacije ne zaustavljaju: za provjeru čitaj `getComputedStyle(...).filter`, ne snimku.
- Ploča bodova (`.mboard`) se skraćuje na cijele retke samo kad ekranu nedostaje više od 6 % visine; manji manjak rješava malo smanjenje mjerila. Prije je manjak od nekoliko piksela sakrio cijeli redak (npr. vođu nakon Krčmareve procjene na 412×827).
- Ekran pobjednika: imena na postoljima (`.wp-n span`) smanje slova da stanu (`shrinkFit`, do 55 %), tek onda trotočje; prije je „MAR…” bilo odrezano već na pet slova.
- `tools/wide-shots.cjs`: zasloni `upute`, `pobjednik`, `pobjednikImena`, `procjenaJa4Bez`.

## Sitnice v213

- Neprekinuti prijelazi (`CONT` u `SCENE`, funkcija prima klase stare scene i novi HTML) i za finale piramide i Što misli većina. Popis kandidata: mjerenje promjene ekrana po prijelazu kroz demo i kroz sva stanja jezgre (alat u scratchpadu); većina ostalih prijelaza ide između stvarno različitih ekrana, a dijelovi koji su isti na oba (naslov, zaglavlje) pretope se nevidljivo.
- Finale piramide (`fq` → `fr`, 16 puta po finalu): rezultat ima isti raspored kao pitanje (spent timer, isti vrh `finExtra.top` sa stepenicom ili krunom, pitanje, odgovori `.p-opts.two.fin2` kao `rv-ok`/`rv-bad`, poruka na mjestu potvrde), sve u `.rv.fin-rv > .rv-a`; piramida (`rv-b`) dolazi kasnije kao prije. Ulazne animacije u `rv-a` su isključene (klasa `fresh` se vraća nakon crtanja). Polica (s TV-om) je i na `fr`. Na niskom ekranu odgovori na rezultatu imaju isto ograničenje od 32svh kao na pitanju. `questionFit` vrijedi i za `fq`/`fr`.
- Što misli većina (`maj` → `majReveal`), osim zadnjeg pitanja (tamo dolazi ploča bodova): isti naslov, podnaslov, pitanje i odgovori (`.mg-maj.mj-same`, `.p-opts.mj-opts`, bez `rv-opts` jer ta klasa mijenja razmak i visinu), dodaju se broj glasova, oznaka većine i poruka.
- Nakon neprekinutog prijelaza ekran zadržava mjerilo prethodnog (`contZoom`, smije se samo smanjiti ako sadržaj stvarno ne stane).
- Provjera: položaji naslova, pitanja i odgovora prije i odmah nakon prijelaza jednaki na 412×827, 390×664, 360×640 i 320×568 (piramida i sa TV-om, 20 pitanja), bez duha.
- Prijava „likovi promijene položaj prije hoda na otkrivanju” nije ponovljena (demo i prava soba na Workeru, Chromium i WebKit, 390×664 i 412×827: likovi kreću točno s mjesta na polici).

## Sitnice v214

- Jednaki bodovi dijele mjesto: ploča bodova (`miniBoard`) i ploča na ekranu pobjednika daju isti broj i istu medalju igračima s istim rezultatom (prije su tri igrača s 0 b dobila srebro, broncu i „4.”). Medalje i pergamentni retci idu po klasama `rk-m`/`rk1`–`rk3` (`rkCls`), ne po `:nth-child`. Pobjednik je uvijek 1. (i kad je odlučio ždrijeb ili prijestolje). Postolje (`win-pod`) i dalje stavlja igrače redom. Snimke: `tools/wide-shots.cjs` `plocaIsti`, `pobjednikIsti`.
- Izazov vođi, rezultat: „X ruši vođu! +300” bez „od <ime>” (ime nije bilo u genitivu); tko je koliko izgubio piše u retku ispod.
- Točan poredak: vrijednost (npr. 1033 m) stoji uz desni rub retka, ne zalijepljena uz naziv. Snimka: `poredakRez`.
- Otkrivanje mini igre s rješenjem (Poredaj, Poveži, Razvrstaj, Procjena, Svitak, Uljez) na mobitelu bez TV-a ide u dva koraka kao otkrivanje pitanja (`mgSplit`, `.rv.mg-rv`, `--rvo` = `MG_RVO` 2200 ms): prvo samo rješenje preko cijelog ekrana i kratki redak „Točno X od 4 · +N” (`mgSum`), nakon ~3,8 s rezultat i ploča bodova (`revBoard(d, el, MG_RVO)`, brojanje bodova kreće tek tada). Prije su rješenje, rezultat i ploča bili na jednom ekranu, pa se od rješenja vidjelo 2 od 4 retka. `solution-scroll` se primjenjuje samo kad je rješenje viši dio. Razvrstaj i dalje pokazuje samo moje promašaje; sve točno = „Sve kartice su u pravoj košari!”. S TV-om se ništa ne mijenja. Snimke: `poredakRez`, `poredakRezPloca`, `poveziRez`, `poveziRezPloca`, `razvrstajRez`.

## Sitnice v215

- „Odgovor zaprimljen” (i ostale poruke `.waiting[data-bk="qwait"]` ispod odgovora) na visokom pitanju (npr. sa slikom) padao je na glave likova na polici. `qwFit` u `fitScreen` uspoređuje poruku s vrhom likova (`.bar-row .character-frame`): ako se preklapaju, `#app.qw-pill` od poruke radi tamnu pločicu na donjem rubu zadnjeg odgovora (`--qwup` = razmak dna `.q-area` i zadnjeg `.p-opt`). Ako ni pločica ne stane iznad kape najvišeg lika (~17 % visine okvira), potvrda odgovora se skrije (`qw-hide`, samo `#answerReceipt`), jer kvačica ispod mog lika pokazuje isto. Snimka: `tools/wide-shots.cjs` `pitanjeSlikaOdg`, veličina `mobitel-android` (412×893).

## Novo u v216–v231 (drugi alat) i ispravci u v232

- **Runde:** `makePlan` daje naslove „Runda N · Podnaslov” i množitelj bodova (`G.rnd`, `G.rmult`: 1 / 1,25 / 1,5, u dugoj i 1,75). `hudRound` iz naslova uzima samo „Runda N/M”. U prvoj rundi samo `ROUND_BASIC_POWERS`. Niz točnih: +150 za treći, +250 od četvrtog (`p.stBonus`, uračunat u `gained`). Kraći sat: `RUSH_Q` 20/16/13 s. **Zadani plan (`o.plan`) u testovima sve to gasi** (`fixedPlan`), pa takvi testovi ne pokrivaju ova pravila.
- **Krčmarevi obrati** (`TWISTS`, `G.twAt`, `G.tw`): Munja, Pljačka, Čisto znanje, po jedan u rundi 2 i kasnije; postavke sobe `twists` i `rush`.
- **Nove moći:** Zrcalo (napad), Plesač (napad, ne u finalu), Tihi šapat (ne u finalu). Zamjena, Kratki fitilj i Dvoboj su uklonjeni.
- **v232, zbroj na otkrivanju:** prije + `g` + `ub` + `br` + `ob` + `tp` = `sc` za svakog igrača (`tests/bug-audit-v232.test.cjs`). `tp` je Pljačka (±250), `sb`/`sn` bonus i duljina niza (samo objašnjenje, već u `g`). Novi izvor bodova mora ući u taj zbroj, u `miniBoard`, `revBoard` i HUD.
- v232 ostalo: Zrcalo radi i u piramidi; Čisto znanje ne najavljuje „Slijede moći…”; obrat se najavi pri odabiru kategorije; kod kopije pljačka izvornik; botovi poštuju kraći sat; glazba se traži dok ne krene (prvi poziv prije dodira ne učini ništa); medalje 1–3 vraćene na čitljive (brojevi na 30 px) i tamniji retci ploče; rupa (`, ,`) u `EXTRA` u `sw.js`.
- **CI:** posao `changes` bira skupove po datotekama. `engine.js`, `sw.js`, `cloud-transport.js` i `data/questions.js` pokreću i browser i webkit; neuspjeh posla `changes` ruši zbirne provjere. Nova datoteka klijenta mora u popis.
- `diagnostics.js` `webVersion` diže se zajedno s `CACHE` i `home-ver`.
- Odluke korisnika (23. 12. 2026.): najava Izazova vođi bez publike traje 2,6 s i uvijek piše pravilo konopa i ulog; u Prijestolju smije pobijediti i igrač koji je izašao ako ima najviše bodova; Plesač miješa odgovore svake 2,4 s (`PLES_MS`).
