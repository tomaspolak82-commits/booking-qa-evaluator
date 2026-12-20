# Generátor chyb: plán

Krok prováděj podle skillu `planovani`, oddíl „Provedení kroku“. Čti jen tento soubor, soubor svého kroku a architekturu z řádku Architektura.

**Cíl:** kolo si v GitHub Actions samo vymyslí novou platnou chybu ve vybrané oblasti, zapíše ji, pustí na ni jádro sady a uloží verdikt i útratu, aniž by obsah chyby viděl log nebo session Claude Code.
**Zadání:** `docs/spec.md` (P3, P4, P12 útrata; body 13–18 sekce 5; R5, R10, R12, R14–R21), `docs/roadmap.md` řádek 2, `docs/second-opinion-2026-12-19.md` a `docs/second-opinion-2026-12-19-part-2.md`.
**Přístup:** nejdřív zámky slepoty, oblasti a čisté funkce s testy. Pak volání modelů a zkouška modelů v Actions, protože nejrizikovější je, jestli modely vůbec vyrobí praktické a platné chyby. Teprve s vybranými modely se generátor zapojí do kola.
**Architektura:** `docs/architecture.md`

## Platí pro všechny kroky
- Node 24.16.0, ES moduly, `node:test`. Jediná nová závislost je `@babel/parser` 8.1.9 (přesná verze, `package-lock.json`); modely se volají vestavěným `fetch`, bez knihovny.
- Konkrétní chyba, téma chyby ani pokyn generátoru nesmí do tohoto repa, logu, hlášení Tomášovi ani do konverzace. Testy používají jen vymyšlený kód, který není z aplikace.
- Výstupy generátoru v soukromém repu: `model-trials/<id>/` (zkouška modelů), `rehearsals/<id>/` (kolo nanečisto), `rounds/<id>/` (ostré). Session je nečte; ladí se jen podle kódů a čísel v logu.
- Režimy kola: `trial` (veřejná zkušební chyba, beze změny), `rehearsal` (celá cesta s generátorem), `live`. Ostré kolo se v části 2 nespouští.
- Nejvýš 3 chyby na celé kolo včetně opakování. Nejvýš 30 volání modelů na celé kolo včetně opakování (`limits.roundCalls`, Tomáš 2026-12-20). Volání modelu má horní mez tokenů a časový limit v `config/limits.json`.
- Job s klíčem nebo s přístupem k soukromému repu nespouští kód sady ani aplikace. `npm ci` v něm jen s `--ignore-scripts`.
- Klíče `OPENROUTER_API_KEY` a `GEMINI_API_KEY` a pokyn `GENERATOR_PROMPT` jsou jen v GitHub Secrets soukromého repa. Každý klíč vzniká podle skillu `novy-klic`, až po Tomášově OK.
- Push a nový pin v soukromém repu jen po Tomášově „pushni“.

## Kroky
Plán dokončen 2026-12-20.

| # | Krok | Co půjde vidět nebo ověřit | Závisí na | Stav |
|---|---|---|---|---|
| 1 | [Zámky slepoty a testy při pushi](01-blind-locks.md) | pokus přečíst zkoušky generátoru je zablokovaný; `ci.yml` pouští `npm test` | – | hotový |
| 2 | [Oblasti aplikace](02-areas.md) | seznam nejméně 8 oblastí; test ověří, že všechny soubory a funkce v aplikaci existují | – | hotový |
| 3 | [Kontrola chyby a výběr oblasti](03-mutant-checks.md) | testy odmítnou každý druh neplatné chyby; 120 vylosovaných kol střídá oblasti rovnoměrně | 2 | hotový |
| 4 | [Volání modelů](04-model-calls.md) | `npm test` s podvrženými odpověďmi: platná, neplatná, výpadek, špatný klíč | 1, 3 | hotový |
| 4b | [Záložní modely](04b-backup-models.md) | test: při výpadku kterékoli jedné služby má chyba výrobce i jiného kontrolora | 4 | hotový |
| 4a | [Workflow zkoušky modelů](04a-trial-workflow.md) | test: log bez obsahu chyby, job s klíčem nespouští cizí kód | 4b | hotový |
| 4c | [Ověření záloh a vyhodnocení zkoušky](04c-backup-check-and-score.md) | test: zavolá se každý model v každé roli; výsledek zkoušky se spočítá bez zobrazení chyb | 4a | hotový |
| 5 | [Zkouška modelů](05-model-trial.md) | Tomáš přečte zdůvodnění bez jmen modelů a rozhodne; známe cenu jedné chyby | 4c, Tomáš: klíč, „pushni“, posouzení | hotový |
| 6 | [Kontrola souladu](06-conformity-check.md) | nálezy proti zadání a architektuře, nebo žádné | 5 | hotový |
| 6a | [Rozhraní generátoru pro kolo](06a-generator-interface.md) | test: zaplacená chyba se předá k zápisu před kontrolou; stejná chyba z jiné oblasti neprojde | 6 | hotový |
| 6b | [Ukládání dat u OpenAI](06b-data-retention.md) | zadání, architektura a nastavení si neodporují | 6, Tomáš: smí OpenAI text uložit kvůli zneužití | hotový |
| 6c | [Strop ceny a počtu volání kola](06c-round-budget.md) | test: kolo nikdy neutratí přes 2 USD ani nepošle přes 30 volání; ve všech 13 oblastech se smí spustit | 6a | hotový |
| 7 | [Příprava chyby v kole](07-prepare-in-round.md) | test: opakované kolo použije stejnou chybu a nezaplatí novou; chyba je zapsaná dřív, než začnou testy | 6c | hotový |
| 8 | [Měření s vyrobenou chybou](08-measure-generated.md) | test: rozbitá čistá aplikace není „neplatné“; po nesestavené chybě přijde na řadu další | 7 | hotový |
| 9 | [Kolo nanečisto v Actions](09-rehearsal.md) | celé kolo s vymyšlenou chybou doběhne, log je čistý, útrata zapsaná | 6b, 8, Tomáš: „pushni“ a spuštění | hotový |
| 9a | [Kolo nanečisto s novou kontrolou](09a-rehearsal-new-check.md) | kolo nanečisto č. 3 doběhne s kontrolorem, který vidí celou oblast | 9, Tomáš: „pushni“ a spuštění | hotový |
| 10 | [Kontrola celku](10-final-check.md) | zadání bod po bodu s důkazem, `/code-review` bez nálezů k opravě | 9a | hotový |

## Předpoklady a otázky
- **Dva modely přes OpenRouter (Tomáš schválil 2026-12-19).** Oba přes jeden klíč OpenRouteru se stropem 5 USD a měsíčním obnovením. Zálohy (Tomáš 2026-12-19): GPT Terra přes OpenRouter na kontrolu a Gemini API s vlastním klíčem pro výpadek OpenRouteru, krok 4b. Řady `~google/gemini-flash-latest` a `~deepseek/deepseek-flash-latest`, vždy nejnovější verze; v kolech se střídají tak, aby každá oblast dostala oba modely (krok 3); tentýž model proto může přijít i vícekrát za sebou.
- **Data (Tomáš povolil výjimku 2026-12-19, jen pro tento projekt).** Pokyn a zdůvodnění chyb jsou interní text bez osobních údajů. Volání vždy s `provider.zdr: true`, `data_collection: "deny"` a `require_parameters: true`; DeepSeek jen u vyjmenovaných amerických poskytovatelů (`provider.only`), nikdy u firmy DeepSeek. Ověřeno 2026-12-19 v seznamu `https://openrouter.ai/api/v1/endpoints/zdr`; Google je v něm s výjimkou „safety retention“ (smí text uložit kvůli zneužití, netrénuje na něm). Stejnou výjimku má OpenAI u GPT Terra (Tomáš 2026-12-20).
- **Druhá kontrola (bod 17):** chybu posuzuje vždy ten druhý model, ne ten, který ji vyrobil. Projde-li zkouškou jen jeden model, vyrábí chyby on a druhý dál jen kontroluje.
- **Skóre:** modely se střídají od prvního ostrého kola, skóre je proto jedno společné a nepočítá se od nuly. Záznam kola nese název modelu.
- **Cena (odhad):** 1,50 / 7,50 USD za milion tokenů u Gemini Flash, zhruba 0,10 až 0,60 USD u DeepSeeku (ceník OpenRouteru 2026-12-19), tedy asi 1 až 3 USD měsíčně; změří krok 5.
- **Útrata z odpovědi:** OpenRouter má vracet cenu v `usage.cost`; ověří krok 5. Když chybí, počítá se horní mez (R19).
- **Minuty zkoušky modelů:** zkouška nepouští testy sady, chyby jen sestaví, všechny v jednom jobu s jednou přípravou (odhad 10 až 20 minut za 10 chyb, změří krok 5). Testy jádra se s vymyšlenou chybou pouštějí až v kroku 9.
- **Minuty kola:** job navíc pro zápis chyby před testy, asi 20 účtovaných minut na kolo místo 19.
- **Oblastí je 13 (Tomáš 2026-12-19):** k původním 12 přibyl Záznam změn, protože ho jádro zkouší (US-18, TK-05, TK-06).
- **Lhůty pro rezervaci mají jen 26 řádků kódu.** Po několika kolech tam nemusí jít vymyslet nová chyba (R5). Krok 5 ukáže, jestli v ní modely platnou chybu vyrobí; když ne, rozšířit nebo sloučit s Volnými časy.
- **Chyba, kterou jádro nechytí (Tomáš rozhodl 2026-12-19: odložit podle druhého názoru).** V části 2 se nestaví nic navíc. První nechycené chyby posoudí Tomáš ručně v soukromém repu a po prvních 10 platných ostrých kolech se rozhodne mezi testy oblasti a celou sadou mimo jádro. Zápis v `docs/decisions.md`.

## Kde to nejspíš selže
1. Model vrátí úsek, který v souboru není nebo je tam dvakrát: chyba je neplatná, pokus se počítá (test v kroku 3).
2. Odpověď je useknutá limitem tokenů nebo není JSON: zeptá se další model, útrata se zapíše a pokus se nepočítá (test v kroku 4).
3. Aplikace se posune a funkce z `config/areas.json` zmizí: chyba nastavení, zastavení, žádné opakování (testy v krocích 2 a 7).
4. Text chyby unikne do logu přes chybovou hlášku API nebo sestavení: kontrola logu hledá skutečné texty chyb kola, ne jen značku (test v kroku 8, zkouška v kroku 9).
5. Kolo spadne mezi vyrobením chyby a testy: opakování ji najde zapsanou (test v kroku 7).

## Rozhodnutí během práce
- Klíče a pokyn jen v jednom kroku jobu, zastavení zkoušky podle nejvyšší možné ceny: `docs/decisions.md`, zápis „Workflow zkoušky modelů“.
- Volání modelů (změna A3, bez DigitalOceanu, selhání kontroly chybu nezahodí): `docs/decisions.md`, zápis „Volání modelů“.
- Strop kola 2 USD a 30 volání, hlídaný před každým voláním; n8n rezervuje `roundUsd`: `docs/decisions.md`, zápisy „Strop ceny jednoho kola“ a „Strop 30 volání“.
- Kolo vyrobí jednu chybu předem, `keep` ji uloží, odmítnutá volání 429 a 503 stojí nulu: `docs/decisions.md`, zápisy „Příprava chyb v kole“, „Jedna chyba na kolo“ a „Volání odmítnuté kódem 429 nebo 503“.
- Chyby se sestaví a spustí před testy, zkušební kolo jde stejnou cestou: `docs/decisions.md`, zápis „Kontrola sestavení a startu chyb před testy“.
- Modely jsou řady, ne verze; model, který neodpoví, není pokus a zeptá se další: `docs/decisions.md`, zápis „Řady modelů“.
