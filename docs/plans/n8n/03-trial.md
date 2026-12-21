# Krok 3: Zkušební kolo z n8n

**Cíl:** tlačítko v n8n spustí zkušební kolo s veřejnou chybou, tik ho ohlídá a pošle e-mail `[TEST]`. Na stránku ani do čísel ostrých kol nesahá.
**Plní:** P1 (tlačítko), P9 (e-mail a historie běhů), R13.
**Soubory:** vytvořit `n8n/workflow.json`, `n8n/button.json`, `n8n/deploy.mjs`, `n8n/code/mail.js`, `tests/n8n-export.test.js`, `tests/n8n-mail.test.js`; změnit `.gitignore`, `docs/architecture.md`.
**Přebírá:** `decide` z kroku 1.
**Předává:** nahrané workflow „Evaluator tick“ a „Evaluator run now“, tabulka `evaluator_state` s jedním řádkem, `mail({ kind, round, state, runUrl, test })` → `{ subject, text }`.

## Postup
- [ ] doplnit při uzavření kroku 1. Začít nejrizikovějším: dva tokeny GitHubu (skill `novy-klic`), čtení a spuštění jednoho zkušebního kola z n8n a číslo běhu v odpovědi. Tokeny: soukromé repo `Actions: write` a `Contents: read`, veřejné jen `Actions: write`; platnost do připomínky.

## Hotovo, když
- [ ] `npm test` → 0 fail (uzly Code = soubory v `n8n/code/`, žádné AI uzly, žádná adresa mimo seznam)
- [ ] dvě kliknutí na tlačítko → jedno zkušební kolo
- [ ] Tomáš dostane e-mail `[TEST]`; zkušební značka není v e-mailu ani v jednorázově uložené historii běhu

## Výsledek
(vyplní se při uzavření)
