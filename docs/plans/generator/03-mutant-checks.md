# Krok 3: Kontrola chyby a výběr oblasti

**Cíl:** čisté funkce rozhodnou, jestli je navržená chyba platná a nová, a vyberou oblast i model pro další kolo.
**Plní:** P3, P4; pravidla R5, R10, R12, R14 (střídání), R16, R20.
**Soubory:** vytvořit `src/fingerprint.js`, `src/mutant.js`, `src/pick.js`, `tests/fingerprint.test.js`, `tests/mutant.test.js`, `tests/pick.test.js`.
**Přebírá:** `partRanges(text, names)` (pozice znaků `start` a `end`, neznámé jméno vyhodí chybu) a tvar oblasti `{ id, name, parts: [{ file, names }], coreScenarios }` z kroku 2 (`src/areas.js`, `config/areas.json`, 13 oblastí), `@babel/parser` 8.1.9 (TS i TSX; soubor `.ts` zkusit i bez JSX jako `topLevel` v `src/areas.js`), `applyBug(text, { original, replacement })`.
**Předává:** chyba = `{ file, original, replacement, rationale: { change, situation, consequence } }`.
`fingerprint(file, before, after)` → text (soubor a změněné řádky bez bílých znaků; bez hashe, `src/` nesmí importovat `node:crypto`).
`mutantProblems({ mutant, area, sources, used })` → seznam kódů: `not_an_object`, `file_outside_area`, `original_not_found`, `original_repeated`, `outside_part`, `does_not_parse`, `no_code_change`, `rationale_missing`, `already_used`.
`pickArea({ areas, history, random })` → `id`; `pickModel({ models, history })` → `id`. `history` = `[{ area, model }]` použitých chyb ostrých kol od nejstarší; nanečisto a zkoušky v ní nejsou.

## Postup
- [ ] `fingerprint`: stejná změna s jiným odsazením a různě širokým `original` dá stejný text, jiná změna nebo soubor jiný (A13, `mutant-fingerprint-never-reused`).
- [ ] `mutantProblems`: test na každý kód. `no_code_change` porovná stromy Babelu bez pozic a komentářů. Cesta `../` a absolutní cesta = `file_outside_area`. Zdůvodnění: tři neprázdné texty (`mutant-without-rationale-is-invalid`, `mutant-stays-in-area`).
- [ ] Kódy nesmí obsahovat nic z chyby: test s podstrčenou značkou v každém poli.
- [ ] `pickArea`: vynechá oblasti posledních 5 chyb, z ostatních vezme nejméně použitou, při shodě losuje (`area-not-repeated-within-five-rounds`, `areas-are-balanced`). Simulace 120 kol s 13 a s 8 oblastmi: R10 platí vždy a počty použití se liší nejvýš o 1 u 13 oblastí; u 8 zapsat naměřený rozdíl.
- [ ] `pickModel`: méně použitý z modelů; s jedním modelem vrací ten. Ověřit simulací, že se každá oblast dostane k oběma modelům; když ne, vybírat podle použití v dané oblasti a změnu zapsat.

## Hotovo, když
- [ ] `npm test` → 0 fail, testy se jmény pravidel R5, R10, R12, R16 a R20 existují
- [ ] výsledky obou simulací ve Výsledku

## Výsledek
