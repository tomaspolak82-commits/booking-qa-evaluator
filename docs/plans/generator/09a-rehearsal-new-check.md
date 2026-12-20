# Krok 9a: Kolo nanečisto s novou kontrolou

**Cíl:** kontrola chyby, která vidí celou oblast, proběhla se skutečným modelem dřív než v ostrém kole.
**Plní:** P4; bod 17 sekce 5.
**Soubory:** `runs-repo/.github/workflows/round.yml`.
**Přebírá:** změnu kontroly z kroku 10 (`d14ec29`) a `rationale.md` (`31d006e`).
**Předává:** připnutou verzi kola pro část 6.

## Postup
- [x] Po [druhém názoru](../../second-opinion-2026-12-20-structure.md): kontrolor píše důvod (`checkReason`), název běhu obsahuje režim.
- [x] Nový pin ve volajícím `round.yml` v tomto repu.
- [ ] Tomáš „pushni“ veřejné repo, `ci.yml` projde. Před pushem projít neodeslané commity a pustit `gitleaks`.
- [ ] `round.yml` uložit do soukromého repa přes web GitHubu (Tomáš schválil 2026-12-20, stejně jako spuštění kola) a porovnat blob.
- [ ] Kolo `rehearsal` č. 3, `attempt` 1, `suite_commit` = aktuální `main` repa QA Suite (2026-12-20: `4dea74ea65b11cebfb8d35762223265832e9003a`).
- [ ] Log číst, až když `log-check` skončí bez nálezu.

## Hotovo, když
- [ ] všechny joby `success`, stav `caught` nebo `not_caught`, `log-check` 0 nálezů
- [ ] v logu `start` chybu vyrobil Gemini Flash a zkontroloval DeepSeek Flash (`made=1 checked=2`, žádný řádek `skipped`); cena a počet pokusů zapsané ve Výsledku
- [ ] Tomáš otevřel `rehearsals/3/rationale.md` v soukromém repu: je srozumitelný a bez kódu a cest (session ho nečte)

Když kontrolor neodpoví nebo odmítne všechny tři chyby, ostré kolo nespouštět a nejdřív zjistit příčinu: tři odmítnutí můžou být oprávněná. Důvody (`checkReason` v `prepared.json`) přečte Tomáš, ne session. Známá mez: kola nanečisto vždy vyrábí Gemini Flash a kontroluje DeepSeek Flash; opačnou dvojici ověří až druhé ostré kolo.

## Výsledek
