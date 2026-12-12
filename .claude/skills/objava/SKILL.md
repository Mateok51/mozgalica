---
name: objava
description: Postupak objave Trivia Taverna u produkciju: lokalni testovi, verzija, PR, ograničeno čekanje na CI, spajanje u main tek uz izričito odobrenje korisnika za tu objavu, i provjera objave na Cloudflare Workeru. Koristi uvijek kad je izmjena gotova i treba PR ili objava ("objavi", "može, objavi", "spoji", "pusti u produkciju", "napravi PR"), i kad korisnik odobri objavu koju si predložio.
---

# Objava

Spajanje u `main` automatski objavljuje produkciju (Cloudflare, oko 30–90 s nakon spajanja) i može prekinuti partiju koja je u tijeku. Zato se spaja samo kad je CI zelen i kad je korisnik odobrio baš tu objavu. Odobrenje za raniju objavu ne vrijedi za sljedeću. Detalji i ograničenja su u `CLAUDE.md` (odjeljak o objavi); ovaj skill je radni redoslijed.

## 1. Lokalno

1. `node --test tests/*.test.cjs`, `npm run build`, `npm run test:server`.
2. Cijeli skup browser testova (Chromium), zapisan po skripti:
   ```bash
   S=<scratchpad>/suite.txt; : > $S
   for f in tests/browser-*.cjs; do
     if CHROMIUM_PATH=/opt/pw-browsers/chromium timeout 400 node $f > <scratchpad>/log-$(basename $f).txt 2>&1
     then echo "OK $f" >> $S; else echo "PAD $f" >> $S; fi
   done
   echo OK: $(grep -c ^OK $S) / $(wc -l < $S); grep ^PAD $S
   ```
   Pokreni ga u pozadini s rokom od sat vremena. U pozadini `timeout` znači rok izvođenja, pa 10 minuta prekine skup. Javi broj OK/PAD; jedan previđeni PAD znači krivo izviješće. Ne mijenjaj kod dok skup radi, jer testovi čitaju datoteke uživo.
3. Za promjenu prikaza snimi i pogledaj ekran (390×664, 360×640, 375×553).
4. Nova provjera u testu mora pasti na starom kodu. Provjeri to u `git worktree` na `HEAD`, inače test ne dokazuje ništa.

## 2. Verzija, commit, PR

- `home-ver">vNNN` (`app.js`) i `mozgalica-vNNN` (`sw.js`) podignuti i jednaki.
- Commit na radnoj grani, s potpisima iz uputa sesije. Bez identifikatora modela.
- PR prema `main` (`gh api repos/mateok51/mozgalica/pulls -f head=<grana> -f base=main …`). Tijelo: Što, Provjere (brojevi testova), na kraju potpis iz uputa sesije.

## 3. CI, s rokom

1. Odmah: `gh api repos/mateok51/mozgalica/pulls/N --jq .mergeable_state`. Ako je `dirty`, spoji `origin/main` u granu (konflikt je obično samo oznaka verzije), testiraj i pushaj.
2. Unutar 60 s provjeri da su krenuli `test`, `browser-shards`, `webkit-shards`, `cloud` (`commits/<puni SHA>/check-runs?per_page=100`). Ako nisu, traži uzrok.
3. Čekaj petljom s rokom (npr. 40 × 15 s) koja izlazi i na neuspjeh. Nikad `sleep`; čekanje je `timeout 15 tail -f /dev/null`.
4. Crveni CI se ne zaobilazi. Ponovno pokretanje samo uz utvrđen uzrok: isti test pada i na `origin/main` (worktree). Poznato: WebKit `browser-daily` povremeno padne s „Target page… has been closed” i na mainu.

## 4. Pitaj za odobrenje

Kad su `test`, `browser`, `webkit` i `cloud` zeleni, sažmi što ulazi u objavu. Zadnji odlomak neka je samo pitanje, npr.:

> Objaviti v189 u produkciji (spajanje PR-a #122 u main)?

## 5. Nakon odobrenja

1. Provjeri da je glava PR-a još isti SHA i da je stanje `clean`.
2. `gh api -X PUT repos/mateok51/mozgalica/pulls/N/merge -f merge_method=squash -f sha=<puni SHA>`; zabilježi vrijeme (UTC).
3. Čekaj objavu najviše 3 minute, petljom na `app.js`:
   ```bash
   curl -s -H 'Cache-Control: no-cache' "https://trivia-tavern.chaos-ballad.workers.dev/app.js?x=$RANDOM$RANDOM" | grep -o 'home-ver">v[0-9]*'
   ```
4. Provjeri: `/api/health` vraća `{"ok":true,"protocol":1}`; `sw.js` (no-cache) sadrži `mozgalica-vNNN`; `/data/questions.js` vraća 404; nove datoteke (slike) vraćaju 200; jedan `npx wrangler deployments list --name trivia-tavern` pokazuje novu objavu. Češći upiti daju ograničenje (kod 971).
5. Ako objave nema nakon 3 minute, ne objavljuj ručno bez izričitog zahtjeva (postupak u `CLAUDE.md`, korak 6).
6. `git fetch origin main && git merge origin/main` u radnu granu i push.

## 6. Sažetak korisniku

Što je spojeno i objavljeno (verzija, vrijeme), koje provjere prolaze, da je partija u tijeku mogla biti prekinuta i što nije provjereno na pravim uređajima.
