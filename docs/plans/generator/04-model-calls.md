# Krok 4: Volání modelů a workflow zkoušky

**Cíl:** skript umí získat chybu od modelu, nechat ji posoudit druhým modelem a zapsat výsledek i útratu; workflow zkoušky modelů je připravené ke spuštění.
**Plní:** P3, P4, P12 (útrata); body 15, 17 a 18, pravidla R18, R19, R21.
**Soubory:** vytvořit `runner/generate.mjs`, `runner/model-trial.mjs`, `src/api-failure.js`, `config/models.json`, `config/limits.json`, `.github/workflows/model-trial.yml`, `runs-repo/.github/workflows/model-trial.yml`, `tests/generate.test.js`, `tests/model-trial.test.js`; změnit `docs/spec.md` (P3, P12, body 15 a 18, sekce 7 a 8), `docs/architecture.md` (A3, A9, Díly, Technika), `docs/decisions.md`, `tests/architecture.test.js`, `tests/workflows.test.js`.
**Přebírá:** vše z kroku 3 (`mutantProblems`, `fingerprint`), `config/areas.json`, Tomášovu odpověď o modelech a datech.
**Předává:** `generateMutant({ model, checker, area, sources, earlier, prompt, key, fetch })` → `{ mutant, problems, checked, costUsd }`; `apiFailure(status)` → `config_error` (400, 401, 402, 403, 404) nebo `api_unavailable` (408, 429, 5xx, vypršení); `config/models.json` = `[{ id, providers, maxCostUsd }]`.

## Postup
(doplnit při uzavření kroku 3)

## Hotovo, když
- [ ] `npm test` → 0 fail s podvrženým `fetch`: platná odpověď, není JSON, useknutá odpověď, odmítnutí druhým modelem, 401, 429, vypršení, chybějící `usage.cost` (počítá se horní mez)
- [ ] test: `openrouter.ai` a `GENERATOR_PROMPT` jsou jen v `runner/generate.mjs` a workflow; požadavek má vždy `zdr: true`, `data_collection: "deny"` a omezené poskytovatele
- [ ] test: do logu nejde text chyby, odpovědi API ani pokynu
- [ ] workflow zkoušky: job s klíčem nespouští kód aplikace, sestavení chyb běží v jobu bez oprávnění

## Výsledek
