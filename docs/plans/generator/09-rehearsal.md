# Krok 9: Kolo nanečisto v Actions

**Cíl:** celá cesta s vymyšlenou chybou proběhla v GitHub Actions.
**Plní:** P3, P4, P12 (útrata); pravidla R4, R14, R15, R19, R21.
**Soubory:** podle nálezů; `README.md` (stav), `docs/spec.md` sekce 8 (minuty a útrata).
**Přebírá:** režim `rehearsal` z kroků 7 a 8; záznam kola v `rehearsals/<id>/` (`round.json`, `verdict.json`, `summary.json`, `prepared.json`, `logs/`), který session nečte (A11). V logu jobu `measure` jsou jen řádky `clean build`, `clean start`, `bug build`, `bug start`, `baseline`, `mutant`, `round` se stavem, sekundami a minutami; u `record` a `log-check` počty.
**Předává:** změřené minuty a cenu kola pro rozpočet v části 3.

## Postup
- [x] Volající `runs-repo/.github/workflows/round.yml`: nový pin, předání tří tajných údajů jménem (jako v `model-trial.yml`) a volba `rehearsal`; všechno naráz, starý pin klíče nezná. Skupina souběhu `round` už je v obou volajících souborech, do soukromého repa se musí dostat s nimi.
- [x] Pořadí: commit volajícího souboru tady → Tomáš „pushni“ veřejné repo → ověřit, že `ci.yml` prošlo → Tomáš uloží `round.yml` a `model-trial.yml` do soukromého repa přes web GitHubu (push tam nejde, viz `05-model-trial.md`) → porovnat blob → Tomáš spustí kolo. Pin je `c70086d`, poslední commit se změnou kódu kola; na GitHub se dostane tímtéž pushem, do té doby soubor do soukromého repa nepatří.
- [x] Nejdřív kolo `trial` (volné číslo je 5): bez modelů a bez ceny ověří sestavení a start skutečné aplikace, oba běhy, zápis a `log-check`. Teprve pak `rehearsal`.
- [x] První kolo nanečisto musí mít číslo 1: jen v něm smí chybět `ledger.json`.
- [x] Session čte logy kola, až když `log-check` skončí bez nálezu; jinak se zastaví a řekne to Tomášovi.
- [x] Přerušení: kolo nanečisto č. 2, `attempt` 1, zrušit hned, jak po jobu `keep` začne job `measure`, nejpozději než se v jeho logu objeví `bug start: ok`. Po tomto řádku už běží testy (řádek `baseline` se píše až po nich) a zrušené kolo má konečný `infra_fail`, který se neopakuje. Pak spustit č. 2 znovu s `attempt` 2. V logu `start` má být `prepare: ready` a stejné `calls` i `cost` jako v prvním pokusu. `ledger.json` už chyby má z prvního pokusu, druhý zápis je nezdvojí.
- [x] Minuty: z přehledu jobů opsat dobu všech pěti, porovnat s odhadem 20 účtovaných minut a se součtem limitů 230 minut proti hlídači 240 (`docs/decisions.md`, „Kontrola sestavení a startu chyb před testy“).
- [x] Jednostránková ukázka výsledku bez obsahu chyby: co se měřilo, počet testů, čistý běh, běh s chybou, verdikt, cena a čas. Posoudí Tomáš a ideálně člověk mimo projekt: řekne vlastními slovy, co se změřilo.

## Hotovo, když
- [x] Tomáš spustí kolo v režimu `rehearsal`; všechny joby `success`, stav `caught` nebo `not_caught`, `log-check` 0 nálezů
- [x] druhé kolo úmyslně přerušené před testy (zrušení běhu) a spuštěné znovu: v logu je, že se použila zapsaná chyba, a útrata nevzrostla
- [x] jiné kolo v režimu `trial` dál končí `caught`
- [x] minuty a cena zapsané ve spec; verdikt kola nanečisto se do žádného skóre nepočítá

## Výsledek
- **Soubory v soukromém repu (2026-12-20):** `round.yml` a `model-trial.yml` vložila session přes web GitHubu na Tomášův pokyn, bloby se shodují s `runs-repo/`.
- **Kolo `trial` č. 5 (běh 50609499448, 2026-12-20): `caught`.** `log-check`: `logs=3 markers=0`. Čistý běh i běh s chybou po 148 testech (383 a 381 s), sestavení po 16 s, zápis 11 souborů bez odmítnutí. Doba jobů: `start` 15 s, `measure` 15 min 11 s, `record` 17 s, `log-check` 14 s, `keep` přeskočený (v režimu `trial` není co uložit). Po zaokrouhlení každého jobu nahoru 19 účtovaných minut; je to výpočet, ne údaj z vyúčtování.
- **Kolo `rehearsal` č. 1 (běh 50611480513, 2026-12-20): `caught`.** Všech pět jobů `success`, `log-check`: `logs=4 markers=0`. Spustila ho session na Tomášův pokyn. Tři vyrobené chyby, každá na jeden pokus, 6 volání, 0,435 USD; `keep` zapsal 3. Čistý běh i běh s chybou po 148 testech (357 a 344 s), zápis 11 souborů bez odmítnutí.
- **Minuty kola č. 1:** `start` 3 min 56 s, `keep` 18 s, `measure` 14 min 14 s, `record` 19 s, `log-check` 15 s. Po zaokrouhlení každého jobu nahoru 22 proti odhadu 20 (výpočet, ne údaj z vyúčtování). Součet limitů jobů 230 minut zůstává hluboko pod hlídačem 240.
- **Cena je vyšší než odhad** 0,34 USD pro tři chyby od Gemini Flash ze zkoušky modelů; je to jedno měření. Kola nanečisto vybírají Gemini Flash vždy, protože se do historie výběru nepočítají (`src/pick.js`); ostrá kola střídají oba výrobce, odhad je asi 2,7 USD za 10 kol.
- **Jedna chyba na kolo:** po kole č. 1 změněno (`docs/decisions.md`, „Jedna chyba na kolo“), volající `round.yml` má nový pin `4d2d6c0`. Kolo č. 2 už běží s ním.
- **Kolo `rehearsal` č. 2, pokus 1 (běh 50619562806): zrušené hned po začátku jobu `measure`.** `keep` chybu předtím uložil. `log-check` selhal bez výsledku, protože job `record` zrušený před prvním krokem nemá log; log pokusu 1 proto není ověřený a session ho nečetla. Oprava s testem: commit `fb132cf`, v soukromém repu je od 2026-12-20 (pin `fb132cf`, blob se shoduje), v Actions na zrušeném kole zatím neběžela.
- **Kolo `rehearsal` č. 2, pokus 2 (běh 50619906130): `caught`.** `log-check`: `logs=4 markers=0`. `prepare: ready attempts=1 calls=2 cost=0.1515` bez řádku `bug:`, tedy bez nové výroby: dvě volání jsou výroba a kontrola z pokusu 1. S útratou v logu pokusu 1 to porovnané není. `start` trval 20 s místo 100 s. Účtované minuty: 21, zrušený pokus 5 (výpočet).
- **Cena jedné chyby od Gemini Flash s kontrolou:** 0,15 USD, odpovídá odhadu v zápisu „Jedna chyba na kolo“.
- **Ukázka výsledku:** `docs/rehearsal-result.html`. Tomáš ji 2026-12-20 označil za srozumitelnou; člověk mimo projekt ji neviděl.
- Krok je uzavřený 2026-12-20.
