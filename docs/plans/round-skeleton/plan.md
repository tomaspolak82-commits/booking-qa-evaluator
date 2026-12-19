# Hrubé kolo v Actions: plán

Krok prováděj podle skillu `planovani`, oddíl „Provedení kroku“. Čti jen tento soubor, soubor svého kroku a architekturu z řádku Architektura.

**Cíl:** v soukromém repu kol jde z GitHubu ručně spustit zkušební kolo: příprava, čistý běh jádra sady, zkušební chyba, druhý běh, verdikt po jednotlivých testech a záznam, a v logu Actions není nic z chyby.
**Zadání:** `docs/spec.md` (P2, P5, P6, P9 část; R1, R2, R4, R9, R13), `docs/roadmap.md` řádek 1.
**Přístup:** nejdřív základ repa s testem architektury, pak samostatný pokus v Actions, který ověří nejrizikovější předpoklad (sada pustí v jednom jobu dva běhy, druhý se změněnou aplikací). Logika verdiktu a souhrnu vznikne jako čisté funkce s testy, skript kola je jen spojí. Bez generátoru: chybu dodá pevná zkušební chyba.
**Architektura:** `docs/architecture.md`

## Platí pro všechny kroky
- Node 24.16.0, ES moduly, testy `node:test` přes `npm test`; v části 1 žádná závislost z npm.
- Sada `tomaspolak82-commits/booking-qa-suite`, aplikace `tomaspolak82-commits/massage-booking`; commit aplikace se čte ze sady (`scripts/lib/config.mjs`, `APP_COMMIT`), nikdy se nepíše ručně.
- Sada se pouští jen svými skripty: `scripts/ci/retry.sh`, `scripts/ci/db-up.sh`, `scripts/ci-setup-db.mjs`, `scripts/ci-run.mjs`; aplikace musí ležet v `<sada>/app_src`.
- Runner `ubuntu-24.04`, `timeout-minutes: 115` (od kroku 5a, dřív 45; důvod v `docs/decisions.md` 2026-12-19).
- Soukromé repo kol `tomaspolak82-commits/booking-qa-evaluator-runs`. Zkušební kola zapisují do `trials/<id>/`, nikdy do `rounds/`, `ledger.json` ani `summaries/`.
- Zkušební značka v každé zkušební chybě: `QA-TRIAL-MARKER-5c1e`. Kontrola úniku hledá přesně tento text.
- Podprocesu se před spuštěním odebere `GITHUB_STEP_SUMMARY`, `GITHUB_OUTPUT`, `GITHUB_ENV` a `GITHUB_PATH` (sada do nich jinak píše text výsledku).
- Push do jakéhokoli repa jen po Tomášově „pushni“. Do repa sady ani aplikace evaluator nikdy nezapisuje (R9).

## Kroky
Plán dokončen 2026-12-19.

| # | Krok | Co půjde vidět nebo ověřit | Závisí na | Stav |
|---|---|---|---|---|
| 1 | [Základ repa a test architektury](01-repo-base.md) | `npm test` zelený; podstrčené porušení každého pravidla test shodí | – | hotový |
| 2 | [Pokus v Actions: dva běhy v jednom jobu](02-actions-spike.md) | běh v soukromém repu: čistý běh zelený, druhý se zkušební chybou doběhne a má stejné testy; databáze znovu založená | Tomáš: „pushni“ do soukromého repa | hotový |
| 3 | [Verdikt a souhrn kola](03-verdict-summary.md) | testy R1, R2, stavů kola a kontroly souhrnu zelené | 1 | hotový |
| 4 | [Skript kola a workflow](04-round-script.md) | `npm test` zelený včetně kontroly workflow (A8); skript kola projde nanečisto s podstrčenými výsledky | 2, 3 | hotový |
| 5 | [První zkušební kolo v Actions](05-first-trial-round.md) | Tomáš spustí kolo v GitHubu, v `trials/<id>/` je verdikt `caught`, kontrola logu najde 0 značek; druhé spuštění stejného čísla nic neudělá | 4, Tomáš: „pushni“ | hotový |
| 5a | [Opravy po kontrole celku](05a-check-fixes.md) | `npm test` zelený; kolo 2 v GitHubu skončí `caught` s novým kódem | 5, Tomáš: „pushni“ a nový pin | hotový |
| 5b | [Souhrn i pro násilně ukončené kolo](05b-killed-round-summary.md) | test: kolo zabité uprostřed testů má platný `summary.json` se stavem `infra_fail` | 5a | hotový |
| 5c | [Pád prostředí není chycená chyba](05c-false-caught.md) | `npm test` zelený; skutečné záznamy sady s pádem dají `infra_fail` | 5b | hotový |
| 5d | [Výpadek prostředí v obou bězích](05d-environment-failures.md) | `npm test` zelený; skutečná selhání databáze a prohlížeče ze záznamů sady dají `infra_fail` | 5c | hotový |
| 5e | [Pád prohlížeče při otevírání stránky](05e-browser-crash.md) | `npm test` zelený; skutečný záznam sady z 2026-12-14 dá `infra_fail` | 5d | hotový |
| 6 | [Kontrola celku](06-final-check.md) | zadání bod po bodu s důkazem, `/code-review` bez nálezů k opravě | 5e | hotový |

## Předpoklady a otázky
- **Sada odmítne druhý běh** (`scripts/lib/run-suite.mjs`: `app.dirty` → REFUSED). Sada přidá výslovné povolení změněné aplikace jen v Actions a jen s commitem `APP_COMMIT`; Tomáš souhlasil 2026-12-17, hotovo 2026-12-18: `QA_ALLOW_DIRTY_APP=1`, commit sady `7f4b82d`.
- **Zkušební data čitelná z PC** (Tomáš souhlasil 2026-12-17): `trials/` a artefakty a logy zkušebních běhů smí session evaluatoru číst (doplnění A11), zkušební chyba leží veřejně v `config/trial-bug.json` (doplnění tabulky Díly). Ostrá kola ji nikdy nepoužijí. Zápis do architektury v kroku 4.
- **Repa** (Tomáš souhlasil 2026-12-17): soukromé `booking-qa-evaluator-runs` založené 2026-12-17; toto repo se zveřejní v kroku 5 s README „rozpracováno“.
- **Log jobu přes API:** ověřeno v kroku 5 (2026-12-19): log dokončeného jobu jde stáhnout z dalšího jobu téhož běhu (`GET /repos/{owner}/{repo}/actions/jobs/{job_id}/logs`).
- **Souhrn ve zkušebním kole** má oblast `trial`; seznam oblastí `config/areas.json` vznikne v části 2, funkce souhrnu proto dostane povolené oblasti jako parametr.

## Kde to nejspíš selže
1. Text chyby nebo padlého testu projde do logu Actions nebo do souhrnu běhu (Playwright, `ci-run.mjs`, `GITHUB_STEP_SUMMARY`): test v kroku 1 (`exec.mjs`) a kontrola logu v kroku 5.
2. Druhý běh nepustí všechny testy prvního (pád serveru, přerušení): stav `infra_fail` bez verdiktu, test v kroku 3.
3. Zkušební chyba se nesestaví: stav `invalid`, test v kroku 3.
4. Stejné číslo kola spuštěné dvakrát: druhé skončí bez práce, test v kroku 3 (funkce) a zkouška v kroku 5.
5. Databáze z prvního běhu zůstane pro druhý: zkouška v kroku 2.

## Rozhodnutí během práce
- Běh pro verdikt má tvar `{ status, tests, reportErrors }` (krok 3, 2026-12-19): aplikace, která se s chybou sestaví, ale nenaběhne, je `invalid`, a pozná se jen z `summary.reportErrors` v `record.json`.
