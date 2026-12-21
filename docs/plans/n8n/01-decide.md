# Krok 1: Rozhodování tiku

**Cíl:** jedna funkce z dat GitHubu a uložené paměti určí, co má tik udělat, a testy dokážou, že nic nespustí dvakrát.
**Plní:** P1, P7, P8, P12, R7, R8, R13, R18.
**Soubory:** vytvořit `n8n/code/decide.js`, `tests/n8n-decide.test.js`; změnit `docs/architecture.md` (oddíl n8n, A7), `docs/decisions.md`, `.claude/settings.json`, `tests/claude-settings.test.js`.
**Přebírá:** tvar `status.json` z `src/round-status.js`, název běhu `Round N (režim), attempt K`, pravidlo „`state` je `null`“ z `docs/live-rounds.md`.
**Předává:** `decide({ now, memory, runs, jobs, status, suiteHead, trial })` → `{ action, memory }`.

- `runs`: posledních 100 běhů soukromého repa `{ id, workflow, title, status, conclusion, createdAt, startedAt, updatedAt }`; `jobs`: joby posledního běhu kola `{ name, conclusion }`; `trial`: souhrn zkušebního kola, nebo `null`. Nedostupná data jsou `null`, ne prázdný seznam.
- `memory`: `{ stopped, request, current: { mode, round, attempt, suiteCommit, runId, firstFailureAt }, mailed, published, failedTicks }`. `request` je `null`, `live` nebo `trial`; `mailed` a `published` jsou čísla posledního vyřízeného ostrého kola.
- `action` je `null`, nebo `{ type: 'start', mode, round, attempt, suiteCommit }`, `{ type: 'publish', round }`, `{ type: 'mail', kind, round }`. Zastavení je `memory.stopped` s důvodem a k němu e-mail.
- `kind`: `result`, `environment`, `test_failure`, `setup`, `budget`, `leak`, `silent`, `key`.

Výklad, na kterém se dá splést:
- Minuty se počítají z `runs` (`updatedAt` − `startedAt` všech běhů měsíce, viz předpoklady v `plan.md`), ne z `jobs`.
- Tlačítko je `memory.request`: jiné workflow ho zapíše, tik ho spotřebuje a tím zruší i `stopped`. Po zastavení se bez něj nic nespustí.
- Opakovat se smí, jen když to dovolí joby i `tested`. Když si odporují nebo jeden údaj chybí, neopakuje se.
- `docs/live-rounds.md` platí pro ruční kola. Pauzy, rezervy a zastavení po třetím `invalid` (spec, sekce 7 bod 4) má tik podle `plan.md`.

Soubor musí jít vložit do uzlu Code: žádný `import` ani `export`, čas jen z `now`. Test ho načte přes `node:vm`.

## Postup
- [x] Zapsat změnu A7 a oddílu n8n do architektury a rozhodnutí (co, proč, co to stojí, když je to špatně).
- [x] Zákaz čtení běhů a datových tabulek n8n v `.claude/settings.json` (`/api/v1/executions`, `/api/v1/data-tables`), test zákazu.
- [x] Testy, nejdřív červené:
  - plán: 3 kalendářní dny a 3:00 v Praze, i přes změnu času; po ručním kole ve 14:00 běží další zase ve 3:00; po výpadku n8n první tik
  - číslo kola: nejvyšší ze `status.json` a názvů běhů + 1, i s prázdnou pamětí; hotové staré kolo se znovu neohlásí
  - nespustit, když běží nebo čeká jiný běh `Round` nebo zkouška modelů; dva tiky po sobě kolo spustí jednou
  - opakování: pauzy, 2 hodiny, stejný commit; `measure` běžel a `record` selhal → neopakovat
  - `config_error` → zastavit, po tlačítku stejné číslo a commit, pokus o 1 vyšší; `budget_stop` → neopakovat; třetí `invalid` za sebou → zastavit
  - červený `log-check` → zastavit, `leak`, nic nezveřejnit
  - běh déle než 5 h → zastavit, `silent`; běh Status chybí hodinu → `environment`
  - strop USD a minut, `status.json` z minulého měsíce, 100 běhů nesahá na začátek měsíce → nespustit
  - e-mail o kole jednou, zápis na stránku opakovaně do úspěchu; vadný klíč jedné služby → `key` jednou
  - 7 neúspěšných tiků nic, osmý jeden e-mail, úspěšný tik počítadlo vynuluje
- [x] Napsat `decide.js`, dokud testy neprojdou.

## Hotovo, když
- [x] `npm test` → 0 fail
- [x] `plan-check` → 0 FAIL u `docs/plans/n8n`

## Výsledek
2026-12-21: `n8n/code/decide.js`, 46 testů se simulovaným časem (`tests/n8n-decide.test.js`, `tests/n8n-decide-stops.test.js`, společné podklady `tests/fixtures/n8n-tick.mjs`). `npm test` → 481 pass, 0 fail. Náhodná simulace (142 průběhů po 40 dnech s výpadky, ztrátou paměti a klikáním): žádné opakované testy, žádný start při běžícím kole ani po zastavení. Nad skutečnými běhy z GitHubu vyšlo 23. 12. ve 3:05 kolo 11, pokus 1.

- `plan-check`: plán n8n 0 FAIL; 2 FAIL u části 4 v roadmapě jsou starší.
- Odchylka: `status.json` z minulého měsíce kolo nezastaví, když v novém měsíci nic placeného neběželo; doslova by se měření zastavilo každý měsíc. Je-li to špatně: podhodnocená útrata, drží ji limit na klíči.
- Odchylka: `memory` má navíc `checked` a `keys`, `current` navíc `startedAt`, `retries` a `halted`; položky `jobs` mají `runId`, aby se nepoužily joby jiného běhu. `workflow` v `runs` se nečte, GitHub v něm u kol vrací název běhu.
- Odchylka: poslední tik před koncem 2 hodin nečeká na zbytek pauzy, jinak by výpadek kratší než 2 h skončil e-mailem (P7).
- Mez: když ruční běh kola předběhne nevyřízené kolo, u staršího se joby nenačtou a přijde e-mail o prostředí.
