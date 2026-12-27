# Ruční ostrá kola

Pro ostrá kola spouštěná ručně (kola 1 až 16). Další spouští plánovač, jeho zastavení řeší oddíl [Když se plánovač zastaví](#když-se-plánovač-zastaví). Kolo spouští člověk v prohlížeči, nebo s jeho souhlasem session evaluatoru přes `gh workflow run` (kola 3 až 10, Tomáš 2026-12-20). Všechno ostatní se dělá v soukromém repu [booking-qa-evaluator-runs](https://github.com/tomaspolak82-commits/booking-qa-evaluator-runs). N je číslo kola, ostrá kola začínají číslem 1.

## Spuštění

Další kolo se spouští, až když předchozí celé doběhlo včetně jobu `log-check` (R10).

1. Měsíční součet řekne session evaluatoru. Nové kolo nespouštěj, když je útrata za měsíc nad 3 USD nebo minuty nad 760: nejhorší kolo stojí 2 USD a 240 minut, stropy jsou 5 USD a 1 000 minut. Počítají se i kola nanečisto a zkoušky modelů.
2. V PowerShellu zjisti commit repa QA Suite: `git ls-remote https://github.com/tomaspolak82-commits/booking-qa-suite main`. Potřebuješ 40 znaků na začátku řádku.
3. Otevři [workflow Round](https://github.com/tomaspolak82-commits/booking-qa-evaluator-runs/actions/workflows/round.yml) a klikni na „Run workflow“.
4. Vyplň číslo kola N, pokus 1, commit z kroku 2 a režim `live`. Předvolený je `trial`, ten se do skóre nepočítá.
5. Spusť. V seznamu se objeví běh `Round N (live), attempt 1`, kolo nanečisto trvalo asi 17 minut.

Nikdy neklikej na „Re-run all jobs“ ani „Re-run failed jobs“. Opakování je vždy nové „Run workflow“.

## Co po kterém výsledku

Nejdřív job `log-check`, až potom výsledek.

**`log-check` je červený:** další kolo nespouštěj a log nikomu neposílej. V jeho kroku je buď `markers=` s číslem větším než 0 (do logu se dostal text chyby, pokynu nebo klíče), nebo `error:` (logy se nepodařilo přečíst). Session evaluatoru napiš jen tento řádek.

Stav (`state`) přečte session evaluatoru ze `status.json`, který po každém kole sám zapíše workflow Status. Další krok podle něj:

| `state` | Platné kolo | Co dál |
|---|---|---|
| `caught`, `not_caught` | ano | Kolo od čísla 12 posoudí samo workflow Status (P13). U prvního platného kola porovnej i `rationale.md` s podklady (P5). Další kolo má číslo N+1. |
| `invalid` | ne | Žádná ze tří chyb nevyhověla. Další kolo má číslo N+1. |
| `infra_fail` | ne | Prostředí selhalo během testů. Další kolo má číslo N+1. |
| `baseline_test_fail` | ne | Testy padají i bez chyby. Další kolo až po opravě v repu QA Suite, číslo N+1. |
| `baseline_build_fail` | ne | Aplikace se nesestaví ani bez chyby. Další kolo až po opravě, číslo N+1. |
| `api_unavailable` | ne | Modely neodpověděly. Počkej aspoň 30 minut a spusť stejné N, pokus o 1 vyšší, stejný commit. Po třetím neúspěchu napiš session evaluatoru. |
| `budget_stop` | ne | Kolo narazilo na svůj strop 2 USD nebo 30 volání. Neopakuj ho, další kolo má číslo N+1. |
| `config_error` | ne | Nic nespouštěj a napiš session evaluatoru. Po opravě stejné N, pokus o 1 vyšší, stejný commit. |

**`state` je `null` (kolo nemá souhrn):**

- `tested` je `true`: kolo skončilo bez platného výsledku, další má číslo N+1.
- `tested` je `false` a job `record` selhal nebo chybí, přestože `measure` běžel: testy mohly proběhnout a nesmí se opakovat (R8), další kolo má číslo N+1.
- `tested` je `false` a `record` prošel, nebo `measure` vůbec neběžel: testy neběžely. Spusť stejné N, pokus o 1 vyšší, stejný commit.

Opakovaný pokus se stejným commitem je důležitý: s jiným kolo skončí `config_error`.

## Po každém kole

Session evaluatoru sama zjistí výsledky jobů, stav, útratu, vadný klíč (`failedKeys`) a spočítá minuty (každý job zaokrouhlený nahoru na celou minutu):

```bash
gh api repos/tomaspolak82-commits/booking-qa-evaluator-runs/contents/status.json -H "Accept: application/vnd.github.raw+json"
```

Platná kola (`caught`, `not_caught`) od čísla 12 posuzuje nezávislá AI ([architektura](architecture.md), oddíl Posudek AI). Kola 1 až 10 posoudil člověk tímto postupem, který zůstává pro ruční kontrolu sporného kola:

1. V soukromém repu otevři `rounds/N/review-prompt.txt` a zkopíruj ho ikonou „Copy raw file“.
2. Vlož ho do AI mimo měření, do dočasného chatu bez ukládání. Ne do Claude Code ani do jiného nástroje na PC, text by tam zůstal uložený.
3. Přečti odpověď a uprav poslední blok se třemi řádky podle svého úsudku. Návrh AI není posouzení, rozhoduje člověk.
4. Vlož blok session evaluatoru. Obsah chyby, názvy testů ani zbytek odpovědi do ní nepatří: přestala by být slepá.

Klíč Gemini API se bez výpadku nepoužije, jeho vadu ukáže jen workflow Model check.

Do podmínky „nejvýš 8 spuštěných“ ([roadmapa](roadmap.md)) se počítají čísla kol, ne pokusy.

## Když se plánovač zastaví

Workflow Plan round při zásadní potíži samo sebe vypne a jeho běh skončí chybou. Důvod je na stránce toho běhu. Session evaluatoru ho zjistí i bez logu: zavolá `planRound` ze `src/plan-round.js` nad daty z `gh api` (seznam běhů, joby posledního kola, `status.json`).

| Důvod | Co se stalo | Co dál |
|---|---|---|
| `leak` | červený `log-check` posledního kola | Log nikomu neposílat. Najít, čím se text do logu dostal, opravit, pak plán znovu zapnout. |
| `setup` | poslední kolo skončilo `config_error` | Ve `status.json` najít `failedKeys`, ověřit klíče a oblasti, opravit. |
| `invalid` | tři neplatná kola za sebou | Pustit Model check; modely možná vyrábějí nepoužitelné chyby. |
| `silent` | kolo nebo zkouška modelů běží déle než 5 hodin | Běh na GitHubu zrušit („Cancel run“). |
| chyba skriptu | plánovač spadl | Zkontrolovat stav GitHubu; při druhém pádu hledat příčinu v kódu. |

Zapnutí: na stránce workflow Plan round „Enable workflow“ a potom „Run workflow“. Kolo se spustí hned; bez „Run workflow“ by se plánovač v noci kvůli stejnému důvodu znovu vypnul.

## Posouzení platných kol

Tabulka má jen kola posouzená člověkem, posudky AI ve veřejném repu nejsou. Zapisuje session evaluatoru podle bloku, který dodá člověk. Z tabulky se počítají první dvě podmínky pro rozhodnutí po 5 platných kolech ([roadmapa](roadmap.md)). Stejné dvě odpovědi zapíše session i do `site/data/rounds.json` jako `"review": {"realistic":true,"agrees":true}`, shodu s tabulkou hlídá `tests/score.test.js`. Posudek AI má tam tvar `{"by":"ai","confirmed":true}` a zapisuje ho jen workflow. Stránka z obou počítá kartu „Posouzená kola“.

| Kolo | Posouzeno | Stav | Chyba je reálná | Souhlas s výsledkem |
|---|---|---|---|---|
| 1 | 2026-12-20, Tomáš | `caught` | ano | ano |
| 2 | 2026-12-20, Tomáš | `not_caught` | ano | ano |
| 3 | 2026-12-20, Tomáš | `caught` | ano | ano |
| 4 | 2026-12-20, Tomáš | `caught` | ano | ano |
| 5 | 2026-12-20, Tomáš | `caught` | ano | ano |
| 6 | 2026-12-20, Tomáš | `not_caught` | ano | ano |
| 7 | 2026-12-20, Tomáš | `caught` | ano, poměrně jednoduchá | ano |
| 8 | 2026-12-20, Tomáš | `caught` | ano | ano |
| 9 | 2026-12-20, Tomáš | `caught` | ano, reálná programátorská chyba | ano |
| 10 | 2026-12-20, Tomáš | `caught` | ano, jednoduchá | ano |

Kolo 1 je první platné: Tomáš u něj 2026-12-20 porovnal podklady s `rationale.md`, popisují stejnou chybu (P5).
