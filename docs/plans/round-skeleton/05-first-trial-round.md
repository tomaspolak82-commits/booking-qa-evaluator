# Krok 5: První zkušební kolo v Actions

**Cíl:** Tomáš spustí zkušební kolo ručně z GitHubu, kolo doběhne s verdiktem a log Actions neobsahuje nic ze zkušební chyby.
**Plní:** P5, P9
**Soubory:** vytvořit `runner/log-check.mjs`, `tests/log-check.test.js`; změnit `.github/workflows/round.yml` (druhý job kontroly logu).
**Přebírá:** celé kolo z kroku 4 (`round.yml` obou rep, záznam v `trials/<id>/`); zkušební značka `QA-TRIAL-MARKER-5c1e`.
**Předává:** `runner/log-check.mjs`: `countMarker(logText, marker)` → číslo; job `log-check` (`needs: round`, `if: always()`, `permissions: actions: read`) stáhne log jobu kola a do logu napíše jen `log-check: done markers=<n>`; při `n > 0` job spadne.

## Postup
- doplnit při uzavření kroku 4

## Hotovo, když
- [ ] Toto repo je na GitHubu (otázka 4) a Tomáš napsal „pushni“ pro obě repa.
- [ ] Tomáš v soukromém repu na stránce Actions → Round → Run workflow spustí kolo s číslem 1 a v `mode` `trial`; běh skončí `success`.
- [ ] `gh api repos/tomaspolak82-commits/booking-qa-evaluator-runs/contents/trials/1/verdict.json` → `state` je `caught`.
- [ ] Job `log-check` napíše `markers=0`; zkouška opačně: kontrola na podstrčeném textu se značkou vrátí 1 (`tests/log-check.test.js`).
- [ ] Druhé spuštění s číslem 1 → log `round: skipped`, v `trials/1/` se nic nezmění (commit soukromého repa stejný).
- [ ] Minuty kola zapsané do `docs/spec.md` oddíl 8.

## Výsledek
