# Krok 3: Verdikt a souhrn kola

**Cíl:** stav kola a veřejný souhrn rozhodují testované čisté funkce v `src/` (A4, A10).
**Plní:** P2, P5, P6
**Soubory:** vytvořit `src/verdict.js`, `src/public-summary.js`, `tests/verdict.test.js`, `tests/public-summary.test.js`.
**Přebírá:** `npm test` a test architektury z kroku 1 (A2 hlídá, že `src/` nic nečte ani nespouští).
**Předává:**
- `src/verdict.js`: `STATES = ['caught', 'not_caught', 'invalid', 'infra_fail', 'baseline_test_fail', 'baseline_build_fail']`; `roundVerdict({ baseline, mutant })` → `{ state, caughtBy }`, kde `baseline` i `mutant` jsou `{ status, tests }` nebo `null` (běh neproběhl); `status` je stav sady (`ok`, `known_bug`, `test_fail`, `build_fail`, `infra_fail`), `tests` jsou položky z `record.json` sady (`id`, `status`, `expectedStatus`); `caughtBy` je seřazený seznam `id`. `isFinal(state)` → `true` pro všechny `STATES`.
- `src/public-summary.js`: `buildSummary({ round, date, area, suiteCommit, suiteDate, state, costUsd, minutes })` → objekt s přesně těmito poli; `summaryProblems(summary, { areas })` → pole textů problémů, prázdné = v pořádku.

## Postup
- [x] Nejdřív testy, ať selžou, pak funkce. `roundVerdict` rozhoduje v tomto pořadí:
  1. `baseline` je `null` nebo `infra_fail` → `infra_fail`;
  2. `baseline.status` `build_fail` → `baseline_build_fail`;
  3. `baseline.status` `test_fail` → `baseline_test_fail` (R1);
  4. `mutant` je `null` nebo `infra_fail` → `infra_fail`;
  5. `mutant.status` `build_fail` → `invalid` (P4: aplikace se s chybou musí sestavit). Před psaním testu zjisti v `scripts/lib/run-suite.mjs` sady, jaký stav sada vrátí, když se aplikace sestaví, ale server nenaběhne; chyba, která shodí start, je podle P4 `invalid`, ne `infra_fail` (nález druhého názoru 2026-12-18). Výsledek zapiš do Výsledku;
  6. nějaké `id` z `baseline.tests` chybí v `mutant.tests`, nebo má v mutantu stav `interrupted` / `not run` → `infra_fail` (přerušený běh);
  7. `caughtBy` = `id` s `status` i `expectedStatus` `passed` v `baseline` a `status` `failed` nebo `timedOut` v `mutant`; neprázdné → `caught`, jinak `not_caught` (R2).
- [x] Testy v `tests/verdict.test.js` (názvy ze spec, kde je mají):
  - `round-without-green-baseline-has-no-verdict`: `baseline` `test_fail`, `build_fail`, `infra_fail`, `null` → nikdy `caught` ani `not_caught`;
  - `verdict-caught-requires-pass-then-fail`: test padlý na obou → `not_caught`; passed → failed → `caught`; passed → timedOut → `caught`; test s `expectedStatus` `failed` (známá chyba sady) se nepočítá;
  - `known_bug` čistý běh je zelený a verdikt vznikne;
  - každý stav z `STATES` vznikne aspoň jednou (P6, část 1 bez `invalid` ze 3 pokusů);
  - chybějící test v mutantu → `infra_fail`.
- [x] `summaryProblems` kontroluje (A4): přesně 8 polí, nic navíc; `round` celé číslo ≥ 1; `date` a `suiteDate` `YYYY-MM-DD`; `area` je v `areas`; `suiteCommit` `/^[0-9a-f]{40}$/`; `state` je v `STATES` nebo `api_unavailable`; `costUsd` a `minutes` konečná čísla ≥ 0.
- [x] `tests/public-summary.test.js`, test `public-outputs-have-no-mutant-details` (R4 část): do každého pole zvlášť podstrčit text `QA-TRIAL-MARKER-5c1e if (slot.free)` → vždy aspoň jeden problém; pole navíc `detail` → problém; platný souhrn → prázdné pole.

## Hotovo, když
- [x] `npm test` → vše projde, mezi testy jsou `round-without-green-baseline-has-no-verdict`, `verdict-caught-requires-pass-then-fail` a `public-outputs-have-no-mutant-details`.
- [x] Opačná zkouška: dočasně v kroku 7 brát i test padlý na obou → `verdict-caught-requires-pass-then-fail` spadne; vrátit.

## Výsledek
- Vzniklo `src/verdict.js`, `src/public-summary.js` a jejich testy. `npm test` → 38 pass, 0 fail (2026-12-19). Opačná zkouška shodila `verdict-caught-requires-pass-then-fail` a test zeleného `known_bug`; vráceno.
- Server nenaběhne: sada vrátí `infra_fail` a záznam bez testů (`run-suite.mjs`: nic neběželo → `BLOCKED`). Od výpadku prostředí ho odliší jen text Playwrightu v `summary.reportErrors`: „Process from config.webServer was not able to start“ nebo „Timed out waiting …ms from config.webServer“ (ověřeno spuštěním Playwrightu ze sady). Obsazený port má jiný text a zůstává `infra_fail`.
- Odchylka: běh je `{ status, tests, reportErrors }`, ne jen `{ status, tests }`; bez `reportErrors` nejde rozlišit `invalid` a `infra_fail`. Co to stojí, když je to špatně: text neříká, který server nenaběhl, takže výpadek pomocného serveru sady `side-db` po zeleném čistém běhu by vyšel jako `invalid`; verdikt ale nevznikne ani tak.
- Neplatný vstup (neznámý stav, chybějící pole, zelený běh bez testů) vyhodí `TypeError`, verdikt z něj nevznikne. Texty `summaryProblems` neopakují hodnoty ani názvy polí navíc, smí do logu.
- Kontrola na datech: `roundVerdict` přijal všech 1 295 záznamů úspěšných běhů z `reports/runs/` sady.
