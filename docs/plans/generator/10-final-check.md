# Krok 10: Kontrola celku

**Cíl:** část 2 je hotová a doložená.
**Plní:** P3, P4, P12 (útrata); R5, R10, R12, R14 až R21.
**Soubory:** tento soubor, `docs/roadmap.md`, `docs/decisions.md`, případné nové kroky.
**Přebírá:** všechny kroky 1 až 9a.
**Předává:** stav části 2 v `docs/roadmap.md`.

## Postup
- [x] Kontrola souladu nad celým plánem (agent `critic`).
- [x] Zadání bod po bodu, ke každému důkaz (test nebo číslo běhu).
- [x] Položky z „Kde to nejspíš selže“ vyzkoušet.
- [x] Před prvním ostrým kolem ([druhý názor](../../second-opinion-2026-12-20-part-2.md)): dát kontrolnímu modelu všechny soubory oblasti a přepočítat nejvyšší cenu; ověřit, že v oblasti lhůt pro rezervaci jde vyrobit chyba, jinak ji sloučit s volnými časy. Počet chyb vyráběných předem je rozhodnutý v kroku 9: jedna.
- [x] `/code-review` nad změnami celého plánu.
- [x] Nálezy k opravě jako kroky před tento krok, pak ho provést znovu; ostatní vypsat Tomášovi.

## Hotovo, když
- [x] `npm test` → 0 fail, `plan-check` 0 FAIL
- [x] žádný nález k opravě a v tabulce žádný otevřený krok

## Výsledek

Krok je uzavřený 2026-12-20. `npm test` → 392 pass, 0 fail; `plan-check` → 0 FAIL; kolo nanečisto č. 3 potvrdilo novou kontrolu (krok 9a).

- **Druhý průchod po opravách, `/code-review` nad `d14ec29..b92539d`:** jeden nález, odmítnutý. Pád v `runner/store.mjs` při neznámém čísle chyby nastat nemůže, číslo předtím ověří `bugsProblems` v `src/round-bugs.js`.

- **Před prvním ostrým kolem:** kontrolní model vidí celou oblast (`d14ec29`), nejvyšší cena tří pokusů je 1,93 USD, Lhůty pro rezervaci zůstávají samostatné. Podrobnosti v `docs/decisions.md`, „Kontrolní model vidí celou oblast“.
- **Kritik:** žádný vysoký nález, 3 střední, 1 nízký. Opraveno: chybělo čitelné zdůvodnění použité chyby (`rationale.md`), dvě pojistky bez testu, nepřesné věty v zadání (`31d006e`). Starý pin a nevyzkoušená nová kontrola = krok 9a. Pořadí ručních kol je v `docs/roadmap.md`, část 6.
- **`/code-review` nad `90cb4f7..d14ec29`:** 6 drobností. Opraveno: podrobnosti o placení v dokumentech. Odmítnuto: limit 57 minut prý nestačí na tři nejdelší pokusy; nejdelší pokus má 6 volání po 3 minutách, tedy 54 minut za tři, hlídá to `tests/workflows.test.js`.
- **Vědomě neřešíme:** job `build` zkoušky modelů vidí i zdůvodnění chyb (kolo to má oddělené, zkouška se opakuje jen při změně modelů); `log-check` selže i tehdy, když `start` spadl dřív, než vznikla chyba (selže bezpečně, log se jen neověří); strop 8000 tokenů kontroly může záložnímu Gemini Pro nestačit (zvýšení by přesáhlo strop 2 USD, projeví se jen při výpadku OpenRouteru); `trial-score` neumí starou zkoušku po změně modelů.

| Zadání | Důkaz |
|---|---|
| P3 jedna nová chyba v jedné oblasti, dva modely | `tests/prepare-bug.test.js`, `tests/pick.test.js`; kola nanečisto 1 a 2 (běhy 50611480513, 50619906130); zkouška modelů 10 z 10 (50589941181) |
| P4 platnost, 3 pokusy | `tests/mutant.test.js`, `tests/app-check.test.js`, `tests/prepare-bug.test.js` |
| P12 útrata, R19 | `tests/round-budget.test.js`, `tests/gemini.test.js`; kolo 2: 0,1515 USD v logu |
| R5, R14 | `tests/fingerprint.test.js`, `tests/ledger.test.js`, `tests/keep.test.js` |
| R10, R20 | `tests/pick.test.js`: 120 kol, 200 losování |
| R12, R16 | `tests/mutant.test.js`, `tests/areas.test.js` |
| R15 | `tests/prepare-bug.test.js`, `tests/check-mutant.test.js`; přerušené kolo 2 |
| R17 | `tests/round.test.js` |
| R18 | `tests/generate.test.js`, `tests/api-failure.test.js`, `tests/prepare-bug.test.js`; zastavení celého měření a e-mail jsou až v části 3 |
| R21 | `tests/claude-settings.test.js` (zákazy čtení), `tests/log-check.test.js`; `markers=0` v kolech 1 a 2 |
| body 13–15, 17, 18 | `config/areas.json`, zkouška modelů (krok 5), `tests/generate.test.js`; bod 16 viz R18 |

| Kde to nejspíš selže | Vyzkoušeno |
|---|---|
| 1 úsek v souboru není nebo je dvakrát | `tests/mutant.test.js` |
| 2 useknutá odpověď, není JSON | `tests/generate.test.js` |
| 3 zmizelá funkce z oblasti | `tests/areas.test.js`, `tests/prepare-bug.test.js` |
| 4 únik textu do logu | `tests/log-check.test.js`, kola 1 a 2 |
| 5 pád mezi výrobou a testy | přerušené kolo 2 |
