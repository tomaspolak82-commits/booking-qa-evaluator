# Krok 6a: Rozhraní generátoru pro kolo

**Cíl:** kolo zapíše zaplacenou chybu dřív, než se začne kontrolovat, umí dokončit jen kontrolu, pozná stejnou chybu z jiné oblasti a u selhání ví, který model proč neodpověděl.
**Plní:** P3, P4; pravidla R5, R14, R15, R18, R19 (nálezy 2, 3 a 4 z kroku 6).
**Soubory:** změnit `runner/generate.mjs`, `runner/model-call.mjs`, `runner/model-trial.mjs`, `runner/model-check.mjs`, `src/fingerprint.js`; testy `tests/fingerprint.test.js`, `tests/generate.test.js`, `tests/model-trial.test.js`, `tests/model-check.test.js`.
**Přebírá:** `generateMutant({ models, area, sources, earlier, prompt, keys, fetch, limits })`, `ApiError(kind, status, costUsd)`, `mutantProblems({ mutant, area, sources, used })` ze `src/mutant.js`.
**Předává:**
- `generateMutant({ …, earlier, used, onMade })`: `earlier` = `[{ fingerprint, rationale }]` jen z vybrané oblasti, jde modelu; `used` = povinné pole otisků všech dosud vyrobených chyb ze všech oblastí, jde jen do kontroly kódem; `onMade(result)` nepovinné, zavolá se právě jednou hned po výrobě.
- `checkMutant({ models, sources, mutant, madeBy, keys, fetch, limits })` → `{ problems, checked, costUsd, checkedBy, skipped }`, kde `costUsd` je jen cena kontroly.
- `ApiError.skipped` = `[{ role, model, reason }]`.

## Rozhodnuto
- **`used` je povinné.** Když chybí nebo to není pole, je to `config_error` před prvním voláním, ne prázdný seznam (jinak by se opakovaná chyba tiše použila). Otisky z `earlier` se do kontroly samy nepřidávají, volající dá do `used` všechny.
- **`onMade`** dostane stejný tvar, jaký vrací `generateMutant`: `{ mutant, problems, checked: false, costUsd, madeBy, checkedBy: null, skipped }`. Volá se i u neplatné chyby (R14) a před prvním voláním kontrolora. `problems: []` s `checked: false` znamená „ještě nezkontrolovaná“, taková chyba se použít nesmí. Dostane kopii `skipped`, aby se zapsaný stav později neměnil. Když `onMade` vyhodí chybu, kontrola se nezavolá a tatáž výjimka vyletí z `generateMutant` (nevrací se výsledek).
- **`checkMutant`** používá i `generateMutant`, kontrola je v kódu jen jednou. Uvnitř `generateMutant` si nechá seznam služeb s vadným klíčem (`closed`), aby se vadný klíč nezkoušel podruhé. Při samostatném volání začíná s prázdným seznamem, klíč mohl být mezitím opraven. Kontroluje jen jiná řada než `madeBy.family`. Když žádný kontrolor jiné řady v `models` není nebo `sources` nemá soubor chyby, vyhodí `config_error` s cenou 0. Když neodpoví nikdo, selhání vrací v `problems` jako dnes.
- **`ApiError.skipped`** je čtvrtý parametr konstruktoru s výchozí hodnotou `null` (= neví se, koho se ptalo); `generateMutant` ho vyplní vždy, při vadném nastavení prázdným polem. Text chyby (`message`) se nemění, aby do logu nepřibylo nic nového.
- **Otisk při změně počtu mezer v textu** (`'a  b'` → `'a b'`, druhý názor z 2026-12-20, nález 3): dnes `fingerprint` vyhodí obyčejnou chybu a zaplacený pokus se ztratí. Doplnit třetí porovnání s mezerami beze změny; otisky, které vycházejí dnes, se nesmí změnit (R5).
- **Cena:** samostatná kontrola se do rozpočtu počítá volající (krok 7) funkcí `maxCostUsd` jako celý pokus; `checkMutant` ji sám nevolá. Je to víc, než může stát, a nová funkce není potřeba.

## Postup
- [x] Testy napřed, každý musí nejdřív selhat: (1) otisk z oblasti A a stejná změna v oblasti B → `already_used` a text dřívější chyby z A není v žádném volání; (2) chybějící `used` → `config_error`, žádné volání; (3) `onMade` se zavolá před kontrolou, s cenou výroby, i u neplatné chyby; (4) `onMade`, který vyhodí chybu → kontrolor se nezavolá; (5) `checkMutant` potvrdí, odmítne, při výpadku vrátí `api_unavailable` a nikdy nezavolá řadu výrobce; (6) OpenRouter 401 a Gemini API 503 → `ApiError` druhu `api_unavailable`, jehož `skipped` má u obou hlavních modelů `config_error` a u zálohy na výrobu `gemini-flash-latest` (Gemini API) `api_unavailable`; GPT Terra v něm není, chyby nevyrábí.
- [x] Test v `tests/fingerprint.test.js`: změna počtu mezer uvnitř textu má otisk a opačná změna jiný; nejdřív selže. Pak `src/fingerprint.js`.
- [x] `runner/model-call.mjs` a `runner/generate.mjs` podle oddílu Rozhodnuto.
- [x] `runner/model-trial.mjs`: `used` = otisky všech uložených i nových pokusů ze všech oblastí (bez `null`), `earlier` dál jen z oblasti; při `ApiError` ukládat `error.skipped` místo `null`. `runner/model-check.mjs`: `used: []`.

## Hotovo, když
- [x] šest testů generátoru a test otisku zelené a před změnou kódu selhaly
- [x] v logu zkoušky modelů je při výpadku všech modelů řádek `skipped bug` za každý z nich (test v `tests/model-trial.test.js`)
- [x] `npm test` → 0 fail

## Výsledek
2026-12-20: `generateMutant` má povinné `used` a nepovinné `onMade`, přibyl `checkMutant` a `ApiError.skipped`; otisk má každá změna textu. Nové testy na starém kódu selhaly (12), po změně `npm test` → 289 pass, 0 fail.

Odchylky:
- Testy `onMade` a `checkMutant` jsou v novém `tests/check-mutant.test.js` a společné pomůcky v `tests/fixtures/garden.mjs`, protože `tests/generate.test.js` by přesáhl 500 řádků. Bez dopadu na chování.
- `config_error` před prvním voláním je i chybějící `earlier` a `onMade`, které není funkce: první by se jinak tiše poslalo modelu jako „undefined“, druhé by spadlo až po zaplacení.
- Třetí porovnání otisku zachovává i konce řádků, takže otisk má i změna odsazení nebo řádků uvnitř šablony textu; jinak by i tam zaplacený pokus spadl. Dřívější otisky se nemění.
- Když chybu vyrobí jediný model, který by ji mohl kontrolovat, `generateMutant` ji dál vrátí s `config_error` v `problems` (R14); výjimku vyhazuje jen samostatný `checkMutant`.
