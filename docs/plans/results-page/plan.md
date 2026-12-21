# Veřejná stránka s výsledky: zadání a postup

**Plní:** P10, R3, R4, R6 a A12 (`docs/spec.md`, `docs/architecture.md`). Obsah stránky je v `docs/roadmap.md`, oddíl „Obsah veřejné stránky“. Název stránky: „Experiment – měření kvality automatických testů“ (P11).
**Větev:** `results-page`. Náhled: `node scripts/serve-site.mjs`, potom http://localhost:4173. Snímky a kontrola přetékání na 360, 390, 768 a 1280 px: `node scripts/shoot-site.mjs` (náhled musí běžet; FAIL = stránka je širší než okno), video se simulovanou myší navíc `--video <soubor.mp4>` (potřebuje ffmpeg). Skript ovládá Chromium z Playwrightu přes DevTools protokol, protože volba `--window-size` šířku telefonu nenasimuluje. Data stránky (`site/data/rounds.json`) doplňuje po kole `node scripts/update-site-data.mjs`, ručně je nepřepisuj.

## Co schválil Tomáš (2026-12-20)

- Koncept „rentgen aplikace“: dvě průsvitné vrstvy nad sebou, původní aplikace a její kopie s chybou. Projede jimi paprsek testů a ukáže se, jestli byla chyba chycená, nebo unikla.
- Stránka má být živá a udělat dojem, a přitom říct všechny informace.
- Nejdřív jen horní obrazovka, kreslená kódem. Podle ní se rozhodne, jestli má efekt.
- Moderní technologický vzhled podle hotových návrhů na ui.shadcn.com (vzor je blok `dashboard-01`: karty s čísly, graf, tabulka), ne podle jejich domovské stránky.
- Sémantické HTML5, správná struktura, mobile-first, responzivní.
- Příprava na E2E testy kritických toků.
- Písmo vybrat z: Inter, Geist Sans, Space Grotesk, DM Sans, Aeonik (placené).

## Rozhodnutí k provedení (Claude)

- **Písmo Geist Sans** pro nadpisy i text: je ve vzoru shadcn, má češtinu a licenci OFL. Soubory jsou v `site/fonts/`, nic se nestahuje z cizího serveru.
- **Žádný framework ani knihovna.** Vrstvy jsou HTML/CSS ve 3D (`transform`, `perspective`) a SVG. Teprve když horní obrazovka nezaujme, zkusí se místo vrstev vygenerovaný obrázek.
- **Přirovnání na stránce je jen jedno:** vyšetření aplikace. Hlásiče požáru zůstávají v README.
- Postava mutanta, DNA a „Matrix“ ne: části aplikace nemají s částmi těla žádný vztah a mutant je tady změněná aplikace.

## Horní obrazovka

1. Vlevo (na telefonu nahoře) nadpis, jedna věta o projektu a hlavní číslo. Do 10 platných kol „Zatím N z 10 kol“, potom „Testy chytily X z Y chyb“. Skóre počítá jen `site/lib/score.js`.
2. Vpravo (na telefonu pod tím) dvě vrstvy zjednodušené obrazovky rezervací. Obsahuje 13 částí aplikace (`config/areas.json`, veřejné názvy).
3. Po načtení se jednou přehraje poslední platné kolo, asi 5 vteřin: vrstvy se oddělí → popisky „Původní aplikace“ a „Kopie s chybou“ → paprsek → výsledek u obou vrstev → závěr slovy. Pak klid, animace se neopakuje.
4. Pod obrazem dlaždice skutečných kol s číslem a symbolem výsledku a prázdná místa do 10 kol. Dlaždice vede na zvýrazněný řádek kola v tabulce (`#kolo-N`, samostatný detail kola zrušil Tomáš 2026-12-20, viz `docs/decisions.md`, „Detail kola nahrazuje řádek tabulky“); kolo znovu nepřehrává, protože přehrání vypadá u každého kola stejně (Tomáš 2026-12-20, viz `docs/decisions.md`, „Oblast kola na stránce není“). Na počítači se scéna lehce naklání za myší.
5. U obrazu stojí, že jde o ukázku průběhu kola a že stránka schválně neukazuje, ve které části aplikace chyba byla.
6. Každý pohyb myší něco dělá (Tomáš 2026-12-20): kolem myši se na celé stránce jemně rozsvítí světlo, ve světlém vzhledu tmavé, které neruší při klikání (Tomáš zvolil místo mřížky); nad scénou míří za myší laser ze skeneru, nechává jiskry a část aplikace, na kterou ukazuje, se rozsvítí v obou vrstvách i s názvem (`site/fx.js`). Na telefonu laser zamíří po klepnutí.

## Zbytek stránky (až po schválení horní obrazovky)

Stav měření (platná, vyřazená, bez výsledku) → (části aplikace ne, `docs/decisions.md`, „Oblast kola na stránce není“) → srovnání podle modelu a podle verze testů → cena, doba, období → tabulka všech kol, řádek kola zvýrazněný z adresy `#kolo-5` → jak to funguje ve čtyřech krocích → co z výsledků nejde vyčíst.

Později (Tomáš 2026-12-20): při desítkách kol jiné rozdělení tabulky kol a dlaždic pod rentgenem (třeba stránkování nebo jen posledních N kol), dnes se nemění.

## Struktura a přístupnost

- `header`, `nav`, `main`, `section` s nadpisem, `footer`; jeden `h1`, úrovně nadpisů bez přeskakování; čísla s popiskem v `dl`, kola v `table` s `caption` a `th scope`.
- Styly od telefonu (360 px) nahoru, jen `min-width`. Žádný vodorovný posun stránky.
- Ovládání klávesnicí, viditelný fokus, kontrast aspoň 4,5 : 1, výsledek vždy i slovem a symbolem, ne jen barvou.
- `prefers-reduced-motion`: rovnou konečný stav bez animace.
- Výsledek přehraného kola se ohlásí čtečce (`aria-live`).

## Příprava na E2E testy

Scénáře a test casy píše Tomáš, stránka je na ně jen připravená:

- prvky jdou najít podle role a přístupného názvu; `data-testid` jen tam, kde role nestačí (vrstvy, závěr scény)
- scéna má atribut `data-state` (`playing`, `done`), test tak nečeká pevný čas
- data se čtou z jediného souboru `data/rounds.json`, test ho může podvrhnout
- chyba načtení má vlastní viditelný text
- kandidáti na kritické toky: načtení a hlavní číslo (9 a 10 platných kol), úvodní přehrání posledního kola (chyceného i uniklého), dlaždice kola vede na zvýrazněný řádek tabulky (i když ho skrýval filtr), zvýraznění řádku přímo z adresy, filtr kol, chyba načtení dat, vypnutý pohyb

## Data

- Dnes jen `round`, `date`, `state`, `costUsd`, `minutes` z veřejného stavu kol. Údaje, které chybí (modely, počet testů, verze testů), se na stránce neukazují a nic se nedomýšlí. Část aplikace u kola na stránku nepatří vůbec (`docs/decisions.md`, „Oblast kola na stránce není“).
- Po každém kole je doplní session skriptem `node scripts/update-site-data.mjs` ze `status.json` a seznamu běhů (Tomáš 2026-12-20: dokud kola spouští session, automatika nemá důvod; postaví se spolu s n8n). Ručně vyřazené kolo se označí `"disputed": true` přímo v `site/data/rounds.json`, skript značku zachová. Stejně ručně se po posudku zapíše `"review": {"realistic":…,"agrees":…}` podle tabulky v `docs/live-rounds.md`; skript pustí jen tyto dvě odpovědi ano/ne a jen u kola s výsledkem. Karta „Posouzeno člověkem“ počítá platná kola s oběma odpověďmi ano a věta „Každou chybu posoudil člověk“ u skóre se ukáže, jen když jsou to všechna (Tomáš 2026-12-20, karta posudku). Ze soukromého repa skript čte jen to, co session smí podle A11: `status.json` a seznam běhů. Povolená pole v `rounds.json` hlídá `tests/score.test.js`. Nová veřejná pole (verze testů, modely) znamenají rozšířit `src/public-summary.js` (A4); počet testů, které chybu zachytily, na stránku nepatří (Tomáš 2026-12-20).
- Na stránce nikdy není popis chyby, změna kódu ani názvy testů, které ji chytily (R4).
- Oddíl „Měřené testy“ (Tomáš 2026-12-20): počty celé sady (861 testů, jádro 148, poslední celý běh 845 z 861, opakování 7 800 z 7 800, 11 chyb aplikace) jsou v `site/index.html` přepsané z README repa booking-qa-suite, stav 18. 12. 2026. Po změně sady se musí přepsat ručně; počet čistých běhů jádra počítá stránka z `rounds.json`.
- Z dat kol stránka počítá i cenu za uniklou chybu (cena všech kol / uniklé chyby), posun podílu jedním kolem (100 / platná kola) a od 10 platných kol orientační 95% interval (Wilson, `site/lib/rounds.js`) s poznámkou, že kola nejsou úplně nezávislá. Navrhl je druhý názor Codexu 2026-12-20, vybral Tomáš.

## Kroky

| # | Krok | Hotovo, když | Stav |
|---|---|---|---|
| 0 | Základ: `site/`, skóre s testy, písmo, náhled | `npm test` prochází | hotový |
| 1 | Horní obrazovka podle oddílu výše, nahradí úvod z kroku 0 | Tomáš ji uvidí na počítači i v šířce telefonu a řekne, jestli má efekt | hotový, Tomáš ji schválil 2026-12-20 |
| 2 | Zbytek stránky z dat, která jsou k dispozici | všechny oddíly na 360, 768 a 1280 px bez přetékání | hotový 2026-12-20: stav měření, cena a doba, tabulka s filtrem, zvýraznění řádku z adresy `#kolo-N` (samostatný detail kola zrušen 2026-12-20); oddíly podle modelů a verzí testů přibudou, až budou v datech (podle částí aplikace ne) |
| 3 | Data po kole | `node scripts/update-site-data.mjs` doplní `site/data/rounds.json`; `tests/score.test.js` pustí jen povolená pole | hotový 2026-12-20 skriptem, který po kole pouští session; workflow na GitHubu se nestaví, automatika přijde s n8n (Tomáš 2026-12-20) |
| 4 | Zveřejnění na GitHub Pages | Tomáš stránku schválil a dal pokyn k pushi | hotový 2026-12-21: Tomáš stránku schválil, `.github/workflows/pages.yml` ji po testech zveřejní při změně `site/` na `main`, adresa https://tomaspolak82-commits.github.io/booking-qa-evaluator/ je hned pod nadpisem README |

## Kontrola souladu (2026-12-21)

Proti P10, P11, R3, R4, R6 a A12 (agent `critic`, nálezy ověřené v kódu). Skóre na stránce odpovídá záznamům kol 1 až 10: `update-site-data.mjs` nad skutečným `status.json` data nezměnil.

- **Opraveno:** test `published-score-matches-round-records` (R6); data stránky přijmou jen povolené hodnoty, ne volný text (`checkSiteData`, R3, R4); přesný popis, kdo co dělá; poznámka o změnách bez vlivu na chování.
- **Odloženo, protože chybí data nebo část 3:** verze sady u kola, výsledky podle modelů, export n8n, předvedení od e-mailu po důkaz.
- **Neopravené drobnosti:** hlavní číslo samo neříká „jádro“ a období, README nemá veřejný název z P11, chybí datum poslední změny dat, čísla v README se s daty porovnávají ručně, `leak-check.mjs` nemá termín.
