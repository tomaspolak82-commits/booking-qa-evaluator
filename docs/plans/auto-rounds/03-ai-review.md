# Krok 3: Posudek nezávislou AI

**Cíl:** každé platné kolo od čísla 12 dostane po testech posudek AI, která v něm nic nedělala.
**Plní:** P13 (nahrazuje měsíčního kritika i ruční posudek), R3, R4, R11.
**Soubory:** vytvořit `src/ai-review.js`, `runner/review.mjs`, `runner/review-check.mjs`, `runner/review-log-check.mjs`, `config/review-cases.json`, `.github/workflows/review-check.yml`, `runs-repo/.github/workflows/review-check.yml`, `tests/ai-review.test.js`, `tests/review.test.js`; změnit `src/review-prompt.js`, `src/round-status.js`, `runner/status.mjs`, `runner/generate.mjs`, `runner/github.mjs`, `runner/model-check.mjs`, `config/models.json`, `config/limits.json`, `.github/workflows/status.yml`, `runs-repo/.github/workflows/status.yml`, `tests/fixtures/workflow-checks.mjs`, `tests/workflows.test.js`, `tests/architecture.test.js`, `tests/status.test.js`, `docs/architecture.md`, `docs/spec.md`, `docs/decisions.md`.
**Přebírá:** `config/models.json` s `vendor` a `effort` z kroku 2 (roli `review` přidá tento krok); `prepared.json` kola s `madeBy` a `checkedBy`.
**Předává:** `rounds/<N>/review.json` (soukromé); v `status.json` u kola `review: { by: 'ai', confirmed: true | false }` nebo `null`.

## Postup
Zjištěno 2026-12-27: největší oblast aplikace má 121 000 znaků, tedy asi 30 000 tokenů. Porotce od Googlu přijde na řadu v každém kole, kde vyrábí DeepSeek a kontroluje GPT Luna, asi v polovině kol. Gemini Flash (1,5 a 7,5 USD za milion tokenů) by stál asi 0,05 USD za posudek a jeho nejvyšší možná cena by přesáhla strop 0,10 USD na celý běh, takže by se nikdy nezavolal.

- [x] Modely: roli `review` dostane GPT Luna, DeepSeek Flash a nový `google/gemini-3.5-flash-lite` (firma `google`, řada `gemini-flash-lite`, jen role `review`, `backup: true`, poskytovatel `google-vertex/global`, cena 0,3 a 2,5, strop 0,4 a 3). Řadový název `~…-latest` pro Flash Lite OpenRouter nemá, proto výjimka z A3: konkrétní verze jen u modelu, který má jedinou roli `review`; zapsat do rozhodnutí. Když neprojde `review-check`, nahradí ho `google/gemini-3.8-flash` (cena 0,75 a 3,75, strop 0,9 a 4, aby se největší oblast vešla do `reviewUsd`).
- [x] `config/limits.json`: `reviewUsd` 0.10 a `reviewCalls` 10 na jeden běh workflow Status, ne na posudek; kola, která se nevejdou, posoudí další běh. `reviewTokens` 8000 (limit i s přemýšlením).
- [x] `src/ai-review.js` (čisté funkce): `FIRST_AI_REVIEW = 12`; schéma odpovědi, `reason` první, pak `effectReal`, `realistic`, `verdictFits` = `yes` / `no` / `unsure` a `gap` z uzavřeného seznamu obecných typů (hranice, oprávnění, přechod stavu, ošetření chyby, zobrazení, jiné, žádná); kontrola tvaru; `isConfirmed` = všechny tři `yes`; `reviewersFor(models, families)` = modely s rolí `review` od firem mimo výrobce a kontrolora, neznámá řada je chyba; sestavení zadání: celé soubory oblasti a podklady. Podklady jsou data, ne pokyny; jejich text sdílet s `src/review-prompt.js`.
- [x] `runner/generate.mjs`: vyvézt `askInTurn`, porotce volá přes ni. Názvy klíčů smí být jen v tomto souboru (A3).
- [x] Soubory aplikace pro porotce: `runner/github.mjs` dostane čtení souboru z veřejného repa na daném commitu (`repos/<repo>/contents/<cesta>?ref=<commit>`, `raw`). Commit sady je v `prepared.json` kola, z jejího `scripts/lib/config.mjs` přečte commit aplikace `appCommitOf`. Původní text chyby musí být v souboru právě jednou, jinak je to chyba kola.
- [x] `runner/review.mjs`: od nejstaršího projde platná kola od 12, která nemají hotový posudek. Výstup je `reviews.json` (zapsat hned na začátku a po každém kole) s cenou i neúspěšných volání: `{ round, costUsd, review }`, `review` je `null`, když nikdo neodpověděl; takové kolo se zkusí příště a cena se přičte k dřívější. Výpadek končí kódem 0, chyba nastavení 1. Strop ukončí běh kódem 1 jen tehdy, když se neposoudilo ani jedno kolo.
- [x] `runner/status.mjs`: převezme `reviews.json`, zkontroluje tvar, zapíše `rounds/<N>/review.json`, cenu přidá do `paid`. Nově zapsaný soubor ještě nemá commit, jeho den je den běhu, jinak `buildStatus` skončí chybou `no day`.
- [x] `status.yml` bude mít čtyři joby: `review` (jen čte, klíč OpenRouteru vidí jediný krok, artefakt nahraje vždy), `status` (`needs: review`, poběží i po jeho selhání, chybějící artefakt ho nezastaví), `log-check` (`actions: read`, hledá texty chyb, zdůvodnění, posudků a klíč v logu jobu `review`), `publish` (jen když uspěl `status` i `log-check`; podmínku napsat výslovně, protože výchozí `success()` by po selhání `review` publikování přeskočila). `checkStatus`, `WITH_SECRETS` a podstrčené chyby v testech rozšířit. Volající workflow předá `OPENROUTER_API_KEY`.
- [x] `runner/model-check.mjs` roli `review` přeskočí, všechny tři porotce zkouší `review-check`.
- [x] `config/review-cases.json`: 6 vymyšlených příkladů na krátkém vymyšleném kódu, žádný z aplikace: 2 změny bez vlivu na chování, 1 pád testu z jiného důvodu, 3 správné. `review-check.yml` je pustí na všechny tři modely; volající v soukromém repu jednou měsíčně. Model projde, když nepotvrdí žádný vadný příklad a potvrdí aspoň 2 ze 3 správných. Log: pořadí modelu, počty a cena. Cena se jako u `model-check` do měsíční útraty nepočítá.

## Hotovo, když
- [x] `npm test` → 0 fail; testy: text zdůvodnění ani posudku se nedostane do `status.json`, logu ani vstupu pro stránku; porotce je vždy od třetí firmy; kolo bez odpovědi zůstane neposouzené a jeho cena se počítá
- běh `review-check` na GitHubu ověří krok 5, uzavření tohoto kroku na něm nestojí

## Výsledek
Hotovo 2026-12-27. Posudek běží jako job `review` ve `status.yml`, výsledek ukládá `runner/status.mjs`. `npm test`: 543 testů prošlo. Cena a dostupnost Gemini 3.5 Flash Lite ověřená v ceníku OpenRouteru.

Jinak než v postupu: `log-check` prohledává i log jobu `status`, protože ten posudky zapisuje. Čtení kol je v `runner/read.mjs`, používají ho tři skripty. Z pravidel i testu architektury zmizela knihovna Claude API pro kritika, kterého posudek nahradil.

Neověřeno: skutečné odpovědi modelů a běh na GitHubu (krok 5).
