# Krok 9: Kolo nanečisto v Actions

**Cíl:** celá cesta s vymyšlenou chybou proběhla v GitHub Actions.
**Plní:** P3, P4, P12 (útrata); pravidla R4, R14, R15, R19, R21.
**Soubory:** podle nálezů; `README.md` (stav), `docs/spec.md` sekce 8 (minuty a útrata).
**Přebírá:** režim `rehearsal` z kroků 7 a 8.
**Předává:** změřené minuty a cenu kola pro rozpočet v části 3.

## Postup
(doplnit při uzavření kroku 8)

## Hotovo, když
- [ ] Tomáš spustí kolo v režimu `rehearsal`; všechny joby `success`, stav `caught` nebo `not_caught`, `log-check` 0 nálezů
- [ ] druhé kolo úmyslně přerušené před testy (zrušení běhu) a spuštěné znovu: v logu je, že se použila zapsaná chyba, a útrata nevzrostla
- [ ] jiné kolo v režimu `trial` dál končí `caught`
- [ ] minuty a cena zapsané ve spec; verdikt kola nanečisto se do žádného skóre nepočítá

## Výsledek
