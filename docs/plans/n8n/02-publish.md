# Krok 2: Zápis na stránku a hlídač zvenku

**Cíl:** řádek hotového kola zapíše na stránku workflow veřejného repa a dlouhé ticho ohlásí GitHub, i když n8n neběží.
**Plní:** P7, P10, R3, R4, R6.
**Soubory:** vytvořit `.github/workflows/publish-rounds.yml`, `.github/workflows/watchdog.yml`, `runner/publish-rounds.mjs`, `runner/watchdog.mjs`, `tests/publish-rounds.test.js`, `tests/watchdog.test.js`; změnit `src/site-data.js`, `.github/workflows/pages.yml`, `tests/fixtures/workflow-checks.mjs`, `docs/architecture.md` (A8, tabulka Díly), `docs/decisions.md`.
**Přebírá:** `siteRows`, `siteFile`, `checkSiteData` z `src/site-data.js`.
**Předává:** workflow `publish-rounds.yml` se vstupem `data` (nejvýš 65 535 znaků, jen ostrá kola) = JSON `{ rounds: [{ round, state, tested, costUsd }], runs: [{ displayTitle, conclusion, startedAt, updatedAt }] }`.

## Postup
- [x] `siteRows`: kolo se `state` `null` a `tested` `true` je kolo bez výsledku (`infra_fail`), ne čekající. Test.
- [x] `siteRows`: kolo se `state` `config_error` na stránku nepatří (spec, sekce 5 bod 16), dnes by se tam dostalo. Test.
- [x] `runner/publish-rounds.mjs`: ověří vstup, spočítá řádky, zachová `review` a `disputed`, zkontroluje přes `checkSiteData`. Kolo, které na stránce už je, nesmí ze vstupu zmizet. Stejná data = žádný commit. Do logu jen počty.
- [x] `publish-rounds.yml`: jen `workflow_dispatch`, `contents: write`, vstup přes proměnnou prostředí, před commitem `npm test`, souběh po jednom.
- [x] `pages.yml`: navíc `workflow_run` po úspěšném `publish-rounds.yml`; zápis z workflow totiž podle dokumentace GitHubu událost `push` nespustí.
- [x] `watchdog.yml`: pondělí a čtvrtek mimo celou hodinu, práh 5 dní, zpráva s větou pro novou session bez cest z PC. Zapne se až v kroku 5, do té doby jen ruční spuštění.
- [ ] Vypsat Tomášovi commity, které odejdou, a počkat na slovo „push“. Potom workflow spustit s dnešními daty.

## Hotovo, když
- [x] `npm test` → 0 fail
- [ ] běh `publish-rounds.yml` s dnešními daty → `success`, žádný nový commit, stránka beze změny
- [ ] ruční běh `watchdog.yml` s prahem 0 dní spadne a Tomášovi přijde e-mail od GitHubu

## Výsledek
2026-12-21: workflow a skripty hotové, `npm test` → 509 pass, 0 fail, `actionlint` bez chyby (jen varování na `try`, stejné jako u ostatních workflow). Místně: s dnešními daty zůstal `rounds.json` bajt po bajtu stejný, se dvěma vymyšlenými koly navíc prošly všechny testy. Zbývá push a dva běhy na GitHubu.

- Odchylka: vstup jde ze souboru události (`GITHUB_EVENT_PATH`), ne přes proměnnou prostředí; ta by byla ve veřejném logu.
- Odchylka: `runs` smí mít jen ostrá kola (`Round N (live), attempt M`), jiný název vstup odmítne. Kolo bez běhu v seznamu si nechá datum a dobu ze stránky.
- Mez: stejná data commit neudělají, `pages.yml` ale stránku zveřejní znovu ve stejné podobě.
