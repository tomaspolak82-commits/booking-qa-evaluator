# booking-qa-evaluator

[![Otevřít výsledky měření](https://img.shields.io/badge/Výsledky%20měření-Otevřít%20živě-0ea5e9?style=for-the-badge)](https://tomaspolak82-commits.github.io/booking-qa-evaluator/)

Projekt zjišťuje, jestli automatické testy opravdu najdou chybu, o které předem nevědí.

Proběhlo deset ostrých kol a testy chytily 8 z 10 chyb. Podrobnosti a meze jsou v oddílu [Stav](#stav).

[![Náhled stránky s výsledky: hlavní číslo 8 z 10 a rentgen kola, kliknutím se otevře](docs/page-preview.png)](https://tomaspolak82-commits.github.io/booking-qa-evaluator/)

**[Otevřít výsledky měření (GitHub Pages)](https://tomaspolak82-commits.github.io/booking-qa-evaluator/)**: srozumitelně i pro čtenáře mimo IT, jak kolo probíhá, výsledek každého kola, cena a co z čísel jde a nejde vyčíst.

## Jeden projekt ve třech repozitářích

| Část | Co to je | Vyzkoušet |
|---|---|---|
| [massage-booking](https://github.com/tomaspolak82-commits/massage-booking) | rezervační systém postavený s AI, aplikace pod testem | [nasazená ukázka](https://massage-booking-psi.vercel.app) |
| [booking-qa-suite](https://github.com/tomaspolak82-commits/booking-qa-suite) | 861 automatických E2E testů v Playwrightu, které píšou AI agenti pod pevnými pravidly | [přehled výsledků testů](https://tomaspolak82-commits.github.io/booking-qa-suite/) |
| **booking-qa-evaluator** (tady jste) | slepé měření, jestli testy najdou chybu, o které předem nevědí: zatím chytily 8 z 10 | [výsledky měření](https://tomaspolak82-commits.github.io/booking-qa-evaluator/) |

## Jak to funguje

Představte si, že chcete vědět, jestli hlásiče požáru v budově opravdu fungují. Schválně tedy v jedné místnosti zakouříte a díváte se, jestli se některý ozve.

Tady je **budova** webová aplikace na objednávání termínů, **hlásiče** jsou automatické testy, které ji samy proklikávají, a **kouř** je chyba, kterou do ní program schválně dá. Všechno se děje na zkušební kopii, skutečných zákazníků se to nedotkne.

Jedno kolo krok za krokem:

1. **Start.** Kolo se spustí a na počítači u GitHubu se připraví čerstvá kopie aplikace.
2. **Výběr místa.** Program vybere část aplikace, třeba rušení termínu. Části střídá, aby se nezkoušela pořád stejná.
3. **Vymyšlení chyby.** Umělá inteligence vymyslí jednu chybu, jaká se může opravdu stát. Třeba: „zrušený termín zůstane obsazený“ (jen příklad).
4. **Kontrola chyby.** Jiná umělá inteligence posoudí, jestli by chyba opravdu způsobila to, co první tvrdí. Když ne, vymyslí se jiná.
5. **Uložení do trezoru.** Chyba se zapíše do soukromého úložiště. Když se kolo přeruší, použije se znovu a neplatí se dvakrát.
6. **Zkouška, že aplikace běží.** Ověří se, že se aplikace spustí bez chyby i s ní. Kdyby s chybou vůbec nenaběhla, nebylo by co měřit.
7. **Testy bez chyby.** Všechny musí projít. Hlásič, který houká i bez kouře, by nic nedokázal.
8. **Testy s chybou.** Chyba se vloží do kopie a stejné testy běží znovu.
9. **Výsledek.** Když aspoň jeden test, který předtím prošel, teď selže, chyba je **chycená**. Když projdou všechny, **unikla** a testy mají slabé místo.
10. **Zápis a kontrola tajemství.** Výsledek se uloží a program ověří, že popis chyby neunikl do záznamu o průběhu.

**Proč je chyba tajná?** Kdo testy píše, nesmí chyby znát předem. Jinak by připravil hlásič přesně tam, kde se bude kouřit.

**K čemu to je?** Po deseti platných ostrých kolech jde říct: „Testy chytily 8 z 10 chyb, které předem neznaly.“ Dvě uniklé chyby ukazují, kde mají testy slabé místo.

Jak vypadá výsledek jednoho kola, ukazuje [kolo nanečisto](docs/rehearsal-result.html) (stránku je potřeba stáhnout a otevřít v prohlížeči).

## Technicky

Slepé mutační měření sady testů [booking-qa-suite](https://github.com/tomaspolak82-commits/booking-qa-suite): do kopie rezervačního systému massage-booking se vloží chyba, kterou vymyslí jiný model AI než ten, který píše testy (střídavě Gemini a DeepSeek přes OpenRouter, při výpadku záložní modely), pustí se na ni sada testů a změří se, jestli ji testy chytí. Kola spouští plánovač v GitHub Actions: když kolo kvůli výpadku skončí dřív, než začnou testy, zopakuje ho, a při závažné potíži se vypne a GitHub pošle e-mail.

Cíl: předvést malé softwarové firmě testování, AI a automatizaci jako jeden funkční výrobek.

## Stav

**Výsledek: jádro sady testů chytilo 8 z 10 chyb, které předem neznalo** (ostrá kola 1 až 10, 20. 12. 2026). Posudek každého kola navrhla AI mimo měření a rozhodl o něm člověk: všech deset chyb uznal jako reálné a se všemi výsledky souhlasil ([tabulka](docs/live-rounds.md#posouzení-platných-kol)). Kola od čísla 12 posuzuje nezávislá AI. Deset kol je malý vzorek: číslo ukazuje, že měření funguje, přesnější obraz dají další kola. Jedno kolo trvalo průměrně 18 minut a volání AI v něm stálo průměrně 0,09 USD, za všech deset kol dohromady 0,94 USD.

Celé kolo běží v GitHub Actions. Plánovač ho spouští jednou za 3 dny, výsledek posoudí nezávislá AI a zapíše se na [veřejnou stránku](https://tomaspolak82-commits.github.io/booking-qa-evaluator/) (zdroj ve složce `site/`). Co přijde dál, říká [pořadí částí](docs/roadmap.md).

Podrobnosti: [zadání](docs/spec.md), [architektura](docs/architecture.md), [rozhodnutí a jejich důvody](docs/decisions.md). Testy: `npm test` (Node 24.16.0).

## Kdo co dělá

| Kdo | Role |
|---|---|
| Člověk (Tomáš Polák) | určil cíl a pravidla měření, rozhoduje o postupu a nákladech, posoudil kola 1 až 10 a jako jediný smí vyřadit vadné kolo ze skóre |
| Claude Code | navrhuje řešení, píše kód a testy projektu, spouští je a hlídá průběh kol; chyby vložené v ostrých kolech nečte |
| Gemini a DeepSeek | střídavě vymýšlejí chybu pro ostré kolo; zkontroluje ji vždy model jiné firmy |
| Codex a Gemini | nezávislá kritika plánu a kódu; každý nález se před opravou ověřuje ([příklad](docs/second-opinion-2026-12-20-structure.md)) |
| Nezávislý porotce (model od OpenAI, Googlu nebo DeepSeeku) | posuzuje platná kola od čísla 12: je chyba reálná a výsledek správný? Vždy od firmy, která v kole chybu nevymyslela ani nekontrolovala |
| ChatGPT | navrhl posudky kol 1 až 10, rozhodl o nich člověk |

## Slepota

Agenti, kteří píšou testy v booking-qa-suite, nesmí vědět, jaké chyby se vkládají. Konkrétní chyby proto vznikají až v GitHub Actions a na disk se neukládají (výjimkou je veřejná zkušební chyba `config/trial-bug.json`, kterou ostré kolo nikdy nepoužije); prompty generátoru nepatří do repozitáře.

## Co měření neříká

- **Měří jen jádro testů,** tedy vybrané testy, které běží v každém kole. O zbytku sady výsledek nic neříká.
- **Uniklá chyba nemusí být vina testů.** Vložená změna občas chování aplikace ve skutečnosti nezmění a žádný test ji chytit nemůže. Předem ji proto kontroluje druhý model a výsledek posuzuje třetí, nezávislý, úplně vyloučit to ale nejde.
- **Posudek AI člověka plně nenahradí.** Porotce se proto každý měsíc zkouší na vymyšlených kolech, z nichž polovina je schválně vadná. Kolo, které nepotvrdí, dostane štítek „sporné“ a ve skóre zůstává.
- **Slepota stojí na pravidlech pro agenty, ne na oddělených účtech.** Nastavení Claude Code blokuje agentům známé cesty k chybám a k záznamům kol. Úplná ochrana to není, příkaz napsaný jinak by projít mohl.
