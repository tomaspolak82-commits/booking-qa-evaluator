# Krok 2: Levnější volání modelů

**Cíl:** chyba i s kontrolou stojí výrazně méně, výrobci chyb zůstávají stejní, takže skóre pokračuje.
**Plní:** P3, P12, R19.
**Soubory:** změnit `config/models.json`, `config/limits.json`, `runner/openrouter.mjs`, `runner/generate.mjs`, `runner/model-check.mjs`, `docs/spec.md` (sekce 5, body 17 a 18), `docs/decisions.md`; testy `tests/generate.test.js`, `tests/model-check.test.js`.
**Přebírá:** `generateMutant`, `checkMutant`, `askOpenRouter`.
**Předává:** v `config/models.json` pole `vendor` (`google`, `deepseek`, `openai`), `effort` a role `review`; řada `gpt-luna`.

## Postup
- [x] Načíst dokumentaci OpenRouteru k omezení přemýšlení (`reasoning`). Ověřeno 2026-12-27 v API OpenRouteru: `reasoning` i `structured_outputs` umí `openai/gpt-6-luna`, `google/gemini-3.8-flash` i `deepseek/deepseek-v4.1-flash`; bez ukládání dat (ZDR) je Luna u `openai` a Gemini 3.8 Flash u `google-vertex/global`.
- [x] Poslat nízké přemýšlení u všech rolí. `generateTokens` a `checkTokens` snížit, až když odpovědi nekončí useknuté.
- [x] Kontrolor: chybu od Gemini kontroluje DeepSeek (jako dnes), chybu od DeepSeeku GPT Luna místo Gemini. Terra zůstává záloha.
- [x] Výrobce Gemini: nejdřív dnešní `~google/gemini-flash-latest` s nízkým přemýšlením. Když lednové kolo bude stát přes 0,05 USD, přejít na `google/gemini-3.8-flash` (poloviční cena, stejná řada) se zálohou na nejnovější; to mění pravidlo „vždy nejnovější verze“, takže zapsat rozhodnutí a říct Tomášovi.
- [x] `model-check` rozšířit o Lunu a roli `review` a o výpis ceny každého modelu; spustí se v kroku 5.

## Hotovo, když
- [x] `npm test` → 0 fail; test: výrobce a kontrolor jsou vždy od dvou různých firem i při výpadku jedné, takže na porotce zbývá třetí
- běh `model-check.yml` a cenu prvního kola ověří krok 5, uzavření tohoto kroku na nich nestojí

## Výsledek
- `config/models.json` má u každého modelu `vendor` a `effort: low`, nově `~openai/gpt-luna-latest`; Gemini Flash přišel o roli `check`. Přemýšlení posílá `runner/openrouter.mjs` (`reasoning.effort`) i `runner/gemini.mjs` (`thinkingConfig.thinkingLevel`).
- `npm test` → 506 pass, 0 fail (2026-12-27).
- Odchylka: roli `review` přidá do `config/models.json` i do `model-check` krok 3, protože bez volání porotce by ji `model-check` neměl čím ověřit. Cena každého modelu ve výpisu už byla.
- Odchylka: při výpadku celého OpenRouteru vyrobí i zkontroluje chybu Google (spec, bod 17). Dvě různé firmy platí při každém jiném výpadku jedné firmy.
- Limity tokenů se nezměnily; přechod na `google/gemini-3.8-flash` čeká na cenu prvního kola v lednu.
- Neověřeno proti skutečným službám: tvar `thinkingLevel: "LOW"` u Gemini API. Ověří `model-check` v kroku 5.
