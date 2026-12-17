# booking-qa-evaluator: architektura

Stav: 2026-12-17, návrh čeká na Tomáše. Mění se jen podle oddílu „Změna“ níže. Body zadání P1–P13 a pravidla R1–R13 jsou v `docs/spec.md`.

Slepota: tento soubor neobsahuje konkrétní chyby, témata ani pokyn generátoru a nesmí je obsahovat nikdy.

## Jak kolo běží

Tři místa, každé s jedním úkolem:

1. **n8n** (Tomášův server): každých 15 minut jeden „tik“. Tik se podívá na stav v datové tabulce n8n a na veřejný `site/data/rounds.json` a rozhodne: nic, spustit kolo, zkontrolovat běžící kolo, opakovat po výpadku, ohlásit (hlídač 4 h), poslat e-mail, zapsat souhrn na veřejnou stránku. Kolo je „na řadě“, když od začátku posledního kola uplynuly 3 dny a je po 3:00; když n8n v tu dobu neběží, spustí kolo první tik po návratu (P1, P7). Tlačítko v n8n nastaví „na řadě hned“ a zruší zastavení.
2. **Soukromé repo `booking-qa-evaluator-runs`**: obsahuje jen krátká volající workflow (`round.yml`, `critic.yml`), která volají znovupoužitelná workflow z tohoto veřejného repa na pevném commitu, a záznamy kol ve složce `rounds/`. Běh, logy a minuty patří soukromému repu.
3. **Toto veřejné repo**: veškerý kód (workflow volaná přes `workflow_call`, skripty kola, logika), export workflow n8n, veřejná stránka (GitHub Pages) a README.

Průběh jednoho kola v Actions (jeden job, aby se příprava platila jednou):
1. Stáhne sadu booking-qa-suite (aktuální `main`, zapíše commit a jeho datum jako verzi sady) a aplikaci na commitu, který má sada připnutý. Připraví prostředí stejnými vstupními skripty sady jako její workflow „E2E core“ (`scripts/ci/*`, `scripts/ci-setup-db.mjs`, `scripts/ci-run.mjs`).
2. Čistý běh jádra. Zelený je stav `ok` nebo `known_bug`; jiný stav kolo ukončí bez verdiktu (P2, R1).
3. Vybere oblast (R10), zavolá generátor přes Claude API, chybu ověří a použije; nejvýš 3 pokusy (P3, P4, R5, R12).
4. Běh jádra na kopii s chybou a verdikt podle R2 (P5, P6).
5. Detail zapíše do `rounds/<id>/` soukromého repa a vedle něj `summaries/<id>.json` jen s poli veřejného souhrnu.

n8n si přečte jen `summaries/<id>.json` (R13), podle něj pošle e-mail (P8) a přidá řádek do veřejného `site/data/rounds.json` (P10). Tím se veřejný soubor stává i stavem pro rozpočet, střídání oblastí a počítání neplatných kol za sebou; n8n si navíc drží jen běžící kolo a příznak zastavení.

Měsíční kritik (P13): tik ho jednou měsíčně spustí stejným způsobem. Kritik zapíše zprávu do soukromého repa a ke každému podezřelému kolu založí issue se zaškrtávátky „souhlasím / nesouhlasím / nevím“. n8n dostane jen počet a čísla kol. Každé další kolo zapíše do souhrnu seznam kol, která Tomáš svým zaškrtnutím zpochybnil, a n8n je na stránce označí.

## Díly

| Díl | Složka | Za co odpovídá | Smí používat |
|---|---|---|---|
| logika | `src/` | čisté funkce bez vstupu a výstupu: verdikt a stav kola, výběr oblasti, otisk chyby, kontrola platnosti, veřejný souhrn | jen `src/`, `@babel/parser` |
| běh | `runner/` | skripty kola a kritika v Actions: příprava, generátor, použití chyby, spuštění jádra, zápis záznamu | `src/`, `config/`, vestavěné moduly Node, `@anthropic-ai/sdk` (jen `runner/generate.mjs` a `runner/critic.mjs`) |
| n8n | `n8n/` | `workflow.json` (export), `code/*.js` (zdroj každého Code uzlu, soběstačný), `deploy.mjs` | v `code/` nic (n8n neumí import); `deploy.mjs` vestavěné moduly Node |
| stránka | `site/` | veřejná stránka: `index.html`, `style.css`, `app.js`, `lib/score.js`, `data/rounds.json` | jen `site/` |
| nastavení | `config/` | `areas.json` (veřejný seznam oblastí, aspoň 8, a soubory aplikace v každé), `pricing.json` (ceny modelu pro výpočet útraty), `limits.json` (strop 5 USD, 1 000 minut, 3 pokusy, 4 h) | – |
| workflow | `.github/workflows/` | `round.yml`, `critic.yml` (jen `workflow_call`), `ci.yml` (testy tohoto repa), `pages.yml` | `runner/` |
| předloha soukromého repa | `runs-repo/` | volající workflow a README soukromého repa, přesně v té podobě, v jaké tam leží | – |
| nástroje na PC | `scripts/` | kontrola úniku chyb (P9), porovnání `runs-repo/` se soukromým repem (jen složka `.github/`) | `src/`, vestavěné moduly Node |
| testy | `tests/` | `node:test`, včetně `architecture.test.js` | vše |
| dokumenty | `docs/` | zadání, architektura, plány, rozhodnutí | – |

V kořeni smí být jen `README.md`, `package.json`, `package-lock.json`, `.gitignore` a `LICENSE`. Soubor mimo složky z této tabulky test odmítne, dokud se nedoplní sem i do testu.

## Pravidla

A1. Soubory leží jen ve složkách z tabulky Díly a importují jen to, co povoluje sloupec „Smí používat“. Test: `tests/architecture.test.js`.
A2. `src/` a `site/lib/` nečtou soubory, nespouštějí procesy ani nevolají síť (žádný import `node:fs`, `node:child_process`, `node:net`, `node:http(s)` ani volání `fetch`). Test: `tests/architecture.test.js`.
A3. Claude API volají jen `runner/generate.mjs` a `runner/critic.mjs`; klíč i pokyn generátoru čtou jen z proměnných prostředí (GitHub Secrets) a nikde v repu nejsou. Test: `tests/architecture.test.js` (import SDK a adresa `api.anthropic.com` jinde, čtení pokynu odjinud než z `process.env`).
A4. Veřejný souhrn kola vyrábí jen `src/public-summary.js` z pevného seznamu polí (číslo kola, datum, oblast, verze sady, stav, zpochybněná kola, útrata v USD, minuty). Jiné pole neprojde. Test: `tests/public-summary.test.js` (R4, R13).
A5. Skripty v `runner/` nepíšou do logu nic jiného než stav a čísla: výstup jen přes `runner/log.mjs`, který přijímá jen název kroku, stav a čísla. Obsah chyby, zdůvodnění a výstup generátoru jdou jen do souborů v `rounds/<id>/`. Test: `tests/architecture.test.js` (žádné `console.*` ani `process.stdout` v `runner/` mimo `log.mjs`) a `tests/log.test.js`.
A6. Kód každého Code uzlu v `n8n/workflow.json` je přesně obsah souboru v `n8n/code/` se stejným názvem jako uzel. Test: `tests/n8n-export.test.js`.
A7. Workflow n8n nemá uzly AI, nevolá Claude API a z GitHubu čte jen `summaries/` a stav běhů. Test: `tests/n8n-export.test.js` (R13).
A8. Workflow v `.github/workflows/` a `runs-repo/` mají nejmenší oprávnění, cizí repa stahují s `persist-credentials: false` a do repa sady ani aplikace nezapisují; zapisuje se jen do soukromého repa kol. Test: `tests/workflows.test.js` (R9).
A9. Závislosti jsou jen `@anthropic-ai/sdk` a `@babel/parser` s přesnou verzí bez `^` a `~`. Test: `tests/architecture.test.js`.
A10. Rozhodnutí kola (verdikt, stav, výběr oblasti, otisk, platnost) a tiku n8n (co dělat, kdy opakovat, kdy zastavit, předmět e-mailu, rozpočet) jsou v testovaných funkcích v `src/` a `n8n/code/`, ne ve skriptech s vstupem a výstupem ani v nastavení uzlů n8n. Kontrola očima při kontrole souladu; test nechytí rozhodnutí schované v nastavení uzlu n8n (např. podmínka v uzlu If).
A11. Sessions Claude Code tohoto repa nikdy nečtou `rounds/` ani `summaries/` soukromého repa, issue kritika ani běhy n8n s daty; ze soukromého repa smí číst jen `.github/` a seznam běhů. Kontrola očima a zákaz v `.claude/settings.json` tohoto repa; test nechytí čtení přes prohlížeč.
A12. Veřejná stránka počítá skóre jen funkcí `site/lib/score.js` z `site/data/rounds.json` (R3, R6, P10). Test: `tests/score.test.js`.

## Stavy kola

| Stav (P6) | Kód | Odkud |
|---|---|---|
| chyceno | `caught` | běh |
| nechyceno | `not_caught` | běh |
| neplatné | `invalid` | běh (3 neplatné pokusy) |
| selhání prostředí | `infra_fail` | běh, nebo n8n po 2 h výpadku |
| pád testu na čisté kopii | `baseline_test_fail` | běh |
| nesestavení aplikace | `baseline_build_fail` | běh |

Mimo P6, jen v n8n: `budget_stop` (kolo se nespustilo, R7), `timeout` (hlídač, P7), `api_unavailable` (dočasný, běh ho vrátí, když Claude API nejde ani po krátkém opakování; n8n kolo spustí znovu s prodlužující se pauzou, nejdéle 2 h od prvního selhání, pak `infra_fail` a e-mail, R8).

## Technika

- Node 24.16.0 (stejná verze jako sada), JavaScript ES moduly bez TypeScriptu a bez sestavování, testy `node:test` (`npm test`). Důvod: méně dílů, které se můžou rozbít; sada používá stejnou verzi Node.
- `@anthropic-ai/sdk`: oficiální knihovna, opakování a strukturovaný výstup; verze a model se ověří v dokumentaci při stavbě generátoru.
- `@babel/parser` (sada používá 8.1.7): rozpozná změnu jen v komentářích nebo mezerách porovnáním stromu kódu bez komentářů (P4).
- Chyba je náhrada jednoho úseku v jednom souboru (soubor, původní text, nový text, zdůvodnění: změna, situace, důsledek). Otisk je SHA-256 ze souboru a obou textů bez mezer a odsazení (R5).
- Stránka: čisté HTML, CSS a JavaScript, GitHub Pages z tohoto repa, česky.
- n8n: stávající server z projektu n8n-automations, datová tabulka pro běžící kolo a zastavení, e-mail stávajícím způsobem serveru. Nahrávání jako v n8n-automations: skript uloží koncept, zveřejňuje Tomáš.
- Přístupy (každý až po Tomášově OK podle skillu `novy-klic`): klíč Claude API jen v Secrets soukromého repa, s limitem útraty v Claude Console; jemný token GitHubu pro n8n (spouštění workflow a čtení v soukromém repu, zápis do tohoto repa); v Actions jen `GITHUB_TOKEN` soukromého repa.
- Nepoužívá se: AI uzly n8n, databáze, Docker, frameworky, TypeScript, druhé kopírování workflow sady (spouští se její vstupní skripty).

## Změna

Krok, který narazí na pravidlo, ho neobchází. Změna = zápis do `docs/decisions.md` (co, proč, co to stojí, když je to špatně), úprava tohoto souboru a testu v jednom commitu a v hlášení Tomášovi o kroku první řádek „Architektura změněna: …“. Po spuštění ostrých kol: před změnou s dopadem na kola, data, náklady nebo slepotu vysvětli Tomášovi důsledky a počkej na jeho volbu.
