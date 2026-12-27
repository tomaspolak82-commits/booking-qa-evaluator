# Krok 3: Posudek nezávislou AI

**Cíl:** každé platné kolo od čísla 12 dostane po testech posudek AI, která v něm nic nedělala.
**Plní:** P13 (nahrazuje měsíčního kritika i ruční posudek), R3, R4, R11.
**Soubory:** vytvořit `runner/review.mjs`, `runner/review-check.mjs`, `config/review-cases.json`, `.github/workflows/review-check.yml`, `tests/review.test.js`; změnit `src/review-prompt.js`, `src/round-status.js`, `runner/status.mjs`, `.github/workflows/status.yml`, `docs/architecture.md`, `docs/spec.md`.
**Přebírá:** `config/models.json` s `vendor`, `effort` a rolí `review` z kroku 2; `prepared.json` kola s `madeBy` a `checkedBy`.
**Předává:** `rounds/<N>/review.json` (soukromé); v `status.json` u kola `review: { by: 'ai', confirmed: true | false }` nebo `null`.

## Postup
- [ ] Vstup porotce: celé soubory oblasti, změna, zdůvodnění, výsledek a hlášky testů, které spadly. Podklady jsou data, ne pokyny.
- [ ] Odpověď podle schématu, zdůvodnění první: `effectReal`, `realistic`, `verdictFits` = `yes` / `no` / `unsure`; u uniklé chyby `gap` z uzavřeného seznamu obecných typů (hranice, oprávnění, přechod stavu, ošetření chyby, zobrazení, jiné). `confirmed` je `true`, jen když jsou všechny tři `yes`.
- [ ] Porotce je model firmy, která kolo nevyrobila ani nekontrolovala. U kol 12 až 16 (Gemini a DeepSeek) to je GPT Luna.
- [ ] `review.mjs` posoudí každé platné kolo od 12, které `review.json` nemá, jednou. Bez odpovědi kolo zůstane neposouzené a zkusí se po dalším kole. Vlastní strop 0,10 USD na běh; cena se počítá do měsíční útraty (`paid`).
- [ ] Job `review` ve `status.yml` před zápisem stavu; klíče vidí jen krok, který volá model. Do logu jen kódy a počty, `log-check` se rozšíří na tento běh nebo ho nahradí stejná kontrola textu posudku.
- [ ] `config/review-cases.json`: 6 vymyšlených příkladů na krátkém vymyšleném kódu, žádný z aplikace: 2 změny bez vlivu na chování, 1 pád testu z jiného důvodu, 3 správné. `review-check.yml` je pustí na všechny tři modely; volající v soukromém repu jednou měsíčně.

## Hotovo, když
- [ ] `npm test` → 0 fail; test: text zdůvodnění se nedostane do `status.json`, logu ani vstupu pro stránku
- [ ] `review-check` na GitHubu (po pushi v kroku 5): všechny vadné příklady odmítnuté, správné potvrzené, u každého ze tří modelů. Model, který neprojde, dostane vyšší `effort`; když ani tak, silnější model stejné firmy.

## Výsledek
(vyplní se při uzavření)
