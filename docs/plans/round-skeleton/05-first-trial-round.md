# Krok 5: První zkušební kolo v Actions

**Cíl:** Tomáš spustí zkušební kolo ručně z GitHubu, kolo doběhne s verdiktem a log Actions neobsahuje nic ze zkušební chyby.
**Plní:** P5, P9
**Soubory:** vytvořit `runner/log-check.mjs`, `tests/log-check.test.js`; změnit `.github/workflows/round.yml` (třetí job, kontrola logu), `tests/workflows.test.js`, `runs-repo/.github/workflows/round.yml` (pin), `README.md`.
**Přebírá:** celé kolo z kroku 4 (`round.yml` obou rep, záznam v `trials/<id>/`; joby `measure` a `record`, viz Výsledek kroku 4); `logStep` a `guard` z `runner/log.mjs`; zkušební značka `QA-TRIAL-MARKER-5c1e`.
**Předává:** `runner/log-check.mjs`: `countMarker(logText, marker)` → číslo; job `log-check` (`needs: [measure, record]`, `if: always()`, `permissions: contents: read, actions: read`) stáhne logy jobů `measure` a `record` a do logu napíše jen `log-check: done markers=<n>`; při `n > 0` job spadne.

## Postup
- [x] `runner/log-check.mjs` s testem napřed: `countMarker(logText, marker)`; hlavní část přes `guard` najde joby běhu (`GET /repos/{repo}/actions/runs/{run_id}/jobs`), vybere ty, jejichž název končí `measure` a `record` (u volaného workflow je název asi `round / measure`, ověř na prvním běhu), stáhne jejich logy a zaloguje jen počet. Chybějící job `measure` nebo nestažený log je chyba, ne nula. Přeskočený job `record` log nemá, ten se vynechá. Značku čti z `config/trial-bug.json` nebo slož z částí, ať není v textu workflow. Token jen přes `env` kroku.
- [x] Nejdřív ověř předpoklad z `plan.md` (log dokončeného jobu jde stáhnout z dalšího jobu téhož běhu) v dokumentaci; když neplatí, samostatné workflow `workflow_run`.
- Kontrola úniku ostrých kol (`runner/leak-check.mjs`, architektura A11) do tohoto kroku nepatří; tady se hledá jen zkušební značka v logu.
- [x] Job `log-check` v `round.yml` (`timeout-minutes: 10`): stáhne jen toto repo na `evaluator_commit` s `persist-credentials: false`. V `tests/workflows.test.js` doplnit počet jobů a kroků. `npm test` zelený.
- [x] `README.md`: stav „rozpracováno“; opravit „přes Claude API“ (generátor je Gemini API, rozhodnutí 2026-12-18) a „Stavba začne“.
- [x] Projít repo před zveřejněním (tajné údaje, `docs/` bez konkrétních chyb kromě zkušební) a lokální commit. Ten je pin.
- [x] Do `runs-repo/.github/workflows/round.yml` dosadit hash toho commitu na obě místa, `npm test`, druhý commit.
- [x] Zeptat se Tomáše na zveřejnění repa a „pushni“ pro obě repa. Založit veřejné repo na GitHubu a pushnout.
- [x] Do soukromého repa dostat `round.yml` a smazat `spike.yml` a `spike/trial.patch`. Klonování soukromého repa je zakázané (A11); postup a kontrola hashe blobu podle Výsledku kroku 2 (`02-actions-spike.md`, konce řádků).
- [x] Návod pro Tomáše na ruční spuštění: `round_id` 1, `attempt` 1, `suite_commit` = aktuální `main` sady (dát mu celý hash), `mode` trial. Pak druhé spuštění se stejným číslem a `attempt` 2.
- [x] Ověřit řádky Hotovo, když.

## Hotovo, když
- [x] Toto repo je na GitHubu (otázka 4) a Tomáš napsal „pushni“ pro obě repa.
- [x] Tomáš v soukromém repu na stránce Actions → Round → Run workflow spustí kolo s číslem 1 a v `mode` `trial`; běh skončí `success`.
- [x] `gh api repos/tomaspolak82-commits/booking-qa-evaluator-runs/contents/trials/1/verdict.json` → `state` je `caught`.
- [x] Job `log-check` napíše `markers=0`; zkouška opačně: kontrola na podstrčeném textu se značkou vrátí 1 (`tests/log-check.test.js`).
- [x] Druhé spuštění s číslem 1 → log `round: skipped`, v `trials/1/` se nic nezmění (commit soukromého repa stejný).
- [x] Minuty kola zapsané do `docs/spec.md` oddíl 8.

## Výsledek
- Kolo 1 (2026-12-19, běh 50451349069, spustil Tomáš): všechny tři joby `success`, verdikt `caught`. Chybu chytil jediný test TC-01-08, stejný jako v pokusu v kroku 2; čistý běh 148 prošlo, běh s chybou 147 prošlo a 1 spadl. `log-check: done logs=2 markers=0`, totéž vyšlo hledáním ve staženém logu na PC.
- Druhé spuštění kola 1 (`attempt` 2, běh 50454831651): `round: skipped`, job `record` přeskočený, žádný artefakt, poslední commit soukromého repa beze změny (`2e2e14f`).
- Log dokončeného jobu jde stáhnout z dalšího jobu téhož běhu; předpoklad z `plan.md` platí. Joby volaného workflow se jmenují `round / measure` apod.
- Minuty: měření 13,3, po zaokrouhlení tří jobů asi 16 minut za kolo. `npm test` → 82 pass, 0 fail.
- Repo `booking-qa-evaluator` je od 2026-12-19 veřejné. Soubory pokusu (`spike.yml`, `spike/trial.patch`) jsou v soukromém repu smazané.
- Odchylka: do soukromého repa se `.github/workflows/` mění přes web GitHubu, ne pushem. Klonování je zakázané a přihlášení `gh` nemá scope `workflow` (zápis přes API vrací 404). Předvyplněný formulář: `https://github.com/<repo>/new/main?filename=<cesta>&value=<obsah>`; po uložení porovnat blob.
- Každá změna `runner/`, `src/`, `config/` nebo `round.yml` se v kolech projeví až po pushi a novém pinu v soukromém repu. Teď je pin `cb58c23`.
