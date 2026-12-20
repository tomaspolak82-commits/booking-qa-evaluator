# Krok 6: Kontrola souladu

**Cíl:** kroky 1 až 5 odpovídají zadání a architektuře.
**Soubory:** jen tento soubor a případné nové kroky 6a, 6b.
**Přebírá:** hotové kroky 1 až 5.
**Předává:** seznam nálezů k opravě jako nové kroky.

## Postup
- [x] Agent `critic` podle oddílu „Kontrola souladu“ skillu `planovani`; dostane jen cesty a zákaz číst výstupy generátoru v soukromém repu.
- [x] Každý nález ověřit, opravy zapsat jako kroky 6a a další před krok 7.

## Hotovo, když
- [x] každý nález má rozhodnutí (krok, vědomě neřešíme, vyvráceno)
- [x] `npm test` → 0 fail

## Výsledek
Agent `critic` (2026-12-20): 6 nálezů, všechny ověřené v kódu a dokumentech, žádný vyvrácený. `npm test` → 280 pass, 0 fail.

| # | Nález | Závažnost | Rozhodnutí |
|---|---|---|---|
| 1 | A3 a bod 18 tvrdí, že OpenAI nic neukládá; nastavení OpenRouteru uložení kvůli zneužití dovoluje | vysoká | krok 6b |
| 2 | Vyrobená chyba se vrátí až po kontrole: při pádu zmizí i s cenou a kontrolu nejde dokončit samostatně | střední | krok 6a |
| 3 | Otisky se porovnávají jen s chybami, které se posílají modelu, tedy z jedné oblasti | střední | krok 6a |
| 4 | Při výpadku všech modelů se ztratí, že některý klíč neplatí | střední | krok 6a |
| 5 | Útrata zkoušek modelů a ověření modelů se nikam nepředává, měsíční strop v n8n ji neuvidí (R19) | střední | vědomě neřešíme; dosud asi 0,79 USD, hlídají limity u OpenRouteru a Googlu. Vrátit se při plánu části 3 (rozpočet), nebo před další zkouškou modelů |
| 6 | R21 a bod 15 nezmiňují výjimku ze zkoušky č. 1 (posouzení modelem Astra) | nízká | vědomě neřešíme; výjimka je v `docs/decisions.md`, zápis „Výrobci chyb“. Kontrola celku (krok 10) ji musí u R21 uvést |

Drobnost bez kroku: `pickModel` v `src/pick.js` vybírá podle `backup`, ne podle role `bug`; dnes mají oba hlavní modely obě role.
