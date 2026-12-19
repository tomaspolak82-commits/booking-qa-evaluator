# Krok 5e: Pád prohlížeče při otevírání stránky

**Cíl:** kolo, ve kterém prohlížeč spadne při otevírání prázdné stránky nebo mu vyprší start, skončí `infra_fail`.
**Plní:** P5, P6, R2
**Soubory:** změnit `src/verdict.js`, `docs/architecture.md`, `docs/decisions.md`; test `tests/verdict.test.js`.
**Přebírá:** jeden střední a jeden nízký nález `critic` z pátého průchodu kroku 6 (2026-12-19); vzor `ENVIRONMENT_FAILURE` z kroku 5d.
**Předává:** `ENVIRONMENT_FAILURE` zná i `browserContext.newPage: Target crashed` a `TimeoutError: browserType.launch:`.

Proč: záznam sady z 2026-12-14 (`2026-12-14T05-20-42-879Z-_US-02_AK10`, čistá aplikace) má jediné selhání `Error: browserContext.newPage: Target crashed`. `newPage` otevírá prázdnou stránku, aplikace v ní ještě neběží. Verdikt přesto vyšel `caught`, v čistém běhu `baseline_test_fail`.

## Postup
- [x] Testy napřed, vidět selhání: oba texty mezi `ENVIRONMENT_FAILURES`, pro hranici `page.goto: Target crashed` mezi `TEST_FAILURES`.
- [x] Vzor, architektura (bod 5) a rozhodnutí.

## Hotovo, když
- [x] `npm test` → 100 pass, 0 fail.
- [x] Záznam z 2026-12-14 dá `infra_fail` v běhu s chybou i v čistém běhu; záznamy z kroku 5d beze změny.
- [x] V záznamech sady nezůstal jiný text výpadku prohlížeče, databáze nebo procesu testů.

## Výsledek
Hotovo 2026-12-19. Před opravou selhaly oba testy verdiktu, po ní `npm test` → 100 pass, 0 fail.
- Text vypršeného startu ověřen spuštěním Playwrightu sady s limitem 1 ms, v záznamech není.
- Prošlé všechny záznamy sady: zbylé chyby prohlížeče (`addCookies`, `response.body`) vznikly v kódu testů a zůstávají selháním testu.
- Mez z kroku 5c platí dál jen pro pád na stránce aplikace (`page.goto`, `locator.click`): může ho způsobit aplikace.
