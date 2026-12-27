# Krok 1: Plánovač a zápis na stránku

**Cíl:** kola se umí sama spouštět, opakovat po výpadku, zastavit a zapsat na stránku; zapnou se až v kroku 5.
**Plní:** P1, P7, P8, P12, R7, R8.
**Soubory:** přesunout `n8n/code/decide.js` → `src/plan-round.js` (`git mv`, pak zjednodušit); vytvořit `runner/plan-round.mjs`, `runner/publish-input.mjs`, `.github/workflows/plan-round.yml`, `tests/plan-round.test.js`, `tests/publish-input.test.js`; změnit `.github/workflows/status.yml`, `.github/workflows/watchdog.yml`, `tests/architecture.test.js`, `tests/workflows.test.js`, `docs/architecture.md`, `docs/spec.md`; testy `tests/n8n-decide*.test.js` převést na `tests/plan-round.test.js`.
**Přebírá:** `decide` (pravidla rozpočtu, opakování, čísel kol, tří `invalid`), `publish-rounds.yml` se vstupem `{ rounds, runs }`, `src/site-data.js`, `watchdog.yml`.
**Předává:** `planRound({ now, runs, jobs, status, suiteHead })` → `{ action: 'start' | 'wait' | 'stop', round, attempt, suiteCommit, reason }`; `publishInput({ status, runs })` → vstup pro `publish-rounds.yml`.

## Postup
- [ ] `src/plan-round.js`: bez paměti. Kolo je na řadě 3 kalendářní dny po začátku posledního ostrého kola, od 3:00 `Europe/Prague`. `wait`: kolo nebo Status běží, není čas, strop. `start` se stejným číslem a commitem a pokusem o 1 vyšším: poslední kolo skončilo dřív, než začaly testy (dnešní `testsDidNotRun`), nejvýš 3 pokusy. Potom, i u jiného selhání, další kolo až podle plánu.
- [ ] `stop` s důvodem: `leak` (červený `log-check`), `setup` (`config_error`), `invalid` (3 za sebou), `silent` (běh přes 5 hodin). Chybějící data = `wait` s důvodem v logu.
- [ ] `runner/plan-round.mjs`: načte data přes API s `GITHUB_TOKEN`, provede akci. `start` = `workflow_dispatch` na `round.yml` (podle dokumentace GitHubu ho `GITHUB_TOKEN` ve stejném repu spustit smí). `stop` = vypne workflow plánovače a skončí chybou, takže přijde jeden e-mail; znovu ho zapne Tomáš tlačítkem „Enable workflow“.
- [ ] `plan-round.yml` jako `workflow_call`, práva `actions: write`, `contents: read`, souběh po jednom. Volající v soukromém repu bude mít cron `17 2,4 * * *` (UTC) a `workflow_dispatch`; napsat ho do `docs/architecture.md` nebo souboru, odkud ho krok 5 nahraje.
- [ ] `status.yml`: job `publish` po zápisu stavu, jen když `log-check` posledního kola prošel. Pošle všechna ostrá kola tokenem `PUBLISH_TOKEN` na `publish-rounds.yml`. Token je v prostředí jen tohoto kroku.
- [ ] `watchdog.yml`: text bez n8n a `schedule` `23 6 * * 1,4`. Ve veřejném repu se plán po 60 dnech bez aktivity vypne; kola sama dělají commity, stačí poznámka.
- [ ] Architektura, spec (P1, P7, P8, body o tlačítku a e-mailech) a test architektury: díl n8n zrušit, A6 a A7 přepsat na plánovač.

## Hotovo, když
- [ ] `npm test` → 0 fail; testy pokrývají: v čas, předčasně, běžící kolo, dvě kontroly po sobě, výpadek před testy, pád po začátku testů, strop USD i minut, neznámou útratu, první den měsíce, každý důvod `stop`
- [ ] `node runner/plan-round.mjs` v režimu jen pro čtení nad skutečnými daty vypíše `wait` a správný důvod
- [ ] `actionlint` bez chyby

## Výsledek
(vyplní se při uzavření)
