# Krok 2: Oblasti aplikace

**Cíl:** existuje veřejný seznam oblastí s přesným vymezením kódu a testů jádra, který jde strojově ověřit proti aplikaci.
**Plní:** P3 (oblasti); bod 13, pravidlo R16.
**Soubory:** vytvořit `config/areas.json`, `src/areas.js`, `tests/areas.test.js`; změnit `package.json`, `package-lock.json`, `.github/workflows/ci.yml`.
**Přebírá:** `ci.yml` z kroku 1. Aplikace na `APP_COMMIT` sady a seznam testů jádra se jen čtou.
**Předává:** `config/areas.json` = pole `{ id, name, parts: [{ file, names }], coreScenarios }`; `names` jsou jména funkcí nebo konstant na nejvyšší úrovni souboru, `["*"]` celý soubor. `src/areas.js`: `partRanges(text, names)` → `[{ name, start, end }]` nebo chyba, `areaProblems(areas, files)` → seznam textů.

## Postup
- [x] Přidat `@babel/parser` 8.1.9 (`npm install --save-exact`), zkontrolovat, že A9 projde. Do `ci.yml` přidat před krok „Run the tests“ příkaz `npm ci --ignore-scripts`. Job `measure` tohoto repa nic neinstaluje, proto v něm soubor s `@babel/parser` nesmí být importovaný (hlídat v kroku 8).
- [x] Testy `partRanges` na vymyšleném TypeScriptu a TSX: exportovaná i neexportovaná funkce, konstanta se šipkovou funkcí, neznámé jméno = chyba, `*` = celý soubor.
- [x] Testy `areaProblems`: méně než 8 oblastí, dvojí `id`, prázdné `parts`, oblast bez scénářů jádra, chybějící soubor nebo jméno, `*` u souboru, který má i jiná oblast.
- [x] Sestavit oblasti z 12 názvů v bodě 13 spec. `src/modules/bookings/api.ts` (935 řádků) se dělí po funkcích, ostatní moduly po souborech. Vynechat schémata databáze, styly, testy a `src/texts/cs.ts`. Sdílená funkce patří jen do jedné oblasti.
- [x] U každé oblasti ověřit v testech jádra, že její scénáře (US-xx, TK-xx) volají právě tyto části; oblast bez pokrytí sloučit. Vyjde-li méně než 8, zeptat se Tomáše.
- [x] Skutečnou aplikaci zkontrolovat jednorázově na PC proti složce `app_src` sady (jen čtení) a výsledek zapsat; v každém kole totéž udělá krok 7.

## Hotovo, když
- [x] `npm test` → 0 fail
- [x] `areaProblems` nad aplikací na aktuálním `APP_COMMIT` vrátí prázdný seznam; příkaz a počet oblastí ve Výsledku
- [x] tabulka oblast → části → scénáře jádra ve Výsledku, nejméně 8 řádků

## Výsledek

- Vzniklo: `config/areas.json` (všech 12 oblastí ze zadání, žádná se neslučovala, a 13. Záznam změn, kterou Tomáš schválil po uzavření kroku), `src/areas.js`, 9 testů, `@babel/parser` 8.1.9 a `npm ci --ignore-scripts` v `ci.yml`. `npm test` → 133 pass, 0 fail. Běh na GitHubu s instalací proběhne až po pushi.
- `partRanges` při neznámém jméně nebo nečitelném souboru vyhodí chybu; `start` a `end` jsou pozice znaků celé deklarace včetně `export`, bez komentáře nad ní. `areaProblems(areas, files)` bere `files` jako objekt `{ cesta: text }` a navíc hlásí jméno ve dvou oblastech.
- Kontrola aplikace 2026-12-19 jednorázovým skriptem: `areaProblems` nad soubory `git show <APP_COMMIT>:<soubor>` ze složky `app_src` sady, commit `2566264c22dd7e7ec74fc0ed8bc2db9358b3572d`: 13 oblastí, 0 problémů.
- Pokrytí: každý uvedený scénář má na tomto commitu testy `@core` (2 až 20, spočítáno ze značek). Že volají právě tyto části, je posouzeno čtením názvů testů, stránek, které ovládají, a kódu; pokrytí řádků se neměřilo.
- Mimo oblasti zůstalo, co jádro nezkouší nebo co je společné všem: uložení kontaktního telefonu, vydání úlohy proti robotům, společné pomocné funkce formulářů. V Záznamu změn jádro nezkouší filtr podle dnů ani stránkování; jsou uvnitř stejných funkcí, proto se z oblasti nedají vyjmout.
- Nejmenší oblast jsou Lhůty pro rezervaci: 26 řádků kódu.

V závorce je počet funkcí a konstant, bez závorky celý soubor.

| Oblast | Části aplikace | Scénáře jádra |
|---|---|---|
| Výběr služby a místa (`service-and-place`) | app/booking-section.tsx, bookings/contracts.ts (1), services/api.ts (2), services/db/repository.ts (2) | US-01 |
| Volné časy a pauzy (`free-times`) | bookings/api.ts (2), bookings/db/repository.ts (1), bookings/domain/availability.ts (7), bookings/domain/calendar.ts (1), bookings/domain/prague-time.ts (3) | US-02, US-04 |
| Lhůty pro rezervaci (`booking-deadlines`) | bookings/domain/availability.ts (2), bookings/domain/calendar.ts (2), bookings/domain/prague-time.ts (3) | US-03 |
| Odeslání rezervace a limit na telefon (`booking-submission`) | app/actions.ts (2), app/booking-form.tsx, app/format.ts (2), db/transaction.ts (1), bookings/api.ts (3), bookings/contracts.ts (3), bookings/db/repository.ts (4), bookings/domain/phone.ts, protection/api.ts (3), protection/db/repository.ts (3), protection/domain/rules.ts (1) | US-05, US-06, US-07, TK-03, TK-04 |
| Přihlášení a oprávnění (`login-and-permissions`) | app/actions.ts (2), app/request-guard.ts, app/session.ts, sprava/login-form.tsx, auth/api.ts (5), auth/db/repository.ts, auth/domain/login-limit.ts | US-08, TK-01, TK-02 |
| Přehled a potvrzování rezervací (`overview-and-confirmation`) | app/actions.ts (1), app/format.ts (6), sprava/admin-actions.ts (3), sprava/admin-section.tsx, sprava/booking-status.tsx, sprava/rezervace/[id]/detail-forms.tsx (3), sprava/rezervace/[id]/detail-section.tsx, bookings/api.ts (8), bookings/contracts.ts (1), bookings/db/repository.ts (9), bookings/domain/calendar.ts (1) | US-09, US-10 |
| Hromadné rušení dnů (`cancelling-days`) | sprava/admin-actions.ts (2), sprava/affected-bookings.tsx, sprava/zrusit-dny/cancel-range-form.tsx, sprava/zrusit-dny/cancel-range-section.tsx, sprava/zrusit-dny/delete-range-form.tsx, bookings/api.ts (2), bookings/contracts.ts (1), bookings/db/repository.ts (1) | US-11 |
| Ruční zápis (`manual-booking`) | sprava/admin-actions.ts (3), sprava/rezervace/[id]/detail-forms.tsx (1), sprava/rezervace/booking-fields.tsx, sprava/rezervace/nova/manual-form.tsx, sprava/rezervace/nova/manual-section.tsx, bookings/api.ts (4), bookings/contracts.ts (2), bookings/db/repository.ts (2), bookings/domain/availability.ts (1) | US-12 |
| Blokování hodin a dnů (`blocking`) | sprava/admin-actions.ts (2), sprava/blokace/blocks-forms.tsx, sprava/blokace/blocks-section.tsx, bookings/api.ts (3), bookings/contracts.ts (2), bookings/db/repository.ts (1), bookings/domain/prague-time.ts (2), settings/api.ts (4), settings/db/repository.ts (4) | US-13 |
| Správa služeb (`services`) | sprava/admin-actions.ts (4), sprava/sluzby/service-actions.tsx, sprava/sluzby/service-form.tsx, sprava/sluzby/services-section.tsx, services/api.ts (5), services/contracts.ts (2), services/db/repository.ts (5) | US-14 |
| Rozvrh a nastavení (`schedule-and-settings`) | sprava/admin-actions.ts (2), sprava/nastaveni/rules-form.tsx, sprava/nastaveni/schedule-form.tsx, bookings/api.ts (1), bookings/db/repository.ts (1), bookings/domain/availability.ts (1), settings/api.ts (6), settings/contracts.ts (5), settings/db/repository.ts (4), settings/domain/schedule.ts | US-15 |
| Klienti a poznámky (`clients-and-notes`) | sprava/admin-actions.ts (6), sprava/client-select.tsx, sprava/klienti/[id]/card-forms.tsx, sprava/klienti/[id]/card-section.tsx, sprava/klienti/clients-section.tsx, sprava/rezervace/[id]/detail-forms.tsx (1), bookings/api.ts (1), bookings/db/repository.ts (1), clients/api.ts, clients/contracts.ts, clients/db/repository.ts, clients/domain/phone.ts | US-16, US-17, US-18 |
| Záznam změn (`change-log`) | sprava/audit/audit-section.tsx, sprava/audit/audit-text.ts, audit/api.ts, audit/db/repository.ts, audit/domain/changes.ts, bookings/api.ts (2), bookings/db/repository.ts (2) | US-18, TK-05, TK-06 |

