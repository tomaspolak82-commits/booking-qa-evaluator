# Krok 4: Volání modelů

**Cíl:** `generateMutant` získá chybu od jednoho modelu, zkontroluje ji, nechá ji posoudit druhým modelem a vrátí výsledek i útratu. Skutečné volání se v tomto kroku nedělá, jen testy s podvrženým `fetch`.
**Plní:** P3, P4, P12 (útrata); body 17 a 18, pravidla R18, R19.
**Soubory:** vytvořit `runner/generate.mjs`, `src/api-failure.js`, `config/models.json`, `config/limits.json`, `tests/generate.test.js`, `tests/api-failure.test.js`; změnit `docs/spec.md` (P3, P12, body 15 a 18, sekce 7 a 8), `docs/architecture.md` (A3, A9, Díly, Technika, Kolo v Actions bod 2), `docs/decisions.md`, `docs/diagrams/round-flow.html` a `README.md` (kdo vyrábí chyby), `tests/architecture.test.js`.
**Přebírá:** `mutantProblems({ mutant, area, sources, used })` a `fingerprint(file, before, after)` z kroku 3, `applyBug`, `config/areas.json`.
**Předává:** `generateMutant({ model, checker, area, sources, earlier, prompt, key, fetch, limits })` → `{ mutant, problems, checked, costUsd }`; `model` a `checker` jsou záznamy z `config/models.json`, `earlier` = `[{ fingerprint, rationale }]`. `apiFailure(status)` → `config_error` (400, 401, 402, 403, 404) nebo `api_unavailable` (408, 429, 5xx, `null` = vypršení nebo síť); jiný stav = `config_error`. Selhání API vyhodí `ApiError` s `kind` a `costUsd`. `config/models.json` = `[{ id, providers, maxPrice: { prompt, completion } }]` (USD za milion tokenů).

## Rozhodnuto
- Adresa `https://openrouter.ai/api/v1/chat/completions`, bez streamu. Tělo: `model`, `messages`, `max_tokens`, `response_format` (`json_schema`, `strict: true`), `provider: { only, zdr: true, data_collection: "deny", require_parameters: true, max_price }`.
- `google/gemini-4-hydrogen`: `only: ["google-vertex/global"]`, cena 1,5 / 7,5. `deepseek/deepseek-v4.1-flash-1214`: `only: ["together/us", "fireworks/us", "digitalocean"]`, cena nejvýš 0,3 / 1,2. Ověřeno 2026-12-19 v `https://openrouter.ai/api/v1/endpoints/zdr`: všechny umí `structured_outputs`. Že je DigitalOcean americký poskytovatel se sídlem zpracování v USA, ověřit; jinak vynechat.
- `config/limits.json`: `attempts` 3, `generateTokens` 16000, `checkTokens` 8000, `timeoutMs` 180000, `inputChars` 400000, `budgetUsd` 5, `minutes` 1000. `max_tokens` zahrnuje i přemýšlení modelu. Hodnoty jsou předpoklad, upraví je krok 5. `attempts` (nejvýš 3 vyrobené chyby na celé kolo i s opakováními), `budgetUsd` a `minutes` jsou tu jen zapsané, použije je krok 7 a n8n; `generateMutant` udělá vždy jeden pokus. Kdo je `checker`, určuje volající: vždy ten druhý model.
- Model dostane tajný pokyn, jméno oblasti, celé soubory oblasti s výčtem povolených jmen, a otisky a zdůvodnění dřívějších chyb. Kontrolor dostane veřejný pokyn v `runner/generate.mjs` (způsobí změna popsaný důsledek?), změnu, zdůvodnění a soubor; odpovídá `{ causes: boolean }`.
- Neplatná odpověď (není JSON, `finish_reason` je `length`, nesedí tvar) = pokus s kódem `bad_response`, ne výpadek. Zamítnutí kontrolorem = kód `not_confirmed`. Nečitelná odpověď kontrolora = `check_failed`, chyba se nepoužije. Kontrolor se nevolá, když `mutantProblems` něco našel.
- OpenRouter vrací chybu poskytovatele i se stavem 200, v těle jako `error` nebo `choices[0].error` s `code`: rozhoduje se podle tohoto `code`, ne podle stavu.
- Útrata = součet `usage.cost` obou volání. Když u volání chybí nebo není číslo, počítá se horní mez: znaky vstupu / 2 × cena vstupu + `max_tokens` × cena výstupu. Vypršené volání také počítá horní mez. Vstup nad `inputChars` = `config_error` před voláním.
- Chybová hláška API, odpověď ani pokyn nesmí být v textu `ApiError`; jen `kind`, stav a cena.

## Postup
- [ ] `apiFailure`: test na každý stav, pak kód.
- [ ] Test na tělo požadavku obou volání (`provider`, schéma, limit, vypršení přes `AbortSignal`), pak `generateMutant`.
- [ ] Testy odpovědí: platná; není JSON; `length`; odmítnutí kontrolorem; 401; 429; 200 s chybou 502 v těle; vypršení; chybějící `usage.cost`; příliš velký vstup.
- [ ] Test se značkou: značka v pokynu, v odpovědi a v chybě API není v žádné vyhozené chybě.
- [ ] A3 v `tests/architecture.test.js`: `openrouter.ai` a jméno proměnné `GENERATOR_PROMPT` (obsah pokynu v repu není nikde) jen v `runner/generate.mjs` (a workflow), s podstrčeným porušením; `config/models.json` nemá model od Claude a má neprázdné `providers`.
- [ ] Spec, architektura a `docs/decisions.md`: dva modely přes OpenRouter místo Gemini API, jedno společné skóre, střídání modelů podle oblasti. Hlášení o kroku začne „Architektura změněna: …“.

## Hotovo, když
- [ ] `npm test` → 0 fail, testy z Postupu existují
- [ ] ve spec (i v sekci 7), architektuře (i v „Přístupy“) a diagramu nezůstala věta, že chyby vyrábí Gemini API nebo Claude API; zmínky o kritikovi zůstávají

## Výsledek
