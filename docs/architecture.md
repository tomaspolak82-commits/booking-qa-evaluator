# booking-qa-evaluator: architektura

Stav: 2026-12-19, schváleno Tomášem 2026-12-17 (po druhém názoru Codexu), doplněno o zkušební kola a o opravy po druhém názoru Gemini (`docs/second-opinion-2026-12-19.md`). Mění se jen podle oddílu „Změna“ níže. Body zadání P1–P13 a pravidla R1–R13 jsou v `docs/spec.md`.

Slepota: tento soubor neobsahuje konkrétní chyby, témata ani pokyn generátoru a nesmí je obsahovat nikdy.

## Jak kolo běží

Tři místa, každé s jedním úkolem:

1. **n8n** (Tomášův server): každých 15 minut jeden „tik“. Tik se podívá do své datové tabulky a rozhodne: nic, spustit kolo, zkontrolovat běžící kolo, spustit znovu po výpadku přípravy, ohlásit (hlídač 4 h od začátku posledního pokusu), poslat e-mail, zapsat souhrn na veřejnou stránku. Kolo je „na řadě“, když od začátku posledního kola uplynuly 3 dny a je po 3:00; když n8n v tu dobu neběží, spustí kolo první tik po návratu (P1, P7). Tlačítko v n8n nastaví „na řadě hned“ a zruší zastavení.
2. **Soukromé repo `booking-qa-evaluator-runs`**: obsahuje jen krátká volající workflow (`round.yml`, `model-trial.yml`, `model-check.yml`, `trial-score.yml`, `status.yml`, `critic.yml`, `disputes.yml`), která volají znovupoužitelná workflow z tohoto veřejného repa na pevném commitu, a záznamy: `rounds/<id>/` (detail), `ledger.json` (otisky, oblasti a zdůvodnění vyrobených chyb pro generátor), `summaries/<id>.json` a `summaries/disputes.json` (jediné, co čte n8n). Běh, logy a minuty patří soukromému repu.
3. **Toto veřejné repo**: veškerý kód (workflow volaná přes `workflow_call`, skripty kola, logika), export workflow n8n, veřejná stránka (GitHub Pages) a README.

### Kolo v Actions

Číslo kola přidělí n8n a předá ho jako vstup spolu s commitem sady, který při prvním pokusu kola zjistí (aktuální `main`); opakovaný pokus téhož kola dostane stejné číslo i stejný commit. Workflow má skupinu souběhu `round` (běží nejvýš jedno kolo, další čekají ve frontě díky `queue: max`) a první job nejdřív zkontroluje, jestli `rounds/<id>/` už nemá konečný výsledek; když ano, další joby se nespustí. Konečný výsledek (`verdict.json`) se zapíše, jen když už začal čistý běh jádra; selhání přípravy a `api_unavailable` zapíšou jen záznam pokusu `rounds/<id>/attempts/<n>.json`, takže opakování téhož kola projde a žádný test se neopakuje (R8). Kolo má pět jobů. `start` ověří vstupy, stáhne ze soukromého repa `verdict.json` a `prepared.json` svého kola, `ledger.json` a `model-trials/`, z konfigurace sady přečte commit aplikace jako text a vyrobí chyby kola (oddíl „Příprava chyb“); žádný kód sady ani aplikace nespouští, protože jeho token soukromé repo číst smí a jeden jeho krok má klíče. `keep` chyby uloží do soukromého repa dřív, než začne jakýkoli test, i když `start` potom selhal; pouští jen `runner/keep.mjs` a nic neinstaluje. Ve zkušebním kole nemá co ukládat a přeskočí se. `measure` je celé měření v jednom jobu, aby se instalace platila jednou; pouští kód sady a aplikace, proto nemá žádná oprávnění a soukromé repo vůbec nestahuje. Spustí se, jen když `start` i `keep` uspěly (ve zkušebním kole stačí `start`), a jen ve stejném pokusu běhu jako `start`, takže ani „Re-run failed jobs“ na GitHubu testy nezopakuje. `record` uloží záznam do soukromého repa: jen soubory ze seznamu v `runner/store.mjs`, verdikt, souhrn a použitou chybu znovu ověří proti uloženému `prepared.json` (poškozený nebo chybějící výsledek kola, které už začalo testy = konečný `infra_fail` bez souhrnu) a kolo s uloženým `verdict.json` nikdy nepřepíše. `log-check` (právo `actions: read`) běží i po kole bez testů, prohledá logy ostatních jobů na texty chyb, zdůvodnění, pokyn, klíče a zkušební značku a do svého logu napíše jen počet nálezů. Soukromé repo se stahuje z větve `main`, ne z commitu v době spuštění, jinak by kolo čekající ve frontě nevidělo výsledek předchozího. Krok 2 níže (výběr oblasti a generátor) potřebuje `ledger.json` a klíč k API, proto běží v jobu `start`, kde neběží žádný cizí kód; chybu tam ověří jen čtením a sestaví ji až `measure`. Když skript spadne až po začátku čistého běhu, kolo skončí `infra_fail` s konečným výsledkem, aby se žádný test neopakoval (R8). Ten se i se souhrnem zapíše už před čistým během a skutečný verdikt a souhrn je přepíšou, takže platí, i když GitHub job ukončí násilím; minuty předběžného souhrnu jsou horní mez (dosavadní čas a limity obou běhů), aby rozpočet útratu nepodhodnotil. Když zmizí celý runner, nenahraje se nic a kolo se smí pustit znovu. Každý běh jádra má vlastní časový limit (`LIMIT_MINUTES` v `runner/round.mjs`), stejně tak sestavení a start při kontrole chyb (`CHECK_MINUTES` v `runner/app-check.mjs`); limit jobu (145 minut) je delší než jejich součet. Když job spadne ještě před skriptem kola (stažení repa), nevznikne ani záznam pokusu; n8n to pozná z toho, že běh skončil chybou a kolo nemá souhrn. Kroky:

1. Stáhne toto repo na commitu, který mu předá volající workflow (stejný jako pin v `uses:`), sadu na předaném commitu a aplikaci na commitu, který má sada připnutý. Připraví prostředí vstupními skripty sady jako její workflow „E2E core“ (`scripts/ci/*`, `scripts/ci-setup-db.mjs`). Když příprava selže, kolo skončí `infra_fail` dřív, než běží jakýkoli test, a n8n ho smí spustit znovu (R8).
2. Vybere oblast podle `ledger.json` (R10), vybere model, zavolá generátor (`runner/generate.mjs`, přes OpenRouter, záložně přes Gemini API) a chybu ověří (změna kódu mimo komentáře a mezery, úplné zdůvodnění, model jiné řady potvrdí popsaný důsledek); nejvýš 3 pokusy (P3, P4, R5, R12). Aplikaci v tomto kroku jen čte jako text, sestavení s chybou zkouší až job `measure` (krok 3). Model, který neodpoví, se přeskočí a zeptá se další; není to pokus. Výpadek ani vadný klíč jedné služby kolo nezastaví (oddíl Technika). Celé kolo včetně opakování smí utratit nejvýš `roundUsd` (2 USD) a poslat nejvýš `roundCalls` (30) volání: před každým voláním se jeho nejvyšší možná cena porovná se zbytkem, model, který se nevejde, se přeskočí a zkusí se další. Když neodpoví žádný a aspoň jeden se nevešel, kolo skončí `budget_stop` a neopakuje se, protože by narazilo na stejný strop. Když neodpoví žádný z jiného důvodu, kolo skončí `api_unavailable`; žádný test do té doby neběžel, takže opakování kola žádný test neopakuje (R8).
3. Najde chybu k měření, ještě před testy (`runner/app-check.mjs`): sestaví a spustí čistou aplikaci, pak aplikaci s připravenými chybami po jedné do první, se kterou se sestaví a odpoví na `/api/health` (P4). Čistá aplikace se nesestaví: `baseline_build_fail`, i když žádná chyba není (R17). Nenastartuje, nebo se sestavení nestihne: selhání přípravy, o chybách to nic neříká. Žádná chyba nevyšla: `invalid`, když už kolo nemá další pokus, jinak končí bez výsledku (`no_bug` v `attempts/<n>.json`) a opakování vyrobí další. Po kontrole je aplikace zase čistá.
4. Čistý běh jádra skriptem sady `scripts/ci-run.mjs`. Sada si při každém běhu sama znovu sestaví aplikaci, znovu založí databázi a spustí server (`scripts/lib/run-suite.mjs`). Zelený je stav `ok` nebo `known_bug`; jiný stav kolo ukončí bez verdiktu (P2, R1). Vyrobená chyba se tím nepoužije, ale v `ledger.json` zůstane jako spotřebovaná (R5).
5. Použije chybu a druhý běh jádra stejným skriptem.
6. Verdikt z výsledků po jednotlivých testech (`record.json` každého běhu: `id`, `status`, `expectedStatus`): chyceno, právě když aspoň jeden test se stejným `id` má na čisté kopii `passed` a na kopii s chybou `failed` nebo `timedOut` (R2). Test, u kterého sada čeká selhání (`expectedStatus` jiný než `passed`), se nepočítá; sada takové testy zakazuje. Když druhý běh nedokončil všechny testy prvního (chybí, nebo jsou `interrupted`, `not run` či `skipped`), nebo má test, který v prvním běhu není, kolo je `infra_fail` bez verdiktu. Stejně tak, když v kterémkoli z obou běhů některý test selhal na prostředí: zhroutil se proces testů, databáze odmítla nebo ukončila spojení, nebo se prohlížeč nespustil či spadl při otevírání prázdné stránky (pád na stránce aplikace může způsobit aplikace, ten se počítá jako selhání testu). Pozná se to podle začátku zprávy o selhání (`ENVIRONMENT_FAILURE` v `src/verdict.js`); ostatní chyby databáze, třeba porušené omezení, může způsobit aplikace a počítají se jako selhání testu. Dva výsledky se stejným `id` jsou neplatný záznam, také `infra_fail`.
7. Job `record` zapíše detail do složky kola, v `ledger.json` označí použitou chybu (`used`) a zapíše `summaries/<id>.json` (zkušební kolo a kolo nanečisto mají souhrn ve své složce).

Všechny podprocesy (příprava, sestavení, Playwright, skripty sady) běží s výstupem do souborů v `rounds/<id>/logs/`; do logu Actions jde jen název kroku, stav a čísla (A5). Výpis neošetřené chyby jde také jen do souboru.

#### Příprava chyb

Režim `rehearsal` projde celou cestu s vyrobenou chybou a píše do `rehearsals/<id>/` (souhrn také, n8n ho nevidí), režim `live` je ostré kolo a píše do `rounds/<id>/`.

`runner/prepare-bug.mjs` vyrobí v jedné oblasti a jedním modelem jednu potvrzenou chybu, nejvýš na tři pokusy za celé kolo (`attempts`). Když se s ní aplikace nesestaví nebo nenastartuje, kolo skončí bez výsledku a jeho opakování vyrobí jednu další. Po každé změně přepíše `prepared.json` = `{ mode, roundId, suiteCommit, state, area, model, attemptsUsed, costUsd, calls, minutes, candidates, failures }`. Chyba má stav `unchecked`, `confirmed` nebo `rejected`; nezkontrolovaná není vyčerpaný pokus. `checkReason` je krátký důvod kontrolora (`null`, když chybu nikdo nezkontroloval nebo důvod chybí). Je stejně tajný jako chyba: zůstává jen v `prepared.json`, `measure` ho nedostane a `log-check` ho hledá v logech. Opakované kolo zachová oblast, model, chyby, útratu i počet volání: potvrzenou chybu použije bez volání, u nezkontrolované dokončí jen kontrolu, odmítnutou přeskočí (R15).

| `state` | Co znamená | Co následuje |
|---|---|---|
| `ready` | je potvrzená chyba | `measure` |
| `exhausted` | tři pokusy a žádná potvrzená chyba | `measure` (nejdřív musí ověřit čistou aplikaci, R17) |
| `api_unavailable`, `config_error`, `budget_stop` | není chyba, důvod v tabulce Stavy kola | souhrn bez oblasti nebo data sady, když nejsou známé; běh skončí chybou |
| `unfinished` | skript spadl | žádný souhrn, kolo se smí opakovat |

`ledger.json` = `{ bugs: [{ origin, round, number, area, fingerprint, rationale, madeBy, used }] }`, `origin` je `live`, `rehearsal` nebo `model-trial`. `keep` do něj při každém kole doplní i chyby všech zkoušek modelů a druhý zápis téhož kola nic nezdvojí. Otisky platí ze všech oblastí a původů, do střídání oblastí a modelů se počítají jen použité ostré chyby (R14). Chybějící `ledger.json` znamená prázdný seznam jen před první chybou kola nanečisto č. 1; jindy je chybějící i poškozený soubor `config_error` a `keep` místo něj nový nezaloží. `keep` také odmítne starší stav, než jaký je uložený, a kolo s výsledkem. Známá mez: když zmizí celý runner nebo se zápis nepovede, chyby toho pokusu v záznamu nejsou.

Job `measure` dostane jen `candidates.json` = `{ area, attemptsUsed, costUsd, minutes, candidates }` s potvrzenými změnami, bez zdůvodnění a historie.

`measure` předá `bugs.json` = `{ used, failed: [{ number, problem }] }`: číslo chyby, se kterou začal běh testů (jinak `null`), a chyby, se kterými se aplikace nesestavila (`build_failed`) nebo nenastartovala (`start_failed`). `record` přijme jen čísla potvrzených chyb, neúspěšné zapíše do `prepared.json` jako `rejected`, aby je opakované kolo nezkoušelo znovu, a soubor sám neuloží. Do složky kola přidá `round.json` = `{ mode, round, attempt, suiteCommit, evaluatorCommit, state, costUsd, bug: { number, area, fingerprint, madeBy } }` a `rationale.md`, kde je jen zdůvodnění použité chyby bez kódu a jména modelu, pro Tomáše (P4). Když použitou chybu v `ledger.json` označit nejde, výsledek se uloží a job skončí chybou.

Zkušební kolo (`mode: trial`) projde stejnou cestou bez generátoru: chybu dodá `config/trial-bug.json` se značkou `QA-TRIAL-MARKER-5c1e`, oblast je `trial` a vše se píše do `trials/<id>/` místo `rounds/<id>/`, `ledger.json` ani `summaries/` se nemění. Ostré kolo tuto chybu nikdy nepoužije.

### Zkouška modelů

Před ostrými koly, a kdykoli se mění modely, se ručně spustí workflow `model-trial.yml` soukromého repa (R21). Každý hlavní model vyrobí jednu chybu v každé z 5 vylosovaných oblastí, tedy nejvýš 10 výrob; testy sady neběží. Zálohy smějí jen kontrolovat. Běží nejvýš jedna zkouška nebo kolo (společná skupina souběhu `round`), další čeká. Čtyři joby:

1. `generate`: jediný job, který volá modely. Ověří vstupy, odmítne číslo zkoušky, které už je uložené, stáhne ze soukromého repa jen `model-trials/` a aplikaci čte jen jako text. Pokusy zapisuje po každém do `attempts.json`, takže útrata zůstane i po pádu. Skončí dřív při vadném nastavení, nebo když by nejdražší možný další pokus přesáhl `budgetUsd`.
2. `build`: sestaví čistou aplikaci a pak každou chybu bez problémů. Pouští kód aplikace, proto nemá oprávnění ani klíč a vrací jen `[{ id, built }]`.
3. `record`: z výstupu `build` přijme jen hodnoty true a false u známých pokusů a do `model-trials/<id>/` zapíše `mutants.json` (vše) a `rationales.md` (zamíchaná zdůvodnění použitelných chyb bez jmen modelů, kódu a cest, pro Tomáše). Uloženou zkoušku nepřepíše. Běží i po selhání předchozích.
4. `log-check`: prohledá logy ostatních jobů na texty chyb, zdůvodnění, pokyn a klíče a vypíše jen počet.

V logu je oblast, pořadí modelu v `config/models.json` (`tried` zkoušený, `made` kdo chybu vyrobil, `checked` kdo ji zkontroloval), kódy a cena.

Vedle zkoušky jsou dvě malá ruční workflow:

- `model-check.yml` zavolá každý model z `config/models.json` jednou v každé jeho roli (7 volání) s vymyšleným kódem. Druhou roli hraje připravená odpověď, takže ven jde jen volání ověřovaného modelu. Najde vadný klíč, odmítnuté schéma nebo zrušený model dřív, než je záloha potřeba. Nemá žádné oprávnění, nic neukládá. Log: `role bug` nebo `role check`, kód, `model` (pořadí), `answered` (1 = odpověděl ve správném tvaru, i když je chyba špatná), `http` (stav služby, chybí, když nepřišla odpověď) a cena.
- `trial-score.yml` dostane číslo zkoušky a čísla zdůvodnění, která Tomáš uznal, a z `mutants.json` spočítá výsledek každého hlavního modelu. Jen čte a nemá klíč. Log má za model jen počty a cenu: `attempts`, `unanswered` (chybu vyrobil jiný model nebo nikdo), `unjudged` (chybu nikdo nezkontroloval nebo se neví, jestli se sestaví), `usable`, `accepted`, `cost`. Neznámé nebo opakované číslo je chyba.

### Stav po kole

Workflow `status.yml` soukromého repa se spustí samo po každém doběhnutém běhu `Round`, i neúspěšném, a jde pustit i ručně. Měření nemění, jen čte uložené záznamy (`runner/status.mjs`) a pokaždé zapíše znovu:

- `status.json` v kořeni: u každého ostrého kola číslo, stav ze souhrnu (`null`, když souhrn není), `tested` (testy začaly, kolo se nesmí opakovat), útrata a `failedKeys` (služby, jejichž klíč nefungoval); k tomu útrata za měsíc za kola, kola nanečisto a zkoušky modelů. Cena se počítá celá do měsíce, kdy se její soubor naposledy změnil. Ověření modelů (`model-check.yml`) útratu neukládá, v součtu tedy chybí. Oblast v souboru schválně není.
- `rounds/<id>/review-prompt.txt` u kol `caught` a `not_caught`: hotový text pro AI mimo měření s popisem chyby, změnou kódu a výsledkem. Je tajný jako chyba sama.

Poškozený záznam je chyba, nic se pak nezapíše. Log má jen počty.

### n8n

Datová tabulka n8n drží: běžící kolo (číslo, commit sady, čas startu, pokus, čas prvního selhání), zastavení s důvodem a měsíční součty útraty a minut. Tik:
- před spuštěním kola si v rozpočtu zarezervuje nejhorší cenu kola (`roundUsd` z `config/limits.json`, minuty podle `timeout-minutes`); když by rezervace přesáhla strop, kolo nespustí a pošle e-mail (R7, P12). Po souhrnu nahradí rezervaci skutečnou útratou a minutami; kolo bez souhrnu nechá v rozpočtu s nejhorší cenou.
- spuštění: před každým spuštěním i opakováním zkontroluje přes API GitHubu, jestli běh s tímto režimem, číslem kola a pokusu (všechno v názvu běhu; stejné číslo může mít zkušební, nanečisto i ostré kolo) už neexistuje; opakování dostane další číslo pokusu. Opakuje jen `infra_fail` z přípravy a `api_unavailable`, s prodlužující se pauzou, nejdéle 2 h od prvního selhání; pak e-mail (P7, R8).
- vlastní chyba tiku (n8n nedosáhne na GitHub, neplatná odpověď) se počítá stejně jako výpadek: tik ji připočte k počítadlu neúspěšných tiků za sebou, další tik to zkusí znovu a e-mail přijde až při 8 neúspěšných ticích za sebou (2 h); jeden úspěšný tik počítadlo vynuluje (Tomáš 2026-12-17). n8n nemá chybové workflow, které by posílalo e-mail po každé spadlé exekuci (P7).
- e-mail, který chce Tomášovu akci, obsahuje větu „Otevři okno Claude Code ve složce … a napiš: …“ s hotovým textem (P8). Text sestaví funkce v `n8n/code/` jen z polí souhrnu a odkazu na běh, takže v něm obsah chyby být nemůže. Kam míří: problém sady (čistý běh červený) → složka repa `booking-qa-suite`, vše ostatní → složka repa `booking-qa-evaluator`. Skutečné cesty na PC jsou jen v datové tabulce n8n, ne v tomto repu (A14); veřejný hlídač zvenku napíše jen název repa.
- hlídač: kolo bez souhrnu 4 h od začátku posledního pokusu → e-mail a zastavení (Tomáš 2026-12-19). Pozdní souhrn po zásahu hlídače se zapíše, ale e-mail o výsledku nepřijde podruhé (jeden konečný výsledek na kolo).
- po souhrnu pošle e-mail (P8) a zapíše řádek do veřejného `site/data/rounds.json` (P10). Veřejný soubor je jen výstup, n8n z něj nic nečte.
- jednou denně přečte `summaries/disputes.json` a označí zpochybněná kola na stránce; jednou měsíčně spustí kritika.

Hlídač zvenku (Tomáš 2026-12-17): když n8n vypadne na dny, jeho hlídač mlčí. Proto workflow `watchdog.yml` v tomto veřejném repu jednou denně podle plánu přečte `site/data/rounds.json`; když je poslední kolo starší než 4 dny, běh spadne a GitHub pošle Tomášovi e-mail o padlém běhu. Chybová zpráva běhu obsahuje stejnou větu „Otevři okno Claude Code ve složce … a napiš: …“.

Měsíční kritik (P13): zapíše zprávu do soukromého repa a ke každému podezřelému kolu založí issue se zaškrtávátky „souhlasím / nesouhlasím / nevím, řiď se doporučením“. Workflow `disputes.yml` v soukromém repu se spustí při každé úpravě issue, z odpovědí spočítá seznam zpochybněných kol a zapíše `summaries/disputes.json`; nejednoznačná odpověď (víc zaškrtnutých) kolo nezpochybní a v souboru je označená k vyřešení. n8n dostane z kritika jen počet a čísla kol.

## Díly

| Díl | Složka | Za co odpovídá | Smí používat |
|---|---|---|---|
| logika | `src/` | čisté funkce bez vstupu a výstupu: verdikt a stav kola, výběr oblasti, otisk chyby, seznam všech chyb (`ledger.js`), kontrola použité chyby (`round-bugs.js`), kontrola platnosti, souhrn pro n8n a jeho kontrola, stránky se zdůvodněními a výsledek zkoušky modelů, stav kol pro session (`round-status.js`), text pro posouzení kola (`review-prompt.js`), zpochybnění z odpovědí | jen `src/`, `@babel/parser` |
| běh | `runner/` | skripty kola, kritika a zpochybnění v Actions: příprava, generátor (`generate.mjs` pořadí modelů a pravidla, `openrouter.mjs` a `gemini.mjs` každý jednu službu, `model-call.mjs` společné odeslání, limity a cena), použití chyby, spuštění jádra, zápis záznamu, kontrola úniku; příprava a uložení chyb kola (`prepare-bug.mjs`, `keep.mjs`, společné čtení `read.mjs`), výběr chyby, se kterou se aplikace sestaví a spustí (`app-check.mjs`); zkouška modelů (`trial-start.mjs`, `model-trial.mjs`, `trial-build.mjs`, `trial-record.mjs`, `trial-log-check.mjs`, `trial-score.mjs`), ověření všech modelů (`model-check.mjs`), stav po kole (`status.mjs`) | `src/`, `config/`, vestavěné moduly Node, `@anthropic-ai/sdk` (jen `runner/critic.mjs`) |
| n8n | `n8n/` | `workflow.json` (export), `code/*.js` (zdroj každého Code uzlu, soběstačný), `deploy.mjs` | v `code/` nic (n8n neumí import); `deploy.mjs` vestavěné moduly Node |
| stránka | `site/` | veřejná stránka: `index.html`, `style.css` a `xray.css`, `app.js` (načtení dat a rentgen), `overview.js` (stav měření), `ui.js`, `fx.js` (efekty myši), `theme.js` (přepínač vzhledu, výchozí je tmavý), `lib/score.js` (skóre), `lib/rounds.js` (výpočty z kol), `fonts/`, `data/rounds.json` | jen `site/` |
| nastavení | `config/` | `areas.json` (veřejný seznam oblastí, aspoň 8, a soubory aplikace v každé), `models.json` (modely generátoru: řada, cesta, role, záloha, povolení poskytovatelé a nejvyšší cena), `limits.json` (měsíční strop 5 USD a 1 000 minut, strop kola 2 USD a 30 volání, 3 pokusy, horní mez tokenů a vstupu, časový limit volání), `trial-bug.json` (chyba zkušebního kola, jediná chyba, která smí být v repu) | – |
| workflow | `.github/workflows/` | `round.yml`, `model-trial.yml`, `model-check.yml`, `trial-score.yml`, `status.yml`, `critic.yml`, `disputes.yml` (jen `workflow_call`), `ci.yml` (testy tohoto repa), `pages.yml`, `watchdog.yml` (hlídač zvenku) | `runner/` |
| předloha soukromého repa | `runs-repo/` | volající workflow a README soukromého repa, přesně v té podobě, v jaké tam leží | – |
| nástroje na PC | `scripts/` | porovnání `runs-repo/` se soukromým repem (jen složka `.github/`), náhled a snímky stránky, data stránky po kole (`update-site-data.mjs` ze `status.json` a seznamu běhů) | vestavěné moduly Node, `src/` |
| nastavení Claude Code | `.claude/` | `settings.json` se zákazy čtení podle A11 | – |
| testy | `tests/` | `node:test`, včetně `architecture.test.js` | vše |
| dokumenty | `docs/` | zadání, architektura, plány, rozhodnutí | – |

V kořeni smí být jen `README.md`, `package.json`, `package-lock.json`, `.gitignore` a `LICENSE`. Soubor mimo složky z této tabulky test odmítne, dokud se nedoplní sem i do testu.

## Pravidla

A1. Soubory leží jen ve složkách z tabulky Díly a importují jen to, co povoluje sloupec „Smí používat“. Test: `tests/architecture.test.js`.
A2. `src/` a `site/lib/` nečtou soubory, nespouštějí procesy ani nevolají síť (žádný import `node:fs`, `node:child_process`, `node:net`, `node:http(s)` ani volání `fetch`). Test: `tests/architecture.test.js`.
A3. Adresa každé služby je jen v jejím souboru: OpenRouter v `runner/openrouter.mjs`, Gemini API v `runner/gemini.mjs`, Claude API v `runner/critic.mjs`. Klíče (`OPENROUTER_API_KEY`, `GEMINI_API_KEY`) i pokyn generátoru (`GENERATOR_PROMPT`) jsou jen v GitHub Secrets, jejich jména smí být jen v `runner/generate.mjs` a ve workflow, která je předávají; obsah nikde v repu není. Klíč jde jen do hlavičky volání své služby, nikdy do adresy. Modely v `config/models.json` jsou řady (`~…-latest`, u Gemini API `gemini-…-latest`), ne verze. Chybu nevyrábí model Claude a žádné volání nejde k firmě DeepSeek; každé volání přes OpenRouter posílá `zdr: true` a `data_collection: "deny"`, tedy zakazuje trénování a ukládání dat; jediná výjimka, povolená v nastavení klíče, je uložení kvůli kontrole zneužití u modelů Gemini a GPT Terra, DeepSeek ji nemá; Gemini API to ve volání nastavit neumí, platí pro něj podmínky placené úrovně (netrénuje, ukládá dočasně kvůli kontrole zneužití) a nepoužívají se jeho nástroje. Chyba volání nese jen druh, stav a cenu, nikdy text služby. Test: `tests/architecture.test.js` (adresy, SDK a jména proměnných jinde, `config/models.json`), `tests/generate.test.js` a `tests/gemini.test.js` (tělo volání, klíč, značka v chybách).
A4. Souhrn pro n8n vyrábí jen `src/public-summary.js` a před zápisem ho kontroluje podle pevného schématu: pole jen číslo kola, datum, oblast, commit a datum sady, stav, útrata, minuty; každá hodnota z uzavřeného seznamu nebo pevného formátu (oblast jen z `config/areas.json`, stav jen z tabulky Stavy kola, commit 40 znaků 0–9a–f, čísla, datum ISO). Souhrn, který neprojde, se nezapíše a kolo skončí `infra_fail`. Test: `tests/public-summary.test.js` (podstrčený text chyby v každém poli neprojde; R4, R13).
A5. `src/` nevypisuje nic. Do logu Actions jde jen název kroku, stav a čísla, a to jen přes `runner/log.mjs`. Podprocesy se spouštějí jen přes `runner/exec.mjs`, který jejich výstup i chybový výstup zapisuje do souboru; neošetřená chyba se zapíše do souboru a do logu jde jen „kód chyby“. Test: `tests/architecture.test.js` (v `runner/` a `src/` žádné `console.*`, `process.stdout`/`stderr` ani `child_process` mimo `log.mjs` a `exec.mjs`) a provozní test se zkušební značkou ve zkušební chybě, po kterém se celý log běhu prohledá (`tests/` + část 1 roadmapy).
A6. Kód každého Code uzlu v `n8n/workflow.json` je přesně obsah souboru v `n8n/code/` se stejným názvem jako uzel. Test: `tests/n8n-export.test.js`.
A7. Workflow n8n nemá uzly AI, nevolá API žádného modelu a z GitHubu čte jen `summaries/` soukromého repa a seznam a stav běhů; zapisuje jen `site/data/rounds.json` tohoto repa. Test: `tests/n8n-export.test.js` (R13).
A8. Workflow v `.github/workflows/` a `runs-repo/` mají nejmenší oprávnění, cizí repa stahují s `persist-credentials: false` a do repa sady ani aplikace nezapisují; zapisuje se jen do soukromého repa kol a jen z jobů `record`, `keep` a `status`; job `deploy` v `pages.yml` smí jen zveřejnit stránku (`pages: write`, `id-token: write`), do žádného repa nezapisuje. Job, který pouští kód sady nebo aplikace, nemá žádné oprávnění ani klíč; job s přístupem k soukromému repu nebo s klíčem cizí kód nepouští. Klíče a pokyn vidí jen jeden krok jobu, který je potřebuje (volání modelů v kole, ve zkoušce a v ověření modelů, kontrola logů), nikdy celý job; `trial-score.yml` čte ze soukromého repa jediný soubor jedné zkoušky a pouští jen svůj skript; balíčky v jobu s klíčem jen `npm ci --ignore-scripts` tohoto repa. Volající workflow předává tajné údaje jménem, `secrets: inherit` je zakázané. Akce jen od GitHubu ze seznamu `ACTIONS` v `tests/fixtures/workflow-checks.mjs` (stažení repa, Node, artefakty a tři akce GitHub Pages), připnuté na celý commit; `token:` u stažení repa, `gh`, `curl` a `wget` ve skriptech workflow jsou zakázané. Vstupy workflow jdou do skriptů přes proměnné prostředí, ne vložením do textu skriptu. Commit tohoto repa předaný volajícím workflow je stejný jako pin v jeho `uses:` a každé stažení tohoto repa ve volaných workflow ho používá. Test: `tests/workflows.test.js` (R9).
A9. Závislosti jsou jen `@anthropic-ai/sdk` a `@babel/parser` s přesnou verzí bez `^` a `~`. Test: `tests/architecture.test.js`.
A10. Rozhodnutí kola (verdikt, stav, výběr oblasti, otisk, platnost, zpochybnění) a tiku n8n (co dělat, kdy opakovat, kdy zastavit, předmět e-mailu, rezervace rozpočtu) jsou v testovaných funkcích v `src/` a `n8n/code/`, ne ve skriptech se vstupem a výstupem ani v nastavení uzlů n8n. Kontrola očima při kontrole souladu; test nechytí rozhodnutí schované v nastavení uzlu n8n (např. podmínka v uzlu If).
A11. Sessions Claude Code tohoto repa nikdy nečtou `rounds/`, `model-trials/`, `rehearsals/`, `ledger.json` ani `summaries/` soukromého repa, issue kritika ani běhy n8n s daty; ze soukromého repa smí číst jen `.github/`, seznam běhů s výsledky a časy jobů, `status.json` (jen stavy a ceny, test `tests/status.test.js`) a `trials/` (jen kola s veřejnou zkušební chybou). Logy běhů od 2026-12-20 nečtou, protože únik, který najde `log-check`, by byl právě v nich; potřebné řádky předá Tomáš. Zkoušky generátoru jsou slepé jako ostrá kola (R21), artefakty se nestahují vůbec, ani ze zkušebních běhů. Kontrola úniku (P9) proto běží v Actions soukromého repa (`runner/leak-check.mjs`), ne na PC, a do logu píše jen počet nálezů; prohledá jen to, co je na GitHubu, e-maily a n8n ověří zkušební kolo se značkou (část 3). Zákaz v `.claude/settings.json` tohoto repa; test nechytí čtení přes prohlížeč.
A12. Veřejná stránka počítá skóre jen funkcí `site/lib/score.js` z `site/data/rounds.json` (R3, R6, P10). Test: `tests/score.test.js`.
A13. Otisk chyby se počítá z nejmenšího rozdílu mezi původním a změněným souborem (jen změněné řádky, bez mezer a odsazení), ne z textu, který generátor nabídl k náhradě; dvě různě široké náhrady se stejným výsledkem mají stejný otisk (R5). Test: `tests/fingerprint.test.js`.
A14. V repu nejsou cesty z počítače (disk s písmenem, domovská složka), protože je veřejné. Test: `tests/architecture.test.js`.

## Stavy kola

| Stav (P6) | Kód | Odkud |
|---|---|---|
| chyceno | `caught` | běh |
| nechyceno | `not_caught` | běh |
| neplatné | `invalid` | běh (3 neplatné pokusy) |
| selhání prostředí | `infra_fail` | běh (příprava, přerušený běh, výpadek prostředí v čistém běhu nebo v běhu s chybou, neplatný souhrn), nebo n8n po 2 h opakování |
| pád testu na čisté kopii | `baseline_test_fail` | běh |
| nesestavení aplikace | `baseline_build_fail` | běh |

Mimo P6, jen v n8n: `budget_stop` (kolo se nespustilo, R7, nebo během výroby chyby narazilo na `roundUsd` či `roundCalls`; neopakuje se), `timeout` (hlídač, P7), `api_unavailable` (dočasný stav z běhu; n8n kolo spustí znovu, nejdéle 2 h od prvního selhání, pak `infra_fail` a e-mail, R8), `config_error` (chyba nastavení z běhu: nefungují klíče obou služeb, oblast nesedí s aplikací, chybí nebo je poškozený `ledger.json`; neopakuje se, zastaví měření a pošle e-mail, R18). Stavy `api_unavailable`, `config_error` a `budget_stop` zapíše do `summaries/<id>.json` job `keep`; když kolo pokračuje, starý souhrn smaže.

## Technika

- Node 24.16.0 (stejná verze jako sada), JavaScript ES moduly bez TypeScriptu a bez sestavování, testy `node:test` (`npm test`). Důvod: méně dílů, které se můžou rozbít; sada používá stejnou verzi Node.
- Generátor: OpenRouter, záložně Gemini API, obojí přes vestavěný `fetch` bez knihovny, odpověď podle schématu (`response_format`, u Gemini API `responseFormat`). Když model neodpoví, zeptá se další ze seznamu; celé kolo opakuje jen n8n. Kód 401, 402 nebo 403 vyřadí všechny modely téže cesty, ostatní se zkusí dál. Cenu Gemini API nevrací, počítá se z tokenů podle nejvyšší ceny. Volání odmítnuté kódem 429 nebo 503 stojí nulu, neznámá cena ostatních se počítá nejvyšší možnou. Strop ceny a počtu volání hlídá před každým voláním `runner/generate.mjs` s `model-call.mjs`; volající předává zbytek a bez něj se nezavolá nic. Modely, poskytovatelé a ceny v `config/models.json`, limity v `config/limits.json`.

  | Model | Řada | Cesta | Role | Záloha |
  |---|---|---|---|---|
  | `~google/gemini-flash-latest` | `gemini-flash` | OpenRouter | vyrábí, kontroluje | ne |
  | `~deepseek/deepseek-flash-latest` | `deepseek-flash` | OpenRouter | vyrábí, kontroluje | ne |
  | `~openai/gpt-terra-latest` | `gpt-terra` | OpenRouter | kontroluje | ano |
  | `gemini-flash-latest` | `gemini-flash` | Gemini API | vyrábí | ano |
  | `gemini-pro-latest` | `gemini-pro` | Gemini API | kontroluje | ano |

  Pořadí: vybraný model, druhý hlavní, zálohy podle tabulky. Kontroluje vždy jiná řada, než která vyrobila. Platné „ne“ kontrolora je konečné.
- `@anthropic-ai/sdk`: jen pro kritika (část 5), zatím není nainstalovaná; verze a model se ověří při jeho stavbě.
- `@babel/parser` (sada používá 8.1.7): rozpozná změnu jen v komentářích nebo mezerách porovnáním stromu kódu bez komentářů (P4).
- Chyba je náhrada jednoho úseku v jednom souboru (soubor, původní text, nový text, zdůvodnění: změna, situace, důsledek); otisk podle A13.
- Stránka: čisté HTML, CSS a JavaScript, GitHub Pages z tohoto repa, česky.
- n8n: stávající server z projektu n8n-automations, datová tabulka pro běžící kolo, zastavení a rozpočet, e-mail stávajícím způsobem serveru. Nahrávání jako v n8n-automations: skript uloží koncept, zveřejňuje Tomáš.
- Přístupy (každý až po Tomášově OK podle skillu `novy-klic`): klíč OpenRouteru jen v Secrets soukromého repa, s měsíčním limitem 5 USD na klíči; záložní klíč ke Gemini API tamtéž, z vlastního projektu u Googlu s limitem útraty (klíč pro kritika až v části 5); dva jemné tokeny GitHubu pro n8n (jeden na spouštění workflow a čtení v soukromém repu, druhý na zápis do tohoto repa), aby jeden únik neotevřel obojí; v Actions jen `GITHUB_TOKEN` soukromého repa.
- Nepoužívá se: AI uzly n8n, databáze, Docker, frameworky, TypeScript, druhé kopírování workflow sady (spouští se její vstupní skripty).

## Změna

Krok, který narazí na pravidlo, ho neobchází. Změna = zápis do `docs/decisions.md` (co, proč, co to stojí, když je to špatně), úprava tohoto souboru a testu v jednom commitu a v hlášení Tomášovi o kroku první řádek „Architektura změněna: …“. Po spuštění ostrých kol: před změnou s dopadem na kola, data, náklady nebo slepotu vysvětli Tomášovi důsledky a počkej na jeho volbu.
