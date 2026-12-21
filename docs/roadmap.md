# booking-qa-evaluator: pořadí částí

Plán další části se píše, až je předchozí hotová a prošla kontrolou souladu.

Pořadí od 2026-12-20 (Tomáš): část 2 → část 6 → prvních 5 platných ostrých kol spuštěných ručně na GitHubu → rozhodnutí, jestli pokračovat → části 3, 4 a 5. Důvod je v `docs/decisions.md`, zápis „Ostrá kola před n8n a stránkou“.

Po prvních 5 kolech (Tomáš 2026-12-20): kola 6 až 10 → část 4 (stránka) → část 3 (n8n) → část 5 (kritik), zápis „Stránka před n8n“. Kola 6 až 10 doběhla 2026-12-20, jádro chytilo 8 z 10 chyb ([posouzení](live-rounds.md#posouzení-platných-kol)).

| # | Část | Plní (P…) | Plán | Stav |
|---|---|---|---|---|
| 1 | Hrubé kolo v Actions: test architektury, soukromé repo, čistý běh jádra, ručně podstrčená zkušební chyba ve zkušební kopii, verdikt po jednotlivých testech a záznam, jedno kolo najednou, spuštění ručně z GitHubu. Hned i základ slepoty: výstup podprocesů do souborů, zkušební značka v chybě se nesmí objevit v logu, kontrola souhrnu, zákazy v `.claude/settings.json` | P2, P5, P6, P9 (část), R1, R2, R4, R9, R13 | [round-skeleton](plans/round-skeleton/plan.md) | hotová |
| 2 | Generátor: oblasti, dva modely přes OpenRouter (Gemini Flash a DeepSeek Flash, vždy nejnovější verze, jeden klíč se stropem; oba projdou zkouškou), kontrola platnosti, otisky, zdůvodnění, 3 pokusy, výpočet útraty; zkouší se jen ve zkušební kopii. Oblasti jen ty, které pokrývají testy `@core` (Tomáš 2026-12-18; seznam z testů jádra sady). Generátor dostane zdroj souborů oblasti a zdůvodnění dřívějších chyb jen z vybrané oblasti (otisky kontroluje kód); oblasti se ověří proti aktuálnímu `APP_COMMIT` (chybějící soubor = chyba nastavení, ne `invalid`). Záznam kola uloží i použitou chybu a commit evaluatoru. Opravy části 1 po druhém názoru jsou v kódu a potvrzené zkušebním kolem 4 (2026-12-19). Generátor poběží v jobu `start`. Všechny body oddílu „Doplnit do zadání části 2“ v [druhém názoru](second-opinion-2026-12-19.md). `ci.yml` (testy tohoto repa při pushi) na začátek této části | P3, P4, P12 (útrata), R5, R10, R12, R14–R21 | [generator](plans/generator/plan.md) | hotová |
| 3 | n8n: tik, spuštění a hlídání běhu, opakování po výpadku (8 tiků za sebou; pauzy zvolit tak, aby se 2 hodiny výpadku všech modelů po 3 voláních na spuštění vešly do stropu 30 volání na kolo, P7; `budget_stop` neopakovat), hlídač, rozpočet, zastavení, tři druhy e-mailů s větou „otevři složku … a napiš …“, zápis souhrnu; hlídač zvenku v GitHubu (4 dny bez kola); rezervace minut počítá všech pět jobů a zaokrouhlení na celé minuty (`minutes` v souhrnu je jen čas skriptu kola; kolo 1: 13,3 proti 16 účtovaným). Neopakovat kolo, ve kterém už začaly testy, i když jeho záznam nebo souhrn chybí (selhal zápis nebo byl výsledek poškozený): n8n to musí poznat z jobů běhu, jinak by testy zopakoval (R8) ([druhý názor](second-opinion-2026-12-20-part-2.md)). Hlídač 5 h od začátku posledního pokusu; zkušební kolo se značkou přes n8n ověří i e-maily a historii běhů n8n (P9). E-mail o vadném klíči jedné služby AI: n8n ho pozná ze `skipped`, které se do souhrnu dostane jen jako kód bez obsahu (bod 16 sekce 5 spec). Body oddílu „Doplnit do zadání dalších částí“ v [druhém názoru](second-opinion-2026-12-19.md) | P1, P7, P8, P12, R7, R8, R13 | [n8n](plans/n8n/plan.md) | rozdělaná, krok 1 ze 6 hotový |
| 4 | Veřejná stránka a README: historie kol, obsah je v oddílu „Obsah veřejné stránky“ níže; skóre od 10 platných kol, počtem („jádro sady chytilo 7 z 10“), ne procenty, vysvětlení slepoty a mezí. U čísla i období a počet vyřazených kol ([druhý názor](second-opinion-2026-12-20.md), nález 15); oblasti ne (`docs/decisions.md`, „Oblast kola na stránce není“). Ruční vyřazení vadného kola ze skóre na GitHubu, bez kritika (Tomáš 2026-12-19) | P10, P11, R3, R4, R6 | [results-page](plans/results-page/plan.md) | hotová, [zveřejněná](https://tomaspolak82-commits.github.io/booking-qa-evaluator/) 2026-12-21 |
| 5 | Měsíční kritik a zpochybnění kol, odloženo až po prvních 10 ostrých kolech (Tomáš 2026-12-18); do té doby Tomáš čte ručně náhodný vzorek kol. Před první zprávou vypnout e-mailová upozornění GitHubu na issues soukromého repa (jinak přijde text kritika e-mailem) a ověřit cvičným issue | P13 | zatím ne | čeká |
| 6 | Slepota a ostrý start. Co z toho musí být hotové před prvním ostrým kolem, je v oddílu „Před prvním ostrým kolem“ níže; zbytek počká na rozhodnutí po 5 kolech. Kontrola úniku jen na GitHubu (Tomáš 2026-12-19), zákaz v sadě pro soukromé repo, zákaz `gh run view --log` a `gh api` na logy (commity, porovnání, archivy, artefakty a `gh run download` zakázal v tomto repu už krok 1 části 2, v sadě chybí), `gh api graphql` a `git fetch` soukromého repa v `.claude/settings.json` tohoto repa i sady (v části 1 povolené kvůli zkušebním během), zákaz `gh search`, `gh auth token`, `gh run view --log-failed` a čtení běhů n8n, `scripts/` (porovnání `runs-repo/` se soukromým repem) a README soukromého repa, první ostré kolo (do `round.yml` přidat volbu `live`; ruční kola jen po jednom: nejdřív dokončit kolo N, pak spustit další, jinak se oblast může opakovat dřív, R10), Tomášova kontrola | P9, P4 a P5 (člověk), R4, R11 | zatím ne | první půlka hotová 2026-12-20 (oddíl níže), zbytek čeká |

## Před prvním ostrým kolem (první půlka části 6)

Zúženo 2026-12-20 po [druhém názoru](second-opinion-2026-12-20-structure.md), aby se před rozhodnutím po 5 kolech nestavělo nic navíc:

- zákazy čtení výsledků ostrých kol: v tomto repu HOTOVO 2026-12-20 (včetně logů, `gh search`, `gh auth token`, `gh api graphql` a stažení přes `git`), v sadě HOTOVO 2026-12-20 (`9f70280`) (sada už blokuje každý příkaz se jménem `booking-qa-evaluator`, tedy i soukromé repo; doplnit jen, co tím neprojde)
- volba `live` v `round.yml`: HOTOVO 2026-12-20, v soukromém repu s pinem `7c8535c`
- HOTOVO 2026-12-20, [live-rounds.md](live-rounds.md): jedna stránka návodu pro ruční kola: co dělat po kterém výsledku (stejné číslo kola, nebo nové), součet útraty a minut, po neúspěšném `log-check` další kolo nespouštět, kdo pozná vadný klíč jedné služby
- HOTOVO 2026-12-20: `src/verdict.js`: test, který je jen v běhu s chybou, znamená `infra_fail`; je v pinu `7c8535c`
- HOTOVO 2026-12-20: README: měří se jen jádro sady a slepota stojí na pravidlech pro agenty; krok 2 v `docs/architecture.md` mluví o sestavení, které dělá až `measure`

Počká: `leak-check.mjs` (až s veřejnou stránkou, logy hlídá `log-check`), `scripts/`, README soukromého repa, zákaz čtení běhů n8n.

## Rozhodnutí po 5 platných ostrých kolech

Pokračuje se částmi 3 až 5, když platí všechno (důvod v `docs/decisions.md`, „Podle čeho se rozhodne po 5 kolech“):

- Tomáš uzná aspoň 4 z 5 chyb jako reálné
- s žádným zkontrolovaným verdiktem Tomáš nebude nesouhlasit
- nic neuniklo a každý `log-check` skončil bez nálezu
- na 5 platných kol stačilo nejvýš 8 spuštěných
- 10 kol měsíčně i s neúspěšnými se vejde do 5 USD a 1 000 minut

Počet chycených chyb mezi podmínky nepatří, i 0 z 5 je platný výsledek.

**Vyhodnocení 2026-12-20: všech pět podmínek je splněných.** Reálných chyb 5 z 5, nesouhlas s verdiktem žádný ([tabulka](live-rounds.md#posouzení-platných-kol)), každý `log-check` bez nálezu, spuštěno 5 kol, 10 kol měsíčně vychází asi na 1 USD a 230 minut. Tomáš rozhodl pokračovat.

## Doplnit do plánu dalších částí

- Část 3: všechny body tabulky „Do plánu části 3“ v [druhém názoru z 2026-12-21](second-opinion-2026-12-21-n8n.md).
- Část 3: kolo, které začalo testy a nemá souhrn (`state` je `null`, `tested` je `true`), se na stránku nedostane a chybí i jeho cena. Ukázat ho jako kolo bez výsledku.
- Část 3: n8n kolo nezveřejní a další nespustí, dokud `log-check` neskončí bez nálezu; souhrn vzniká dřív. Při prvním spuštění převezme číslo posledního ostrého kola a útratu ručních kol.
- Část 3: oblast, ve které se chyby nedaří vyrobit, by se po použití ostatních 12 losovala pořád dokola. Po opakovaném `invalid` ve stejné oblasti ji má posoudit Tomáš.
- Část 3: ruční opakování jobu `keep` vrátí chybu odmítnutou po sestavení zpátky mezi potvrzené.
- Část 4: přehled podle verzí testů je jen popis historie. Že se testy zlepšují, nedokazuje, každá verze dostala jiné chyby.

## Nápad po části 5: testy z uniklých chyb

Vize (Tomáš 2026-12-21): podle chyb, které testy nezachytily, se sada postupně doplňuje a celý systém se zlepšuje. Podobně to dělá Meta: AI vyrobí chybu, kterou současné testy nechytí, a napíše unit test, který ji chytí ([Mutation-Guided LLM-based Test Generation at Meta](https://arxiv.org/abs/2501.12862), 2025, licence CC BY 4.0).

- Článek je z ledna 2025 a slouží jen jako směr. Před plánem dohledat aktuální postupy a nástroje a stavět na nich (Tomáš 2026-12-21).
- Další kolo se vždy měří na nové chybě, už použitá do měření nepatří (R5).
- Před plánem rozhodnout, jak se vyhodnocená chyba smí dostat k autorům testů. Dnešní pravidla slepoty to zakazují (R11).
- Test doplnit na úrovni, kam patří: chybu v izolované logice unit testem, chybu v průchodu aplikací E2E testem.

## Obsah veřejné stránky (zadání pro část 4)

Tomáš 2026-12-20: stránka má být hodně srozumitelná i pro člověka mimo IT, stejně jako úvod README a `docs/rehearsal-result.html`. Původně měla dvě úrovně, celkové výsledky a stránku jednoho kola; samostatný detail kola nahradil řádek tabulky (`docs/decisions.md`, „Detail kola nahrazuje řádek tabulky“). Platné provedení je v [plánu stránky](plans/results-page/plan.md).

**Celkem**
- kdy se data naposledy změnila, datum posledního kola a období, ze kterého čísla jsou
- hlavní číslo „testy chytily X z Y chyb“ (od 10 platných kol, do té doby „zatím N z 10 kol“)
- kolik kol je platných, kolik ručně vyřazených a kolik skončilo bez výsledku, s důvody
- chycené a uniklé chyby podle toho, která AI je vymyslela
- chycené a uniklé chyby podle verze testů (jen popis, zlepšení testů z něj poznat nejde)
- celková a průměrná cena a doba kola
- tabulka všech kol; adresa `#kolo-N` zvýrazní řádek kola

**Řádek kola v tabulce**
- číslo, datum, výsledek, cena a doba; verze testů, až bude v datech
- část aplikace ne (`docs/decisions.md`, „Oblast kola na stránce není“)
- počet testů, které chybu zachytily, ne (Tomáš 2026-12-20)
- názvy modelů u kola ne; která AI chybu vymýšlí a která kontroluje, říkají kroky v oddílu „Jak prověřujeme automatické testy“ (Tomáš 2026-12-20)

**Pravidla**
- počty, ne procenty; u malých počtů upozornění, že z nich závěr dělat nejde
- žádný popis chyby, změna kódu ani názvy testů, které ji chytily: prozradily by, o jakou chybu šlo (R4)
- verzi testů a modely dnes veřejný souhrn kola nemá (`src/public-summary.js`, A4). V soukromém repu se ukládají u každého kola, doplní se tedy i zpětně
- počty ověření, typy lokátorů a pokrytí user stories sem nepatří, popisují testy samotné a mají místo v přehledu repa QA Suite
