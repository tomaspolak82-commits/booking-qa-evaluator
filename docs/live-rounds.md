# Ruční ostrá kola

Pro prvních 5 platných ostrých kol, než je převezme n8n. Všechno se dělá v prohlížeči v soukromém repu [booking-qa-evaluator-runs](https://github.com/tomaspolak82-commits/booking-qa-evaluator-runs). N je číslo kola, ostrá kola začínají číslem 1.

## Spuštění

Další kolo se spouští, až když předchozí celé doběhlo včetně jobu `log-check` (R10).

1. Zkontroluj měsíční součet. Nové kolo nespouštěj, když je útrata za měsíc nad 3 USD nebo minuty nad 760: nejhorší kolo stojí 2 USD a 240 minut, stropy jsou 5 USD a 1 000 minut. Počítají se i kola nanečisto a zkoušky modelů.
2. V PowerShellu zjisti commit repa QA Suite: `git ls-remote https://github.com/tomaspolak82-commits/booking-qa-suite main`. Potřebuješ 40 znaků na začátku řádku.
3. Otevři [workflow Round](https://github.com/tomaspolak82-commits/booking-qa-evaluator-runs/actions/workflows/round.yml) a klikni na „Run workflow“.
4. Vyplň číslo kola N, pokus 1, commit z kroku 2 a režim `live`. Předvolený je `trial`, ten se do skóre nepočítá.
5. Spusť. V seznamu se objeví běh `Round N (live), attempt 1`, kolo nanečisto trvalo asi 17 minut.

Nikdy neklikej na „Re-run all jobs“ ani „Re-run failed jobs“. Opakování je vždy nové „Run workflow“.

## Co po kterém výsledku

Nejdřív job `log-check`, až potom výsledek.

**`log-check` je červený:** další kolo nespouštěj a log nikomu neposílej. V jeho kroku je buď `markers=` s číslem větším než 0 (do logu se dostal text chyby, pokynu nebo klíče), nebo `error:` (logy se nepodařilo přečíst). Session evaluatoru napiš jen tento řádek.

Pak v soukromém repu otevři `summaries/N.json`, pole `state`:

| `state` | Platné kolo | Co dál |
|---|---|---|
| `caught`, `not_caught` | ano | Přečti `rounds/N/rationale.md` a zapiš si, jestli je chyba reálná a jestli s výsledkem souhlasíš. U prvního platného kola projdi celý report (P5). Další kolo má číslo N+1. |
| `invalid` | ne | Žádná ze tří chyb nevyhověla. Další kolo má číslo N+1. |
| `infra_fail` | ne | Prostředí selhalo během testů. Další kolo má číslo N+1. |
| `baseline_test_fail` | ne | Testy padají i bez chyby. Další kolo až po opravě v repu QA Suite, číslo N+1. |
| `baseline_build_fail` | ne | Aplikace se nesestaví ani bez chyby. Další kolo až po opravě, číslo N+1. |
| `api_unavailable` | ne | Modely neodpověděly. Počkej aspoň 30 minut a spusť stejné N, pokus o 1 vyšší, stejný commit. Po třetím neúspěchu napiš session evaluatoru. |
| `budget_stop` | ne | Kolo narazilo na svůj strop 2 USD nebo 30 volání. Neopakuj ho, další kolo má číslo N+1. |
| `config_error` | ne | Nic nespouštěj a napiš session evaluatoru. Po opravě stejné N, pokus o 1 vyšší, stejný commit. |

**Soubor `summaries/N.json` chybí:**

- Existuje `rounds/N/verdict.json`: kolo skončilo bez platného výsledku, další má číslo N+1.
- `verdict.json` také chybí a v logu jobu `measure` je řádek začínající `baseline:`: testy už běžely a nesmí se opakovat (R8), další kolo má číslo N+1.
- Ani jedno: testy neběžely. Spusť stejné N, pokus o 1 vyšší, stejný commit.

Opakovaný pokus se stejným commitem je důležitý: s jiným kolo skončí `config_error`.

## Po každém kole

- **Útrata:** `costUsd` v `summaries/N.json`, bez souhrnu číslo `cost=` na řádku `prepare:` v logu jobu `start`. Je to součet za celé kolo včetně jeho dřívějších pokusů.
- **Minuty:** každý job zaokrouhlený nahoru na celou minutu. Spočítá je session evaluatoru, časy jobů číst smí. Pole `minutes` v souhrnu je menší, obsahuje jen čas skriptů.
- **Vadný klíč:** v logu jobu `start` hledej řádek `skipped` s `config_error`. `model=1` až `3` je klíč OpenRouteru, `4` a `5` klíč Gemini API. Kolo přitom může skončit dobře, protože chybu vyrobila záloha. Klíč Gemini API se bez výpadku nepoužije, jeho vadu ukáže jen workflow Model check.

Session evaluatoru napiš: číslo kola a pokusu, `state`, `costUsd`, výsledek `log-check`, jestli byl řádek `skipped`, a u platného kola, jestli je chyba reálná a s výsledkem souhlasíš. Obsah chyby ani názvy testů, které ji chytily, nepiš: session by přestala být slepá.

Do podmínky „nejvýš 8 spuštěných“ ([roadmapa](roadmap.md)) se počítají čísla kol, ne pokusy.
