# Krok 8: Měření s vyrobenou chybou

**Cíl:** `measure` sestaví připravené chyby jednu po druhé, první platnou změří a uloží kompletní záznam kola.
**Plní:** P3, P4, P5, P6; pravidla R1, R14, R17, R19, R21.
**Soubory:** změnit `runner/round.mjs`, `runner/store.mjs`, `runner/log-check.mjs`, `.github/workflows/round.yml` a jejich testy, `docs/architecture.md`.
**Přebírá:** artefakt `candidates` z kroku 7: `candidates.json` = `{ area, attemptsUsed, costUsd, minutes, candidates: [{ number, file, original, replacement }] }`, jen potvrzené chyby, prázdný seznam při stavu `exhausted`; celý stav je v soukromém repu v `prepared.json` (oddíl „Příprava chyb“ v architektuře), `roundBugs` a `withBugs` ze `src/ledger.js`, `FOLDERS` ze `src/round-inputs.js`; `ledger.json` mění `keep` (přidává chyby) a `record` (jen `used`), `measure` ho nedostane. Job `measure` závislosti tohoto repa neinstaluje, nesmí proto importovat nic, co vede na `@babel/parser` (`src/areas.js`, `src/mutant.js`).
**Předává:** záznam kola s použitou chybou, modelem, commitem evaluatoru a útratou; `used` v `ledger.json`; `log-check`, který hledá texty chyb a zdůvodnění daného kola.

## Postup
Návrh z konce kroku 7, ověřený jen čtením kódu; kde nesedí, platí „Hotovo, když“.

- [ ] Testy napřed: `tests/round.test.js` s podvrženým `exec` (`tests/fixtures/round-child.mjs`), bez skutečných chyb. `tests/workflows.test.js` má 497 řádků a tvrdý limit je 500: nejdřív z něj oddělit čtení YAML a kontroly do `tests/fixtures/`.
- [ ] `runner/round.mjs`: zrušit odmítnutí režimů `rehearsal` a `live`; chyby brát z `candidates.json`, ve zkušebním kole z `config/trial-bug.json`; oblast v souhrnu z `candidates.json`, útrata a minuty přípravy také (minuty přičíst k minutám měření).
- [ ] Pořadí: příprava, sestavení čisté aplikace (nejde → `baseline_build_fail`, i bez chyb, R17), sestavení a start s chybami po jedné do první, která projde (vzor `runner/trial-build.mjs`), pak čistý běh a běh s chybou. Žádná nevyšla: `invalid`, jen když je `attemptsUsed` v `candidates.json` rovno `limits.attempts`. Když kolo mělo méně pokusů (výpadek při výrobě další), má skončit bez konečného výsledku a opakování má vyrobit další.
- [ ] K tomu `record` zapíše do `prepared.json` nesestavené chyby jako `rejected` s problémem `build_failed` a přepočte `attemptsUsed`; jinak by je opakované kolo vzalo znovu jako `confirmed`.
- [ ] `runner/store.mjs`: číslo použité chyby přijmout jen ze seznamu potvrzených v uloženém `prepared.json`; `used: true` v `ledger.json`; složka podle `FOLDERS`; povolené oblasti z `config/areas.json`; souhrn ostrého kola do `summaries/<id>.json`, nanečisto do složky kola. Artefakt s výsledky testů bez `verdict.json` i `summary.json` dnes projde jako kolo bez testů, má být konečný `infra_fail`. Do záznamu přidat commit evaluatoru (`inputs.evaluator_commit` přes proměnnou prostředí).
- [ ] Job `record` v `round.yml` má napevno `trials/`: složku podle režimu, test `KEEP_RESULT` upravit s podstrčeným porušením.
- [ ] `log-check`: spustit i po přeskočeném `measure` (dnes se přeskočí s ním, přitom `start` už pracuje s chybou) a povinný job podle toho změnit; hledat řádky chyb a zdůvodnění (`linesToFind` v `runner/trial-log-check.mjs`) i pokyn a klíče; doplnit `keep` do `needs` (ve jménech v `runner/log-check.mjs` už je); klíče jen v tom jednom kroku (`WITH_SECRETS`).

## Hotovo, když
- [ ] test `broken-baseline-is-not-invalid`: nesestavená čistá aplikace a tři neplatné chyby dají `baseline_build_fail`
- [ ] test: první chyba se nesestaví, použije se druhá; tři nesestavené dají `invalid` a žádný běh s chybou
- [ ] test: první chyba se sestaví, ale aplikace s ní nenastartuje → použije se druhá (P4)
- [ ] test: artefakt s výsledky testů bez `verdict.json` i `summary.json` → `record` uloží konečný `infra_fail`, kolo se neopakuje (R8)
- [ ] test: text chyby podstrčený do logu `log-check` najde a vypíše jen počet
- [ ] test: `record` odmítne záznam, kde použitá chyba není jedna z připravených
- [ ] `npm test` → 0 fail

## Výsledek
