# Krok 9a: Kolo nanečisto s novou kontrolou

**Cíl:** kontrola chyby, která vidí celou oblast, proběhla se skutečným modelem dřív než v ostrém kole.
**Plní:** P4; bod 17 sekce 5.
**Soubory:** `runs-repo/.github/workflows/round.yml`.
**Přebírá:** změnu kontroly z kroku 10 (`d14ec29`) a `rationale.md` (`31d006e`).
**Předává:** připnutou verzi kola pro část 6.

## Postup
- [x] Nový pin `31d006e` ve volajícím `round.yml` v tomto repu.
- [ ] Tomáš „pushni“ veřejné repo, `ci.yml` projde. Před pushem projít neodeslané commity a pustit `gitleaks`.
- [ ] `round.yml` uložit do soukromého repa přes web GitHubu (na Tomášův pokyn) a porovnat blob.
- [ ] Kolo `rehearsal` č. 3, `attempt` 1, `suite_commit` = aktuální `main` repa QA Suite (2026-12-20: `4dea74ea65b11cebfb8d35762223265832e9003a`).
- [ ] Log číst, až když `log-check` skončí bez nálezu.

## Hotovo, když
- [ ] všechny joby `success`, stav `caught` nebo `not_caught`, `log-check` 0 nálezů
- [ ] v logu `start` odpověděl kontrolor napoprvé (žádný řádek `skipped check`); cena a počet pokusů zapsané ve Výsledku

Když kontrolor neodpoví nebo odmítne všechny tři chyby, ostré kolo nespouštět a nejdřív upravit kontrolu. Známá mez: kola nanečisto vždy vyrábí Gemini Flash a kontroluje DeepSeek Flash; opačnou dvojici ověří až druhé ostré kolo.

## Výsledek
