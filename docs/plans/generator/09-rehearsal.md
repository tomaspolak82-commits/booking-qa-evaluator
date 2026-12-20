# Krok 9: Kolo nanečisto v Actions

**Cíl:** celá cesta s vymyšlenou chybou proběhla v GitHub Actions.
**Plní:** P3, P4, P12 (útrata); pravidla R4, R14, R15, R19, R21.
**Soubory:** podle nálezů; `README.md` (stav), `docs/spec.md` sekce 8 (minuty a útrata).
**Přebírá:** režim `rehearsal` z kroků 7 a 8; záznam kola v `rehearsals/<id>/` (`round.json`, `verdict.json`, `summary.json`, `prepared.json`, `logs/`), který session nečte (A11). V logu jobu `measure` jsou jen řádky `clean build`, `clean start`, `bug build`, `bug start`, `baseline`, `mutant`, `round` se stavem, sekundami a minutami; u `record` a `log-check` počty.
**Předává:** změřené minuty a cenu kola pro rozpočet v části 3.

## Postup
- [x] Volající `runs-repo/.github/workflows/round.yml`: nový pin, předání tří tajných údajů jménem (jako v `model-trial.yml`) a volba `rehearsal`; všechno naráz, starý pin klíče nezná. Skupina souběhu `round` už je v obou volajících souborech, do soukromého repa se musí dostat s nimi.
- [ ] Pořadí: commit volajícího souboru tady → Tomáš „pushni“ veřejné repo → ověřit, že `ci.yml` prošlo → Tomáš uloží `round.yml` a `model-trial.yml` do soukromého repa přes web GitHubu (push tam nejde, viz `05-model-trial.md`) → porovnat blob → Tomáš spustí kolo. Pin je `c70086d`, poslední commit se změnou kódu kola; na GitHub se dostane tímtéž pushem, do té doby soubor do soukromého repa nepatří.
- [ ] Nejdřív kolo `trial` (volné číslo je 5): bez modelů a bez ceny ověří sestavení a start skutečné aplikace, oba běhy, zápis a `log-check`. Teprve pak `rehearsal`.
- [ ] První kolo nanečisto musí mít číslo 1: jen v něm smí chybět `ledger.json`.
- [ ] Session čte logy kola, až když `log-check` skončí bez nálezu; jinak se zastaví a řekne to Tomášovi.
- [ ] Přerušení: kolo nanečisto č. 2, `attempt` 1, zrušit hned, jak po jobu `keep` začne job `measure`, nejpozději než se v jeho logu objeví `bug start: ok`. Po tomto řádku už běží testy (řádek `baseline` se píše až po nich) a zrušené kolo má konečný `infra_fail`, který se neopakuje. Pak spustit č. 2 znovu s `attempt` 2. V logu `start` má být `prepare: ready` a stejné `calls` i `cost` jako v prvním pokusu. `ledger.json` už chyby má z prvního pokusu, druhý zápis je nezdvojí.
- [ ] Minuty: z přehledu jobů opsat dobu všech pěti, porovnat s odhadem 20 účtovaných minut a se součtem limitů 230 minut proti hlídači 240 (`docs/decisions.md`, „Kontrola sestavení a startu chyb před testy“).
- [ ] Jednostránková ukázka výsledku bez obsahu chyby: co se měřilo, počet testů, čistý běh, běh s chybou, verdikt, cena a čas. Posoudí Tomáš a ideálně člověk mimo projekt: řekne vlastními slovy, co se změřilo.

## Hotovo, když
- [ ] Tomáš spustí kolo v režimu `rehearsal`; všechny joby `success`, stav `caught` nebo `not_caught`, `log-check` 0 nálezů
- [ ] druhé kolo úmyslně přerušené před testy (zrušení běhu) a spuštěné znovu: v logu je, že se použila zapsaná chyba, a útrata nevzrostla
- [ ] jiné kolo v režimu `trial` dál končí `caught`
- [ ] minuty a cena zapsané ve spec; verdikt kola nanečisto se do žádného skóre nepočítá

## Výsledek
