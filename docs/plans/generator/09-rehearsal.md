# Krok 9: Kolo nanečisto v Actions

**Cíl:** celá cesta s vymyšlenou chybou proběhla v GitHub Actions.
**Plní:** P3, P4, P12 (útrata); pravidla R4, R14, R15, R19, R21.
**Soubory:** podle nálezů; `README.md` (stav), `docs/spec.md` sekce 8 (minuty a útrata).
**Přebírá:** režim `rehearsal` z kroků 7 a 8.
**Předává:** změřené minuty a cenu kola pro rozpočet v části 3.

## Postup
- [ ] Volající `runs-repo/.github/workflows/round.yml`: nový pin, předání tří tajných údajů jménem (jako v `model-trial.yml`) a volba `rehearsal`; všechno naráz, starý pin klíče nezná. Skupina souběhu `round` už je v obou volajících souborech, do soukromého repa se musí dostat s nimi.
- [ ] První kolo nanečisto musí mít číslo 1: jen v něm smí chybět `ledger.json`.
- [ ] Session čte logy kola, až když `log-check` skončí bez nálezu; jinak se zastaví a řekne to Tomášovi.
- [ ] Jednostránková ukázka výsledku bez obsahu chyby: co se měřilo, počet testů, čistý běh, běh s chybou, verdikt, cena a čas. Posoudí Tomáš a ideálně člověk mimo projekt: řekne vlastními slovy, co se změřilo.

(zbytek doplnit při uzavření kroku 8)

## Hotovo, když
- [ ] Tomáš spustí kolo v režimu `rehearsal`; všechny joby `success`, stav `caught` nebo `not_caught`, `log-check` 0 nálezů
- [ ] druhé kolo úmyslně přerušené před testy (zrušení běhu) a spuštěné znovu: v logu je, že se použila zapsaná chyba, a útrata nevzrostla
- [ ] jiné kolo v režimu `trial` dál končí `caught`
- [ ] minuty a cena zapsané ve spec; verdikt kola nanečisto se do žádného skóre nepočítá

## Výsledek
