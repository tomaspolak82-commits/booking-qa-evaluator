# Krok 9a: Kolo nanečisto s novou kontrolou

**Cíl:** kontrola chyby, která vidí celou oblast, proběhla se skutečným modelem dřív než v ostrém kole.
**Plní:** P4; bod 17 sekce 5.
**Soubory:** `runs-repo/.github/workflows/round.yml`.
**Přebírá:** změnu kontroly z kroku 10 (`d14ec29`) a `rationale.md` (`31d006e`).
**Předává:** připnutou verzi kola pro část 6.

## Postup
- [x] Po [druhém názoru](../../second-opinion-2026-12-20-structure.md): kontrolor píše důvod (`checkReason`), název běhu obsahuje režim.
- [x] Nový pin ve volajícím `round.yml` v tomto repu.
- [x] Tomáš „pushni“ veřejné repo, `ci.yml` projde. Před pushem projít neodeslané commity a pustit `gitleaks`.
- [x] `round.yml` uložit do soukromého repa přes web GitHubu (Tomáš schválil 2026-12-20, stejně jako spuštění kola) a porovnat blob.
- [x] Kolo `rehearsal` č. 3, `attempt` 1, `suite_commit` = aktuální `main` repa QA Suite (2026-12-20: `4dea74ea65b11cebfb8d35762223265832e9003a`).
- [x] Log číst, až když `log-check` skončí bez nálezu.

## Hotovo, když
- [x] všechny joby `success`, stav `caught` nebo `not_caught`, `log-check` 0 nálezů
- [x] v logu `start` chybu vyrobil Gemini Flash a zkontroloval DeepSeek Flash (`made=1 checked=2`, žádný řádek `skipped`); cena a počet pokusů zapsané ve Výsledku
- [x] Tomáš otevřel `rehearsals/3/rationale.md` v soukromém repu: je srozumitelný a bez kódu a cest (session ho nečte)

Když kontrolor neodpoví nebo odmítne všechny tři chyby, ostré kolo nespouštět a nejdřív zjistit příčinu: tři odmítnutí můžou být oprávněná. Důvody (`checkReason` v `prepared.json`) přečte Tomáš, ne session. Známá mez: kola nanečisto vždy vyrábí Gemini Flash a kontroluje DeepSeek Flash; opačnou dvojici ověří až druhé ostré kolo.

## Výsledek
- **Kolo `rehearsal` č. 3 (běh 50630245418, 2026-12-20): `not_caught`.** Všech pět jobů `success`, `log-check`: `logs=4 markers=0`. Volající `round.yml` v soukromém repu má pin `da27298`, blob se shoduje s `runs-repo/`.
- **Nová kontrola proběhla:** `bug: ok bug=1 made=1 checked=2`, žádný řádek `skipped`: chybu vyrobil Gemini Flash a DeepSeek Flash ji přijal. Jeden pokus, 2 volání, 0,139 USD.
- **Běhy:** čistý i s chybou po 148 testech (363 a 344 s), zápis 11 souborů bez odmítnutí.
- **Minuty:** `start` 1 min 57 s, `keep` 16 s, `measure` 14 min 16 s, `record` 17 s, `log-check` 17 s; po zaokrouhlení každého jobu nahoru 20 účtovaných (výpočet).
- `not_caught` je platný výsledek a do žádného skóre se nepočítá. Tomáš zdůvodnění přečetl 2026-12-20: je srozumitelné, bez kódu a cest, a chybu považuje za reálnou.
- Krok je uzavřený 2026-12-20.
