# Krok 7: Příprava chyby v kole

**Cíl:** kolo si vybere oblast a model, vyrobí chyby a zapíše je do soukromého repa dřív, než začne jakýkoli test.
**Plní:** P3, P4, P7 (opakování), P12 (útrata); bod 16, pravidla R10, R14, R15, R18, R19, R20.
**Soubory:** vytvořit `runner/prepare-bug.mjs`, `runner/keep.mjs`, `src/ledger.js` a jejich testy; změnit `runner/start.mjs`, `src/round-inputs.js` (režimy `rehearsal` a `live`), `src/public-summary.js`, `.github/workflows/round.yml`, `runs-repo/.github/workflows/round.yml`, `tests/workflows.test.js`, `docs/architecture.md`.
**Přebírá:** z kroku 6a `generateMutant({ …, earlier, used, onMade })`, `checkMutant({ models, sources, mutant, madeBy, keys, fetch, limits })` a `ApiError.skipped`; `apiFailure`, `pickArea({ areas, history, random })`, `pickModel({ models, area, history })`, `areaProblems(areas, files)` (`files` = `{ cesta: text }` aplikace na `APP_COMMIT`), `config/models.json`.
**Předává:** `prepared.json` kola = `{ area, model, attemptsUsed, costUsd, calls, candidates }`, v soukromém repu i jako artefakt pro `measure`; `ledger.json` = všechny vyrobené chyby s otiskem, oblastí, modelem, zdůvodněním, původem (`live`, `rehearsal`, `model-trial`) a příznakem `used`; nový job `keep` (jediný další s `contents: write`) mezi `start` a `measure`.

## Pozor
- Zapsaná chyba má stav `unchecked`, `confirmed` nebo `rejected`. Opakované kolo `confirmed` použije, u `unchecked` dokončí jen kontrolu, `rejected` přeskočí. Test na přerušení po každé fázi. Zápis hned po výrobě jde přes `onMade`, dokončení kontroly přes `checkMutant`; cena obou se sčítá.
- `used` = otisky všech chyb z `ledger.json` ze všech oblastí včetně zkoušek modelů, `earlier` jen z vybrané oblasti (roadmapa, řádek 2).
- Job `start` má limit 10 minut, ale jedno volání trvá až 3 minuty a pokusy jsou 3. Se zálohami má jeden pokus až 3 volání výroby a 3 kontroly (kontroluje jen jiná řada), tedy nejhůř 18 minut. Spočítat nejdelší cestu a limit zvýšit i s rezervou na zápis.
- n8n musí poznat `config_error` (zastavit) od `api_unavailable` (opakovat), i když kolo nemá souhrn. Navrhnout bezpečný stav pokusu bez obsahu chyby a doplnit `config_error` do tabulky stavů v architektuře.
- Rozpočet kola je `limits.roundUsd` z kroku 6c: každému pokusu se předá zbytek po dosavadní útratě kola včetně dřívějších pokusů. `budget_stop` se neopakuje.
- Strop `limits.roundCalls` (30 volání) platí pro celé kolo včetně opakování: `calls` se ukládá do soukromého repa i po výpadku, kdy žádná chyba nevznikla, a opakované kolo dostane jen zbytek. Bez uloženého součtu by strop platil jen pro jedno spuštění.
- `onMade` píše jen na disk jobu. Soubor se proto nahrává vždy (`if: always()`) a `keep` běží i po selhání `start`. Když zmizí celý runner, záznam chybí: jde o známou mez, n8n v rozpočtu nechá celou rezervaci. Zápis do soukromého repa přímo z jobu s klíčem nepřidávat (A8).
- `tests/workflows.test.js`: u každého stažení evaluatoru ve volaných workflow vyžadovat `ref: ${{ inputs.evaluator_commit }}` a přidat podstrčené porušení; dnes projde i `ref: main`. Kolo a zkouška modelů dostanou společnou skupinu souběhu, nebo se test přejmenuje podle skutečnosti.
- `generateMutant` bere `models` v pořadí přednosti (první = výběr `pickModel`, který vrací celou položku z `config/models.json`; historie je `[{ area, family }]`); do historie patří `madeBy.family`, do záznamu i `model`, `version` a `skipped`. Útratu hlídá strop kola (krok 6c), ne součet nejhorších cen všech modelů.
- `generateMutant` vrací selhání kontrolora v `problems` jako `api_unavailable` nebo `config_error`: chybu zapsat do `ledger.json`, ale nepočítat ji jako neplatný pokus; první kolo odloží, druhý ho zastaví.
- Volání odmítnuté dřív, než model začal pracovat (429, 503), se dnes počítá horní mezí ceny. Rozhodnout, jestli je v rozpočtu počítat za nulu; opakovaný výpadek by jinak mohl měření zastavit kvůli útratě, která nevznikla.

## Postup
(doplnit při uzavření kroku 6c)

## Hotovo, když
- [ ] testy `every-generated-mutant-is-recorded`, `retry-reuses-prepared-mutant`, `config-error-is-not-retried`, `generator-cost-always-recorded` zelené
- [ ] test: spadlé kolo se 2 vyčerpanými pokusy má při opakování už jen 1; zapsaná chyba se použije bez volání modelu
- [ ] test: kolo opakované po výpadku přičítá volání k dřívějším; po 30 voláních skončí `budget_stop` a další opakování nepošle žádné
- [ ] test: `measure` se nespustí, dokud `keep` neuspěl, a nemá klíč ani žádné oprávnění
- [ ] kolo `trial` funguje beze změny; `npm test` → 0 fail

## Výsledek
