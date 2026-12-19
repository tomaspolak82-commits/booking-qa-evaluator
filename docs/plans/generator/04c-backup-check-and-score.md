# Krok 4c: Ověření záloh a vyhodnocení zkoušky

**Cíl:** ručně spuštěná workflow ověří skutečným voláním všechny modely a z Tomášových čísel spočítá výsledek každého modelu, aniž by session viděla chyby.
**Plní:** P4 (člověk), P7; body 15 a 17, R21.
**Soubory:** vytvořit `runner/model-check.mjs`, `runner/trial-score.mjs`, `src/trial-score.js`, `.github/workflows/model-check.yml`, `.github/workflows/trial-score.yml`, jejich volající v `runs-repo/.github/workflows/`, testy; změnit `tests/workflows.test.js`, `docs/architecture.md`.
**Přebírá:** z kroku 4a `model-trials/<id>/mutants.json` = `{ costUsd, attempts: [{ id, area, model, madeBy, problems, costUsd, number, … }] }` (`number` = číslo v `rationales.md`, jinak `null`); `generateMutant`, `secretsFromEnv` z `runner/generate.mjs`; `config/models.json`; kontroly a seznamy `WRITERS`, `CALLED_ONLY`, `WITH_SECRETS` v `tests/workflows.test.js`.
**Předává:** dvě ruční workflow pro krok 5.

## Rozhodnuto
- **Proč:** zkouška modelů zálohy na výrobu nepouští a zálohy na kontrolu volá, jen když hlavní model neodpoví. Číslo zdůvodnění na model převádí jen `mutants.json`, který session číst nesmí (A11) a Tomáš by tím ztratil slepotu.
- **Ověření modelů (`model-check`):** každý z 5 modelů z `config/models.json` zavolat jednou v každé své roli přes `generateMutant` s vymyšleným souborem, oblastí a pokynem přímo v kódu (nic z aplikace ani ze skutečného pokynu, `GENERATOR_PROMPT` nepotřebuje). `generateMutant` volá kontrolora až po platné chybě, proto partnera jiné řady nahradí připravená odpověď: obal kolem `fetch` pozná volání partnera podle modelu (u Gemini API podle adresy) a vrátí hotovou platnou chybu, nebo `causes: true`; ven jde jen volání zkoušeného modelu. Do `generateMutant` jdou kopie položek s jedinou rolí: zkoušený s tou, která se ověřuje, partner s druhou. `prompt` je neprázdný zástupný text, `earlier` prázdné pole, `limits` z `config/limits.json`. Úspěch role `bug` = `madeBy.model` je zkoušený, role `check` = `checkedBy.model` je zkoušený. Log: pořadí modelu, role, kód, cena. Nic se neukládá.
- **Vyhodnocení (`trial-score`):** vstupy `trial_id` a `accepted` (čísla uznaných zdůvodnění oddělená čárkou, prázdné = žádné). Job jen čte (`contents: read`, sparse `/model-trials/<id>/mutants.json`), bez klíčů. Log za každý hlavní model jen čísla: pokusy, neodpověděl (`madeBy` je `null` nebo `madeBy.model` není zkoušený `model`), použitelné, uznané, cena. Neznámé číslo je chyba.
- **Spouštění:** workflow v tomto repu mají jen `workflow_call`, ručně se spouští až jejich volající v `runs-repo/` (stejně jako `model-trial.yml`).
- Úspěch modelu = pokus, kde `madeBy.model` je zkoušený model, `problems` jsou prázdné a číslo je uznané.

## Postup
- [x] `src/trial-score.js` + testy: počty za model, neznámé a opakované číslo, pokus vyrobený jiným modelem, prázdný seznam.
- [x] `runner/trial-score.mjs` a workflow jen pro čtení; test, že log nemá text chyby ani zdůvodnění.
- [x] `runner/model-check.mjs` a workflow; klíče jen v jednom kroku; test s podvrženým `fetch`, že se zavolá každý model v každé roli a že výpadek jednoho neukončí ostatní.
- [x] `tests/workflows.test.js`: veřejné soubory do `CALLED_ONLY`; `WITH_SECRETS` a `checkSecrets` dnes povolují tajné údaje jen v `model-trial.yml`, rozšířit na seznam podle souboru a jobu; ke každému podstrčené porušení. Soubor má přes 380 řádků, limit je 500: kontroly zkoušky modelů případně oddělit.
- [x] Architektura: oddíl „Zkouška modelů“, A8, Díly.

## Hotovo, když
- [x] `npm test` → 0 fail
- [x] test: `model-check` zavolá všech 5 modelů ve všech jejich rolích; log má jen pořadí modelu, kódy a cenu
- [x] test: `trial-score` z čísel spočítá výsledek každého modelu a do logu nedá nic z `mutants.json` kromě počtů a ceny

## Výsledek
Hotovo 2026-12-19. `npm test` → 280 pass, 0 fail. Na GitHubu nic z toho neběželo, skutečná volání přijdou v kroku 5.

- Vzniklo: `src/trial-score.js` (`acceptedNumbers`, `trialScore`), `runner/trial-score.mjs`, `runner/model-check.mjs` (`checkModels`), dvě workflow a jejich volající, `tests/trial-score.test.js`, `tests/model-check.test.js`.
- Volání je 7: dva hlavní modely ve dvou rolích, tři zálohy v jedné.
- Odchylka: partner není skutečný model, ale vymyšlený `stand-in` na téže cestě. Se skutečným partnerem z jiné cesty by chybějící klíč jedné služby shodil i ověření druhé. Rozdělení rolí zůstává; když je to špatně, stačí vyměnit `partner` v `ask`.
- Odchylka: log navíc říká `http` (stav služby) a `unjudged` (chybu nikdo nezkontroloval nebo se neví, jestli se sestaví). Bez nich nejde rozlišit odmítnuté schéma od zrušeného modelu a model by dostal neúspěch za výpadek kontrolora.
- Opakované číslo v `accepted` je chyba: nejspíš překlep místo jiného čísla.
- `tests/workflows.test.js` má 440 řádků (limit 500); další workflow už patří do zvláštního souboru.
