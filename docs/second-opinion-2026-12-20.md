# Druhý názor na pokrok a směr (2026-12-20)

Oponent: Codex gpt-6.3-astra, úsilí high, 15 nálezů ke commitu po kroku 6b. Dostal dokumenty, kód, workflow a názvy testů, bez pokynu generátoru a bez výstupů ze soukromého repa. Každý nález ověřen v kódu nebo pokusem. Závažnost je po ověření.

Závěr oponenta: směr je dobrý, pořadí 6a → 7 → 8 správné, skutečný klíč, pokyn ani vyrobenou chybu ve veřejných souborech nenašel. Měření i generátor fungují každý zvlášť, společně to zatím prokázané není.

## Přijato

| # | Nález | Závažnost | Ověřeno | Kam |
|---|---|---|---|---|
| 12 | Rezervace tří nejhorších pokusů přesáhne 5 USD, kolo by se nespustilo | vysoká | výpočet na aplikaci: 9 ze 13 oblastí | krok 6c |
| 3 | Změna počtu mezer uvnitř textu shodí výpočet otisku a zaplacená chyba se ztratí | střední | pokus: `fingerprint: no change` | krok 6a |
| 2 | `onMade` píše jen na disk jobu, trvale ukládá až `keep` | střední | čtením plánu | krok 7 |
| 4 | Chyba, se kterou aplikace nenastartuje, ukončí kolo místo přechodu na další | střední | `src/verdict.js`, P4 | krok 8 |
| 8 | Test nepozná, že si workflow stáhne evaluator z jiného commitu než z pinu | střední | pokus: `ref: main` projde testy | krok 7 |
| 13 | Kolo a zkouška modelů mají různé skupiny souběhu, název testu tvrdí opak | nízká | `tests/workflows.test.js` | krok 7 |
| 1 | Artefakt s výsledky testů bez verdiktu a souhrnu dovolí kolo opakovat | nízká, oba soubory vznikají před testy | pokus: verdikt se neuloží | krok 8 |
| 10 | Výjimka z neukládání platí pro všechny modely mimo Google; DeepSeek ji nemá jen díky dnešním poskytovatelům | nízká | dokumentace OpenRouteru | `docs/decisions.md` |
| 14 | Srozumitelná ukázka je až v části 4 | střední | roadmapa | krok 9 |
| 15 | Deset kol nepokryje 13 oblastí, číslo jde špatně pochopit | střední | spec, P10 | roadmapa, část 4 |

## Vědomě neřešíme

- 5: porucha prostředí v čistém běhu se stavem `known_bug` se nekontroluje. Selhat v něm smí jen testy, u kterých sada selhání čeká, a ty se do verdiktu nepočítají.
- 6: `record` verdikt znovu nepočítá z výsledků testů. Job pouští jen vlastní sadu a aplikaci a úplné podvržení by to stejně nechytilo.
- 7: job `build` zkoušky modelů vidí i zdůvodnění. Zkouška skončila; kolo to má v kroku 8 oddělené. Vrátit se před další zkouškou modelů.
- 9: model může část pokynu zopakovat ve zdůvodnění. Zůstalo by to v soukromém repu a u stejných poskytovatelů, do logu se to nedostane.

## Odmítnuto

- 11: zákaz čtení logů. Krok 1 je nechal povolené záměrně, bez nich nejde kolo ladit; úplný zákaz je v části 6. Doplněno jen pravidlo do kroku 9: logy kola se čtou až po výsledku `log-check` bez nálezu.
