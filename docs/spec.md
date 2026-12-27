# booking-qa-evaluator: zadání

Stav: schváleno Tomášem 2026-12-16. Co řekl zadavatel výslovně, je označeno **(Tomáš)**; ostatní rozhodl Claude a jde to změnit.

Slepota: tento soubor neobsahuje konkrétní chyby, témata chyb ani prompty generátoru a nesmí je obsahovat nikdy.

## 1. Pro koho

- **Malá softwarová firma (posluchač dema):** vidí testování, AI a automatizaci jako jeden funkční výrobek **(Tomáš 2026-12-12)**.
- Tomáš čte výsledky v e-mailu a na veřejné stránce na počítači nebo telefonu. Detail kola je jen v reportu v soukromém repu; Tomáš ho otevírá jen po skončení kola, konkrétní chyby ideálně nečte vůbec **(Tomáš)**.

## 2. Co má umět

- **P1** Kolo měření spouští plánované workflow na GitHubu: samo jednou za 3 dny a na pokyn tlačítkem „Run workflow“ **(Tomáš: jádro jednou za 3 dny; GitHub místo n8n Tomáš 2026-12-27)**.
- **P2** Před vložením chyby pustí jádro sady booking-qa-suite (`@core`) na nezměněné kopii aplikace massage-booking. Bez zeleného čistého běhu kolo nemá výsledek.
- **P3** Přes OpenRouter (prostředník k modelům různých firem) střídavě jedním ze dvou modelů, Gemini Flash a DeepSeek Flash, vždy v nejnovější verzi **(Tomáš 2026-12-19)**, vyrobí do kopie aplikace jednu novou chybu v jedné oblasti aplikace. Žádný z modelů není Claude, protože ten píše testy sady a chyby by sdílely jeho slepá místa **(Tomáš 2026-12-18)**. Modely se střídají tak, aby každá oblast dostala oba. Když některý neodpoví, zastoupí ho záložní model; když nejde celý OpenRouter, chybu vyrobí i zkontroluje Google přímo přes Gemini API **(Tomáš 2026-12-19)**. Oblast je jen taková, kterou testy jádra sady (`@core`) opravdu pokrývají; chyba mimo jádro by měření nic nedala **(Tomáš 2026-12-18)**. Oblastí je aspoň 8 a jejich seznam je veřejný. Oblast nové chyby se liší od oblastí posledních 5 použitých chyb (R14; neplatné pokusy se nepočítají); šestá se smí opakovat, ale nemusí. Je to minimum, víc střídání je v pořádku **(Tomáš)**. Konkrétní chybu v oblasti vymyslí až model během kola; žádný seznam témat předem nesestavuje Tomáš ani Claude na PC. Generátor dostane jen oblast a otisky a zdůvodnění dřívějších chyb, aby žádnou nezopakoval ani jinými slovy **(Tomáš)**. Chyba musí být praktická, taková, jaká se v rezervačním systému opravdu může stát, ne náhodný zásah. Generátor ke každé napíše zdůvodnění ve tvaru: co změnil, v jaké situaci by to uživatel narazil (kdo, co dělá) a co by se mu stalo **(Tomáš)**. Zdůvodnění je jen v reportu v soukromém repu.
- **P4** Ověří, že chyba je platná: aplikace se s ní sestaví a spustí, změna nemění jen komentáře nebo mezery a chyba má úplné zdůvodnění (změna, situace, důsledek). Neplatnou chybu zahodí a zkusí novou, v jednom kole nejvýš 3 pokusy. Pak je kolo „neplatné“. Když model neodpoví (odmítne, vypadne, pošle nečitelnou odpověď), pokus se nepočítá a zeptá se další model; když neodpoví žádný, kolo se odloží a zkusí znovu (P7) **(Tomáš 2026-12-19)**.
- **P5** Pustí jádro sady na kopii s chybou a vyhodnotí ji. Chyba je chycená, když aspoň jeden test prošel na čisté kopii a spadl na kopii s chybou.
- **P6** Každé kolo skončí jedním stavem: chyceno, nechyceno, neplatné, selhání prostředí, pád testu na čisté kopii, nesestavení aplikace.
- **P7** Obranné kroky: plánovač kontroluje stav dvakrát za noc. Kolo, které kvůli výpadku skončilo dřív, než začaly testy, zopakuje při další kontrole, nejvýš 3 pokusy celkem, pak počká na další termín. Výpadek jediné služby AI (OpenRouter, Google, DeepSeek nebo OpenAI) kolo nezastaví vůbec **(Tomáš 2026-12-19)**. Když GitHub kontrolu vynechá, kolo spustí další. Pád testu neopakuje nikdy. Běh delší než 5 hodin plánovač vypne a GitHub pošle e-mail **(5 hodin Tomáš 2026-12-21)**. Když 5 dní nepřibylo kolo na stránce, ohlásí to hlídač ve veřejném repu. Původní opakování do 2 hodin přes n8n nahrazeno 2026-12-27.
- **P8** E-mail chodí, jen když je potřeba zásah: GitHub ho pošle o běhu, který skončil chybou (kolo, vypnutý plánovač, nepovedený zápis na stránku, hlídač). Výsledek úspěšného kola je na veřejné stránce. Vypnutý plánovač a hlídač na stránce běhu napíšou, ve které složce otevřít okno Claude Code a jaký hotový text tam napsat (bez obsahu chyby) **(Tomáš 2026-12-17; místo vlastního e-mailu po každém kole od 2026-12-27)**.
- **P9** Detail kola (chyba, padlé testy, report) uloží jen do soukromého repa. Do veřejného výstupu jde jen souhrn bez obsahu chyby.
- **P10** Veřejná stránka s historií kol a skóre (chycené / platná kola). U kola je vidět verze sady (datum); konkrétní chyba tam není **(Tomáš)**. Oblast aplikace u kola původně být měla, od 2026-12-20 na stránce není (`docs/decisions.md`, „Oblast kola na stránce není“) **(Tomáš)**. Skóre se ukazuje až od 10 platných kol, do té doby „sbíráme data“ **(Tomáš, 2026-12-18 změněno z 5 na 10)**. README smí po 5 platných kolech uvést průběžný počet s poznámkou, že je to málo na závěr o kvalitě testů **(Tomáš 2026-12-20)**. Skóre se píše počtem, ne procenty, a říká, že měří jádro sady, např. „jádro sady chytilo 7 z 10 chyb (období)“ **(Tomáš 2026-12-18)**. Vadné kolo může Tomáš ručně vyřadit ze skóre na GitHubu dřív, než se skóre poprvé ukáže; na stránce zůstane jako „zpochybněné“ **(Tomáš 2026-12-19)**.
- **P11** Veřejné repo s kódem a README, které vysvětlí, jak měření funguje a proč je slepé, včetně toho, že slepota stojí na pravidlech pro agenty sady, ne na oddělených účtech **(Tomáš: portfolio na GitHubu)**. Stránka i README se veřejně jmenují „Experiment – měření kvality automatických testů“ **(Tomáš)**.
- **P12** Hlídá strop útraty za AI API (OpenRouter, záložní Gemini API, později i kritik) (5 USD měsíčně) a minuty GitHubu soukromého repa kol (1 000 minut měsíčně, přepočítat po změření prvního kola). Kolo, které by strop překročilo, se nespustí; e-mail o tom nechodí, po 5 dnech bez kola se ozve hlídač.
- **P13** Odloženo (Tomáš 2026-12-18): do prvních 10 ostrých kol se jede bez kritika a Tomáš místo něj ručně přečte náhodný vzorek kol; o kritikovi a jeho modelu se rozhodne potom. Původní znění: Jednou za měsíc AI kritik přes Claude API (v GitHub Actions soukromého repa, ne v n8n) projde všechna kola měsíce a označí podezřelé verdikty (např. změna, která chování nezměnila, nebo test spadl z jiného důvodu). Kritik hodnotí i to, jestli je chyba praktická, sedí se zdůvodněním a není věcně stejná jako dřívější chyba napsaná jinak. Zpráva kritika leží v soukromém repu, e-mail Tomášovi obsahuje jen počet a čísla podezřelých kol **(Tomáš)**. O každém označeném kole rozhodne Tomáš: když dá kritikovi za pravdu, kolo se vyřadí ze skóre a na stránce zůstane jako „zpochybněné“; když ne, kolo platí dál **(Tomáš)**.

## 3. Podle čeho poznáme, že funguje

- **P1** Stroj: v historii běhů soukromého repa jsou za 14 dní aspoň 4 kola spuštěná plánovačem bez Tomášova zásahu. Ruční spuštění plánovače doběhne do konce.
- **P2** Stroj: test vyhodnocení dostane červený čistý běh a výsledek kola nesmí být chyceno ani nechyceno (pravidlo R1).
- **P3** Stroj: v záznamech soukromého repa má každé platné kolo chybu s otiskem, který se v žádném dřívějším kole nevyskytl (R5). V žádných 6 po sobě jdoucích použitých chybách se neopakuje oblast (R10).
- **P4** Stroj: uměle podstrčená neplatná chyba (nesestaví se, prázdná změna, změna jen v komentáři, chybí zdůvodnění) skončí stavem neplatné, nejvýš po 3 pokusech. Člověk: Tomáš u prvních 5 platných kol přečte jen zdůvodnění (soubor `rationale.md` ve složce kola) a řekne, jestli jde o chyby, které by se v rezervačním systému opravdu mohly stát.
- **P5** Stroj: první platné kolo se slepou chybou je vyhodnocené automaticky. Člověk: Tomáš u tohoto kola projde připravené podklady (`review-prompt.txt`) a zdůvodnění chyby (`rationale.md`) v soukromém repu a řekne, jestli popisují stejnou chybu a jestli s verdiktem souhlasí **(Tomáš 2026-12-20)**.
- **P6** Stroj: testy vyhodnocení pokryjí všech 6 stavů.
- **P7** Stroj: při výpadku kterékoli jedné služby AI má chyba výrobce i kontrolora jiné řady. Testy se simulovaným časem: výpadek před testy se zopakuje při další kontrole nejvýš do 3 pokusů, pád testu ani jednou, dvě kontroly po sobě spustí kolo jednou, vynechanou kontrolu nahradí další a běh delší než 5 hodin plánovač vypne.
- **P8** Stroj: vypnutí plánovače skončí chybou běhu a důvodem z uzavřeného seznamu. Člověk: Tomáš z e-mailu GitHubu pozná, který běh spadl, a na jeho stránce najde větu pro Claude Code.
- **P9** Stroj: skript v GitHub Actions prohledá veřejné repo, veřejnou stránku, repo sady a logy GitHub Actions a nenajde v nich obsah žádné chyby z kol (R4). Měření vlastní e-maily neposílá, e-mail GitHubu obsah kola nezná **(Tomáš 2026-12-19; z Actions na ně skript nevidí a do knowledge-base kola nic nezapisují)**. Stroj: pokus ze session booking-qa-suite přečíst soukromé repo kol (soubory i příkazem `gh`) je zablokovaný nastavením Claude Code sady, stejně jako čtení přepisů sessions evaluatoru (R11).
- **P10** Člověk: Tomáš otevře veřejnou stránku na telefonu, vidí historii kol s verzí sady (oblasti ne, `docs/decisions.md`, „Oblast kola na stránce není“) a skóre a skóre sedí s počtem kol v soukromém repu (R6). Ručně vyřazené kolo se do skóre nepočítá (R3). Stroj: s 9 platnými koly stránka skóre neukáže, s 10 ano.
- **P11** Člověk: Tomáš podle README a stránky za 5 minut předvede cestu od e-mailu po důkaz v reportu, aniž by ukázal konkrétní chybu.
- **P12** Stroj: test s vyčerpaným stropem USD a test s vyčerpanými minutami kolo nespustí (R7).
- **P13** Stroj: kritik na zkušebních kolech s podstrčenou změnou bez vlivu na chování to kolo označí. Člověk: Tomáš u prvních dvou měsíčních zpráv otevře označená kola a řekne, jestli kritik měl pravdu.

## 4. Mimo rozsah

- Srovnání se 45 původními E2E testy aplikace na stejných chybách (odloženo do druhé verze) **(Tomáš)**.
- Víc chyb v jednom kole. Jedno kolo = jedna chyba, jinak nejde poznat, kterou test chytil **(Tomáš)**.
- Opravy aplikace nebo sady. Evaluator jen měří, nic neopravuje, nepushuje do jiných rep a nic nenasazuje **(Tomáš)**.
- Celá sada (861 testů) v každém kole. Pouští se jen jádro **(Tomáš, rozhodnuto v booking-qa-suite 2026-12-14)**.
- Opakování nechycené chyby po čase, aby se ukázalo, že se sada poučila. Potřebovalo by to automatizaci, která navrhne opravu sady, a měření by přestalo být slepé. Možné ve druhé verzi **(Tomáš)**.
- Úprava sady pro běh na Linuxu. Udělá ji booking-qa-suite, evaluator sadu jen stáhne a pustí **(Tomáš)**.

## 5. Rozhodne potichu

Každý bod: návrh Clauda → odpověď Tomáše (ano / jinak: … / je mi jedno).

1. Kolo běží v noci kolem 3:00 našeho času, aby e-mail čekal ráno. → je mi jedno
2. E-mail chodí po každém kole, i když je výsledek v pořádku (při jednom kole za 3 dny je to asi 10 e-mailů měsíčně). → ano; změněno 2026-12-27 (Tomáš): e-mail jen při chybě, výsledek je na stránce (P8)
3. Na veřejné stránce je u kola datum, stav, chyceno / nechyceno. → jinak: i oblast aplikace, aby bylo vidět, že se mění; oblast se nesmí opakovat v 5 kolech po sobě (P3, R10). Změněno 2026-12-20 (Tomáš): oblast na stránce není, důvod v `docs/decisions.md`, „Oblast kola na stránce není“; střídání oblastí (R10) platí dál.
4. Neplatná kola a selhání prostředí jsou na veřejné stránce vidět jako „neplatné“. Do skóre se nepočítají. → ano (případně nemusí být vidět vůbec)
5. Když spadne čistý běh, kolo se nekoná a další plánované kolo proběhne normálně. → ano, e-mail řekne, co se stalo (P8)
6. Jazyk veřejné stránky a README. → jinak: česky
7. Skóre se počítá z prvního kola s každou chybou. Odhalená chyba se už nikdy nepoužije, i kdyby se sada mezitím zlepšila. → ano: každá chyba je jedinečná a měří kvalitu sady **(Tomáš)**
8. Tomáš konkrétní chyby nečte, nanejvýš celý report po skončení kola, a do sady je agentům nepřenáší. → ano (Tomáš: ideálně je nebude číst vůbec)
9. Kolo, u kterého Tomáš dá kritikovi za pravdu, se vyřadí ze skóre a na stránce zůstane jako „zpochybněné“. → ano
10. U kola je verze sady (datum) a skóre se ukazuje až od 5 platných kol. → ano; 2026-12-18 změněno na 10 kol (P10)
11. Rozhodnutí o kole, které označil kritik, zapíše Tomáš sám v prohlížeči na GitHubu v soukromém repu zaškrtnutím, bez Clauda na PC, aby ten konkrétní chyby neviděl. → ano, zaškrtávátka „souhlasím“ / „nesouhlasím“ a nepovinná věta **(Tomáš)**. Kritik u každého označeného kola napíše srozumitelné vysvětlení (co se změnilo, proč je verdikt podezřelý, co doporučuje); třetí volba „nevím, řiď se doporučením kritika“ → ano **(Tomáš)**
12. Po zastavení celého měření (únik v logu, chyba nastavení, 3 neplatná kola, dlouhý běh) ho Tomáš znovu rozběhne na GitHubu na stránce workflow Plan round tlačítky „Enable workflow“ a „Run workflow“; plán pak pokračuje sám. Na stropu se plánovač nevypíná, jen počká na nový měsíc. → ano **(Tomáš; GitHub místo n8n 2026-12-27)**

### Část 2: generátor (schváleno Tomášem 2026-12-19)

13. Oblasti se na stránce a v e-mailu jmenují česky a tak, aby jim rozuměl i člověk mimo IT. Seznam 13 oblastí podle user stories s testy jádra: Výběr služby a místa, Volné časy a pauzy, Lhůty pro rezervaci, Odeslání rezervace a limit na telefon, Přihlášení a oprávnění, Přehled a potvrzování rezervací, Hromadné rušení dnů, Ruční zápis, Blokování hodin a dnů, Správa služeb, Rozvrh a nastavení, Klienti a poznámky, Záznam změn (třináctou přidal Tomáš 2026-12-19). Některé se při stavbě můžou sloučit. Kdyby jich vyšlo méně než 8, rozhodne Tomáš (sekce 8). Všechny oblasti se střídají rovnoměrně (R20). → ano **(Tomáš 2026-12-19)**
14. Obtížnost: chyba vznikne při představitelné běžné úpravě, má konkrétní následek pro uživatele a aplikace s ní jinak funguje. Není schválně schovaná. Patří sem i chyby v oprávněních a úniku dat. Obtížnost neumí ověřit stroj, posuzuje ji Tomáš při zkoušce modelu (bod 15) a u prvních 5 platných kol (P4). → ano **(Tomáš 2026-12-19)**
15. Oba modely projdou zkouškou: každý vyrobí 5 zkušebních chyb v 5 stejných oblastech, na každou má jeden pokus. Tomáš přečte v soukromém repu jen jejich zdůvodnění, zamíchaná a bez jmen modelů, a u každého řekne, jestli se to v rezervačním systému může stát a jestli to má následek pro uživatele. Model projde, když vyhoví aspoň 4 z 5 (neplatná chyba je neúspěch). Neprojde-li Gemini Flash, zkusí se dražší řada Gemini; neprojde-li DeepSeek, chyby nevyrábí a jen kontroluje (bod 17). Když neprojde žádný, ostré měření nezačne. Zkouška pozná nepoužitelný model, ne malý rozdíl mezi modely. → ano **(Tomáš 2026-12-19; dva modely místo jednoho téhož dne)**
16. Chyba, kterou čekání nespraví (neplatné klíče obou služeb, v aplikaci chybí soubor z oblasti), se neopakuje 2 hodiny: celé měření se hned zastaví a Tomáš dostane jeden e-mail „chyba nastavení“ s tím, co udělat. Znovu ho rozběhne tlačítkem (bod 12). Na stránce se takové kolo neukáže. Vadný klíč jen jedné služby měření nezastaví, kolo doběhne druhou cestou a Tomáš se to dozví e-mailem. → ano **(Tomáš 2026-12-19)**
17. Před použitím chyby se samostatným dotazem na model jiné řady (nikdy ne na tu, která ji vyrobila, ani jinou cestou) ověří, že změna opravdu způsobí to, co slibuje zdůvodnění. Když ne, chyba je neplatná a jiného modelu se už nikdo neptá. Když druhý hlavní model neodpoví, kontroluje GPT Terra; jen když neodpoví ani ona, kontroluje Gemini Pro přímo přes Gemini API, takže při výpadku OpenRouteru vyrobí i zkontroluje chybu Google. Důvod: změna, která nic nepokazí, by se počítala jako nechycená a neprávem zhoršila skóre. Kontrola proběhne před testy, takže výsledek kola neovlivní; spolehlivá na 100 % není. → ano **(Tomáš 2026-12-19)**
18. Chyby vyrábějí od prvního ostrého kola dva modely a skóre je jedno společné **(Tomáš 2026-12-19)**. Gemini Flash přímo přes Gemini API je záloha téže řady, počítá se ve střídání dohromady s ní. Model je určený řadou, ne verzí: novou verzi téže řady měření použije samo, bez nové zkoušky, a skóre běží dál **(Tomáš 2026-12-19)**. Stará verze, kterou dodavatel vypne, proto měření nezastaví; verze dražší než strop v `config/models.json` se nepoužije a odpoví předchozí (jen přes OpenRouter; Gemini API strop na volání nemá, hlídá ho limit projektu u Googlu). Jinou řadu nebo firmu jde přidat později a ta projde zkouškou jako v bodě 15. U každého kola je v záznamu řada i přesná verze. Nesmí to být Claude (P3). Pokyn generátoru a zdůvodnění dřívějších chyb smějí jen k poskytovatelům, kteří na nich netrénují a neukládají je (výjimka: Google, OpenAI a OpenRouter u jejich modelů smějí text uložit, jen kvůli kontrole zneužití; OpenAI **(Tomáš 2026-12-20)**), DeepSeek jen u amerických poskytovatelů, nikdy u firmy DeepSeek **(Tomáš 2026-12-19, výjimka jen pro tento projekt)**.

## 6. Pravidla, která platí vždy

| # | Pravidlo | Test |
|---|---|---|
| R1 | Kolo bez zeleného čistého běhu nemá výsledek chyceno ani nechyceno. | `round-without-green-baseline-has-no-verdict` |
| R2 | Chyceno platí, právě když aspoň jeden test prošel na čisté kopii a spadl na kopii s chybou. Test, který spadl na obou, se nepočítá. | `verdict-caught-requires-pass-then-fail` |
| R3 | Neplatné kolo, selhání prostředí, nesestavení a zpochybněné kolo se nezapočítají do skóre. | `non-valid-rounds-excluded-from-score` |
| R4 | Veřejné výstupy (veřejné repo, stránka, e-mail, log GitHub Actions) neobsahují změnu kódu ani popis chyby. | `public-outputs-have-no-mutant-details` |
| R5 | Žádná chyba se nepoužije dvakrát. Dvě chyby jsou stejné, když mají stejnou změnu kódu bez ohledu na mezery, odsazení a čísla řádků. | `mutant-fingerprint-never-reused` |
| R6 | Skóre na stránce = počet chycených / počet platných nezpochybněných kol podle záznamů v soukromém repu; při méně než 10 takových kolech se skóre neukazuje. | `published-score-matches-round-records` |
| R7 | Kolo se nespustí, když by útrata za AI API nebo minuty GitHubu v měsíci přesáhly strop. | `budget-cap-blocks-round` |
| R8 | Pád testu se nikdy automaticky neopakuje. Kolo, které skončilo dřív, než začaly testy, se smí opakovat, nejvýš 3 pokusy celkem a jeden na každou kontrolu plánovače. Chyba nastavení se neopakuje (R18). | `retry-only-infra-and-api` |
| R9 | Evaluator nemá právo zápisu do repa sady ani aplikace. | `no-write-access-to-other-repos` |
| R10 | Oblast nové chyby se liší od oblastí posledních 5 použitých chyb (R14); neplatné pokusy se nepočítají. | `area-not-repeated-within-five-rounds` |
| R11 | Pravidla Claude Code sady blokují známé cesty ke složce evaluatoru, k přepisům jeho sessions a k soukromému repu kol (soubory, `gh`, `git clone`). Úplná ochrana to není; README to přizná jako mez. Sessions evaluatoru nikdy neotevírají obsah ostrých kol. | `suite-session-cannot-read-evaluator` |
| R12 | Chyba bez úplného zdůvodnění (změna, situace, důsledek) je neplatná. | `mutant-without-rationale-is-invalid` |
| R13 | Ze soukromého repa jde ven jen číslo, stav a útrata kola a časy jeho běhu; obsah chyby, její zdůvodnění ani posudek nikdy. | `tests/publish-input.test.js` |

### Část 2: generátor (schváleno Tomášem 2026-12-19)

| # | Pravidlo | Test |
|---|---|---|
| R14 | Každá rozpoznatelná chyba, kterou generátor vyrobil (použitá, zahozená, nepoužitá i ze zkoušení), zůstane zapsaná a žádné jiné kolo ji nepoužije. Do střídání oblastí (R10, R20) se za ostré kolo počítá jen oblast použité chyby, zkoušky se nepočítají. | `every-generated-mutant-is-recorded` |
| R15 | Když kolo spadne před prvním testem, jeho opakování zachová oblast, vyrobené chyby i počet vyčerpaných pokusů. Odmítnutou chybu znovu nepoužije; nejvýš 3 pokusy platí pro celé kolo, ne pro každé opakování. | `retry-reuses-prepared-mutant` |
| R16 | Chyba mění jen tu část aplikace, která patří do vybrané oblasti. Každá oblast má vyjmenované části aplikace a testy jádra, které ji pokrývají; celý soubor nestačí, když ho sdílí víc oblastí. | `mutant-stays-in-area` |
| R17 | Kolo neskončí jako „neplatné“, dokud se neověří, že se sestaví aplikace bez chyby. Když se nesestaví, je to vždy „nesestavení aplikace“. | `broken-baseline-is-not-invalid` |
| R18 | Chyba nastavení (bod 16 sekce 5) se neopakuje a zastaví měření; opakuje se jen výpadek (R8). Vadný klíč jedné služby není chyba nastavení kola, dokud funguje jiná cesta: modely té služby se přeskočí a důvod se zapíše. | `config-error-is-not-retried` |
| R19 | Útrata za generátor se zapíše i u kola, které skončí selháním, a do měsíčního stropu se počítají i zkoušky, zahozené chyby a opakování. Když skutečnou útratu nejde zjistit, počítá se nejvyšší možná; volání odmítnuté kódem 429 nebo 503 se podle dokumentace služeb neúčtuje a počítá se za nulu. | `generator-cost-always-recorded` |
| R20 | Z oblastí, které dovolí R10, se vybere ta, která byla použita nejméněkrát; při shodě rozhodne los. | `areas-are-balanced` |
| R21 | Pro chyby ze zkoušení generátoru platí stejná slepota jako pro ostrá kola: sessions Claude Code je nečtou a v logu nejsou. Jediná výjimka je veřejná zkušební chyba z části 1. | `generator-trials-are-blind` |

## 7. Agent

Automatizace běží bez Tomáše: plánovač v GitHub Actions podle plánu spouští kola, AI kroky volají API v GitHub Actions (generátor chyb přes OpenRouter, záložně přes Gemini API, měsíční kritik zatím Claude API, rozhodne se v části 5) soukromého repa kol. Obsah chyby ani posudek nikdy neopustí soukromé repo (R13).

1. **Co dělá sám:** spustí kolo, vyrobí a ověří chybu, pustí testy, vyhodnotí, zapíše detail do soukromého repa a souhrn na veřejnou stránku. → ano **(Tomáš)**
2. **Kdy se spouští:** podle plánu jednou za 3 dny v noci a na pokyn tlačítkem „Run workflow“ na GitHubu. → ano **(Tomáš)**
3. **Co mu Tomáš svěří:** čtení veřejných rep sady a aplikace, zápis do soukromého repa výsledků a do veřejné stránky, klíč k OpenRouteru a záložní klíč ke Gemini API, oba se stropem (později i klíč kritika, také se stropem). Osobní údaje žádné, aplikace běží s testovacími daty. → ano **(Tomáš)**
4. **Kde se zastaví a čeká na Tomáše:** běžné kolo bez schvalování. Kolo s červeným čistým během skončí e-mailem a další plánované kolo proběhne normálně (bod 5 sekce 5). Celé měření se zastaví a čeká na Tomáše při nálezu v logu, po třetím neplatném kole za sebou, při chybě nastavení (bod 16 sekce 5) a při běhu delším než 5 hodin. Na vyčerpaném stropu počká na nový měsíc. → ano **(Tomáš)**, sjednoceno s bodem 5 sekce 5
5. **Co nesmí nikdy:** pushnout do jiného repa, nasadit cokoli, dát konkrétní chybu do veřejného výstupu, opakovat pád testu, překročit strop. → ano **(Tomáš)**
6. **Co smí poslat ven a komu:** e-mail od GitHubu o padlém běhu; souhrn kola (datum, oblast, verze sady, stav, chyceno / nechyceno, skóre) na veřejnou stránku **automaticky bez schválení**. → ano **(Tomáš)**. Oblast stránka od 2026-12-20 neukazuje (`docs/decisions.md`, „Oblast kola na stránce není“).
7. **Z čeho se platí a kolik:** OpenRouter, záložní Gemini API jen při výpadku, strop 5 USD měsíčně dohromady i s pozdějším kritikem **(Tomáš)** (odhad skutečné útraty 1 až 3 USD; změří zkouška modelů). Druhá pojistka je měsíční limit přímo na klíči OpenRouteru (u Gemini API limit útraty projektu, u kritika limit v Claude Console). Minuty GitHubu soukromého repa kol nejvýš 1 000 měsíčně z bezplatných asi 2 000; v něm běží oba běhy jádra každého kola, takže se počítají. Na stropu se další kola nespustí. → ano **(Tomáš)**
8. **Co při chybě:** vadné kolo se ukončí se stavem a e-mailem, další plánované kolo proběhne normálně. Celé měření se zastaví jen v případech z bodu 4. Výpadek před testy plánovač zopakuje při další kontrole (P7). → ano, s podmínkou krátkých výpadků **(Tomáš)**
9. **Jak Tomáš pozná, že pracuje dobře:** výsledek každého kola na veřejné stránce. Jednou za měsíc AI kritik projde všechna kola měsíce a označí podezřelá (P13); Tomáš otevře jen jejich reporty a řekne, jestli s verdiktem souhlasí. → ano **(Tomáš)**; do prvních 10 ostrých kol místo kritika Tomáš ručně čte náhodný vzorek kol (2026-12-18)
10. **Koho může chyba poškodit:** důvěryhodnost projektu: nepravdivé skóre na veřejné stránce, únik chyb (konec slepoty), přečerpání peněz. Nikoho dalšího, nic se nenasazuje. Veřejně se projekt prezentuje jako experiment, aby skóre nikdo nebral jako hotový produkt. → ano **(Tomáš)**
11. **Vypínač:** „Disable workflow“ u workflow Plan round na GitHubu. Záložně vypnutí klíčů v OpenRouteru a u Googlu. → ano **(Tomáš)**

## 8. Otevřené otázky

- **Minuty GitHubu:** změřeno 2026-12-18: příprava 1,8 minuty, jeden běh jádra asi 6 minut, takže kolo (čistý běh a běh s chybou) asi 14 minut bez generátoru a 10 kol měsíčně asi 140 minut. Strop 1 000 minut má velkou rezervu; potvrzeno prvním celým kolem 2026-12-19: 13,3 minuty měření, tři joby po zaokrouhlení na celé minuty 16 minut, tedy asi 160 minut za 10 kol (bez generátoru). Od kola 4 (2026-12-19) jsou joby čtyři: 15,6 minuty měření, po zaokrouhlení 19 minut, asi 190 minut za 10 kol. S generátorem je jobů pět: kolo nanečisto č. 1 (2026-12-20) vyšlo po zaokrouhlení na 22 minut, asi 220 minut za 10 kol. Kola (čistý běh i běh s chybou) běží v soukromém repu a minuty se počítají; vlastní běhy sady při pushi běží ve veřejném repu sady, kde se podle dokumentace GitHubu nepočítají (ověřit při stavbě) **(Tomáš: „ještě uděláme výpočet“)**.
- **Cena kola:** kolo nanečisto č. 1 (2026-12-20) stálo 0,435 USD za tři chyby s kontrolou, všechny od Gemini Flash, dražšího z obou výrobců. Kolo s DeepSeek Flash by podle zkoušky modelů stálo asi 0,10 USD. Ostrá kola oba střídají, odhad je tedy asi 2,7 USD za 10 kol. Od téhož dne kolo vyrábí jen jednu chybu (`docs/decisions.md`, „Jedna chyba na kolo“), odhad je asi 0,9 USD za 10 kol. Skutečnost: ostrá kola 1 až 10 (2026-12-20) stála dohromady 0,94 USD, kolo průměrně 0,09 USD a 18 minut (`site/data/rounds.json`).
- **Jádro a síla měření:** zkušební chybu z prosince chytil jen test mimo jádro. Skóre tedy měří jádro, ne celou sadu, a README to musí říct. Přehodnotit po prvních 10 platných kolech.
- **Ekvivalentní chyby:** změna, která chování aplikace nezmění, projde kontrolou platnosti (P4) a bude nechycená neprávem. V první verzi známá mez, na stránce s poznámkou; podezřelá kola hledá kritik (P13).
- **Zkoušení při stavbě:** generátor se při stavbě zkouší jen na zkušebních chybách v oddělené zkušební kopii; ostrá kola žádnou z nich nepoužijí.
- **Seznam oblastí:** aspoň 8 oblastí aplikace určí Claude při stavbě z user stories a z toho, co testy `@core` pokrývají; seznam je veřejný (je vidět na stránce). Když jádro pokrývá méně než 8 oblastí, rozhodne Tomáš (rozšířit jádro v sadě, nebo méně oblastí); méně než 6 nejde, protože R10 chce 6 různých oblastí za sebou.
- **Jiná řada nebo firma v generátoru (bod 18 sekce 5), rozhodne se, až nastane:** chyby od různých modelů můžou být různě těžké. Návrh: když řada přibude nebo se vymění po začátku ostrých kol, skóre se počítá od nuly a staré zůstane na stránce s obdobím a názvy modelů. Pro první dva modely ani pro jejich nové verze to neplatí.
