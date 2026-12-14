---
name: tablet-desktop
description: Izgled Trivia Taverna na tabletu i računalu (iPad uspravno i položeno, laptop, monitor), kad igrač igra u pregledniku umjesto na mobitelu. Koristi kad korisnik spominje tablet, iPad, laptop, računalo, desktop, veliki ekran, „na kompjuteru izgleda…”, širinu ili raspored na većem ekranu, i prije svake promjene u styles.css ili fitScreen koja utječe na mobitelski prikaz na širem ekranu. Ne koristi za TV prikaz domaćina (#app.tv), koji ima vlastita pravila u CLAUDE.md.
---

# Tablet i desktop

Mobitelski prikaz (`#app.phone`) danas se na svakom ekranu crta kao stupac širok najviše 520 px, a `fitScreen` ga smanji (`zoom`) da stane po visini. Na tabletu uspravno to ostavlja sitan tekst i prazan donji dio; na laptopu i monitoru uski stupac usred praznog drva. Ovaj skill je postupak za poboljšanje toga bez kvarenja mobitela.

Pravila su preuzeta i prilagođena iz javnih skillova `responsive-paradigms` (dembrandt), `responsive-craft` (kylezantos) i `responsive-design` (wshobson), pročitanih 14. 12. 2026.

## 1. Snimi stanje prije izmjene

```bash
CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/wide-shots.cjs <scratchpad>/prije
```

Sedam ekrana igre (početni, predvorje, glasanje, pitanje, bodovi, Poredaj, Procjena) na sedam veličina; `index.html` u izlaznoj mapi pokazuje sve odjednom. Veličine su vidljivi dio preglednika (bez traka):

| Oznaka | Veličina | Uređaj |
|---|---|---|
| mobitel | 390×664 | iPhone 13–15, referenca: ne smije se promijeniti |
| tablet-mali | 744×1059 | iPad mini uspravno |
| tablet-usp | 820×1106 | iPad Air uspravno |
| tablet-pol | 1180×746 | iPad Air položeno |
| laptop | 1366×657 | laptop 1366×768 |
| laptop-mac | 1440×789 | MacBook Air 13" |
| desktop | 1920×969 | monitor 1920×1080 |

Isti alat nakon izmjene u drugu mapu (`…/poslije`) i usporedi. Pogledaj snimke sam prije nego išta kažeš korisniku.

## 2. Tri načina rada, ne jedan raširen

- **Mobitel (< 768 px):** dodir, jedan stupac, glavna radnja na dnu na dohvat palca. Ovo je referenca i ne mijenja se usput: svaka izmjena za šire ekrane ide u `@media (min-width: …)` ili `@container`, nikad kao promjena osnovnog pravila.
- **Tablet (768–1180 px):** dodir, više mjesta. Dva stupca imaju smisla tek položeno (npr. pitanje i odgovori lijevo, ljestvica ili polica s likovima desno). Uspravno: jedan stupac, ali veći (širi stupac i veće mjerilo umjesto praznog donjeg dijela).
- **Računalo (> 1180 px):** miš i tipkovnica. Hover stanja, prečaci (npr. 1–4 ili A–D za odgovore, Enter za potvrdu), gušći raspored. Sadržaj ograniči na sigurnu širinu (do oko 1280 px), pozadina može ići do ruba.

Upute za unos (dodir ili tipke) biraj po `@media (hover: hover) and (pointer: fine)`, ne po širini.

## 3. Redoslijed alata (od najjednostavnijeg)

1. Fluidne vrijednosti: `clamp()` za razmake, veličine i tekst.
2. `@container` za elemente koji ovise o prostoru koji imaju (ploča bodova, kartice igrača, tipkovnica procjene).
3. `@media (min-width: …)` samo za promjene cijele stranice (broj stupaca, širina stupca u `fitScreen`).

Ako niži sloj riješi problem, stani.

## 4. Poznate zamke u ovom projektu

- **Prikvačeno na mobitelu, razvučeno na računalu.** „Započni igru” u predvorju na 1366×657 postaje traka preko cijele širine ekrana: ono što je na mobitelu prikvačeno na dno mora na širem ekranu ostati u širini stupca (ili prestati biti prikvačeno).
- **`fitScreen`** računa širinu (`phone ? 520 : 1600`) i mjerilo. Promjena širine stupca za tablet ili računalo ide ovdje i u CSS-u zajedno; provjeri i `tests/browser-viewport-glitch*.cjs` (stupac ne smije pasti ispod ~300 px ni kad preglednik kratko javi krivu širinu).
- **`zoom` mijenja mjerenja**: `getBoundingClientRect` vraća već uvećane vrijednosti; tekst se ne povećava zasebno.
- **Prijelazi ekrana** ostavljaju kopiju stare scene (`.scene-ghost-box`); nova pravila moraju vrijediti i za nju (kopirana `#app` pravila) ili se na prijelazu vidi skok.
- **`100vh`** na tabletu: koristi `dvh`/`svh` s `vh` zamjenom. `overflow: hidden` na pretku ubija `position: sticky`; `transform` na pretku mijenja `position: fixed`.
- **Polje za unos ispod 16 px** u Safariju zumira stranicu (iPad).
- **Rub ekrana**: `env(safe-area-inset-*)` i u položenom položaju.
- Isti elementi zadržavaju istu veličinu između ekrana (`AGENTS.md`); ne smanjuj font da bi stalo.

## 5. Odluke koje su korisnikove

Kad postoji više dobrih rješenja, pokaži 2–3 s posljedicama (snimke prije i poslije) i pitaj, umjesto da tiho odabereš:
- veći jedan stupac ili dva stupca na položenom tabletu i računalu;
- gdje ide polica s likovima kad ima mjesta sa strane;
- smiju li ukrasi (svijeće, kutovi s draperijom) rasti s ekranom ili ostaju iste veličine.

## 6. Provjera prije PR-a

- `tools/wide-shots.cjs` prije i poslije; mobitel 390×664 mora izgledati isto (usporedi snimke).
- Postojeći testovi: `tests/browser-wide-screens.cjs` (od v206: dva stupca, povećanje, zaglavlje, polica, Započni igru, pozadina), `tests/browser-phones.cjs`, `tests/browser-viewport-glitch.cjs`, `tests/browser-viewport-glitch-tv.cjs` (i WebKit ako su dirani `fitScreen` ili mjerila).
- Za svaku novu točku prijeloma test koji na toj veličini provjeri ono što se promijenilo (npr. širina stupca, da ništa nije šire od ekrana, da je glavna radnja vidljiva bez skrolanja). Test mora pasti na starom kodu.
- Polako „povuci” širinu od 390 do 1920 (npr. svakih 40 px) i traži preljev (`scrollWidth > clientWidth`) i preklapanje; imenovane veličine ne hvataju sve.
- U sažetku jasno: provjereno u Chromiumu i WebKitu, a ne na pravom iPadu ili računalu.
