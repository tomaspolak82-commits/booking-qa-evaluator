# Krok 7: Příprava chyby v kole

**Cíl:** kolo si vybere oblast a model, vyrobí chyby a zapíše je do soukromého repa dřív, než začne jakýkoli test.
**Plní:** P3, P4, P7 (opakování), P12 (útrata); bod 16, pravidla R10, R14, R15, R18, R19, R20.
**Soubory:** vytvořit `runner/prepare-bug.mjs`, `runner/keep.mjs`, `src/ledger.js` a jejich testy; změnit `runner/start.mjs`, `src/round-inputs.js` (režimy `rehearsal` a `live`), `src/public-summary.js`, `.github/workflows/round.yml`, `runs-repo/.github/workflows/round.yml`, `tests/workflows.test.js`, `docs/architecture.md`.
**Přebírá:** z kroků 6a a 6c `generateMutant({ models, area, sources, earlier, used, onMade, prompt, keys, fetch, limits, budgetUsd, callsLeft })` → `{ mutant, problems, checked, costUsd, calls, madeBy, checkedBy, skipped }`, `checkMutant({ models, sources, mutant, madeBy, keys, fetch, limits, budgetUsd, callsLeft })` → totéž bez `mutant` a `madeBy`, cena a volání jen za kontrolu; `ApiError` s `kind`, `costUsd`, `calls`, `skipped`; `limits.roundUsd`, `limits.roundCalls`; `apiFailure`, `pickArea({ areas, history, random })`, `pickModel({ models, area, history })`, `areaProblems(areas, files)` (`files` = `{ cesta: text }` aplikace na `APP_COMMIT`), `config/models.json`.
**Předává:** `prepared.json` kola = `{ area, model, attemptsUsed, costUsd, calls, candidates }`, v soukromém repu i jako artefakt pro `measure`; `ledger.json` = všechny vyrobené chyby s otiskem, oblastí, modelem, zdůvodněním, původem (`live`, `rehearsal`, `model-trial`) a příznakem `used`; nový job `keep` (jediný další s `contents: write`) mezi `start` a `measure`.

## Pozor
- Zapsaná chyba má stav `unchecked`, `confirmed` nebo `rejected`. Opakované kolo `confirmed` použije, u `unchecked` dokončí jen kontrolu, `rejected` přeskočí. Test na přerušení po každé fázi. Zápis hned po výrobě jde přes `onMade`, dokončení kontroly přes `checkMutant`; cena obou se sčítá.
- `used` = otisky všech chyb z `ledger.json` ze všech oblastí včetně zkoušek modelů, `earlier` jen z vybrané oblasti (roadmapa, řádek 2).
- Job `start` má limit 10 minut, ale jedno volání trvá až 3 minuty a pokusy jsou 3. Se zálohami má jeden pokus až 3 volání výroby a 3 kontroly (kontroluje jen jiná řada), tedy nejhůř 18 minut na pokus a 54 minut na tři. Limit jobu 65 minut (stejný má `generate` ve zkoušce modelů). Hlídač 4 h v n8n se tím nemění, `measure` má 115 minut.
- n8n musí poznat `config_error` (zastavit) od `api_unavailable` (opakovat), i když kolo nemá souhrn. Navrhnout bezpečný stav pokusu bez obsahu chyby a doplnit `config_error` do tabulky stavů v architektuře.
- Rozpočet kola je `limits.roundUsd` z kroku 6c: každému pokusu se předá zbytek po dosavadní útratě kola včetně dřívějších pokusů. `budget_stop` se neopakuje.
- Strop `limits.roundCalls` (30 volání) platí pro celé kolo včetně opakování: `calls` se ukládá do soukromého repa i po výpadku, kdy žádná chyba nevznikla, a opakované kolo dostane jen zbytek. Bez uloženého součtu by strop platil jen pro jedno spuštění.
- `onMade` píše jen na disk jobu. Soubor se proto nahrává vždy (`if: always()`) a `keep` běží i po selhání `start`. Když zmizí celý runner, záznam chybí: jde o známou mez, n8n v rozpočtu nechá celou rezervaci. Zápis do soukromého repa přímo z jobu s klíčem nepřidávat (A8).
- `tests/workflows.test.js`: u každého stažení evaluatoru ve volaných workflow vyžadovat `ref: ${{ inputs.evaluator_commit }}` a přidat podstrčené porušení; dnes projde i `ref: main`. Kolo a zkouška modelů dostanou společnou skupinu souběhu, nebo se test přejmenuje podle skutečnosti.
- `generateMutant` bere `models` v pořadí přednosti (první = výběr `pickModel`, který vrací celou položku z `config/models.json`; historie je `[{ area, family }]`); do historie patří `madeBy.family`, do záznamu i `model`, `version` a `skipped`. Útratu hlídá strop kola (krok 6c), ne součet nejhorších cen všech modelů.
- `generateMutant` vrací selhání kontrolora v `problems` jako `api_unavailable` nebo `config_error`: chybu zapsat do `ledger.json`, ale nepočítat ji jako neplatný pokus; první kolo odloží, druhý ho zastaví. Třetí možnost je `budget_stop`: chyba zůstane `unchecked` a kolo se neopakuje.
- Volání odmítnuté dřív, než model začal pracovat (429, 503), se dnes počítá horní mezí ceny. Opakovaný výpadek tím zastaví kolo kvůli útratě, která nejspíš nevznikla. Změřeno 2026-12-20 na souborech aplikace: když všechny modely vrací 503, kolo skončí `budget_stop` už po 3 až 5 spuštěních (8 až 14 volání), ne asi po 10, se kterými počítá strop 30 volání a 8 opakování v části 3 (P7). Vyřešit v tomto kroku: v dokumentaci OpenRouteru a Gemini API ověřit, že se 429 a 503 neúčtuje, a pak je počítat za nulu (doplnit R19 a `docs/decisions.md`). Vypršení času a useknutá odpověď zůstávají za nejvyšší cenu, tam model pracovat mohl.

## Postup
Návrh z konce kroku 6c, ověřený jen čtením kódu; kde nesedí, platí Pozor a testy.

- [x] Testy napřed, vždy s podvrženým `fetch` a vymyšlenou aplikací (`tests/fixtures/garden.mjs`): všechny body z „Hotovo, když“ a přerušení po každé fázi (nic, zapsaná `unchecked`, `confirmed`, `rejected`).
- [x] `src/ledger.js`, čisté funkce: `used` ze všech oblastí, `earlier` z jedné, historie pro `pickArea` a `pickModel` jen z chyb s `used` a původem `live`, zápis chyb kola tak, aby druhý zápis téhož kola nic nezdvojil. Chyby ze zkoušky modelů jsou dnes jen v `model-trials/<id>/mutants.json`: do `ledger.json` se musí dostat dřív, než generátor poprvé poběží, jinak by je kolo mohlo použít (R14). Chybějící `ledger.json` smí znamenat „prázdný“ jen při prvním kole; jinak je to `config_error`, ne tichý prázdný seznam.
- [x] `runner/prepare-bug.mjs`: načte `prepared.json` kola (když je), zachová oblast, model, pokusy, `costUsd` a `calls`; nejdřív dokončí kontrolu `unchecked`, pak vyrábí do počtu `limits.attempts`. Každému volání předá `budgetUsd: limits.roundUsd - costUsd` a `callsLeft: limits.roundCalls - calls`. Po každé změně (i v `onMade` a po `ApiError`) přepíše soubor na disku.
- [x] Cena odmítnutého volání (429, 503) podle Pozor; test: při trvalém 503 kolo dojde až na strop 30 volání, ne na strop ceny.
- [x] `runner/keep.mjs` a job `keep`: uloží `prepared.json` a `ledger.json` do soukromého repa, kód nepouští žádný cizí. `measure` závisí na jeho úspěchu. Zápis do repa podle vzoru jobu `record` (pull a push na tři pokusy).
- [x] `start` smí ze soukromého repa stáhnout jen `verdict.json` a `prepared.json` svého kola, `ledger.json` a `model-trials/`; dnes jen `verdict.json`. Režimy `rehearsal` a `live` v `src/round-inputs.js`; `runner/start.mjs` hledá hotový výsledek ve složce podle režimu (`trials`, `rehearsals`, `rounds`). Krok s klíči je jen `node evaluator/runner/prepare-bug.mjs`; `npm ci --ignore-scripts` je potřeba kvůli `@babel/parser`. V `tests/workflows.test.js` se tím mění `checkStart` (co se stahuje a pouští) a `WITH_SECRETS`, u obojího nechat podstrčené porušení.
- [x] Stav pro n8n bez souhrnu z `measure`: `api_unavailable`, `config_error` a `budget_stop` v `summaries/<id>.json`, zapíše `keep`. `src/public-summary.js` z nich zná jen `api_unavailable` a žádá i `suiteDate`, které dnes zjišťuje až `measure`; doplnit ho ve `start`, nebo pole u těchto stavů vynechat. Úspěšný souhrn pozdějšího pokusu ho přepíše.
- [x] Architektura: kolo má pět jobů, `start` stahuje víc než verdikt, A8 (zapisuje i `keep`), `ledger.json` se zapisuje už před testy a nese i model, původ a `used`, tabulka stavů; zápis do `docs/decisions.md`.

## Hotovo, když
- [x] testy `every-generated-mutant-is-recorded`, `retry-reuses-prepared-mutant`, `config-error-is-not-retried`, `generator-cost-always-recorded` zelené
- [x] test: spadlé kolo se 2 vyčerpanými pokusy má při opakování už jen 1; zapsaná chyba se použije bez volání modelu
- [x] test: kolo opakované po výpadku přičítá volání k dřívějším; po 30 voláních skončí `budget_stop` a další opakování nepošle žádné
- [x] test: `measure` se nespustí, dokud `keep` neuspěl, a nemá klíč ani žádné oprávnění
- [x] test: trvalý výpadek (503) nezastaví kolo na stropu ceny dřív než na stropu volání
- [x] kolo `trial` funguje beze změny; `npm test` → 0 fail

## Výsledek
- Vznikly `src/ledger.js`, `runner/prepare-bug.mjs`, `runner/keep.mjs`, `runner/read.mjs` (společné čtení, i pro zkoušku modelů) a job `keep`; `npm test` → 349 pass, 0 fail. V Actions to ještě neběželo, ověří krok 9.
- Kolo vyrobí tři chyby hned (od kroku 9 jen jednu, `docs/decisions.md`, „Jedna chyba na kolo“); opakované kolo s potvrzenou chybou nevolá nikoho. Když další chyba vyrobit nejde, pokračuje s tou, kterou má.
- Cena 429 a 503 je 0 (ověřeno v dokumentaci obou služeb); při trvalém 503 kolo skončí po 10 spuštěních na 30 voláních s útratou 0.
- Odchylka: `runner/round.mjs` režimy `rehearsal` a `live` odmítne, jinak by měřil zkušební chybu pod cizím jménem. Odblokuje krok 8.
- Odchylka: `runs-repo/.github/workflows/round.yml` klíče zatím nepředává a nabízí jen `trial`, protože je připnutý na starý commit, který je nezná. Doplní krok 9 spolu s novým pinem.
- Odchylka: souhrn kola nanečisto jde do `rehearsals/<id>/summary.json`, ne do `summaries/`, kde by se číslo srazilo s ostrým kolem.
