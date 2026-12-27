# Krok 1: Plánovač a zápis na stránku

**Cíl:** kola se umí sama spouštět, opakovat po výpadku, zastavit a zapsat na stránku; zapnou se až v kroku 5.
**Plní:** P1, P7, P8, P12, R7, R8.
**Soubory:** přesunout `n8n/code/decide.js` → `src/plan-round.js` (`git mv`, pak zjednodušit); vytvořit `runner/plan-round.mjs`, `runner/publish-input.mjs`, `.github/workflows/plan-round.yml`, `tests/plan-round.test.js`, `tests/publish-input.test.js`; změnit `.github/workflows/status.yml`, `.github/workflows/watchdog.yml`, `tests/architecture.test.js`, `tests/workflows.test.js`, `docs/architecture.md`, `docs/spec.md`; testy `tests/n8n-decide*.test.js` převést na `tests/plan-round.test.js`.
**Přebírá:** `decide` (pravidla rozpočtu, opakování, čísel kol, tří `invalid`), `publish-rounds.yml` se vstupem `{ rounds, runs }`, `src/site-data.js`, `watchdog.yml`.
**Předává:** `planRound({ now, runs, jobs, status, suiteHead })` → `{ action: 'start' | 'wait' | 'stop', round, attempt, suiteCommit, reason }`; `publishInput({ status, runs })` → vstup pro `publish-rounds.yml`.

## Postup
- [x] `src/plan-round.js`: bez paměti. Kolo je na řadě 3 kalendářní dny po začátku posledního ostrého kola, od 3:00 `Europe/Prague`. `wait`: kolo nebo Status běží, není čas, strop. `start` se stejným číslem a commitem a pokusem o 1 vyšším: poslední kolo skončilo dřív, než začaly testy (dnešní `testsDidNotRun`), nejvýš 3 pokusy včetně prvního, jeden na každou noční kontrolu. Potom, i u jiného selhání, nové číslo až podle plánu. Nahrazuje opakování do 2 hodin (spec P7, R8).
- [x] `stop` s důvodem: `leak` (červený `log-check`), `setup` (`config_error`), `invalid` (3 za sebou), `silent` (běh přes 5 hodin). Chybějící data = `wait` s důvodem v logu.
- [x] `runner/plan-round.mjs`: načte data přes API s `GITHUB_TOKEN`, provede akci. `start` = `workflow_dispatch` na `round.yml` (podle dokumentace GitHubu ho `GITHUB_TOKEN` ve stejném repu spustit smí). `stop` = vypne workflow plánovače a skončí chybou, takže přijde jeden e-mail; Tomáš ho znovu rozběhne na stránce workflow: „Enable workflow“ a pak „Run workflow“. Ruční spuštění (`workflow_dispatch`) důvody `leak`, `setup` a `invalid` přeskočí a rovnou spustí nové kolo, i když ještě není čas; strop a běžící kolo platí i pro něj. Tím se poslední stav změní a noční kontrola se kvůli starému důvodu znovu nevypne.
- [x] `plan-round.yml` jako `workflow_call`, práva `actions: write`, `contents: read`, souběh po jednom. Volající v soukromém repu bude mít cron `17 2,4 * * *` (UTC) a `workflow_dispatch`; napsat ho do `docs/architecture.md` nebo souboru, odkud ho krok 5 nahraje.
- [x] `status.yml`: job `publish` po zápisu stavu, jen když `log-check` posledního kola prošel. Seznam běhů a stavy jobů čte s `GITHUB_TOKEN` (job dostane `actions: read`). Pošle všechna ostrá kola tokenem `PUBLISH_TOKEN` na `publish-rounds.yml`. Token je ve `workflow_call` nepovinný secret a v prostředí jen tohoto kroku; když chybí, job skončí s hláškou, že se nezveřejňuje, a stav se zapíše (token vznikne až v kroku 5).
- [x] `watchdog.yml`: text bez n8n a `schedule` `23 6 * * 1,4`. Ve veřejném repu se plán po 60 dnech bez aktivity vypne; kola sama dělají commity, stačí poznámka.
- [x] Architektura, spec (P1, P7, P8, P12, R8, body o tlačítku a e-mailech; na stropu se kolo nespustí bez e-mailu a po 5 dnech se ozve hlídač) a test architektury: díl n8n zrušit, A6 a A7 přepsat na plánovač.

## Hotovo, když
- [x] `npm test` → 0 fail; testy pokrývají: v čas, předčasně, běžící kolo, dvě kontroly po sobě, výpadek před testy, pád po začátku testů, strop USD i minut, neznámou útratu, první den měsíce, každý důvod `stop`
- [x] `planRound` nad skutečnými daty vrátí `wait` a správný důvod: data stáhnout přes `gh api` (`status.json`, běhy, joby) do souborů ve scratchpadu a funkci zavolat nad nimi, token není potřeba
- [x] `actionlint` bez chyby

## Výsledek
Hotovo 2026-12-27. `npm test` → 504 pass, 0 fail. `actionlint` (Docker) u nových souborů bez nálezu; starší nálezy jsou jen nepoužitá proměnná `try` a klíč `queue`, který nástroj nezná a GitHub ho používá. Nad skutečnými daty: dnes `not due`, ručně a 30. 12. `budget`, 1. 1. 2027 `start` kola 17. Vstup pro stránku ze skutečných dat stránku nezmění.

- Odchylka: čerstvost útraty se nepozná z běhu Status, ale z nového pole `writtenAt` ve `status.json`. Důvod: nepovedený zápis na stránku obarví běh Status červeně a plánovač by už nic nespustil. Uložený `status.json` pole nemá, první kontrola proto pustí Status.
- Odchylka: `status.json` má u kola i `suiteCommit`, jinak by plánovač bez paměti neznal commit pro opakovaný pokus.
- Odchylka: při `no status` plánovač Status sám pustí znovu.
- Odchylka: běhy se čtou za 40 dní po stránkách, ne posledních 100, a jednojobovým běhům se nepřičítá 6 minut; 60 kontrol měsíčně by jinak samo vyčerpalo strop minut.
- Odchylka: ruční spuštění po výpadku před testy zopakuje stejné kolo místo nového čísla, už zaplacená chyba se použije.
- Volající `runs-repo/.github/workflows/plan-round.yml` má místo pinu čtyřicet `f`, pin doplní krok 5.
