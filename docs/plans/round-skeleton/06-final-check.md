# Krok 6: Kontrola celku

**Cíl:** část 1 roadmapy je ověřeně hotová a odpovídá zadání i architektuře.
**Plní:** P2, P5, P6, P9
**Soubory:** změnit `docs/roadmap.md` (stav části 1), `docs/decisions.md` (trvalá rozhodnutí z plánu).
**Přebírá:** všechny kroky 1–5e. Důkazy z GitHubu: kolo 1 (běh 50451349069, `caught`) a jeho druhé spuštění (běh 50454831651, `skipped`), Výsledek kroku 5; kolo 2 s opravami z 5a (běh 50460052298, `caught`, 0 značek), Výsledek kroku 5a. Oprava kódu kola se v kolech projeví až po pushi a novém pinu v soukromém repu (postup ve Výsledku kroku 5), obojí až po Tomášově „pushni“.
**Předává:** část 1 hotová; další je kolo zadání pro část 2 (generátor).

## Postup
Šest průchodů proběhlo 2026-12-19 (Výsledek níže), `critic` i `/code-review` v šestém dostali jen změny kroku 5e (`git diff 5840173 HEAD -- src runner .github runs-repo tests docs/architecture.md`). Body z „Vědomě neřešíme“ a „Vyvráceno“ a nález z Výsledku kroku 5a (`commit` v `<běh>-result.json`) znovu nehlásit. Bez nálezu k opravě: plán znovu uzavřít (`plan.md`, `docs/roadmap.md` část 1).
- [x] Kontrola souladu (oddíl „Kontrola souladu“ skillu `planovani`) nad celým plánem: agent `critic` dostane `docs/spec.md`, `docs/architecture.md`, `docs/plans/round-skeleton/` a složky `src/`, `runner/`, `.github/`, `runs-repo/`, `tests/`.
- [x] Zadání bod po bodu (P2, P5, P6, P9 část; R1, R2, R4, R9, R13 v rozsahu části 1) a ke každému důkaz: test nebo běh v Actions.
- [x] `npm test` celé.
- [x] Položky 1–5 z „Kde to nejspíš selže“ v `plan.md`: u každé test nebo běh, který ji ověřil.
- [x] `/code-review` nad změnami celého plánu.

## Hotovo, když
- [x] `npm test` → 0 selhání.
- [x] Ke každému bodu zadání části 1 je v Výsledku důkaz (soubor testu nebo odkaz na běh).
- [x] `critic` ani `/code-review` nemají nález k opravě podle Tomášových pravidel pro nálezy, nebo jsou opravené jako kroky 5a, 5b….
- [x] Kontrolní skript plánu (`plan-check`) → bez FAIL.

## Výsledek
První průchod 2026-12-19: nálezy k opravě → krok 5a. Po něm zopakovat kontrolu nad změnami kroku 5a a uzavřít. Důkazy zatím:
- P2, R1: `tests/verdict.test.js` (`round-without-green-baseline-has-no-verdict`), `tests/round.test.js` (červený čistý běh). P5, R2: `verdict-caught-requires-pass-then-fail`, kolo 1 (běh 50451349069). P6: „every state can be reached and is final“.
- P9 (část), R4, R13: `public-outputs-have-no-mutant-details`, `tests/exec.test.js`, `tests/log-check.test.js`, `log-check` v kole 1 (0 značek). R9: `no-write-access-to-other-repos`.
- „Kde to nejspíš selže“: 1 `exec.test.js` a kolo 1; 2 a 3 `verdict.test.js`; 4 `round.test.js` a běh 50454831651; 5 sonda v kroku 2.
- Vědomě neřešíme: kontrola úplnosti druhého běhu zahrnuje i testy, které na čisté kopii neprošly (tak to určuje architektura, krok 5); datum sady se čte i s případným varováním Gitu; `log-check` čte nejvýš 100 jobů a i starší pokusy téhož běhu; zákazy v `.claude/settings.json` nejsou úplné (část 6); druhý pokus přepíše logy prvního.

Druhý průchod 2026-12-19 (změny od `cb58c23`): `npm test` 95 pass, 0 fail; všechny tři joby kol 1 a 2 `success`; jeden nález k opravě (chybějící souhrn násilně ukončeného kola) → krok 5b. Důkazy výše platí dál, P5 a P9 navíc kolo 2 (běh 50460052298).
- Vědomě neřešíme navíc: výjimka z `killTree` jiná než ESRCH ukončí proces kola (platí předběžný výsledek); konstanta `UNFINISHED_ROUND` není zmrazená (nikdo ji nemění); po konfliktu v `git pull --rebase` další pokusy nepomohou (konflikt by nastal znovu, záznam zůstane 7 dní v artefaktu); proces ve vlastní skupině přežije limit běhu do konce jobu (komentář opraví 5b).
- Vyvráceno: opakování testů v sadě (má `retries: 0`, `workers: 1`); ztráta hotového `result.json` při zaseknutém ukončování (sada ho píše až po úklidu a hned končí).

Třetí průchod 2026-12-19 (jen změny kroku 5b, od `5716af8`): `critic` ani `/code-review` nemají nález k opravě, `npm test` 95 pass, 0 fail, `plan-check` 0 FAIL. Kritik v kopii repa ověřil, že bez předběžného souhrnu test násilně ukončeného kola selže. Druhý názor (Codex) pak našel falešné `caught` po pádu prostředí → krok 5c.
- Vědomě neřešíme navíc: `minutes` v souhrnu je jen čas skriptu kola, bez stahování rep, dalších jobů a zaokrouhlení (patří do rozpočtu v části 3, zapsáno v `docs/roadmap.md`); smazání předběžného souhrnu nemá test (oba souhrny se liší jen stavem a minutami, takže projdou nebo neprojdou spolu); předběžné minuty se po čistém běhu nezpřesňují; očekávané minuty v testech závisí na počtu volání hodin.
- Vyvráceno: zahozené problémy předběžného souhrnu (stejné najde a zapíše konečný; zabité kolo s neplatným souhrnem je výjimka z kroku 5b); pád při čtení data sady před verdiktem (žádný test ještě neběžel, kolo se smí opakovat, chybu zapíše vnější `guard` do `error.log`).
- Neověřeno: skutečné násilné ukončení jobu v Actions, tedy že se po něm záznam nahraje a uloží.

Čtvrtý průchod 2026-12-19 (jen změny kroku 5c, od `4ead308`): `npm test` 99 pass, 0 fail, `plan-check` 0 FAIL, `/code-review` bez nálezu k opravě. `critic`: dva střední nálezy (selhání databáze nebo prohlížeče vyjde `caught`; pád procesu v čistém běhu vyjde `baseline_test_fail`), oba ověřené na skutečných záznamech sady → krok 5d.
- Vědomě neřešíme navíc: Playwright dá `skipped` i testům po selhání `beforeAll` a v `describe.serial`; sada je dnes nemá, jinak by skutečně chycená chyba vyšla `infra_fail`. Job `record` u kola s uloženým výsledkem zahodí záznam opakovaného pokusu. Kód chyby se pozná podle tvaru, ne podle seznamu kódů Node.
- Vyvráceno: přeskočený test v obou bězích zablokuje každé kolo (sada `skip` zakazuje v `scripts/lib/lint-tests.mjs` a čistý běh s přeskočeným testem není zelený); dvojí `id` z více projektů Playwrightu (sada má jeden a `retries: 0`); jiný text pádu procesu (v Playwrightu 1.65.2 vzniká na jediném místě).

Pátý průchod 2026-12-19 (jen změny kroku 5d, od `40d0770`): `npm test` 100 pass, 0 fail, `plan-check` 0 FAIL, `/code-review` bez nálezu k opravě. `critic`: pád prohlížeče při otevírání prázdné stránky vyjde `caught` (střední, ověřeno na skutečném záznamu) a vzor mine vypršený start prohlížeče (nízký) → krok 5e.
- Vědomě neřešíme navíc: jeden test selhaný na prostředí zahodí verdikt celého kola, i když jiné testy chybu chytily (cena zapsaná v `docs/decisions.md`).
- Vyvráceno: barevné značky na začátku zprávy (ve skutečných záznamech je tyto texty nemají); chyba v aplikaci jako příčina odmítnutého přihlášení k databázi (text vzniká na vlastním spojení testů, ne v aplikaci); sdílený soubor v testu `guard` (`tmpFile` založí pokaždé novou složku).

Šestý průchod 2026-12-19 (jen změny kroku 5e, od `5840173`): `critic` ani `/code-review` nemají nález k opravě, `npm test` 100 pass, 0 fail, `plan-check` 0 FAIL. Kritik pustil verdikt nad všemi záznamy sady se selháním: `infra_fail` dají jen 3 skutečné výpadky, vzor nezahodil žádný jiný záznam. Plán uzavřen.
- Vyvráceno: neošetřené tečky ve vzoru `browserContext.newPage` (v kódu jsou ošetřené).
- Kolo 3 (2026-12-19, běh 50473943178, spustil Tomáš) s kódem kroků 5b až 5e, pin `303cd67`: všechny tři joby `success`, 148 testů v obou bězích, `caught`, 13,7 minuty, `log-check: done logs=2 markers=0`, totéž vyšlo hledáním ve staženém logu na PC.
- Neověřeno v Actions: skutečný výpadek prostředí a skutečné násilné ukončení jobu (jen testy a záznamy sady).
