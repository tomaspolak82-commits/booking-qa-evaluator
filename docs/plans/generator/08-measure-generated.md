# Krok 8: Měření s vyrobenou chybou

**Cíl:** `measure` sestaví připravené chyby jednu po druhé, první platnou změří a uloží kompletní záznam kola.
**Plní:** P3, P4, P5, P6; pravidla R1, R14, R17, R19, R21.
**Soubory:** změnit `runner/round.mjs`, `runner/store.mjs`, `runner/log-check.mjs`, `.github/workflows/round.yml` a jejich testy, `docs/architecture.md`.
**Přebírá:** artefakt `prepared.json` z kroku 7 (jen změny k sestavení, bez zdůvodnění a historie); `ledger.json` čte a mění jen `record`, `measure` ho nedostane. Job `measure` závislosti tohoto repa neinstaluje, nesmí proto importovat nic, co vede na `@babel/parser` (`src/areas.js`, `src/mutant.js`).
**Předává:** záznam kola s použitou chybou, modelem, commitem evaluatoru a útratou; `used` v `ledger.json`; `log-check`, který hledá texty chyb a zdůvodnění daného kola.

## Postup
(doplnit při uzavření kroku 7)

## Hotovo, když
- [ ] test `broken-baseline-is-not-invalid`: nesestavená čistá aplikace a tři neplatné chyby dají `baseline_build_fail`
- [ ] test: první chyba se nesestaví, použije se druhá; tři nesestavené dají `invalid` a žádný běh s chybou
- [ ] test: první chyba se sestaví, ale aplikace s ní nenastartuje → použije se druhá (P4)
- [ ] test: artefakt s výsledky testů bez `verdict.json` i `summary.json` → `record` uloží konečný `infra_fail`, kolo se neopakuje (R8)
- [ ] test: text chyby podstrčený do logu `log-check` najde a vypíše jen počet
- [ ] test: `record` odmítne záznam, kde použitá chyba není jedna z připravených
- [ ] `npm test` → 0 fail

## Výsledek
