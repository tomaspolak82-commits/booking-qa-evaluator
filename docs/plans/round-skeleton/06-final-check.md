# Krok 6: Kontrola celku

**Cíl:** část 1 roadmapy je ověřeně hotová a odpovídá zadání i architektuře.
**Plní:** P2, P5, P6, P9
**Soubory:** změnit `docs/roadmap.md` (stav části 1), `docs/decisions.md` (trvalá rozhodnutí z plánu).
**Přebírá:** všechny kroky 1–5c. Důkazy z GitHubu: kolo 1 (běh 50451349069, `caught`) a jeho druhé spuštění (běh 50454831651, `skipped`), Výsledek kroku 5; kolo 2 s opravami z 5a (běh 50460052298, `caught`, 0 značek), Výsledek kroku 5a. Oprava kódu kola se v kolech projeví až po pushi a novém pinu v soukromém repu (postup ve Výsledku kroku 5), obojí až po Tomášově „pushni“.
**Předává:** část 1 hotová; další je kolo zadání pro část 2 (generátor).

## Postup
Čtvrtý průchod: první tři proběhly 2026-12-19 (Výsledek níže), `critic` i `/code-review` teď dostanou jen změny kroku 5c (`git diff 4ead308 HEAD -- src runner .github runs-repo tests docs/architecture.md`). Body z „Vědomě neřešíme“ a nález z Výsledku kroku 5a (`commit` v `<běh>-result.json`) znovu nehlásit. Bez nálezu k opravě: plán znovu uzavřít (`plan.md`, `docs/roadmap.md` část 1).
- [ ] Kontrola souladu (oddíl „Kontrola souladu“ skillu `planovani`) nad celým plánem: agent `critic` dostane `docs/spec.md`, `docs/architecture.md`, `docs/plans/round-skeleton/` a složky `src/`, `runner/`, `.github/`, `runs-repo/`, `tests/`.
- [x] Zadání bod po bodu (P2, P5, P6, P9 část; R1, R2, R4, R9, R13 v rozsahu části 1) a ke každému důkaz: test nebo běh v Actions.
- [ ] `npm test` celé.
- [x] Položky 1–5 z „Kde to nejspíš selže“ v `plan.md`: u každé test nebo běh, který ji ověřil.
- [ ] `/code-review` nad změnami celého plánu.

## Hotovo, když
- [ ] `npm test` → 0 selhání.
- [x] Ke každému bodu zadání části 1 je v Výsledku důkaz (soubor testu nebo odkaz na běh).
- [ ] `critic` ani `/code-review` nemají nález k opravě podle Tomášových pravidel pro nálezy, nebo jsou opravené jako kroky 5a, 5b….
- [ ] Kontrolní skript plánu (`plan-check`) → bez FAIL.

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
