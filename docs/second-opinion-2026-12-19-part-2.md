# Druhý názor na návrh zadání části 2 (2026-12-19)

Oponent: Codex gpt-6.3-astra, úsilí high, 13 nálezů k návrhu z commitu `82a52b6`. Dostal `docs/spec.md`, `docs/architecture.md`, `docs/roadmap.md` a `docs/second-opinion-2026-12-19.md`. Nálezy ověřil Claude v zadání, architektuře, `.claude/settings.json` a ve zdrojích aplikace.

## Zapracováno do návrhu ve spec

| Nález | Závažnost | Kam | Ověřeno |
|---|---|---|---|
| R10 dovolí donekonečna střídat jen 6 oblastí z 12 | vysoká | R20 | plyne ze znění R10 |
| Soubor nestačí jako hranice oblasti | vysoká | R16 | `src/modules/bookings/api.ts` aplikace má 935 řádků a obsluhuje víc oblastí |
| Změna bez účinku se počítá jako nechycená | vysoká | bod 17 | známá mez ve spec, sekce 8 |
| Chyby ze zkoušení generátoru smějí sessions číst | vysoká | R21 | A11 povoluje `trials/`, `.claude/settings.json` ho neblokuje |
| Opakování kola nemá společný počet pokusů | vysoká | R15 | plyne ze znění R15 a P4 |
| Zastavení při chybě nastavení chybí v sekci 7 | vysoká | bod 16, R18 | sekce 7, body 4 a 8 |
| Strop nepočítá zkoušky a ztracenou odpověď | vysoká | R19 | rozpočet hlídá až část 3 |
| Zkouška 5 + 5 chyb nemá minimum a nerozhodne | střední | bod 15 | při 0 : 0 by vyhrál levnější model |
| Obtížnost nemá měřítko | střední | bod 14 | plyne ze znění |
| Nejasné, které chyby se počítají do střídání | střední | R14 | plyne ze znění R10 |
| Tři neplatné chyby můžou předběhnout kontrolu čisté aplikace | střední | R17 | architektura, kroky 2 a 3 |
| Bod 13 si odporuje se sekcí 8 (méně než 8 oblastí) | nízká | bod 13 | sekce 8, Seznam oblastí |

## Pro plán části 2

- Zákaz čtení zkoušek generátoru v `.claude/settings.json` a v A11 musí být hotový před první zkouškou, včetně logů a artefaktů těchto běhů.
- Než rozpočet převezme n8n (část 3), drží strop předplacený kredit u Google s vypnutým dobíjením.

## Odmítnuto

- Chyba nastavení jako `infra_fail`: ten se v přípravě opakuje. Bude to stav mimo P6 jako `api_unavailable`.
- Názvy modelů pryč ze sekce 5: výběr modelu určuje cenu a Tomáš o něm rozhoduje.

## Vědomě neřešíme

- Stejný následek dosažený jinou změnou v jiné oblasti: stroj to spolehlivě nepozná, zachytit to může ruční vzorek kol, později kritik (P13).
