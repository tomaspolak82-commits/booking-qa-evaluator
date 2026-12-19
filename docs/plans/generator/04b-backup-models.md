# Krok 4b: Záložní modely

**Cíl:** výpadek kterékoli jedné služby AI kolo nezastaví ani nestojí pokus. Provádí se před krokem 4a. Skutečné volání se nedělá, jen testy s podvrženým `fetch`.
**Plní:** P3, P4, P7, P12 (útrata); body 16 až 18, pravidla R18, R19.
**Soubory:** vytvořit `runner/model-call.mjs`, `runner/openrouter.mjs`, `runner/gemini.mjs`, `tests/gemini.test.js`; změnit `runner/generate.mjs`, `config/models.json`, `src/pick.js`, `tests/generate.test.js`, `tests/pick.test.js`, `tests/architecture.test.js`, `docs/spec.md` (P3, P7, P12, body 16 až 18, R18, sekce 7), `docs/architecture.md` (A3, Díly, Technika, Přístupy), `docs/diagrams/round-flow.html`, `README.md`.
**Přebírá:** `generateMutant({ models, area, sources, earlier, prompt, key, fetch, limits })` a `ApiError` z kroku 4; nálezy v `docs/second-opinion-2026-12-19-backup-models.md`.
**Předává:** `generateMutant({ models, area, sources, earlier, prompt, keys, fetch, limits })`, `keys` = `{ openrouter, gemini }`; `secretsFromEnv(env)` → `{ prompt, keys }` z `GENERATOR_PROMPT`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY`. `madeBy` a `checkedBy` = `{ family, model, version }`, `skipped` = `[{ role, model, reason }]`. `config/models.json` = `[{ id, family, route, roles, backup, providers, maxPrice }]` (`providers` jen u `openrouter`). `pickModel` vybírá jen z položek bez `backup` a historii počítá podle `family`.

## Rozhodnuto
| id | family | route | roles | backup | maxPrice |
|---|---|---|---|---|---|
| `~google/gemini-flash-latest` | `gemini-flash` | `openrouter` | `bug`, `check` | ne | 2 / 10 |
| `~deepseek/deepseek-flash-latest` | `deepseek-flash` | `openrouter` | `bug`, `check` | ne | 0,6 / 2,4 |
| `~openai/gpt-terra-latest` | `gpt-terra` | `openrouter` | `check` | ano | 1,5 / 7,5 |
| `gemini-flash-latest` | `gemini-flash` | `gemini` | `bug` | ano | 2 / 10 |
| `gemini-pro-latest` | `gemini-pro` | `gemini` | `check` | ano | 6 / 30 |

- Ptá se v pořadí: vybraný model, druhý hlavní, zálohy v pořadí tabulky; jen modely s danou rolí. Kontrolovat nesmí stejná `family`, ať přišla kteroukoli cestou. Dvě řady od Googlu (`gemini-flash` vyrobí, `gemini-pro` zkontroluje) se potkají, jen když nejede OpenRouter nebo nikdo jiný neodpověděl; Tomáš to schválil 2026-12-19. Claude není v žádné roli.
- Terra má `providers: ["openai"]`. Azure neumí `max_tokens`, a `require_parameters` by ho stejně vyřadilo (seznam `endpoints/zdr`, 2026-12-19).
- Kód 401, 402 a 403 bez `error_type` ze seznamu `NO_ANSWER` vyřadí jen modely se stejnou `route`, ostatní se zkusí dál. `config_error` se vyhodí, jen když kvůli nastavení selhalo všechno; jinak je v `skipped` a kolo pokračuje. Vyřazené modely jsou v `skipped` s důvodem `config_error`. Gemini API může vadný klíč hlásit i jako 400; to vyřadí jen ten model a druhý skončí stejně, výsledek se neliší. Prázdný klíč jedné služby se chová jako vadný (volání se neudělá, cena 0), prázdné oba jsou `config_error`. Bod 16 a R18 ve spec upravit: měření se zastaví, až když nefunguje žádná cesta; vadný klíč jedné služby ohlásí e-mail (část 3).
- Platné „ne“ kontrolora se nikdy neposílá dalšímu kontrolorovi.
- Gemini API: `POST https://generativelanguage.googleapis.com/v1beta/models/<id>:generateContent`, klíč jen v hlavičce `x-goog-api-key` (nikdy v adrese), `redirect: 'error'`. Tělo: `systemInstruction`, `contents`, `generationConfig` s `maxOutputTokens`, `responseMimeType: "application/json"` a `responseJsonSchema`. Bez nástrojů Googlu (hledání ukládá text 30 dní). Rozhraní kompatibilní s OpenAI nepoužívat, podle dokumentace je beta.
- Odpověď: text z `candidates[0].content.parts` (bez částí s `thought: true`), platí jen `finishReason` `STOP`; jiný důvod nebo `promptFeedback.blockReason` = neodpověděl. Verze je `modelVersion`. `maxOutputTokens` = `generateTokens` nebo `checkTokens`. Schémata jsou stejná jako u OpenRouteru; `strict` Gemini API nemá, tvar odpovědi proto hlídá stejná kontrola v kódu.
- Cenu Gemini API nevrací: počítá se `promptTokenCount` × cena vstupu + (`candidatesTokenCount` + `thoughtsTokenCount`) × cena výstupu podle `maxPrice`, tedy schválně spíš víc. Chybí-li počty, platí horní mez. Strop ceny na volání tu není, hlídá ho jen limit projektu u Googlu a rozpočet.

## Postup
- [x] Rozdělit `runner/generate.mjs` beze změny chování: `model-call.mjs` (`ApiError`, odeslání, časový limit, horní mez ceny), `openrouter.mjs` (volání OpenRouteru), `generate.mjs` (pořadí a pravidla; dál vyváží `ApiError`). Testy chování zůstanou zelené, upraví se jen A3 a Díly.
- [x] Testy a kód `runner/gemini.mjs`: tělo a hlavičky, platná odpověď, každá podoba neodpovědi, 400, 403, 429, 503, vypršení, cena s přemýšlením i bez počtů.
- [x] Test tabulky výpadků: nejede nic / DeepSeek / Google na OpenRouteru i přímo / celý OpenRouter (503, 401 i vypršení). U každého, kdo vyrobil a kdo zkontroloval; nikdy stejná `family`. Když neodpoví žádný výrobce = `api_unavailable`; když žádný kontrolor, vyrobená chyba se vrátí s `problems: ['api_unavailable']`.
- [x] Test: vadný klíč jedné služby kolo dokončí a je v `skipped`; vadné oba = `config_error`. Nahrazuje dnešní test, že 401 až 403 skončí po prvním volání.
- [x] `pickModel` podle `family`, jen hlavní modely (testy dostanou `family`); simulace z kroku 3 dál platí.
- [x] Test se značkou i pro Gemini API: klíče, pokyn ani odpověď nejsou v chybě, v adrese ani v těle (klíč).
- [x] A3: každá adresa služby jen ve svém souboru, jména tří tajných údajů jen v `runner/generate.mjs` a ve workflow; `config/models.json` má řady, ne verze (`~…-latest`, u Gemini API `…-latest`); ke každému podstrčené porušení.
- [x] Spec, architektura, diagram a README podle oddílu Rozhodnuto. Hlášení začne „Architektura změněna: …“.

## Pozor
- `tests/generate.test.js` bere první dva modely z `config/models.json`; pořadí v souboru proto nechat jako v tabulce.
- E-mail o vadném klíči pošle až n8n (část 3); do roadmapy k části 3 připsat, že ho má poznat ze `skipped`, které se do souhrnu dostane jen jako kód bez obsahu.

## Hotovo, když
- [x] `npm test` → 0 fail, test tabulky výpadků existuje a prochází
- [x] ve spec, architektuře a diagramu je záloha popsaná stejně jako v tabulce výše

## Výsledek
Hotovo 2026-12-19: `npm test` → 205 pass, 0 fail. Tabulka výpadků je v `tests/generate.test.js` (test „P7: when any one service does not work…“). Sedm schválně rozbitých míst v kódu testy chytily.

- Odchylka: schéma jde v `generationConfig.responseFormat.text`, ne v `responseJsonSchema`. Starší pole popis rozhraní Googlu označuje za zastaralá. Když to skutečné volání odmítne, vrátí se 400 a záloha neodpoví; ověří krok 5.
- Odchylka: cena výstupu je `totalTokenCount` − `promptTokenCount`, ne součet dvou počtů. Chybějící `thoughtsTokenCount` by jinak cenu snížil.
- `pickModel` vrací celou položku z `config/models.json`, historie je `[{ area, family }]`.
- Skutečné volání neproběhlo, nejsou klíče.
