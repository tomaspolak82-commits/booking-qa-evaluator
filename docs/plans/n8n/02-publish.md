# Krok 2: Zápis na stránku a hlídač zvenku

**Cíl:** řádek hotového kola zapíše na stránku workflow veřejného repa a dlouhé ticho ohlásí GitHub, i když n8n neběží.
**Plní:** P7, P10, R3, R4, R6.
**Soubory:** vytvořit `.github/workflows/publish-rounds.yml`, `.github/workflows/watchdog.yml`, `runner/publish-rounds.mjs`, `runner/watchdog.mjs`, `tests/publish-rounds.test.js`, `tests/watchdog.test.js`; změnit `src/site-data.js`, `.github/workflows/pages.yml`, `tests/fixtures/workflow-checks.mjs`, `docs/architecture.md` (A8, tabulka Díly), `docs/decisions.md`.
**Přebírá:** `siteRows`, `siteFile`, `checkSiteData` z `src/site-data.js`.
**Předává:** workflow `publish-rounds.yml` se vstupem `data` = JSON `{ rounds: [{ round, state, tested, costUsd }], runs: [{ displayTitle, conclusion, startedAt, updatedAt }] }`.

## Postup
- [ ] `siteRows`: kolo se `state` `null` a `tested` `true` je kolo bez výsledku (`infra_fail`), ne čekající. Test.
- [ ] `siteRows`: kolo se `state` `config_error` na stránku nepatří (spec, sekce 5 bod 16), dnes by se tam dostalo. Test.
- [ ] `runner/publish-rounds.mjs`: ověří vstup, spočítá řádky, zachová `review` a `disputed`, zkontroluje přes `checkSiteData`. Kolo, které na stránce už je, nesmí ze vstupu zmizet. Stejná data = žádný commit. Do logu jen počty.
- [ ] `publish-rounds.yml`: jen `workflow_dispatch`, `contents: write`, vstup přes proměnnou prostředí, před commitem `npm test`, souběh po jednom.
- [ ] `pages.yml`: navíc `workflow_run` po úspěšném `publish-rounds.yml`; zápis z workflow totiž podle dokumentace GitHubu událost `push` nespustí.
- [ ] `watchdog.yml`: pondělí a čtvrtek mimo celou hodinu, práh 5 dní, zpráva s větou pro novou session bez cest z PC. Zapne se až v kroku 5, do té doby jen ruční spuštění.
- [ ] Vypsat Tomášovi commity, které odejdou, a počkat na slovo „push“. Potom workflow spustit s dnešními daty.

## Hotovo, když
- [ ] `npm test` → 0 fail
- [ ] běh `publish-rounds.yml` s dnešními daty → `success`, žádný nový commit, stránka beze změny
- [ ] ruční běh `watchdog.yml` s prahem 0 dní spadne a Tomášovi přijde e-mail od GitHubu

## Výsledek
(vyplní se při uzavření)
