# Krok 6: Kontrola celku

**Cíl:** část 1 roadmapy je ověřeně hotová a odpovídá zadání i architektuře.
**Plní:** P2, P5, P6, P9
**Soubory:** změnit `docs/roadmap.md` (stav části 1), `docs/decisions.md` (trvalá rozhodnutí z plánu).
**Přebírá:** všechny kroky 1–5. Důkazy z GitHubu: kolo 1 (běh 50451349069, `caught`) a jeho druhé spuštění (běh 50454831651, `skipped`), Výsledek kroku 5. Oprava kódu kola se v kolech projeví až po pushi a novém pinu v soukromém repu (postup ve Výsledku kroku 5), obojí až po Tomášově „pushni“.
**Předává:** část 1 hotová; další je kolo zadání pro část 2 (generátor).

## Postup
- [ ] Kontrola souladu (oddíl „Kontrola souladu“ skillu `planovani`) nad celým plánem: agent `critic` dostane `docs/spec.md`, `docs/architecture.md`, `docs/plans/round-skeleton/` a složky `src/`, `runner/`, `.github/`, `runs-repo/`, `tests/`.
- [ ] Zadání bod po bodu (P2, P5, P6, P9 část; R1, R2, R4, R9, R13 v rozsahu části 1) a ke každému důkaz: test nebo běh v Actions.
- [ ] `npm test` celé.
- [ ] Položky 1–5 z „Kde to nejspíš selže“ v `plan.md`: u každé test nebo běh, který ji ověřil.
- [ ] `/code-review` nad změnami celého plánu.

## Hotovo, když
- [ ] `npm test` → 0 selhání.
- [ ] Ke každému bodu zadání části 1 je v Výsledku důkaz (soubor testu nebo odkaz na běh).
- [ ] `critic` ani `/code-review` nemají nález k opravě podle `~/.claude/rules/critic.md`, nebo jsou opravené jako kroky 5a, 5b….
- [ ] `node C:\git\tools\plan-check\check.mjs` → bez FAIL.

## Výsledek
