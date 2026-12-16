# booking-qa-evaluator: zadání

Stav: 2026-12-16, návrh ke schválení. Co řekl zadavatel výslovně, je označeno **(Tomáš)**; ostatní rozhodl Claude a jde to změnit. Čeká: kontrola kritikem a schválení.

Slepota: tento soubor neobsahuje konkrétní chyby, témata chyb ani prompty generátoru a nesmí je obsahovat nikdy.

## 1. Pro koho

- **Tomáš jako uchazeč o práci (hlavní):** veřejné repo na GitHubu jako portfolio. Na pohovoru o něm Tomáš mluví: jak funguje, proč je postavené takhle a co ukazuje o testech **(Tomáš)**.
- **Malá softwarová firma (posluchač dema):** vidí testování, AI a automatizaci jako jeden funkční výrobek **(Tomáš 2026-12-12)**.
- Tomáš čte výsledky v e-mailu a na veřejné stránce na počítači nebo telefonu. Detail kola je jen v reportu v soukromém repu; Tomáš ho otevírá jen po skončení kola, konkrétní chyby ideálně nečte vůbec **(Tomáš)**.

## 2. Co má umět

- **P1** Kolo měření spouští n8n na Tomášově serveru: samo jednou za 3 dny a na pokyn tlačítkem **(Tomáš: n8n je hlavní, jádro jednou za 3 dny)**.
- **P2** Před vložením chyby pustí jádro sady booking-qa-suite (`@core`) na nezměněné kopii aplikace massage-booking. Bez zeleného čistého běhu kolo nemá výsledek.
- **P3** Přes Claude API vyrobí do kopie aplikace jednu novou chybu na téma vybrané náhodně z tajného seznamu témat. Témata leží jen v tajných hodnotách soukromého repa na GitHubu **(Tomáš)**. Každé téma patří do jedné oblasti aplikace (oblastí je aspoň 6). Oblast nesmí být stejná jako u kterékoli z posledních 5 chyb; šestá se smí opakovat, ale nemusí. Je to minimum, víc střídání je v pořádku **(Tomáš)**.
- **P4** Ověří, že chyba je platná: aplikace se s ní sestaví a spustí a změna není prázdná ani kosmetická. Neplatnou chybu zahodí a zkusí novou, v jednom kole nejvýš 3 pokusy. Pak je kolo „neplatné“.
- **P5** Pustí jádro sady na kopii s chybou a vyhodnotí ji. Chyba je chycená, když aspoň jeden test prošel na čisté kopii a spadl na kopii s chybou.
- **P6** Každé kolo skončí jedním stavem: chyceno, nechyceno, neplatné, selhání prostředí, pád testu na čisté kopii, nesestavení aplikace.
- **P7** Obranné kroky v n8n: celé kolo přečká krátké výpadky n8n, GitHubu i Claude API. Selhání prostředí a volání API opakuje s prodlužující se pauzou; e-mail o chybě pošle, až když chyba trvá i po nich **(Tomáš)**. Když n8n v plánovanou dobu neběží, kolo proběhne po jeho návratu. Pád testu neopakuje nikdy. Když se kolo do stanovené doby neozve, ohlásí to hlídač.
- **P8** Po každém kole pošle Tomášovi e-mail s výsledkem a odkazem na report. Selhání prostředí, pád testu a výsledek měření mají každý jiný předmět. Když se kolo nekoná nebo skončí chybou, e-mail jednou větou řekne, co se stalo **(Tomáš)**.
- **P9** Detail kola (chyba, padlé testy, report) uloží jen do soukromého repa. Do veřejného výstupu jde jen souhrn bez obsahu chyby.
- **P10** Veřejná stránka s historií kol a skóre (chycené / platná kola). U kola je vidět oblast aplikace, aby bylo poznat, že se chyby střídají; konkrétní chyba ani téma tam nejsou **(Tomáš)**.
- **P11** Veřejné repo s kódem, exportem workflow z n8n a README, které vysvětlí, jak měření funguje a proč je slepé **(Tomáš: portfolio na GitHubu)**. Stránka i README se veřejně jmenují „Experiment – měření kvality automatických testů“ **(Tomáš)**.
- **P12** Hlídá strop útraty za Claude API a minuty GitHubu. Kolo, které by strop překročilo, se nespustí a Tomáš dostane e-mail.
- **P13** Jednou za měsíc AI kritik přes Claude API projde všechna kola měsíce a označí podezřelé verdikty (např. změna, která chování nezměnila, nebo test spadl z jiného důvodu). Zpráva kritika leží v soukromém repu, e-mail Tomášovi obsahuje jen počet a čísla podezřelých kol **(Tomáš)**.

## 3. Podle čeho poznáme, že funguje

- **P1** Stroj: v historii běhů n8n jsou za 14 dní aspoň 4 kola spuštěná plánem bez Tomášova zásahu. Ruční spuštění tlačítkem doběhne do konce.
- **P2** Stroj: test vyhodnocení dostane červený čistý běh a výsledek kola nesmí být chyceno ani nechyceno (pravidlo R1).
- **P3** Stroj: v záznamech soukromého repa má každé platné kolo chybu s otiskem, který se v žádném dřívějším kole nevyskytl (R5). V žádných 5 po sobě jdoucích kolech se neopakuje oblast (R10).
- **P4** Stroj: uměle podstrčená neplatná chyba (nesestaví se, prázdná změna) skončí stavem neplatné, nejvýš po 3 pokusech.
- **P5** Stroj: první platné kolo se slepou chybou je vyhodnocené automaticky. Člověk: Tomáš u tohoto kola projde celý report v soukromém repu a řekne, jestli s verdiktem souhlasí.
- **P6** Stroj: testy vyhodnocení pokryjí všech 6 stavů.
- **P7** Stroj: uměle vyvolaný krátký výpadek (GitHub nebo Claude API chvíli neodpovídá) kolo přečká bez e-mailu; trvalé selhání prostředí skončí po vyčerpání opakování e-mailem. Kolo naplánované v době, kdy n8n neběželo, proběhne po jeho návratu. Uměle vyvolaný pád testu se nezopakuje ani jednou. Kolo, které se neozve, ohlásí hlídač.
- **P8** Člověk: Tomáš dostane tři různé e-maily (selhání prostředí, pád testu, výsledek) a podle předmětu bez otevření pozná, o který jde.
- **P9** Stroj: skript prohledá veřejné repo, veřejnou stránku, repo sady a knowledge-base a nenajde v nich obsah žádné chyby z kol (R4).
- **P10** Člověk: Tomáš otevře veřejnou stránku na telefonu, vidí historii kol s oblastmi a skóre a skóre sedí s počtem kol v soukromém repu (R6).
- **P11** Člověk: Tomáš podle README a stránky za 5 minut předvede cestu od e-mailu po důkaz v reportu, aniž by ukázal konkrétní chybu.
- **P12** Stroj: test se stropem 0 USD kolo nespustí a pošle e-mail (R7).
- **P13** Stroj: kritik na zkušebních kolech s podstrčenou změnou bez vlivu na chování to kolo označí. Člověk: Tomáš u prvních dvou měsíčních zpráv otevře označená kola a řekne, jestli kritik měl pravdu.

## 4. Mimo rozsah

- Srovnání se 45 původními E2E testy aplikace na stejných chybách (odloženo do druhé verze) **(Tomáš)**.
- Víc chyb v jednom kole. Jedno kolo = jedna chyba, jinak nejde poznat, kterou test chytil **(Tomáš)**.
- Opravy aplikace nebo sady. Evaluator jen měří, nic neopravuje, nepushuje do jiných rep a nic nenasazuje **(Tomáš)**.
- Celá sada (861 testů) v každém kole. Pouští se jen jádro kvůli minutám GitHubu **(Tomáš, rozhodnuto v booking-qa-suite 2026-12-14)**.
- Opakování nechycené chyby po čase, aby se ukázalo, že se sada poučila. Potřebovalo by to automatizaci, která navrhne opravu sady, a měření by přestalo být slepé. Možné ve druhé verzi **(Tomáš)**.
- Úprava sady pro běh na Linuxu. Udělá ji booking-qa-suite ve svém kroku B, evaluator sadu jen stáhne a pustí **(Tomáš)**.

## 5. Rozhodne potichu

Každý bod: návrh Clauda → odpověď Tomáše (ano / jinak: … / je mi jedno).

1. Kolo běží v noci kolem 3:00 našeho času, aby e-mail čekal ráno. → je mi jedno
2. E-mail chodí po každém kole, i když je výsledek v pořádku (při jednom kole za 3 dny je to asi 10 e-mailů měsíčně). → ano
3. Na veřejné stránce je u kola datum, stav, chyceno / nechyceno. → jinak: i oblast aplikace, aby bylo vidět, že se mění; oblast se nesmí opakovat v 5 kolech po sobě (P3, R10)
4. Neplatná kola a selhání prostředí jsou na veřejné stránce vidět jako „neplatné“. Do skóre se nepočítají. → ano (případně nemusí být vidět vůbec)
5. Když spadne čistý běh, kolo se nekoná a další plánované kolo proběhne normálně. → ano, e-mail řekne, co se stalo (P8)
6. Jazyk veřejné stránky a README. → jinak: česky
7. Skóre se počítá z prvního kola s každou chybou. Odhalená chyba se už nikdy nepoužije, i kdyby se sada mezitím zlepšila. → ano: každá chyba je jedinečná a měří kvalitu sady **(Tomáš)**
8. Tomáš konkrétní chyby nečte, nanejvýš celý report po skončení kola, a do sady je agentům nepřenáší. → ano (Tomáš: ideálně je nebude číst vůbec)

## 6. Pravidla, která platí vždy

| # | Pravidlo | Test |
|---|---|---|
| R1 | Kolo bez zeleného čistého běhu nemá výsledek chyceno ani nechyceno. | `round-without-green-baseline-has-no-verdict` |
| R2 | Chyceno platí, právě když aspoň jeden test prošel na čisté kopii a spadl na kopii s chybou. Test, který spadl na obou, se nepočítá. | `verdict-caught-requires-pass-then-fail` |
| R3 | Neplatné kolo, selhání prostředí a nesestavení se nezapočítají do skóre. | `non-valid-rounds-excluded-from-score` |
| R4 | Veřejné výstupy (veřejné repo, stránka, e-mail, log GitHub Actions) neobsahují změnu kódu, popis chyby, téma ani prompt. | `public-outputs-have-no-mutant-details` |
| R5 | Žádná chyba (otisk změny) se nepoužije dvakrát. | `mutant-fingerprint-never-reused` |
| R6 | Skóre na stránce = počet chycených / počet platných kol podle záznamů v soukromém repu. | `published-score-matches-round-records` |
| R7 | Kolo se nespustí, když by útrata za Claude API v měsíci přesáhla strop. | `budget-cap-blocks-round` |
| R8 | Pád testu se nikdy automaticky neopakuje. Selhání prostředí a volání API se opakuje jen do časového limitu, pak e-mail. | `retry-only-infra-and-api` |
| R9 | Evaluator nemá právo zápisu do repa sady ani aplikace. | `no-write-access-to-other-repos` |
| R10 | Oblast nové chyby se liší od oblastí posledních 5 chyb. | `area-not-repeated-within-five-rounds` |

## 7. Agent

Automatizace běží bez Tomáše (n8n podle plánu, v ní AI krok přes Claude API). Ke každému bodu je návrh, Tomáš ho potvrdí nebo opraví.

1. **Co dělá sám:** spustí kolo, vyrobí a ověří chybu, pustí testy, vyhodnotí, zapíše detail do soukromého repa a souhrn na veřejnou stránku, pošle e-mail. → ano **(Tomáš)**
2. **Kdy se spouští:** podle plánu jednou za 3 dny v noci a na pokyn tlačítkem v n8n. → ano **(Tomáš)**
3. **Co mu Tomáš svěří:** čtení veřejných rep sady a aplikace, zápis do soukromého repa výsledků a do veřejné stránky, klíč ke Claude API se stropem, e-mail z n8n. Osobní údaje žádné, aplikace běží s testovacími daty. → ano **(Tomáš)**
4. **Kde se zastaví a čeká na Tomáše:** běžné kolo bez schvalování. Zastaví se při červeném čistém běhu, vyčerpaném stropu, třetím neplatném kole za sebou a když hlídač ohlásí, že se kolo neozvalo. → ano **(Tomáš)**
5. **Co nesmí nikdy:** pushnout do jiného repa, nasadit cokoli, dát konkrétní chybu nebo téma do veřejného výstupu, opakovat pád testu, překročit strop. → ano **(Tomáš)**
6. **Co smí poslat ven a komu:** e-mail Tomášovi; souhrn kola (datum, stav, chyceno / nechyceno, skóre) na veřejnou stránku **automaticky bez schválení**. Tomáš musí výslovně potvrdit, že schvalování stránky nechce. → ano **(Tomáš)**
7. **Z čeho se platí a kolik:** Claude API z předplaceného kreditu, strop 5 USD měsíčně **(Tomáš)** (odhad skutečné útraty 1 až 2 USD; přesně změří první kolo). Druhá pojistka je limit útraty v Claude Console. Minuty GitHubu z bezplatných asi 2 000 minut měsíčně, sdílených se sadou. n8n už je zaplacený. Na stropu se další kola nespustí a přijde e-mail. → ano **(Tomáš)**
8. **Co při chybě:** vadné kolo se ukončí se stavem a e-mailem, další plánované kolo proběhne normálně. Nic se nezastavuje celé kromě bodů ve 4. Krátké výpadky n8n, GitHubu nebo Claude API celé kolo přečká: e-mail o chybě přijde jen tehdy, když chyba trvá (P7). → ano, s podmínkou krátkých výpadků **(Tomáš)**
9. **Jak Tomáš pozná, že pracuje dobře:** e-mail po každém kole s odkazem na report. Jednou za měsíc AI kritik projde všechna kola měsíce a označí podezřelá (P13); Tomáš otevře jen jejich reporty a řekne, jestli s verdiktem souhlasí. → ano **(Tomáš)**
10. **Koho může chyba poškodit:** Tomáše: nepravdivé skóre v portfoliu před firmou, únik chyb (konec slepoty), přečerpání peněz. Nikoho dalšího, nic se nenasazuje. Veřejně se projekt prezentuje jako experiment, aby skóre nikdo nebral jako hotový produkt. → ano **(Tomáš)**
11. **Vypínač:** přepínač Active u workflow v n8n. Záložně vypnutí workflow v GitHubu a limit útraty v Claude Console. → ano **(Tomáš)**

## 8. Otevřené otázky

- **Minuty GitHubu:** spočítat, jestli se kola evaluatoru (2 běhy jádra, až 3 pokusy) vejdou spolu se sadou (odhad 950 min/měs) a ostatními repy do 2 000 minut. Čeká na změřenou délku běhu jádra v Actions (krok B sady) **(Tomáš: „ještě uděláme výpočet“)**.
- **Jádro a síla měření:** zkušební chybu z prosince chytil jen test mimo jádro. Skóre tedy měří jádro, ne celou sadu, a README to musí říct. Přehodnotit po prvních 10 platných kolech.
- **Ekvivalentní chyby:** změna, která chování aplikace nezmění, projde kontrolou platnosti (P4) a bude nechycená neprávem. V první verzi známá mez, na stránce s poznámkou. Silnější kontrola až podle počtu podezřelých kol.
- **Krok B3 sady (n8n):** rozhodnuto zrušit, n8n se staví jen tady **(Tomáš)**. Plán sady se upraví v session booking-qa-suite.
- **Zkoušení při stavbě:** generátor se při stavbě zkouší jen na zkušebních tématech, která se v ostrých kolech nikdy nepoužijí. Ostrá témata nevidí nikdo kromě GitHub Secrets.
- **Počet oblastí:** pravidlo R10 potřebuje aspoň 6 oblastí aplikace; seznam oblastí určí Claude při stavbě z user stories a bude veřejný (je vidět na stránce).
- **Kdy stavět:** stavba evaluatoru začne až po kroku B sady (sada běží v Actions na Linuxu).
