# Krok 6c: Strop ceny a počtu volání jednoho kola

**Cíl:** kolo má vlastní strop ceny, který se hlídá před každým voláním, takže ho měsíční rozpočet 5 USD nezablokuje předem. Druhý strop je počet volání: ani chyba, která by kolo spouštěla dokola, nepošle víc než 30 volání.
**Plní:** P12 (útrata); pravidla R7, R19 (nález 12 druhého názoru z 2026-12-20).
**Soubory:** změnit `config/limits.json`, `runner/generate.mjs`, `runner/model-call.mjs`, `docs/architecture.md` (oddíl n8n, rezervace), `docs/decisions.md`; testy `tests/generate.test.js`, `tests/check-mutant.test.js`, `tests/model-trial.test.js`, `tests/model-check.test.js` a pomůcky `tests/fixtures/garden.mjs` (`run` volá `generateMutant`, tam doplnit `budgetUsd`); `runner/model-trial.mjs` a `runner/model-check.mjs` (předat `budgetUsd`).
**Přebírá:** rozhraní z kroku 6a (`generateMutant`, `checkMutant`, `ApiError.skipped`). Výrobu i kontrolu volá společná `askInTurn` v `runner/generate.mjs`, tam patří odečítání zbytku; vadné nastavení hlídá `setupWorks` a podmínka na začátku `checkMutant`.
**Předává:** `limits.roundUsd` = 2; `generateMutant` a `checkMutant` berou povinné `budgetUsd` = kolik smí ještě utratit; důvod `budget_stop` v `skipped` a v `ApiError.kind`. `limits.roundCalls` = 30; obě funkce berou povinné `callsLeft` = kolik volání smí ještě odeslat, a vracejí `calls` = kolik jich odeslaly (u `checkMutant` jen kontrola); totéž nese `ApiError.calls` a výsledek pro `onMade`.

## Proč
Architektura chce před kolem rezervovat nejhorší cenu tří pokusů podle `maxCostUsd`. Ta sčítá všechny modely včetně záloh. Změřeno 2026-12-20 na skutečných souborech aplikace (`2566264`): jeden pokus 1,29 až 2,10 USD, tři pokusy 3,88 až 6,31 USD, v 9 ze 13 oblastí nad měsíčním stropem 5 USD. Takové kolo by se nikdy nespustilo. Skutečná chyba přitom stojí 0,03 až 0,11 USD a nejhorší pokus se dvěma hlavními modely asi 0,46 USD, tři tedy 1,38 USD.

## Rozhodnuto
- Strop kola 2 USD stačí na tři nejhorší pokusy s hlavními modely a nechá rezervu na zálohu. Měsíční strop 5 USD se nemění, n8n si před kolem rezervuje `roundUsd`, ne trojnásobek `maxCostUsd`.
- Před každým voláním se porovná jeho nejvyšší cena (`ceiling` v `callModel`) se zbytkem `budgetUsd`. Když se nevejde, model se nevolá, zapíše se do `skipped` s důvodem `budget_stop` a zkusí se další, levnější.
- Když se kvůli stropu nedovolá žádný model, je druh selhání `budget_stop`, i když jiný model předtím vypadl: další pokus by narazil na stejný strop. Kolo se proto neopakuje (zpracuje krok 7).
- `budgetUsd` je povinné; chybějící nebo neplatná hodnota je `config_error` před prvním voláním. Zkouška modelů předává zbytek `limits.budgetUsd` a svou kontrolu podle `maxCostUsd` si nechá.
- **Strop 30 volání na celé kolo včetně opakování (Tomáš 2026-12-20).** Tři pokusy mají nejvýš 18 volání (3 výrobci a 3 kontroloři na pokus), zbytek je rezerva na výpadky: kolo, kterému neodpoví žádný výrobce, stojí 3 volání. Počítá se každý odeslaný požadavek, i když selže nebo vyprší; model přeskočený kvůli klíči nebo ceně se nepočítá.
- Když je `callsLeft` vyčerpané, další model se nevolá a platí totéž co u ceny: důvod i druh selhání `budget_stop`, kolo se neopakuje. Chybějící nebo neplatné `callsLeft` (není celé číslo od 0) je `config_error` před prvním voláním.
- Zkouška modelů a ověření modelů předávají `limits.roundCalls` na každý pokus zvlášť; počet pokusů mají pevný.

## Postup
- [x] Testy napřed: drahý model se přeskočí a levnější odpoví; nevejde se žádný → `budget_stop` bez volání; cena výroby se odečte před kontrolou; útrata nikdy nepřesáhne `budgetUsd`, ani když služba cenu nevrátí; chybějící `budgetUsd` → `config_error`. Pro počet volání: s `callsLeft: 1` se po výrobě kontrola nezavolá a chyba se vrátí s `budget_stop`; s `callsLeft: 0` žádné volání a `budget_stop`; `calls` počítá i volání, která selhala, a nepočítá přeskočené modely; chybějící `callsLeft` → `config_error`.
- [x] Kód podle Rozhodnuto.
- [x] Architektura (rezervace v oddílu n8n, stav `budget_stop`, strop volání) a zápis o ceně do `docs/decisions.md`; strop volání tam už je.

## Hotovo, když
- [x] testy z Postupu zelené a před změnou kódu selhaly
- [x] skriptem na skutečných souborech aplikace: ve všech 13 oblastech se tři nejhorší pokusy s hlavními modely vejdou do `roundUsd`
- [x] test: tři nejdelší pokusy se všemi modely z `config/models.json` se vejdou do `roundCalls`
- [x] `npm test` → 0 fail

## Výsledek
2026-12-20: obě funkce berou povinné `budgetUsd` a `callsLeft` a vracejí `calls`. Testy na starém kódu selhaly (16), po změně `npm test` → 300 pass, 0 fail.

Měření na souborech aplikace (`2566264`), všech 13 oblastí, oba modely jako první, služba nikdy neřekne cenu, zdůvodnění chyby 60 000 znaků, pokyn 10 000 znaků (skutečný pokyn je tajný, délka je předpoklad): tři nejhorší pokusy nejvýš 1,69 USD, s 10 dřívějšími chybami v oblasti 1,77, s 30 1,92, se 40 2,00. Skript byl jednorázový, v repu není.

Odchylky:
- Testy stropu jsou v novém `tests/round-budget.test.js`, protože `tests/generate.test.js` má skoro 400 řádků. Změnily se i `runner/openrouter.mjs`, `runner/gemini.mjs` (předávají `budgetUsd`) a `tests/gemini.test.js`.
- Záporné `budgetUsd` je platné a znamená `budget_stop`, ne `config_error`: služba může naúčtovat víc, než se čekalo, a zbytek kola pak vyjde pod nulu.
- Nález (střední): při trvalém výpadku dojde strop ceny dřív než strop volání, po 3 až 5 spuštěních kola. Řeší krok 7, do ostrých kol se nedostane.
- `budget_stop` má přednost i před `config_error`; vadný klíč je dál vidět ve `skipped`.
