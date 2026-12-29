# Rozhodnutí

## 2026-12-16 Repozitář na tomto PC, slepota pravidly

- **Co:** evaluator je lokální repozitář na Tomášově PC, ne repo jen v cloudu. Konkrétní chyby (mutanty) vznikají až v GitHub Actions a na disk se neukládají; prompty generátoru jsou jen v GitHub Secrets. V booking-qa-suite se má zakázat čtení této složky (návrh změny `.claude/settings.json` sady, schvaluje Tomáš).
- **Proč:** práce zůstává ve VS Code jako u ostatních projektů; na disku není nic, z čeho by šly poznat konkrétní chyby. Nahrazuje starší poznámku „repo evaluatoru se na tom PC neklonuje“.
- **Přehodnotit:** když by se na disk dostal seznam chyb nebo prompty generátoru.

## 2026-12-16 Orchestrace přes n8n

- **Co:** kolo měření řídí n8n, ne jen GitHub Actions.
- **Proč:** projekt má předvést testování i automatizaci dohromady (Tomáš 2026-12-16). Ruší starší poznámku, že orchestrace přes n8n neplatí.
- **Přehodnotit:** při spec, pokud n8n nebude mít kde běžet.

## 2026-12-16 Dvě repa: veřejné s kódem, soukromé s koly

- **Co:** toto repo (`booking-qa-evaluator`) bude veřejné na GitHubu jako portfolio: kód, export workflow n8n, README, souhrnné skóre. Kola se provádějí v GitHub Actions soukromého repa `booking-qa-evaluator-runs`, které se na PC neklonuje; v něm jsou detaily kol a v jeho GitHub Secrets pokyn generátoru (témata padla, viz oddíl „Žádný seznam témat“).
- **Proč:** Tomáš potřebuje projekt veřejně na GitHubu, ale chyby nesmí být veřejné. Logy a reporty Actions ve veřejném repu vidí kdokoli, takže měření musí běžet v soukromém. Hodnoty GitHub Secrets nejdou přečíst ani Tomášovým účtem, takže k tématům se Claude na PC nedostane. Detaily kol v soukromém repu jsou přes `gh` čitelné, chrání je jen pravidlo v nastavení sady (slepota pravidly).
- **Přehodnotit:** když by se konkrétní chyba objevila ve veřejném výstupu nebo když by agenti sady potřebovali `gh` bez omezení.

## 2026-12-16 n8n řídí kolo, Claude API volá GitHub Actions

- **Co:** n8n spouští kola (plán jednou za 3 dny a tlačítko), opakuje selhání prostředí a volání API, hlídá, upozorňuje e-mailem a zapisuje skóre. Vyrobení chyby přes Claude API, testy a vyhodnocení běží v Actions soukromého repa; konkrétní chyba nikdy neprojde n8n.
- **Proč:** celé kolo řídí jedno místo, n8n. Claude na PC má klíč k API n8n, takže co projde n8n, není před ním skryté. Zavržená varianta: AI krok přímo v n8n (názornější ukázka, slabší slepota).
- **Přehodnotit:** kdyby n8n dostalo klíče omezené na jeden projekt a dalo se v něm skrýt téma i chybu.

## 2026-12-16 Sada na Linux v sadě, evaluator pouští jádro

- **Co:** booking-qa-suite si sama upraví přihlášení k databázi pro Linux a přidá workflow (její krok B). Evaluator sadu jen stáhne a pustí jádro `@core`, ne celou sadu.
- **Proč:** jedna kopie úprav místo dvou, které by se rozešly; jádro kvůli minutám GitHubu (rozhodnuto v sadě 2026-12-14, Tomáš potvrdil 16. 12.).
- **Přehodnotit:** po prvních 10 platných kolech nebo když se změní rozpočet minut.

## 2026-12-16 Žádný prvek navíc; n8n jen v evaluatoru

- **Co:** každý prvek automatizace musí mít důvod, který jinde nejde splnit jednodušeji; kde není, nepatří tam, protože je to další věc, která se může rozbít (Tomáš). Proto sada booking-qa-suite n8n nemá (krok B3 jejího plánu se ruší) a krátké výpadky prostředí řeší opakováním kroků přímo ve svém workflow v GitHubu; testy se neopakují nikdy. V evaluatoru má n8n důvod: hlídá kola zvenku (když selže GitHub, nemůže o tom dát vědět sám), drží stav mezi koly (strop, střídání oblastí, pokusy) a posílá rozlišené e-maily.
- **Proč:** Tomáš chce předvést automatizaci, ale takovou, která tam patří.
- **Přehodnotit:** kdyby šlo hlídání a stav mezi koly udělat spolehlivě jen v GitHubu.

## 2026-12-16 Každá chyba jedinečná

- **Co:** chyba se nikdy nepoužije dvakrát a skóre měří kvalitu sady na chybách, které nikdy neviděla. Opakování nechycené chyby po úpravě sady („poučila se?“) je mimo první verzi.
- **Proč:** opakování by vyžadovalo automatizaci návrhu oprav sady a měření by přestalo být slepé (Tomáš 2026-12-16).
- **Přehodnotit:** při plánu druhé verze.

## 2026-12-16 Žádný seznam témat, chybu vymyslí Claude API během kola

- **Co:** nahrazuje „témata v GitHub Secrets“ z oddílů výše. Předem neexistuje žádný seznam témat. Při každém kole dostane Claude API v Actions soukromého repa jen oblast aplikace (veřejný seznam, aspoň 8) a otisky dřívějších chyb a vymyslí jednu praktickou chybu se zdůvodněním (změna, situace uživatele, důsledek). V GitHub Secrets je jen obecný pokyn generátoru bez konkrétních chyb.
- **Proč:** seznam témat by musel napsat Claude na PC nebo Tomáš, a tím by slepota padla (nález kritika 16. 12.). Zdůvodnění chce Tomáš, aby chyby nebyly náhodné, ale takové, jaké se v rezervačním systému opravdu stanou.
- **Přehodnotit:** když generátor opakovaně vyrábí nepraktické nebo podobné chyby (ukáže kritik P13 nebo Tomášova kontrola prvních 5 kol).

## 2026-12-17 Architektura: tik n8n, workflow volaná ze soukromého repa (Tomáš schválil 2026-12-17)

- **Co:** (1) n8n nemá plán „jednou za 3 dny“, ale tik každých 15 minut, který rozhodne, co je na řadě. Kolo naplánované v době výpadku n8n tak proběhne samo po návratu a hlídač i opakování po výpadku jsou jedna logika. (2) Kód kola leží ve veřejném repu jako znovupoužitelné workflow; soukromé repo má jen krátká volající workflow připnutá na commit. Ověřeno v dokumentaci GitHubu: soukromé repo smí volat workflow z veřejného. Tajné údaje se předávají výslovně, ne `secrets: inherit`, protože dokumentace ho popisuje jen v rámci jedné organizace. (3) Veřejný `site/data/rounds.json` je jen výstup. Historii chyb a oblastí drží soukromé `ledger.json`, rozpočet, běžící kolo a zastavení datová tabulka n8n (po druhém názoru Codexu; původně byl veřejný soubor i stavem, selhání jeho zápisu by ale rozbilo rozpočet a střídání oblastí). (4) Čistý běh se stavem sady `known_bug` je zelený; testy, které padají už na čisté kopii, se do verdiktu nepočítají (R2). (5) Generátor se volá před čistým během (po druhém názoru Codexu; původně po něm). Když Claude API nejde, kolo skončí dřív, než běží jakýkoli test, takže opakování kola neopakuje žádný test (R8) a neplatí se znovu čistý běh. Cena: při červeném čistém běhu je chyba vyrobená zbytečně (centy) a v `ledger.json` zůstane jako spotřebovaná. (6) Rozpočet se rezervuje nejhorší cenou kola před spuštěním, ne až po souhrnu.
- **Proč:** rozhodování v testovaných funkcích, jedna kopie kódu kola, žádné opakování testů. Číslo běhu po spuštění GitHub podle nalezené dokumentace nevrací, n8n ho najde podle čísla kola v názvu běhu a před každým spuštěním kontroluje, jestli už neběží.
- **Co to stojí, když je to špatně:** tik dělá asi 96 běhů n8n denně (úspěšné neukládat); rezervace nejhorší ceny může kolo zastavit dřív, než by skutečná útrata strop překročila.
- **Přehodnotit:** po prvních 10 kolech podle minut a počtu opakování.

## 2026-12-18 Úpravy po druhém názoru na koncept (Codex gpt-6.3-astra high, Gemini 4 Neon high)

- **Co:** (1) Konečný výsledek kola (`verdict.json`) se zapíše, jen když začal čistý běh jádra; selhání přípravy a `api_unavailable` zapíšou jen záznam pokusu a název běhu nese číslo kola i pokusu. Opravuje rozpor v architektuře: `infra_fail` byl konečný stav, takže opakování po výpadku přípravy by skončilo bez práce, a kontrola „běh s tímto číslem kola už existuje“ by opakování nepustila. (2) Volající workflow v soukromém repu má i `actions: read` (volané workflow oprávnění jen snižuje, dokumentace GitHubu). Job měření nemá token pro zápis, zápis záznamu dělá samostatný job. (3) Pokus v kroku 2 pustí kontrolní druhý čistý běh a změří falešné „chyceno“ z nestabilních testů; patch zkušební chyby je v souboru, ne ve skriptu workflow (GitHub vypisuje skript kroku do logu). (4) `runner/exec.mjs` odebírá i `GITHUB_ENV` a `GITHUB_PATH`.
- **Proč:** ověřené nálezy obou konzultantů; odpovědi ve scratchpadu session 2026-12-18 (`druhy-nazor-2026-12-18-koncept`).
- **Co to stojí, když je to špatně:** kontrolní běh přidá asi 8 minut k jednorázovému pokusu; rozdělení jobů přidá předání artefaktu.
- **Přehodnotit:** když kontrolní běh ukáže nestabilní testy, R2 potřebuje změnu (Tomáš).

## 2026-12-18 Generátor chyb přes Gemini API (Tomáš)

- **Co:** chyby do aplikace vymýšlí model Googlu přes placené Gemini API v GitHub Actions soukromého repa, ne Claude. Kritik zůstává zatím na Claude API, rozhodne se v části 5. Spec P3, P7, P12 a oddíl 7 upraveny; pravidla A3 a A9 (knihovna Claude) se změní v části 2, až se ověří knihovna Googlu.
- **Proč:** testy sady píše Claude; chyby od stejného modelu by sdílely jeho slepá místa a skóre by bylo slabší (druhý názor Codexu i Gemini 2026-12-18). Placená úroveň Gemini API nepoužívá data k trénování, bezplatná ano (aistudio.google.com/docs/pricing, 2026-12-18).
- **Co to stojí, když je to špatně:** další dodavatel, klíč a strop. Odhad útraty generátoru při 10 kolech měsíčně asi 1 až 2 USD (Hydrogen) nebo 2 až 4 USD (Neon); změří první kola.
- **Přehodnotit:** když generátor vyrábí nepraktické chyby (kontrola prvních 5 kol, P4) nebo útrata přesáhne strop.

## 2026-12-18 Chyby jen v oblastech jádra, skóre od 10 kol počtem, kritik odložen (Tomáš)

- **Co:** (1) generátor vybírá jen oblasti, které pokrývají testy jádra `@core`; (2) skóre se ukazuje až od 10 platných kol (dřív 5) a píše se počtem s uvedením, že měří jádro („jádro sady chytilo 7 z 10“); (3) měsíční kritik (P13) je odložený do prvních 10 ostrých kol, Tomáš místo něj ručně čte náhodný vzorek kol.
- **Proč:** chyba mimo jádro by měření nic nedala (Tomáš); při 5 kolech posune jedno kolo skóre o 20 bodů; kritik je nejsložitější díl a bez dat z kol nemá co hodnotit (druhý názor Codexu i Gemini 2026-12-18).
- **Co to stojí, když je to špatně:** skóre na stránce přijde později (asi po měsíci ostrých kol); bez kritika může podezřelý verdikt projít, pokud ho Tomáš ve vzorku nepotká.
- **Přehodnotit:** po 10 ostrých kolech (kritik); když jádro pokrývá méně než 8 oblastí (spec oddíl 8).

## 2026-12-19 Zkušební kola v architektuře, měření a zápis ve dvou jobech (třetí job viz další zápis)

- **Co:** (1) zkušební kolo píše do `trials/<id>/` a jeho chyba leží veřejně v `config/trial-bug.json`; session evaluatoru smí číst `trials/`, logy a artefakty zkušebních běhů (Tomáš souhlasil 2026-12-17, doplněny Díly a A11). (2) Měření je jeden job bez tokenu pro zápis, záznam ukládá job `record`. (3) Soukromé repo se stahuje výslovně z `main`. (4) Pád skriptu po začátku čistého běhu je konečný `infra_fail`.
- **Proč:** (1) bez čtení zkušebních dat by nešlo na PC ověřit, že kolo funguje. (3) `actions/checkout` bez `ref` bere commit z doby spuštění (ověřeno ve zdroji akce v7), takže druhé spuštění stejného kola čekající ve frontě by verdikt prvního nevidělo a testy zopakovalo. (4) Kolo bez verdiktu by se smělo pustit znovu, a to R8 zakazuje.
- **Co to stojí, když je to špatně:** chyba ve skriptu kola může stát platné kolo, protože se neopakuje; zkušební chyba je veřejná, proto ji ostré kolo nesmí použít.
- **Přehodnotit:** když ostrá kola opakovaně končí `infra_fail` z pádu skriptu.

## 2026-12-19 Kolo přežije násilné ukončení a měření nevidí dřívější chyby (kontrola části 1)

- **Co:** (1) `verdict.json` se stavem `infra_fail` se zapíše už před čistým během, skutečný verdikt ho přepíše. (2) Čistý běh má limit 20 minut, běh s chybou 80, job `measure` 115 (dřív 45). (3) `measure` stahuje ze soukromého repa jen `verdict.json` svého kola. (4) Do záznamu jde i výstup sestavení aplikace a `result.json` sady. (5) Zápis do soukromého repa si před pushem stáhne cizí změny a zkusí to třikrát. (6) Fronta kol má `queue: max`. (7) Architektura popisuje i třetí job `log-check`, který vznikl v kroku 5.
- **Proč:** (1) bez verdiktu by se kolo smělo pustit znovu a testy zopakovat (R8). (2) chyba, která rozbije většinu stránek, může 148 testů držet po 30 sekundách, tedy 74 minut; se starým limitem by výrazně chycená chyba skončila bez verdiktu. (3) job pouští kód sady, ke kterému mají přístup její agenti. (6) bez ní GitHub nechá čekat jen jedno kolo a další ho zruší (dokumentace GitHubu, ověřeno 2026-12-19).
- **Co to stojí, když je to špatně:** kolo, které se zasekne, spotřebuje až 115 minut místo 45; běžné kolo trvá dál asi 14.
- **Doplněno po druhém názoru (Gemini 4 Neon high, 2026-12-19):** generátor v části 2 poběží v samostatném jobu před `measure`, jinak by kód sady běžel vedle `ledger.json` a klíče k API a bod (3) by neplatil. Cena: další job a jeho příprava. Testy A5 a A8 zpřísněné (výstup v `exec.mjs`, výraz v komentáři skriptu, soukromé repo zapsané adresou), zelený stav `known_bug` má vlastní test.
- **Doplněno (Tomáš 2026-12-19):** ve veřejném repu nejsou cesty z počítače, hlídá to pravidlo A14. Starší commity je obsahují dál; historie se kvůli tomu nepřepisuje, nic citlivého v nich není.
- **Doplněno po druhé kontrole (2026-12-19):** s předběžným `verdict.json` se zapíše i předběžný `summary.json` (`infra_fail`, minuty jako horní mez). Bez něj by n8n násilně ukončené kolo nepoznalo jako skončené, zbytečně ho opakovalo a po 4 hodinách by hlídač zastavil měření. Cena: takové kolo se v rozpočtu počítá až o 100 minut dráž, než stálo.
- **Doplněno po druhém názoru (Codex gpt-6.3-astra high, 2026-12-19):** pád procesu testů nebo přeskočený test v běhu s chybou je `infra_fail`, ne „chyceno“. Dva skutečné záznamy sady s pádem na čisté aplikaci (2026-12-11, 2026-12-16) by jinak vyšly jako `caught`. Job `record` nepřepíše uložený výsledek, do logu smí jen kódy chyb Node a dvojí `id` testu je neplatný záznam. Cena: chyba v aplikaci, při které se shodou okolností zhroutí i proces testů, se nezapočítá a kolo se neopakuje (R8).
- **Doplněno po čtvrté kontrole (2026-12-19):** stejně jako pád procesu testů se počítá i odmítnuté nebo ukončené spojení s databází a nespuštěný prohlížeč, a to v obou běžích. V čistém běhu by jinak vyšlo `baseline_test_fail` a e-mail by poslal Tomáše opravovat repo QA Suite, ve kterém chyba není. Pátá kontrola přidala pád prohlížeče při otevírání prázdné stránky (záznam z 2026-12-14) a vypršení jeho startu. Vzor obsahuje jen texty ověřené v záznamech nebo pokusem; neznámý výpadek dál vyjde jako selhání testu. Cena: stačí jeden takový test a celé kolo je bez verdiktu, i kdyby prohlížeč při otevírání další stránky spadl nepřímo kvůli chybě v aplikaci (třeba vyčerpaná paměť). Přehodnotit, až se v záznamech kol objeví jiný text výpadku.
- **Přehodnotit:** když běh s chybou narazí na limit 80 minut nebo když kola opakovaně končí `infra_fail` kvůli pádu procesu testů.

## 2026-12-19 Druhý názor Gemini na plán a bezpečnost (Tomáš schválil návrhy)

- **Co:** (1) hlídač počítá 4 hodiny od začátku posledního pokusu; (2) vadné kolo jde ručně vyřadit ze skóre už v části 4, bez kritika; (3) kontrola úniku prohledává jen to, co je na GitHubu, e-maily a n8n ověří zkušební kolo se značkou, knowledge-base vypadla; (4) opravy hotového kódu: nový job `start`, `measure` bez oprávnění, `record` ukládá jen známé soubory a výsledek znovu ověří, akce GitHubu připnuté na commit, přísnější testy A5 a A8.
- **Proč:** (1) opakování až 2 hodiny a měření až 115 minut by hlídač zastavil, i když kolo řádně běží; (2) skóre by se jinak zveřejnilo dřív, než jde vadné kolo vyřadit; (3) z GitHub Actions není vidět do e-mailů, n8n ani na PC; (4) kód sady běžel v jobu, jehož token četl celé soukromé repo, a jeho výstup se ukládal bez kontroly. Nálezy, ověření a vyvrácené body: `docs/second-opinion-2026-12-19.md`.
- **Co to stojí, když je to špatně:** (1) zaseknuté kolo se ohlásí až 6 hodin po začátku; (4) každé kolo má o job víc, tedy asi o minutu GitHubu. Akce připnuté na commit se samy neaktualizují, novou verzi je potřeba vyměnit ručně.
- **Přehodnotit:** když `record` odmítne soubor, který sada nebo kolo zapisuje oprávněně; když GitHub ohlásí konec podpory připnuté verze akce.

## 2026-12-19 Zadání části 2: generátor (Tomáš schválil po druhém názoru Codexu)

- **Co:** body 13 až 17 sekce 5 a pravidla R14 až R21 ve spec. Hlavní volby: levnější Hydrogen se zkouší první a projde se 4 z 5 chyb, Neon až při neúspěchu; před testy ověří samostatný dotaz na model, že změna opravdu způsobí popsaný následek; oblasti se střídají rovnoměrně; chyby ze zkoušek jsou pro sessions stejně slepé jako ostrá kola; chyba nastavení zastaví měření hned. Model má jít později vyměnit za jiný (bod 18), staví se ale jen Gemini.
- **Proč:** změna bez účinku by se počítala jako nechycená a skóre by vycházelo neprávem horší; bez rovnoměrného střídání by skóre mohlo stát na šesti oblastech z dvanácti. Nálezy: `docs/second-opinion-2026-12-19-part-2.md`.
- **Co to stojí, když je to špatně:** kontrola navíc podle odhadu nejvýš zdvojnásobí útratu generátoru; když bude odmítat i dobré chyby, přibude neplatných kol. Zkouška na 5 chybách nepozná malý rozdíl mezi modely.
- **Přehodnotit:** když kontrola odmítne víc než polovinu chyb, když útrata přesáhne strop, nebo když se bude zkoušet jiný model.

## 2026-12-19 Dva modely generátoru přes OpenRouter (Tomáš)

- **Co:** chyby vyrábějí střídavě Gemini 4 Hydrogen a DeepSeek V4.1 Flash, oba přes jeden klíč OpenRouteru se stropem 5 USD měsíčně; chybu vždy kontroluje ten druhý model. Nahrazuje samostatný klíč Googlu z 2026-12-18 a návrh „skóre po výměně modelu od nuly“ pro tyto dva modely. Tomáš pro tento projekt povolil výjimku z pravidla o datech: pokyn generátoru a zdůvodnění dřívějších chyb smějí přes OpenRouter k poskytovatelům, kteří na nich netrénují; DeepSeek jen u vyjmenovaných amerických poskytovatelů, nikdy u firmy DeepSeek. Výjimka platí jen pro tento projekt (Tomáš 2026-12-19). Spec se upraví v kroku 4 plánu `docs/plans/generator/`.
- **Proč:** různé modely dělají různé chyby, měření je pestřejší; střídání od prvního ostrého kola dá jedno společné skóre; jeden klíč má pevný strop u dodavatele.
- **Co to stojí, když je to špatně:** prostředník navíc, jehož výpadek zastaví oba modely; Google smí text uložit kvůli kontrole zneužití.
- **Přehodnotit:** když některý model neprojde zkouškou, když OpenRouter změní pravidla o datech, nebo když útrata přesáhne strop.

## 2026-12-19 Zkoušky generátoru slepé, artefakty se nestahují (změna A11)

- **Co:** sessions tohoto repa nečtou `model-trials/` ani `rehearsals/` soukromého repa a nestahují žádné artefakty, ani ze zkušebních běhů (dřív povolené). Zákaz platí i pro commity, porovnání a archivy soukromého repa; `gh run download` je zakázaný pro všechna repa, protože příkaz může mít repo až za přepínačem. `trials/` a logy běhů se čtou dál.
- **Proč:** zkoušky generátoru vyrobí skutečné chyby (R21) a jejich text je i v rozdílu commitu a v artefaktu.
- **Co to stojí, když je to špatně:** kolo, které spadne dřív, než se záznam uloží, se ladí jen podle kódů v logu; soubor s chybou si musí z GitHubu stáhnout Tomáš.
- **Přehodnotit:** když kódy v logu opakovaně nestačí k nalezení příčiny.

## 2026-12-19 Třináctá oblast: Záznam změn (Tomáš)

- **Co:** k 12 oblastem ze zadání přibyl Záznam změn (stránka ve správě, kde majitelka vidí, kdo co kdy změnil, a zápis těchto záznamů).
- **Proč:** testy jádra ho zkoušejí (US-18, TK-05, TK-06) a bez něj by o nich skóre nic neřeklo.
- **Přehodnotit:** když se chyby v této oblasti budou opakovaně týkat filtru podle dnů nebo stránkování, které jádro nezkouší.

## 2026-12-19 Dodatečné testy po nechycené chybě se odkládají (Tomáš)

- **Co:** když jádro vyrobenou chybu nechytí, kolo žádné další testy nepustí. První nechycené chyby posoudí Tomáš ručně v soukromém repu. Po prvních 10 platných ostrých kolech se rozhodne, jestli přidat testy oblasti, nebo celou sadu mimo jádro. Nahrazuje dřívější souhlas s testy oblasti z téhož dne.
- **Proč:** druhý názor (`docs/second-opinion-2026-12-19-missed-bugs.md`) ukázal, že ani zelené testy oblasti neprokážou, že test chybí, a že sada umí jen jednu značku na běh, takže by šlo o 2 až 10 běhů navíc.
- **Co to stojí, když je to špatně:** u prvních nechycených chyb se z dat nepozná, jestli by je chytil test mimo jádro; zjistí se to jen ručně.
- **Přehodnotit:** po 10 platných ostrých kolech, podle počtu nechycených chyb a změřených minut.

## 2026-12-19 Volání modelů: jen OpenRouter v jednom souboru (změna A3)

- **Co:** (1) OpenRouter volá jen `runner/generate.mjs` vestavěným `fetch`; knihovna Claude zůstává povolená jen pro kritika. Test nově hlídá i jména obou tajných údajů, modely od Claude a firmu DeepSeek. (2) DeepSeek smí jen k Together a Fireworks v jejich amerických oblastech; DigitalOcean je vynechaný, protože místo zpracování neuvádí ani OpenRouter, ani nalezená dokumentace. (3) Když model odmítne odpovědět, je to spotřebovaný pokus, i když OpenRouter vrací stejný kód 403 jako u špatného klíče. (4) Když selže až kontrola druhým modelem, vyrobená chyba se nezahodí: vrátí se s kódem selhání a použít ji nejde.
- **Proč:** (1) obsah pokynu a chyb má jedinou cestu ven, kterou jde zkontrolovat. (2) schválená výjimka o datech platí jen pro americké poskytovatele. (3) jinak by jedno odmítnutí zastavilo celé měření jako chyba nastavení. (4) každá vyrobená chyba musí zůstat zapsaná (R14).
- **Co to stojí, když je to špatně:** (2) při výpadku Together i Fireworks najednou kolo čeká; (3) skutečně zakázaný pokyn se projeví třemi neplatnými pokusy místo hlášky o nastavení.
- **Přehodnotit:** když zkouška modelů ukáže časté odmítání nebo useknuté odpovědi.

## 2026-12-19 Řady modelů místo verzí, neodpověď není pokus (Tomáš)

- **Co:** (1) `config/models.json` jmenuje řady `~google/gemini-flash-latest` a `~deepseek/deepseek-flash-latest`; OpenRouter pod nimi sám použije nejnovější verzi a přesnou verzi vrátí v odpovědi, ta se zapíše. Nová verze neprochází zkouškou a skóre běží dál. Nahrazuje konkrétní verze Hydrogen a V4.1 ze zápisu „Dva modely generátoru“. (2) Odmítnutí, výpadek a nečitelná odpověď jednoho modelu nejsou pokus: zeptá se další ze seznamu. Když neodpoví žádný, kolo se odloží (`api_unavailable`). Nahrazuje bod (3) zápisu „Volání modelů“. (3) Cenový strop volání je 2 / 10 USD u Gemini a 0,6 / 2,4 USD u DeepSeeku za milion tokenů, tedy s rezervou na dražší nástupce.
- **Proč:** Hydrogen dostal 2026-12-18 nástupce (Helium), takže pevná verze by časem přestala fungovat; chyba dodavatele AI nesmí zhoršit kolo.
- **Co to stojí, když je to špatně:** nová verze může vyrábět hůř a nikdo to předem neověří, pozná se to až podle verze v záznamech; název řady může dodavatel nasměrovat jinam; přeskočení modelu stojí volání navíc.
- **Známá mez:** se dvěma modely nemá chybu kdo zkontrolovat, když jeden z nich neodpovídá; kolo se pak odloží. Odstraní to třetí, záložní model.
- **Přehodnotit:** když po změně verze přibude neplatných chyb, nebo když se modely často přeskakují.

## 2026-12-19 Kontrola cest ke klíčům před pushem (Tomáš)

- **Ověřeno:** gitleaks nad celou historií (68 commitů) 0 nálezů; veřejné repo má zapnuté hledání tajných údajů i blokování pushe s nimi; soukromé repo je soukromé, přístup má jen Tomáš; výchozí oprávnění workflow je čtení; workflow veřejného repa žádný tajný údaj nepoužívají, takže cizí pull request se k němu nedostane. Klíč je jen v hlavičce volání, chyby ho nenesou, přesměrování volání na jinou adresu je zakázané.
- **Doplní se:** klíč a pokyn jen u jednoho kroku jobu, ne u celého jobu (krok 4a); klíč s limitem, platností a omezením na poskytovatele, kontrola logů po prvním běhu (krok 5).

## 2026-12-19 Záložní modely: GPT Terra a Gemini API (Tomáš)

- **Co:** když jeden z hlavních modelů neodpoví, kontroluje GPT Terra přes OpenRouter. Když nejede celý OpenRouter, chybu vyrobí Gemini Flash přímo přes Gemini API s vlastním klíčem a zkontroluje ji jiná řada Gemini. Claude chyby nevyrábí ani nekontroluje. Vadný klíč jedné služby měření nezastaví, dokud funguje jiná cesta. Pokyn a zdůvodnění chyb smí dostat i OpenAI. Podrobnosti: krok 4b v `docs/plans/generator/`; spec a architektura jsou podle něj upravené (změna A3: každá služba má vlastní soubor, tři tajné údaje).
- **Proč:** chyba dodavatele AI nesmí zhoršit ani zastavit kolo (Tomáš). Samotná Terra neřeší výpadek OpenRouteru. Claude píše testy, jako kontrolor by mohl vyřazovat chyby, které přehlížejí i ony (druhý názor, `docs/second-opinion-2026-12-19-backup-models.md`).
- **Co to stojí, když je to špatně:** druhý klíč a druhá podoba volání k údržbě; při výpadku OpenRouteru vyrábí i kontroluje Google, kontrola je slabší; Gemini API nemá cenový strop na volání, jen limit projektu se zpožděním.
- **Přehodnotit:** když se záloha za prvních 10 ostrých kol nepoužije ani jednou, nebo když se používá často.
- **Odchylky od plánu při stavbě (Claude, 2026-12-19):** schéma odpovědi jde u Gemini API v poli `responseFormat`, protože popis rozhraní od Googlu označuje starší pole za zastaralá. Cena výstupu je rozdíl `totalTokenCount` a `promptTokenCount`, takže chybějící počet přemýšlení cenu nesníží. Obojí ověří první skutečné volání v kroku 5.

## 2026-12-19 Workflow zkoušky modelů: klíče jen v jednom kroku (doplnění A8)

- **Co:** (1) klíče a pokyn vidí v jobu jen krok, který je potřebuje: volání modelů v `generate` a hledání v logách v `log-check`. Job, který sestavuje aplikaci, je nemá. (2) Zkouška skončí dřív, když by nejdražší možný další pokus přesáhl 5 USD. U největších oblastí je to asi 1,80 USD, takže zkouška se zastaví po útratě zhruba 3,20 USD. (3) `log-check` hledá řádky od 12 znaků, kratší (závorky, jednotlivá slova) by dávaly plané nálezy.
- **Proč:** (1) instalace balíčků a stahování repozitářů klíč nepotřebují. Kontrola logů ho potřebuje, aby poznala, že ho GitHub opravdu nahradil hvězdičkami. (2) R19 počítá s nejvyšší cenou.
- **Co to stojí, když je to špatně:** (1) klíče jsou ve dvou jobech místo jednoho, oba pouštějí jen kód tohoto repa. (2) když jsou volání dražší než odhad, zkouška nedá všech 10 chyb. (3) krátký úryvek chyby v logu kontrola nenajde; do logu ale píše jen `runner/log.mjs`, který text nepustí.
- **Přehodnotit:** po první zkoušce podle skutečné ceny.

## 2026-12-19 Ověření modelů a vyhodnocení zkoušky (doplnění A8)

- **Co:** (1) `model-check.yml` je třetí job s klíči; klíče vidí jen krok, který volá modely, job nemá žádné oprávnění a soukromé repo nestahuje. (2) `trial-score.yml` čte `mutants.json` jedné zkoušky a do logu píše jen počty a cenu za model. (3) Chyba, kterou nikdo nezkontroloval nebo u které se neví, jestli se sestaví, se počítá zvlášť (`unjudged`), ne jako neúspěch modelu.
- **Proč:** zálohy se jinak poprvé zavolají až při výpadku. Číslo zdůvodnění převádí na model jen `mutants.json`, který session číst nesmí (A11) a Tomáš by jeho otevřením ztratil slepotu.
- **Co to stojí, když je to špatně:** ověření pošle 7 placených volání, v nejhorším případě pod 2 USD, běžně zlomek; zkoušku modelů nenahrazuje, protože kód je vymyšlený a krátký.
- **Přehodnotit:** až bude potřeba ověřovat zálohy pravidelně.

## 2026-12-20 Výrobci chyb: Gemini Flash i DeepSeek Flash (Tomáš)

- **Co:** chyby vyrábějí oba modely ze zkoušky č. 1 a v kolech se střídají, jak bylo v plánu. `config/models.json` se nemění.
- **Proč:** oba vyrobily 5 z 5 platných chyb a všech 10 zdůvodnění bylo uznaných. Jedna chyba i s kontrolou stála průměrně 0,112 USD (Gemini) a 0,034 USD (DeepSeek), měsíční odhad je 0,7 až 2,2 USD, pod hranicí 5 USD.
- **Odchylka od bodů 14 a 15 spec:** zkouška je cvičná, zdůvodnění proto předběžně posoudil AI model Astra; Tomáš je všechna přečetl a výsledek přijal. Podrobné lidské posouzení obtížnosti patří k prvním 5 platným ostrým kolům (P4).
- **Co to stojí, když je to špatně:** Astra uznala všech 10, takže nevíme, jestli by nereálnou chybu odmítla. Nereálné chyby by zkreslily skóre; zachytí je posouzení prvních 5 platných ostrých kol (P4).
- **Slepota:** důvody Astry přišly do konverzace se session evaluatoru, ta tedy zná podstatu 10 zkušebních chyb. Do repa, stavu ani paměti se nezapsaly. Otisky těchto chyb ostré kolo použít nesmí, podobná chyba ale vyloučená není; session s nimi se proto nemá používat pro práci na testech QA Suite.
- **Přehodnotit:** po prvních 5 platných ostrých kolech, nebo když přibude neplatných chyb.

## 2026-12-20 OpenAI smí text uložit kvůli kontrole zneužití (Tomáš)

- **Co:** pro GPT Terra platí stejná výjimka jako pro Gemini: text smí zůstat uložený jen kvůli kontrole zneužití, netrénuje se na něm. Nastavení „Allow Safety Retention“ v guardrailu klíče zůstává, kód se nemění. Doplňuje zápis „Záložní modely“.
- **Proč:** přímé OpenAI jinou možnost přes OpenRouter nenabízí. Terra dostane jen soubory jedné oblasti aplikace, jejíž repo je veřejné, změnu a zdůvodnění; pokyn generátoru ani dřívější chyby ne. Záloha přes OpenRouter má přednost před Gemini API (Tomáš).
- **Co to stojí, když je to špatně:** text některých chyb zůstane nějakou dobu u OpenAI nebo OpenRouteru. Slepotu to neporuší, agenti píšící testy se k němu nedostanou.
- **Přehodnotit:** kdyby aplikace přestala být veřejná, kdyby v souborech byly osobní údaje, nebo kdyby Terra měla dostávat i pokyn. Volba platí pro všechny modely mimo Google, takže i kdyby Together nebo Fireworks (DeepSeek) začaly ukládat texty kvůli zneužití; dnes to nedělají.

## 2026-12-20 Strop 30 volání modelů na jedno kolo (Tomáš)

- **Co:** vedle stropu ceny 2 USD smí jedno kolo včetně všech opakování poslat nejvýš 30 volání modelů. Po vyčerpání skončí `budget_stop` a neopakuje se. Postaví se v krocích 6c a 7 části 2.
- **Proč:** výpadek modelů se nepočítá jako pokus (P4), opakování po výpadku proto omezovaly jen peníze a 2 hodiny. Tři pokusy se všemi zálohami mají nejvýš 18 volání, zbytek je rezerva na výpadky.
- **Co to stojí, když je to špatně:** při výpadku kratším než 2 hodiny může kolo skončit dřív, než se služba vzpamatuje (P7). Kolo, kterému neodpoví žádný výrobce, stojí 3 volání, strop tedy stačí asi na 10 takových spuštění (od kroku 7 odmítnutá volání nic nestojí, takže strop 2 USD dřív nedojde); pauzy mezi nimi určí část 3.
- **Přehodnotit:** když na strop narazí kolo, které by jinak doběhlo, nebo když přibude model.

## 2026-12-20 Strop ceny jednoho kola 2 USD (změna rezervace v architektuře)

- **Co:** n8n si před kolem rezervuje `limits.roundUsd` = 2 USD místo trojnásobku `maxCostUsd`. Strop hlídá kód před každým voláním: model, jehož nejvyšší možná cena se nevejde do zbytku, se přeskočí (`budget_stop`) a zkusí se další. Měsíční strop 5 USD se nemění.
- **Proč:** součet nejhorších cen všech modelů včetně záloh vyšel pro tři pokusy na 3,88 až 6,31 USD, v 9 ze 13 oblastí by se kolo nikdy nespustilo. Změřeno po stavbě na souborech aplikace (`2566264`): tři nejhorší pokusy s hlavními modely stojí nejvýš 1,69 USD, s 30 dlouhými dřívějšími chybami v oblasti 1,92 USD.
- **Co to stojí, když je to špatně:** dražší záloha se při výpadku nemusí vejít a kolo skončí bez měření. Se zhruba 40 dlouhými dřívějšími chybami v jedné oblasti se nejhorší případ dostane přesně na strop; běžný pokus stojí 0,03 až 0,11 USD, takže se to projeví jen při výpadcích. Cenu nad horní mez, kterou by služba sama naúčtovala, kód zastaví až u dalšího volání.
- **Přehodnotit:** když kolo skončí `budget_stop`, při zdražení modelů, nebo když v některé oblasti bude 30 chyb.

## 2026-12-20 Příprava chyb v kole (doplnění A8)

- **Co:** (1) nový job `keep` je druhý, který smí zapisovat do soukromého repa; uloží chyby dřív, než začnou testy. (2) Kolo vyrobí rovnou tři chyby, i když první vyhoví. Když další vyrobit nejde, pokračuje s tou, kterou má. (3) Chyby ze zkoušek modelů doplňuje do `ledger.json` každé kolo samo. (4) Chybějící `ledger.json` je v pořádku jen v kole nanečisto č. 1, jinak `config_error`. (5) Kola a zkoušky modelů mají společnou skupinu souběhu.
- **Proč:** (1) bez zápisu předem by pád během testů ztratil zaplacenou chybu a jiné kolo by ji mohlo použít (R14). (2) Job, který chybu sestavuje, nesmí mít klíč, o náhradní si proto říct nemůže. (4) Prázdný seznam místo ztraceného by tiše dovolil použít chybu podruhé.
- **Co to stojí, když je to špatně:** (2) každé kolo platí tři chyby místo jedné (asi 0,10 až 0,34 USD podle zkoušky č. 1) a dvě nepoužité navždy vyřadí; v malých oblastech dojdou nápady dřív. (4) ostré kolo nejde spustit před kolem nanečisto.
- **Přehodnotit:** po prvních 10 ostrých kolech, kolikrát byla náhradní chyba potřeba; když skoro nikdy, vyrábět jen jednu a další až při opakování kola.

## 2026-12-20 Volání odmítnuté kódem 429 nebo 503 stojí nulu (doplnění R19)

- **Co:** když služba odpoví stavem 429 nebo 503 a cenu neuvede, počítá se 0 USD. Ostatní selhání (500, vypršení času, useknutá odpověď, chyba uvnitř odpovědi se stavem 200) dál stojí nejvyšší možnou cenu.
- **Proč:** Google žádnou odpověď 4xx ani 5xx neúčtuje (Gemini API, Billing, „Am I charged for failed, blocked, or canceled requests?“), OpenRouter neúčtuje odpověď, která skončila chybou (Zero Completion Insurance). Obojí přečteno 2026-12-20. Dřív výpadek zastavil kolo na stropu 2 USD za útratu, která nevznikla.
- **Co to stojí, když je to špatně:** součet kola by byl nižší než skutečnost; výpadek omezí strop 30 volání a limity u OpenRouteru a Googlu.
- **Přehodnotit:** když přehled útraty u služby ukáže cenu u odmítnutého volání.

## 2026-12-20 Kontrola sestavení a startu chyb před testy

- **Co:** (1) `measure` před prvním testem sestaví a spustí čistou aplikaci a pak chyby po jedné, dokud jedna neprojde. (2) Zkušební kolo jde stejnou cestou. (3) Sestavení s chybou, které nestihne 5 minut, a server, který do 90 sekund neodpoví, se počítají jako vada chyby, protože čistá aplikace těsně předtím prošla. (4) Chyba je `used`, až když s ní začne běh testů. (5) Limit jobu `measure` roste ze 115 na 145 minut.
- **Proč:** (1) testy se nesmí opakovat (R8). Kdyby se vadná chyba ukázala až po čistém běhu, nešlo by kolo s nevyčerpanými pokusy zopakovat. (2) zkušební kolo tak levně ověří celou cestu. (4) do střídání oblastí se počítá jen změřená chyba (R14).
- **Co to stojí, když je to špatně:** (1) dvě sestavení a dva starty navíc v každém kole, odhad jednotky minut, změří krok 9. (3) databáze spadlá mezi starty vyřadí dobré chyby; kolo pak skončí `invalid`, do skóre se nepočítá. (5) součet limitů jobů `start`, `keep`, `measure` a `record` je 230 minut, hlídač n8n čeká 240; zbývá 10 minut na čekání na stroj.
- **Přehodnotit:** po kole nanečisto podle skutečných minut.

## 2026-12-20 Ostrá kola před n8n a stránkou

- **Co:** ostrá kola začnou hned po části 2 a po zákazech z části 6, které brání sessions číst výsledky. Spouští je Tomáš ručně na GitHubu. Po prvních 5 platných kolech se rozhodne, jestli pokračovat n8n a stránkou (Tomáš 2026-12-20; počet 5 je předpoklad podle P4, kde Tomáš stejných 5 kol posuzuje).
- **Proč:** teprve skutečná kola ukážou, jestli měření dává smysluplné výsledky. Když ne, nebude kvůli tomu hotová automatizace a stránka. Zároveň se sbírají kola pro skóre (P10).
- **Co to stojí, když je to špatně:** ruční spouštění; do n8n nikdo nehlídá rozpočet a nedokončené kolo automaticky, drží je jen strop kola a limit na klíči.
- **Přehodnotit:** po 5 platných ostrých kolech.

## 2026-12-20 Jedna chyba na kolo (Tomáš, mění bod 2 zápisu „Příprava chyb v kole“)

- **Co:** kolo vyrobí jednu potvrzenou chybu a další už ne. Odmítnutou chybu nahradí hned další. Když se s potvrzenou chybou aplikace nesestaví nebo nenastartuje, kolo skončí bez výsledku a jeho opakování vyrobí jednu další; nejvýš tři chyby na celé kolo platí dál.
- **Proč:** kolo nanečisto č. 1 zaplatilo tři chyby (0,435 USD) a použilo jednu, zbylé dvě se už použít nesmí. Ve zkoušce modelů se s aplikací sestavilo všech 10 z 10 chyb, náhrada bude tedy potřeba zřídka. Odhad ceny modelů klesne asi na třetinu, z 2,7 na 0,9 USD za 10 ostrých kol. Rozhodnuto před koly, ve kterých se to mělo přehodnotit, aby kolo nanečisto č. 2 vyzkoušelo konečnou podobu.
- **Co to stojí, když je to špatně:** kolo, kterému se chyba nesestaví, se musí spustit znovu a zaplatí znovu přípravu prostředí. Do n8n ho spouští člověk.
- **Přehodnotit:** když se v prvních 10 ostrých kolech bude kvůli nesestavené chybě opakovat víc než jedno.

## 2026-12-20 Kontrolní model vidí celou oblast, Lhůty pro rezervaci zůstávají samostatné

- **Co:** (1) model, který chybu kontroluje, dostane všechny soubory oblasti, ne jen ten změněný, a má odmítnout i chybu, jejíž důsledek zastaví jiná část kódu. (2) Oblast Lhůty pro rezervaci se neslučuje s Volnými časy.
- **Proč:** (1) chyba, kterou aplikace sama zachytí jinde, by se počítala jako nechycená a neprávem snížila skóre. (2) Jednorázový skript naslepo zkusil v oblasti 41 drobných změn: 38 prošlo kontrolou kódu a dalo 32 různých chování aplikace, z toho 20 se projeví nejvýš v pětině zkoušených situací. Skript vypsal jen počty. Že v oblasti chybu vyrobí i modely, ověří až první kolo, které ji vylosuje; když ne, kolo skončí bez verdiktu a skóre nezmění.
- **Cena:** strop 2 USD se nemění. Přepočteno na souborech aplikace (`2566264`), pokyn 10 000 znaků, služba nikdy neřekne cenu: tři nejhorší pokusy s hlavními modely stojí nejvýš 1,93 USD (dřív 1,61), s 10 dřívějšími chybami v oblasti 1,97, s 30 už 2,04.
- **Co to stojí, když je to špatně:** (1) kontrolor může odmítat i dobré chyby a kolo pak spotřebuje víc pokusů. Omezení databáze a soubory jiných oblastí dál nevidí. (2) několik kol bez výsledku.
- **Přehodnotit:** (1) když přibude odmítnutých chyb, nebo při 15 dřívějších chybách v jedné oblasti. (2) když kolo v této oblasti skončí `invalid`.

## 2026-12-20 Kontrolor píše důvod, název běhu obsahuje režim

- **Co:** (1) model, který chybu kontroluje, napíše nejdřív krátký důvod a pak ano nebo ne. Důvod se uloží k chybě v `prepared.json` jako `checkReason`. (2) Název běhu kola na GitHubu má tvar `Round 3 (rehearsal), attempt 1`.
- **Proč:** (1) bez důvodu by po třech odmítnutých chybách nikdo nezjistil, jestli je špatná kontrola, nebo chyby. (2) zkušební, nanečisto i ostré kolo mají vlastní číslování a n8n má podle názvu poznat, co už běželo.
- **Co to stojí, když je to špatně:** (1) o pár tokenů dražší kontrola a další tajný text; `log-check` ho hledá v logech a `measure` ho nedostane. Jestli zlepší přesnost kontroly, ověřené není.
- **Přehodnotit:** když budou odpovědi kontrolora useknuté.

## 2026-12-20 Podle čeho se rozhodne po 5 kolech (Tomáš)

- **Co:** podmínky pro pokračování jsou v `docs/roadmap.md`, „Rozhodnutí po 5 platných ostrých kolech“. Návrh Claude prošel druhým názorem a schválil ho Tomáš, včetně zásady, že platí i špatný výsledek (třeba 0 z 5).
- **Proč:** podmínky zapsané předem nejde přizpůsobit tomu, jak výsledek vyjde. Nízký počet chycených chyb není vada měření, ale zpráva o testech: hledá se příčina a testy se upraví.
- **Mez:** testy se upravují podle oblasti a výběru jádra, ne podle konkrétní chyby. Session, která testy píše, obsah chyb nedostane, jinak další kola nejsou slepá.
- **Přehodnotit:** když po 8 spuštěných kolech nebude 5 platných.

## 2026-12-20 Session evaluatoru nečte logy běhů

- **Co:** zákazy v `.claude/settings.json` nově platí i pro logy běhů soukromého repa, `gh search`, `gh auth token`, `gh api graphql` a stažení soukromého repa přes `git`. Výsledky a časy jobů session číst smí. Mění A11, která logy dovolovala.
- **Proč:** když `log-check` najde únik, text chyby je právě v logu. Pravidlo nerozliší ostré kolo od zkušebního, proto platí pro všechny běhy.
- **Co to stojí, když je to špatně:** spadlé kolo se hledá hůř, řádky z logu musí předat Tomáš.
- **Přehodnotit:** když kvůli tomu některou závadu nepůjde najít.

## 2026-12-20 Stav kola a podklady k posouzení vznikají automaticky

- **Co:** po každém kole samostatné workflow `status.yml` zapíše do soukromého repa `status.json` (stavy, ceny, vadné klíče) a u platných kol `rounds/<id>/review-prompt.txt`, podklady pro AI mimo měření. Session smí číst `status.json`; mění A11. Posouzení chyby a výsledku (P4, P5) navrhne AI, konečné slovo má člověk.
- **Proč:** hodnoty přenáší skript, takže nevznikne chyba při přepisu, a každé kolo se posuzuje podle stejných otázek. Workflow je oddělené, aby se měření během prvních 5 kol neměnilo: `round.yml` zůstává na pinu `7c8535c`.
- **Mez:** posouzení vychází z návrhu AI, není na něm nezávislé. Podklady proto žádají i důvod proti a věci k samostatnému ověření. Každé kolo stojí o minutu Actions víc.
- **Přehodnotit:** po 5 platných kolech.

## 2026-12-20 Dokončení prvních 5 ostrých kol (Tomáš)

- **Co:** (1) kola 3 až 5 spouští session evaluatoru jedno po druhém, další až po zeleném `log-check`, platném výsledku a kontrole měsíčních hranic; jinak se zastaví. (2) U prvního platného kola se k verdiktu (P5) porovnají připravené podklady a `rationale.md`, ne celá složka reportu. (3) README smí po 5 platných kolech uvést průběžný počet chycených chyb; skóre na stránce zůstává od 10 kol (R6).
- **Proč:** (1) podmínky mezi koly jde ověřit skriptem. (2) podklady obsahují popis chyby, změnu kódu i výsledek, zbytek složky jsou strojové záznamy. (3) čtenář README uvidí skutečný výsledek dřív.
- **Mez:** 5 kol je málo na závěr o kvalitě testů, README to u čísla musí říct.
- **Přehodnotit:** u rozhodnutí po 5 platných kolech.

## 2026-12-20 Stránka před n8n (Tomáš)

- **Co:** podmínky po 5 kolech jsou splněné a pokračuje se. Pořadí: ostrá kola 6 až 10 (spouští session evaluatoru za stejných podmínek jako kola 3 až 5), pak veřejná stránka, potom n8n a nakonec kritik.
- **Proč:** od 10 platných kol se uvádí skóre a stránka ho ukáže srozumitelně i člověku mimo IT. Kola jdou mezitím spouštět skriptem, n8n měření neblokuje.
- **Co to stojí, když je to špatně:** data pro stránku dodá místo n8n workflow na GitHubu; při nasazení n8n se tahle část může měnit. Upřesněno 2026-12-20 (Tomáš): dokud kola spouští session, doplní data po kole skript `scripts/update-site-data.mjs`; workflow na GitHubu se nestaví, automatika přijde s n8n.
- **Přehodnotit:** po dokončení stránky.

## 2026-12-20 Oblast kola na stránce není (Tomáš)

- **Co:** veřejná stránka neukazuje, ve které části aplikace byla chyba kola, ani souhrn chycených a uniklých chyb podle částí. Rentgen na horní obrazovce zůstává jako ukázka průběhu kola na posledním platném kole; dlaždice kol pod ním vedou na detail kola (od téhož dne na řádek tabulky, viz „Detail kola nahrazuje řádek tabulky“) a tlačítko „Přehrát v rentgenu“ v detailu je pryč. Pole `area` ve veřejném souhrnu pro n8n (A4) zůstává.
- **Proč:** přehrání bylo u všech kol stejné a lišilo se jen nápisem, který už je v tabulce. Smysl by mu dala oblast chyby, druhý názor Codexu ale ukázal dvě rizika. (1) Pravidlo střídání oblastí (R10) z veřejné historie prozradí 5 oblastí, kde příští chyba nebude. (2) Oblasti uniklých chyb ukážou, kam zaměřit úpravy testů, dřív, než se po 10 kolech rozhodne o testech oblasti; u 5 kol by i souhrn podle částí prozradil oblast jediné uniklé chyby. Obsah chyby tím neuniká, slabší by ale byla platnost skóre. Tomáš rozhodl, že při riziku se oblast nezveřejní.
- **Co to stojí, když je to špatně:** stránka neukáže, že se oblasti střídají, a rentgen zůstane hlavně ukázkou metody.
- **Přehodnotit:** po uzavření série kol se skóre; zveřejnit by šlo jen kola, po kterých proběhlo aspoň 5 dalších (mimo okno R10).

## 2026-12-20 Detail kola nahrazuje řádek tabulky (Tomáš)

- **Co:** stránka nemá samostatný oddíl s detailem kola. Dlaždice kola pod rentgenem a adresa `#kolo-N` vedou na řádek kola v tabulce, který se zvýrazní barvou paprsku. Když řádek skrývá filtr, filtr se přepne na všechna kola. Adresa neexistujícího kola nic nezvýrazní. Tomáš rozhodl na základě rozboru, že detail ukazoval jen údaje z řádku tabulky.
- **Proč:** detail opakoval výsledek, datum, cenu a dobu z tabulky a k tomu jen větu, která výsledek říkala slovy. Podrobnosti o chybě na stránku nepatří (R4) a oblast také ne (rozhodnutí výše), takže by v detailu nic nového nepřibylo. Odkaz na jedno kolo zůstává díky adrese `#kolo-N`. Stránka má o oddíl, jeho kód a styly méně.
- **Co to stojí, když je to špatně:** údaje kola, které se do řádku tabulky nevejdou (např. názvy modelů na telefonu), potřebují jiné místo: posun tabulky do strany nebo řádek jako kartu.
- **Přehodnotit:** až přibude údaj o kole, který je veřejný a do tabulky se nevejde.

## 2026-12-21 Stránka zveřejněná přes GitHub Actions (Tomáš schválil)

- **Co:** Tomáš stránku schválil a rozhodl, že odkaz na ni má být v README hodně vidět; je hned pod úvodní větou. Stránku zveřejňuje `.github/workflows/pages.yml` ze složky `site/` při každé změně `site/` na `main`, nejdřív ale pustí `npm test`.
- **Proč:** GitHub Pages umí z větve zveřejnit jen kořen nebo složku `docs/`, stránka je v `site/`. Testy před zveřejněním zastaví data s polem, které na stránku nepatří (R4). Workflow má jen oprávnění ke zveřejnění, do žádného repa nezapisuje (A8).
- **Co to stojí, když je to špatně:** jeden workflow navíc; když selžou testy, stránka zůstane na poslední dobré verzi.
- **Přehodnotit:** s n8n, které bude data stránky doplňovat samo.

## 2026-12-21 n8n rozhoduje podle stavu na GitHubu (Tomáš schválil)

- **Co:** (1) n8n čte ze soukromého repa `status.json` místo `summaries/`, k tomu seznam běhů a joby posledního kola; do obsahu žádného repa nezapisuje, jen spouští workflow. Mění A7. (2) O každém tiku rozhoduje jedna funkce `n8n/code/decide.js` ze skutečného stavu na GitHubu, tabulka n8n drží jen to, co tam není. (3) Session nesmí číst běhy a datové tabulky n8n přes jeho API. (4) Hlídač čeká 5 hodin místo 4.
- **Proč:** (1) v `summaries/` chybí, jestli začaly testy, jestli selhal klíč jedné služby a kolik stály pokusy bez výsledku; `status.json` to má a nemá oblast ani obsah chyby. (2) ztráta tabulky nemůže spustit testy podruhé ani ohlásit staré kolo a pravidla jdou otestovat se simulovaným časem. (3) v historii běhů by mohlo být víc, než session smí vědět. (4) součet limitů jobů je 240 minut a fronta potřebuje rezervu.
- **Útrata na začátku měsíce:** `status.json` vzniká jen po kole, takže prvního dne v měsíci je vždy z minulého. Když v novém měsíci žádné kolo ani zkouška modelů neběžely, útrata měsíce je prokazatelně nula a kolo se spustí; jinak se bez čerstvého běhu Status nespustí nic.
- **Co to stojí, když je to špatně:** selže-li běh Status, další kolo počká na jeho ruční spuštění. Ověření modelů (`model-check.yml`) útratu neukládá, v rozpočtu chybí; hlídá ji limit na klíči.
- **Přehodnotit:** po prvních 5 kolech spuštěných z n8n.

## 2026-12-21 Kola na stránku zapisuje workflow tohoto repa (Tomáš schválil v plánu, mění A8)

- **Co:** (1) `publish-rounds.yml` smí zapsat do tohoto repa jediný soubor, `site/data/rounds.json`. (2) Vstup čte ze souboru události, ne z proměnné prostředí. (3) Kolo ze stránky nesmí zmizet a výsledek chyceno / nechyceno se nesmí změnit. (4) Kolo, jehož běh už není v seznamu běhů, si nechá datum a dobu, které na stránce má; platí i pro `scripts/update-site-data.mjs`. (5) Hlídač zvenku běží v pondělí a ve čtvrtek s prahem 5 dní místo denně s prahem 4 dny.
- **Proč:** (1) n8n nemusí mít právo zapisovat obsah repa a pravidla řádků zůstávají v testovaném kódu. (2) GitHub vypisuje proměnné kroku do logu a log tohoto repa je veřejný. (3) chyba ve vstupu nesmí přepsat zveřejněnou historii. (4) n8n čte posledních 100 běhů, starší kola by jinak po čase zápis zablokovala. (5) kola jsou po 3 dnech; denní běh by o jednom tichu poslal zbytečně mnoho e-mailů.
- **Co to stojí, když je to špatně:** kolo, které zápis odmítne, zastaví i zápis dalších, dokud ho člověk nevyřeší; na stránce mezitím zůstává poslední správný stav.
- **Přehodnotit:** po prvních 5 kolech spuštěných z n8n.

## 2026-12-27 Jak posuzuje nezávislá AI (mění A3, A8 a A9)

- **Co:** (1) posuzují tři modely, z každé firmy jeden: GPT Luna, DeepSeek Flash a Gemini 3.5 Flash Lite. V kole rozhoduje ten, jehož firma chybu nevyrobila ani nekontrolovala. (2) Gemini Flash Lite je v nastavení konkrétní verze; A3 to dovoluje jen modelu, který nic jiného než posudek nedělá. (3) Posudek je samostatný job workflow Status se stropem 0,10 USD na běh. Když selže, stav kola se zapíše stejně. (4) Na stránku se nic neposílá, dokud kontrola logů nepotvrdí, že v nich není text chyby ani posudku. (5) Porotce se každý měsíc zkouší na 6 vymyšlených kolech, z toho 3 vadných. (6) Knihovna Claude API z pravidel vypadla, kritik se nestaví.
- **Proč:** (1) nikdo nemá známkovat vlastní práci. (2) OpenRouter řadový název pro Flash Lite nemá a posudek od Gemini Flash by stál skoro tolik co celé kolo. (3) nedostupná AI nesmí zastavit měření. (5) porotce, který všechno odkývá, by nic nehlídal.
- **Co to stojí, když je to špatně:** levný porotce může vadné kolo potvrdit nebo dobré zpochybnit. Skóre to nezmění, kolo dostane jen štítek. Vypnutou verzi Gemini ukáže měsíční zkouška, kola do opravy čekají neposouzená.
- **Přehodnotit:** když porotce neprojde měsíční zkouškou (náhrada `google/gemini-3.8-flash`), nebo když OpenRouter zavede řadu pro Flash Lite.

## 2026-12-27 Nízké přemýšlení a GPT Luna jako kontrolor

- **Co:** všechny modely dostávají nízké přemýšlení (`effort: low`). Chybu od DeepSeeku kontroluje GPT Luna, Gemini Flash už nekontroluje. Kontrolor firmy, která chybu vyrobila, je až poslední v pořadí. Limity tokenů zůstávají.
- **Proč:** přemýšlení se platí jako výstup a tvoří většinu ceny. Výrobce a kontrolor od dvou firem nechávají třetí firmu volnou pro posudek kola. Při výpadku celého OpenRouteru dál vyrobí i zkontroluje chybu Google, jinak by výpadek jedné služby kolo zastavil (P7); posudek udělá jiná firma později.
- **Co to stojí, když je to špatně:** kontrolor s menším přemýšlením může přehlédnout změnu bez následku. Zachytí ji posudek kola, který vidí i výsledek testů. Úspora není změřená, ukáže ji první kolo v lednu.
- **Přehodnotit:** když kolo stojí přes 0,05 USD (pak `google/gemini-3.8-flash` se zálohou na nejnovější verzi), nebo když odpovědi končí useknuté.

## 2026-12-27 Plánovač nemá paměť (doplňuje zápis níže, mění A6, A7 a A8)

- **Co:** plánovač rozhoduje jen ze stavu na GitHubu. `status.json` proto nese čas zápisu a u kola commit repa QA Suite. Díl `n8n/` v repu není, pravidla A6 a A7 platí pro plánovač a pro token stránky. Job plánovače má `actions: write`.
- **Proč:** paměť by šla ztratit a mohla by se rozejít se skutečností. Čas zápisu pozná neznámou útratu i tehdy, když běh Status skončil chybou jen kvůli zápisu na stránku.
- **Co to stojí, když je to špatně:** po výpadku se kolo opakuje až při další noční kontrole, ne do 2 hodin. Při rozdílu hodin mezi stroji nad 1 minutu plánovač počká na nový Status.
- **Přehodnotit:** po prvních 5 kolech spuštěných plánovačem.

## 2026-12-27 Kola spouští GitHub Actions a posuzuje je nezávislá AI (Tomáš schválil)

- **Co:** (1) kola spouští plánované workflow v soukromém repu, ne n8n; nahrazuje „Orchestrace přes n8n“ a plán `docs/plans/n8n/`. (2) Každé platné kolo od čísla 12 posoudí po testech AI od firmy, která v něm chybu nevyrobila ani nekontrolovala. Posudek nahrazuje ruční posouzení i měsíčního kritika (P13). (3) Sporné kolo dostane na stránce štítek a zůstane ve skóre; vyřadit ho smí jen Tomáš. (4) Modely dostanou omezené přemýšlení a chybu od DeepSeeku zkontroluje GPT Luna místo Gemini. Výrobci chyb se nemění, skóre pokračuje.
- **Proč:** cíl zadal Tomáš: kola mají běžet i se vyhodnocovat sama a levněji. Kola, zápis na stránku i hlídač už na GitHubu běží, n8n by přidalo server, tabulku a dva tokeny navíc. Automatické vyřazování sporných kol by skóre zkreslovalo nahoru, protože zpochybnit jde hlavně uniklá chyba. Návrh prošel druhým názorem (Gemini 4 Neon, 2026-12-27); od něj je volba GitHubu, porotce jiné řady a příklady, na kterých se porotce zkouší.
- **Co to stojí, když je to špatně:** GitHub smí plánovaný běh zpozdit nebo vynechat, proto dvě kontroly za noc a hlídač po 5 dnech. Levný porotce může chybu přehlédnout; hlídají to schválně vadné příklady a stránka říká, která kola posoudila AI. Chybí vlastní e-mail po každém kole.
- **Čísla:** kolo stojí průměrně 0,10 USD (kola 1 až 16), odhad po změně 0,03 až 0,05 USD i s posudkem, neověřeno. Minuty GitHubu asi 290 měsíčně při 10 kolech.
- **Přehodnotit:** když kolo v lednu stojí víc než 0,05 USD, když porotce neprojde příklady, nebo když GitHub vynechá víc kol než jedno za měsíc.

## 2026-12-28 Porotci po první zkoušce (mění zápis „Jak posuzuje nezávislá AI“)

- **Co:** (1) pravidla porotce nově říkají: najdi všechna místa, která změněný kód používají, a co mu opravdu předávají; hodnota, kterou typ nedovoluje, nenastane. (2) Za Google posuzuje Gemini 3.8 Flash místo Gemini 3.5 Flash Lite. (3) Přemýšlení porotce má vlastní nastavení `reviewEffort`: DeepSeek `high`, GPT Luna a Gemini `low`.
- **Proč:** první zkouška na GitHubu neprošla, DeepSeek a Flash Lite potvrdili i vadná kola. Opakování ukázalo, že GPT Luna prošla náhodou: totéž vadné kolo potvrdila ve 2 pokusech ze 3. GPT Luna i Flash Lite přitom počítaly s hodnotou, kterou kód nikde nepředává. Po doplnění pravidel mají všichni tři 30 správných odpovědí z 30: 6 stálých příkladů a 4 nové, podle kterých se pravidla nepsala, každý třikrát. Flash Lite chyboval i s novými pravidly a s `high` stál za příklad víc než Gemini 3.8 Flash s `low`.
- **Co to stojí, když je to špatně:** příklady jsou krátké, skutečná oblast má až 30 000 tokenů a porotce se v ní může splést častěji. Měsíční zkouška pustí každý příklad jen jednou, náhodný úspěch tedy nepozná. Posudek největší oblasti od Gemini bude stát asi 0,025 USD (odhad z ceníku).
- **Čísla (změřeno 2026-12-28, ceny zapsané na Tomášův pokyn):** jeden posudek krátkého příkladu stál v průměru: GPT Luna `low` 0,0002 USD, DeepSeek `high` 0,0011, Gemini 3.8 Flash `low` 0,0017, Gemini 3.5 Flash Lite `low` 0,0008 a `high` 0,004 až 0,008. Celá zkouška porotců na GitHubu 0,0126 USD (ještě s Flash Lite), zkouška všech modelů ve výrobě a kontrole 0,0169. Ladění porotců, které schválil Tomáš, 0,31 USD za 184 posudků; polovinu z toho stál Flash Lite. Posudky skutečných kol 12 až 16 stály 2026-12-29 dohromady 0,015 USD, v průměru 0,003.
- **Přehodnotit:** když kolo i s posudkem stojí přes 0,05 USD, když měsíční zkouška neprojde, nebo když kola zůstávají bez posudku kvůli useknuté odpovědi (`reviewTokens`).
