# Krok 10: Kontrola celku

**Cíl:** část 2 je hotová a doložená.
**Plní:** P3, P4, P12 (útrata); R5, R10, R12, R14 až R21.
**Soubory:** tento soubor, `docs/roadmap.md`, `docs/decisions.md`, případné nové kroky.
**Přebírá:** všechny kroky 1 až 9.
**Předává:** stav části 2 v `docs/roadmap.md`.

## Postup
- [ ] Kontrola souladu nad celým plánem (agent `critic`).
- [ ] Zadání bod po bodu, ke každému důkaz (test nebo číslo běhu).
- [ ] Položky z „Kde to nejspíš selže“ vyzkoušet.
- [ ] Před prvním ostrým kolem ([druhý názor](../../second-opinion-2026-12-20-part-2.md)): dát kontrolnímu modelu všechny soubory oblasti a přepočítat nejvyšší cenu; ověřit, že v oblasti lhůt pro rezervaci jde vyrobit chyba, jinak ji sloučit s volnými časy; podle čísel z kroku 9 rozhodnout, jestli vyrábět tři chyby předem, nebo méně.
- [ ] `/code-review` nad změnami celého plánu.
- [ ] Nálezy k opravě jako kroky před tento krok, pak ho provést znovu; ostatní vypsat Tomášovi.

## Hotovo, když
- [ ] `npm test` → 0 fail, `plan-check` 0 FAIL
- [ ] žádný nález k opravě a v tabulce žádný otevřený krok

## Výsledek
