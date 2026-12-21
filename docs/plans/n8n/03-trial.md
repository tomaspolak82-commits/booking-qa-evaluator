# Krok 3: Zkušební kolo z n8n

**Cíl:** tlačítko v n8n spustí zkušební kolo s veřejnou chybou, tik ho ohlídá a pošle e-mail `[TEST]`. Na stránku ani do čísel ostrých kol nesahá.
**Plní:** P1 (tlačítko), P9 (e-mail a historie běhů), R13.
**Soubory:** vytvořit `n8n/workflow.json`, `n8n/button.json`, `n8n/deploy.mjs`, `n8n/code/mail.js`, `tests/n8n-export.test.js`, `tests/n8n-mail.test.js`; změnit `.gitignore`, `docs/architecture.md`.
**Přebírá:** `decide` z kroku 1.
**Předává:** nahrané workflow „Evaluator tick“ a „Evaluator run now“, tabulka `evaluator_state` s jedním řádkem, `mail({ kind, round, state, stopped, runUrl, test })` → `{ subject, text }`.

## Postup
Předem přečíst: hlavičku `n8n/code/decide.js` (vstupy, paměť, co zapisuje workflow) a `CLAUDE.md` repa `n8n-automations` (pravidla serveru, kontrola `assertWorkflow`). Jde-li něco proti sobě, platí `plan.md`: opakování stažení ano, ale e-mail o výpadku posílá jen `decide`.

- [ ] Dva tokeny GitHubu (skill `novy-klic`, nejdřív Tomášův souhlas). Soukromé repo: `Actions: write`, `Contents: read`. Veřejné: jen `Actions: write`. Platnost do připomínky.
- [ ] Nejrizikovější předpoklad: z n8n spustit `round.yml` (`mode: trial`) a ověřit, že odpověď GitHubu má číslo běhu. Když ne, `current.runId` zůstane `null` a běh se najde podle názvu.
- [ ] `n8n/code/mail.js`: `mail({ kind, round, state, stopped, runUrl, test })` → `{ subject, text }`, texty jen z těchto polí. `stopped` je potřeba navíc: třetí `invalid` je e-mail `result`, který zároveň hlásí zastavení. Testy v `tests/n8n-mail.test.js`.
- [ ] „Evaluator tick“: načíst řádek tabulky; stáhnout 100 běhů, joby nejnovějšího běhu s názvem `Round …` (s `run_id` jako `runId`), `status.json`, commit `main` repa QA Suite a u `current.mode` = `trial` i `trials/<id>/summary.json`; nedostupné = `null`; `decide`; uložit paměť; provést akci. Názvy běhů brát z `display_title`.
- [ ] „Evaluator run now“: ruční spuštění, zapíše jen `request`.
- [ ] `n8n/deploy.mjs`: vloží soubory z `n8n/code/` do uzlů a uloží koncept; adresu serveru, čísla přihlášení a e-mail dostane při spuštění.
- [ ] `tests/n8n-export.test.js`: A6 a A7 (uzly Code, žádné AI, seznam povolených adres).

## Hotovo, když
- [ ] `npm test` → 0 fail (uzly Code = soubory v `n8n/code/`, žádné AI uzly, žádná adresa mimo seznam)
- [ ] dvě kliknutí na tlačítko → jedno zkušební kolo
- [ ] Tomáš dostane e-mail `[TEST]`; zkušební značka není v e-mailu ani v jednorázově uložené historii běhu

## Výsledek
(vyplní se při uzavření)
