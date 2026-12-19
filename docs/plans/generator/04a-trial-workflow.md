# Krok 4a: Workflow zkoušky modelů

**Cíl:** zkoušku modelů jde spustit jedním ručním workflow v soukromém repu a její výsledek se zapíše slepě.
**Plní:** P4, P12 (útrata); bod 15, pravidla R14, R19, R21.
**Soubory:** vytvořit `runner/model-trial.mjs`, `runner/trial-build.mjs`, `runner/trial-record.mjs`, `src/rationales.js`, `src/trial-inputs.js`, `.github/workflows/model-trial.yml`, `runs-repo/.github/workflows/model-trial.yml`, `tests/model-trial.test.js`; změnit `tests/workflows.test.js`, `docs/architecture.md`.
**Přebírá:** `generateMutant({ models, area, sources, earlier, prompt, keys, fetch, limits })` → `{ mutant, problems, checked, costUsd, madeBy, checkedBy, skipped }` (`models` v pořadí přednosti, `madeBy` a `checkedBy` = `{ family, model, version }`, `skipped` = `[{ role, model, reason }]`; `keys` = `{ openrouter, gemini }`, prázdný klíč jedné služby projde a její modely jsou ve `skipped` jako `config_error`), `ApiError` (`kind`, `status`, `costUsd`), `secretsFromEnv(process.env)` → `{ prompt, keys }`, `config/models.json`, `config/limits.json` z kroků 4 a 4b; `pickArea`, `fingerprint`, `applyBug`, `areaProblems`, `appCommitOf` ze `src/`; `logStep` a `guard` z `runner/log.mjs`.
**Předává:** `model-trials/<id>/` v soukromém repu: `mutants.json` (chyby s otiskem, oblastí, modelem, zdůvodněním a útratou) a `rationales.md` (zamíchaná zdůvodnění bez jmen modelů a bez kódu).

## Rozhodnuto
- **Vstupy:** `src/trial-inputs.js` kontroluje `trial_id` (celé číslo od 1, nejvýš 9 číslic) a oba commity (40 znaků 0-9a-f); vzory vyvézt ze `src/round-inputs.js`. `checkInputs` použít nejde, chce režim `trial` a číslo kola.
- **Data mezi joby:** artefakty soukromého repa. `generate` předá `attempts.json`; `build` vrátí jen `builds.json` = `[{ id, built }]`, protože pustil cizí kód. `record` vezme `attempts.json` od `generate`, z `builds.json` přijme jen známá `id` a hodnoty true/false, doplní `build_failed` (chybějící `id` = `not_built`) a zapíše `mutants.json` a `rationales.md`.
- **Stahování v `generate`:** toto repo, `model-trials/` soukromého repa (`ref: main`, sparse), `scripts/lib/config.mjs` sady kvůli `APP_COMMIT`, aplikace na tom commitu jen jako text.
- **`earlier`:** jen `{ fingerprint, rationale }` pokusů s otiskem z téže oblasti, bez modelu a kódů. Druhý model tedy vidí chybu prvního z téže zkoušky, aby nevyrobil stejnou; pořadí modelů se po oblastech střídá.
- **Počty a cena:** nejvýš 10 výrob; pravidlo „3 chyby“ platí pro kolo, ne pro zkoušku. Před každým pokusem zastavit, když by dosavadní útrata s nejvyšší možnou cenou dalšího pokusu přesáhla `budgetUsd`. Náhoda je `Math.random`, v testech parametr.
- **Sestavení** nepotřebuje databázi ani tajné údaje (sada staví aplikaci dřív, než databázi založí); stačí `npm ci` aplikace a `next build` bez `NODE_OPTIONS`.
- **`rationales.md`:** jen pokusy s prázdnými `problems` po sestavení, číslované od 1; `mutants.json` u pokusu drží stejné číslo. Úsek v obrácených apostrofech a cesta k souboru se nahradí slovem „[kód]“. Model kód může popsat i slovy, to skript nepozná.

## Postup
Tři joby: `generate` (klíč, `contents: read`, čte aplikaci jen jako text) → `build` (bez oprávnění a bez klíče, sestaví aplikaci) → `record` (`contents: write`, žádný cizí kód). Vstupy `trial_id`, `suite_commit`, `evaluator_commit`; `trial_id` a commit hlídat stejnými vzory jako `src/round-inputs.js`.

- [x] `runner/model-trial.mjs` (job `generate`): `areaProblems` na aplikaci z `APP_COMMIT`, nález = `config_error` před voláním. Pětkrát `pickArea` (pokaždé s dosud vybranými oblastmi jako historií) dá 5 různých oblastí; v každé vyrobí jednu chybu každý model: zkoušený je v `models` první. Zálohy na výrobu se do `models` nedávají, zkouší se jen hlavní modely; zálohy na kontrolu ano. Když místo zkoušeného odpoví jiný (`madeBy.family`), pokus se zapíše, ale zkoušenému se nezapočítá a v logu je kód přeskočení. `earlier` = chyby téže oblasti z dřívějších `model-trials/*/mutants.json` a z této zkoušky. Test: 10 volání výroby, stejné oblasti pro oba modely.
- [x] Každý pokus zapsat do souboru hned: `{ id, area, model, madeBy, checkedBy, skipped, mutant, fingerprint, problems, checked, costUsd }`; `fingerprint` jen když jde změna použít (`applyBug` i `fingerprint` umí vyhodit chybu), jinak `null`. `ApiError` = pokus s `mutant: null` a kódem `kind`. `config_error` (i v `problems`) ukončí zkoušku hned, `api_unavailable` jen ten pokus. Test: útrata a hotové pokusy zůstanou zapsané i po selhání.
- [x] Do logu přes `logStep` jen oblast, pořadí modelu, kódy z `problems` a cena. Test se značkou v pokynu, odpovědi i chybě API.
- [x] `runner/trial-build.mjs` (job `build`): nejdřív sestaví čistou aplikaci (když nejde, zkouška končí chybou), pak každou chybu s prázdnými `problems`: `applyBug`, `next build`, vrátit soubor. Výstup jen přes `runner/exec.mjs`. Nesestavená dostane `build_failed`. Nesmí importovat `src/areas.js` ani `src/mutant.js` (vedou na `@babel/parser`, ten se tu neinstaluje).
- [x] `src/rationales.js` + test: z pokusů udělá `rationales.md`: zamíchané (losování jako parametr), jen číslo, oblast česky a tři části zdůvodnění; bez modelu, kódu a cest k souborům. Neplatné pokusy do něj nejdou, jen jejich počet (zdůvodnění proto může být méně než 10). Zdůvodnění píše model, proto z něj odstranit značky Markdownu a HTML.
- [x] `runner/trial-record.mjs` (job `record`): běží i po selhání předchozích jobů, kopíruje jen známé soubory do `model-trials/<id>/`, existující `id` nepřepíše. Kód commitu a pushe převzít z jobu `record` v `round.yml` (test `checkPushes` dovoluje jen jeden přesný řádek).
- [x] `tests/workflows.test.js`: `model-trial.yml` do `WRITERS` (veřejné i volající) a veřejné do `CALLED_ONLY`; obdoba `checkStart`: `generate` stahuje ze soukromého repa jen `model-trials/`; nový test: oba klíče a pokyn jen v `env` jediného kroku jobu `generate` (ne celého jobu, aby je neviděl `npm ci` ani stahování); job instaluje jen `npm ci --ignore-scripts` tohoto repa, `build` má `permissions: {}` a nestahuje soukromé repo. Ke každému podstrčené porušení.
- [x] Job `log-check` i pro zkoušku: prohledá logy ostatních jobů na texty chyb, zdůvodnění, pokyn a klíč a vypíše jen počet; běží i po selhání.
- [x] Volající workflow v `runs-repo/`: ruční spuštění, skupina souběhu `model-trial`, všechny tři tajné údaje předat jménem (`secrets: inherit` je zakázané). Pin zatím stejný jako v `round.yml`, spustit s ním nejde schválně; skutečný se nastaví v kroku 5 po „pushni“.
- [x] Architektura: zkouška modelů a její joby (oddíl „Kolo v Actions“, A8, Díly).

## Hotovo, když
- [x] `npm test` → 0 fail; test: do logu nejde text chyby, odpovědi API ani pokynu
- [x] test: job s klíčem nespouští kód aplikace, sestavení chyb běží v jobu bez oprávnění a bez klíče, zapisuje jen job bez cizího kódu
- [x] test: `rationales.md` nemá jméno modelu ani kód; útrata se zapíše i po selhání

## Výsledek
Hotovo 2026-12-19: `npm test` → 251 pass, 0 fail. Skutečné sestavení ověřené na PC na kopii aplikace z `APP_COMMIT`: čistá prošla, se zkušební chybou prošla, s chybou typů neprošla; bez databáze, asi 7 s na jedno sestavení.

- Odchylka: dva skripty navíc. `runner/trial-start.mjs` (vstupy a `APP_COMMIT` musí být známé před stažením aplikace) a `runner/trial-log-check.mjs` (hledá jiné texty než kontrola kola, čtení logů sdílí s `log-check.mjs`).
- Odchylka: klíče a pokyn má i jeden krok jobu `log-check`, jinak by je v lozích neměl s čím porovnat. Hlídá test, zápis v `docs/decisions.md`.
- Odchylka: pokus, ve kterém nikdo neodpověděl, má `skipped: null`, protože `ApiError` nenese, koho se ptal. Důvody jsou jen kód v `problems`.
- `mutants.json`: `{ trial, suiteCommit, appCommit, evaluatorCommit, costUsd, attempts }`, pokus má navíc `number` (číslo v `rationales.md`, jinak `null`). `maxCostUsd` v `runner/generate.mjs` počítá nejvyšší cenu jednoho `generateMutant`.
- Neověřeno: workflow zatím neběželo na GitHubu (YAML prošel jen běžným parserem), platí to i pro stažení aplikace a artefakty; ukáže krok 5.
