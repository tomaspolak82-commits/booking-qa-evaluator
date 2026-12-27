# Krok 2: Levnější volání modelů

**Cíl:** chyba i s kontrolou stojí výrazně méně, výrobci chyb zůstávají stejní, takže skóre pokračuje.
**Plní:** P3, P12, R19.
**Soubory:** změnit `config/models.json`, `config/limits.json`, `runner/openrouter.mjs`, `runner/generate.mjs`, `runner/model-check.mjs`, `docs/spec.md` (sekce 5, body 17 a 18), `docs/decisions.md`; testy `tests/generate.test.js`, `tests/model-check.test.js`.
**Přebírá:** `generateMutant`, `checkMutant`, `askOpenRouter`.
**Předává:** v `config/models.json` pole `vendor` (`google`, `deepseek`, `openai`), `effort` a role `review`; řada `gpt-luna`.

## Postup
- [ ] Načíst dokumentaci OpenRouteru k omezení přemýšlení (`reasoning`). Ověřeno 2026-12-27 v API OpenRouteru: `reasoning` i `structured_outputs` umí `openai/gpt-6-luna`, `google/gemini-3.8-flash` i `deepseek/deepseek-v4.1-flash`; bez ukládání dat (ZDR) je Luna u `openai` a Gemini 3.8 Flash u `google-vertex/global`.
- [ ] Poslat nízké přemýšlení u všech rolí. `generateTokens` a `checkTokens` snížit, až když odpovědi nekončí useknuté.
- [ ] Kontrolor: chybu od Gemini kontroluje DeepSeek (jako dnes), chybu od DeepSeeku GPT Luna místo Gemini. Terra zůstává záloha.
- [ ] Výrobce Gemini: nejdřív dnešní `~google/gemini-flash-latest` s nízkým přemýšlením. Když lednové kolo bude stát přes 0,05 USD, přejít na `google/gemini-3.8-flash` (poloviční cena, stejná řada) se zálohou na nejnovější; to mění pravidlo „vždy nejnovější verze“, takže zapsat rozhodnutí a říct Tomášovi.
- [ ] `model-check` rozšířit o Lunu a roli `review` a o výpis ceny každého modelu; spustí se v kroku 5.

## Hotovo, když
- [ ] `npm test` → 0 fail; test: výrobce a kontrolor jsou vždy od dvou různých firem i při výpadku jedné, takže na porotce zbývá třetí
- běh `model-check.yml` a cenu prvního kola ověří krok 5, uzavření tohoto kroku na nich nestojí

## Výsledek
(vyplní se při uzavření)
