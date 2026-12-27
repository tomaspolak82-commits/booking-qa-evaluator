# Automatické spouštění přes n8n: plán

**Plán zrušen 2026-12-27:** kola spouští GitHub Actions, nahrazuje ho [auto-rounds](../auto-rounds/plan.md). Hotové kroky 1 a 2 se v něm použijí.

Krok prováděj podle skillu `planovani`, oddíl „Provedení kroku“. Čti jen tento soubor, soubor svého kroku a architekturu z řádku Architektura.

**Cíl:** kolo měření se spustí samo jednou za 3 dny nebo tlačítkem, výsledek přijde e-mailem a objeví se na veřejné stránce.
**Zadání:** `docs/spec.md` (P1, P7, P8, P12, R7, R8, R13, R18, sekce 5 bod 16), `docs/roadmap.md` (řádek 3 a „Doplnit do plánu dalších částí“), nálezy v `docs/second-opinion-2026-12-21-n8n.md`.
**Přístup:** každých 15 minut jeden „tik“ přečte skutečný stav z GitHubu a jedna testovaná funkce vybere nejvýš jednu akci. Pravda o kolech je na GitHubu, n8n si pamatuje jen to, co tam není; ztráta jeho tabulky tak nic nepokazí. Řádek na stránku zapíše workflow veřejného repa hotovým skriptem, ne n8n.
**Architektura:** `docs/architecture.md`; změny A6, A7 a A8 níže se do ní zapíšou v krocích 1 a 2.

## Platí pro všechny kroky
- Texty a vzhled `site/` a `README.md` tato část nemění, jen `site/data/rounds.json`.
- n8n čte ze soukromého repa jen: seznam běhů, joby jednoho běhu, `status.json` a u zkušebního kola `trials/<id>/summary.json`. Nikdy `summaries/`, `rounds/`, `ledger.json` ani logy (nová A7).
- n8n nemá právo zapisovat obsah žádného repa. Jen spouští workflow: `round.yml` v soukromém, `publish-rounds.yml` ve veřejném.
- Testy se nikdy neopakují. Opakovat kolo jde, jen když `measure` neběžel, nebo `record` skončil `success` a `tested` není `true` (R8).
- Opakování: stejné číslo i commit repa QA Suite, pokus o 1 vyšší, pauzy 15, 30 a 45 minut, nejdéle 2 h od prvního selhání.
- Stropy: 5 USD a 1 000 minut za měsíc; rezerva před každým pokusem 2 USD a 250 minut. Chybějící číslo není nula, kolo se nespustí.
- Výsledek se bere až po doběhnutí běhu kola, po `log-check` = `success` a po doběhnutí následujícího běhu Status.
- Další kolo: 3 kalendářní dny po začátku posledního, od 3:00 času `Europe/Prague`.
- Workflow: ukládání úspěšných běhů vypnuté, časový limit 10 minut, žádné AI uzly, společné chybové workflow serveru zapnuté. Koncept nahrává skript, zveřejňuje Tomáš.
- Adresa serveru, e-mail, čísla přihlášení a cesty z PC nejsou v repu (A14); `n8n/deploy.mjs` je dostane při spuštění.
- Kritik a `disputes.json` patří do části 5.

## Kroky
| # | Krok | Co půjde vidět nebo ověřit | Závisí na | Stav |
|---|---|---|---|---|
| 1 | [Rozhodování tiku](01-decide.md) | testy přehrají kolo, výpadek, strop i zastavení se simulovaným časem | – | hotový |
| 2 | [Zápis na stránku a hlídač zvenku](02-publish.md) | spuštění se stejnými daty nechá stránku beze změny | Tomáš: push | hotový |
| 3 | [Zkušební kolo z n8n](03-trial.md) | tlačítko v n8n spustí zkušební kolo a přijde e-mail `[TEST]` | 1, Tomáš: dva tokeny | zrušený (nahradil ho plán auto-rounds) |
| 4 | [E-maily a výpadky](04-failures.md) | tři druhy e-mailů, výpadek 30 minut bez e-mailu | 3 | zrušený (nahradil ho plán auto-rounds) |
| 5 | [Ostrý start](05-live.md) | první kolo spuštěné plánem je na stránce | 2, 4, Tomáš: zapne workflow | zrušený (nahradil ho plán auto-rounds) |
| 6 | [Kontrola celku](06-final-check.md) | zadání bod po bodu s důkazem | 5 | zrušený (nahradil ho plán auto-rounds) |

## Předpoklady a otázky
- `status.json` místo `summaries/` (změna A7): nemá oblast ani obsah chyby. Schvaluje se s plánem, platí od kroku 1.
- Nová kola se na stránku přidávají sama (P10, spec sekce 7 bod 6). Zapíná se až v kroku 5.
- Tlačítko je samostatné workflow s ručním spuštěním v editoru n8n, bez veřejné adresy. Od kroku 3.
- Hlídač zvenku běží v pondělí a ve čtvrtek a hlásí, když je poslední kolo starší než 5 dní, i při záměrném zastavení. Od kroku 2.
- Minuty se počítají shora: délka běhu zaokrouhlená nahoru a 6 minut na zaokrouhlení jobů. Od kroku 1.

## Kde to nejspíš selže
1. Ztracená tabulka n8n: číslo dalšího kola plyne z GitHubu a hotové kolo se neohlásí jako nové (krok 1).
2. Tlačítko ve chvíli tiku: kolo se spustí jednou (krok 1, naživo krok 3).
3. Běh Status selže nebo chybí: po hodině e-mail, žádné opakování testů (krok 1).
4. Vypršelý token GitHubu: po 2 h jeden e-mail, ne každých 15 minut (krok 4).
5. Zápis na stránku selže: e-mail o výsledku odejde jednou, zápis se zkusí znovu (krok 1, naživo krok 5).

## Rozhodnutí během práce
- Smlouva s workflow (popis v hlavičce `n8n/code/decide.js`): paměť se uloží před akcí. Workflow samo zapisuje jen `current.runId` po spuštění a `published` po úspěšném zápisu na stránku. Tlačítko zapisuje jen `request`.
- `status.json` z minulého měsíce: `docs/decisions.md`, „n8n rozhoduje podle stavu na GitHubu“.
