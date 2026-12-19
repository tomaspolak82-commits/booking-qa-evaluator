# Krok 5c: Pád prostředí není chycená chyba

**Cíl:** kolo, ve kterém se zhroutí proces testů, skončí `infra_fail`, ne `caught`; uložený výsledek kola nejde přepsat starým záznamem.
**Plní:** P5, P6, P9, R2, R4
**Soubory:** změnit `src/verdict.js`, `runner/log.mjs`, `.github/workflows/round.yml`, `docs/architecture.md`, `docs/decisions.md`; testy `tests/verdict.test.js`, `tests/exec.test.js`, `tests/workflows.test.js`.
**Přebírá:** nálezy druhého názoru (Codex gpt-6.3-astra high, 2026-12-19) nad celou částí 1, ověřené v kódu; souhlas Tomáše 2026-12-19.
**Předává:** `roundVerdict` čte u testů druhého běhu i `error.message` a odmítne dvojí nebo prázdné `id`; `logStep` bere jen malá písmena.

## Postup
- [x] Testy napřed, vidět selhání: `skipped` a pád procesu testů, dvojí a prázdné `id`, značka jako kód chyby a jako stav, přepsání uloženého výsledku.
- [x] `src/verdict.js`: `skipped` je nedokončený test; „worker process exited unexpectedly“ (text ověřen v Playwrightu 1.65.2 sady) → `infra_fail`; `id` musí být neprázdné a jedinečné.
- [x] `runner/log.mjs`: stav a název jen malými písmeny, kód chyby jen ve tvaru kódů Node.
- [x] `round.yml`, job `record`: kolo s uloženým `verdict.json` nepřepíše.
- [x] Architektura a rozhodnutí.

## Hotovo, když
- [x] `npm test` → 99 pass, 0 fail.
- [x] Oba skutečné záznamy sady s pádem (2026-12-11 a 2026-12-16) dají `infra_fail`, záznamy kol 1 a 2 dál `caught`.
- [x] Skript jobu `record` na dočasném místním repu: první záznam uloží, druhý s jiným obsahem nechá první beze změny.

## Výsledek
Hotovo 2026-12-19. Před opravou selhalo 7 testů, po ní `npm test` → 99 pass, 0 fail.
- Záznamy sady s pádem: dřív `caught` (11 a 238 testů), teď `infra_fail`. Kola 1 a 2 v Actions: bez pádu, bez přeskočených a dvojích testů, verdikt `caught` platí.
- Mez: zhroucení samotného prohlížeče („Target crashed“) se za pád prostředí nepočítá, protože ho může způsobit i chyba v aplikaci.
- V Actions neověřeno: projeví se až po pushi a novém pinu v soukromém repu, spolu s 5b.
