---
name: nova-kategorija
description: Dodavanje nove kategorije pitanja u Trivia Tavern od početka do kraja (pitanja u data/questions.js, grupa srodnih kategorija, ilustracija na vratima, predmemorija service workera, testovi, verzija). Koristi kad korisnik traži novu kategoriju, temu ili seriju pitanja ("dodaj kategoriju X", "napravi pitanja o seriji Y", "jel gotova kategorija Z", "evo ikone za kategoriju"), i kad dodaje ili mijenja ilustraciju postojeće kategorije.
---

# Nova kategorija pitanja

Kategorija dodiruje pet mjesta u kodu. Ako se jedno preskoči, igra i dalje radi, ali kategorija nema ikonu, ne nudi se uz srodne ili ne radi bez mreže, pa testovi to ne moraju uhvatiti. Zato idi redom i na kraju prođi popis za provjeru.

Velike datoteke (`data/questions.js` 800 KB, `app.js`, `engine.js`) ne čitaj cijele: traži `grep -n` i čitaj raspone.

## 1. Pitanja (`data/questions.js`)

- Blok `"Naziv kategorije": [` s jednim JSON objektom po retku: `{"q": "…", "o": ["…", "…", "…", "…"], "a": 0}`. Opcije se miješaju u igri (engine i `server/daily-gen.mjs`), pa `a` smije biti uvijek 0. Ipak je bolje miješati položaj točnog odgovora, da datoteka ne otkriva odgovor na prvi pogled.
- Umetni blok uz srodnu kategoriju (npr. Prijatelji iza Serije).
- Cilj je oko 90 pitanja, da se kategorija ne ponavlja brzo.
- Tekstovi ne smiju biti dulji od najduljih postojećih u istom popisu, jer se inače raspored lomi na mobitelu.
- Činjenice o 2025. i kasnije, i pop kulturu, provjeri web-pretragom. Ne oslanjaj se na pamćenje.
- Nacrt drži u scratchpadu (npr. `kategorija.jsonl`), a u repozitorij ga unesi skriptom. Tako se lako ponovno promiješa i provjeri.
- Provjeri duplikate (isto pitanje, ista pitanja s drugim redoslijedom riječi) i da nijedna opcija ne ponavlja riječ iz pitanja tako da otkriva odgovor.

## 2. Grupa srodnih (`engine.js`, `CAT_GROUPS`)

Dodaj naziv u odgovarajuću grupu (npr. Film i TV), da se kategorija nudi zajedno sa srodnima. `tests/category-offer.test.cjs` provjerava da svi nazivi u grupama postoje u `DATA.cats`.

## 3. Ilustracija na vratima

- Slug se računa funkcijom `catSlug` u `app.js` (mala slova, č/ć→c, đ→d, š→s, ž→z, razmaci u crticu). Primjer: „Hrvatski gradovi i otoci” → `hrvatski-gradovi-i-otoci`.
- Datoteka `ui/cat/<slug>.webp`: 400×400, RGBA s prozirnom pozadinom, WEBP oko q86. Ilustraciju korisnika obreži na neprozirni dio, smanji na širinu oko 396 px i centriraj, malo niže od sredine (pomak y oko +20).
- Korisnikove datoteke obrađuj u zasebnoj mapi u scratchpadu i pokreći Python s `-I`.
- Dodaj slug u skup `CAT_ILL` u `app.js` (uz srodnu kategoriju). Ako se datoteka zove drukčije od sluga (nova inačica slike), dodaj zapis u `CAT_FILE`.
- Zamjena slike smije zadržati ime: service worker pri novoj objavi provjeri svaku prenesenu sliku na serveru (ETag) i preuzme promijenjenu.
- Bez ilustracije vrata se crtaju bez slike. To je dopušteno, ali to jasno reci korisniku.

## 4. Service worker (`sw.js`)

Dodaj `'./ui/cat/<slug>.webp'` u `EXTRA`. `tests/offline.test.cjs` pada ako je datoteka u `ui/`, a nije na popisu, ili je na popisu dvaput.

## 5. Verzija

Podigni oznaku `home-ver">vNNN` u `app.js` i `mozgalica-vNNN` u `sw.js` na isti broj (`tests/version.test.cjs`).

## Provjera prije PR-a

1. `node --test tests/*.test.cjs`, `npm run build`, `npm run test:server`.
2. Snimka ekrana za glasanje s novom kategorijom na vratima (390×844, `deviceScaleFactor: 2`). Izgradi stanje kao `tests/browser-usability.cjs` (`state('vote')` s `cats: ['Nova', …]`, `localStorage mz_pid = 'one'`), pa pogledaj snimku: slika je centrirana, naziv stane na ploču i ne prelazi rub.
3. Cijeli skup browser testova, i broji rezultate (OK/PAD po skripti), ne samo zadnji redak.
4. Zatim objava: skill `objava`.

Kratko korisniku: koliko pitanja, u kojoj grupi, ima li ilustraciju i što nije provjereno (npr. činjenice koje nisu provjerene pretragom).
