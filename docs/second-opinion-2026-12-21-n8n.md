# Druhý názor na zadání části 3, automatické spouštění přes n8n (2026-12-21)

Oponent: Gemini 4 Neon (high, 15 nálezů), ke commitu `63dca04`, dřív než vznikl plán části 3. Dostal zadání, architekturu, roadmapu, rozhodnutí, workflow a kód kola, bez pokynu generátoru a bez výstupů ze soukromého repa. Nálezy ověřil Claude v kódu nebo pokusem; závažnost je po ověření.

Závěr: směr platí a kolo samo se měnit nemusí. Slabina je v datech pro rozhodování: n8n podle A7 smí číst jen `summaries/`, a tam chybí, jestli začaly testy a jestli selhal klíč jedné služby. Obojí už je v `status.json`.

## Do plánu části 3

| Kdo | Nález | Závažnost | Ověřeno | Návrh |
|---|---|---|---|---|
| oba | n8n nemá odkud přečíst vadný klíč jedné služby, začátek testů ani útratu kol nanečisto a zkoušek | vysoká | `src/public-summary.js` nic z toho nemá, `src/round-status.js` ano | A7: číst `status.json` místo `summaries/`; nemá oblast ani obsah chyby. Mění architekturu, rozhodne Tomáš |
| oba | „n8n z veřejného souboru nic nečte“ nejde dodržet: GitHub přepisuje celý soubor, řádky bez posudků by smazaly posouzení kol 1 až 10 a testy by zastavily zveřejnění stránky | vysoká | pokus: s původním souborem zůstane 10 posudků, bez něj 0 | načíst, doplnit řádek logikou `src/site-data.js`, před zápisem zkontrolovat přes `checkSiteData` |
| Neon | Z výsledků jobů nejde poznat, jestli začaly testy: příprava i testy jsou jeden krok `measure` | střední | `round.yml`; pravidlo pro ruční kola v `docs/live-rounds.md` to řeší správně | převzít ho: opakovat, jen když `measure` neběžel, nebo `record` uspěl a `tested` je `false` |
| Neon | Session smí přes API n8n číst běhy a datové tabulky, zákaz v `.claude/settings.json` chybí | střední | v nastavení o n8n nic není; se `status.json` by v n8n nebyla ani oblast | zákaz přidat dřív, než workflow poprvé poběží |
| Neon | Hlídač čeká 4 hodiny, součet limitů jobů je také 240 minut, bez rezervy na frontu | nízká | součet v `round.yml`; skutečné kolo trvá asi 18 minut | nehlásit běh, který GitHub vede jako běžící; limit 5 hodin |
| oba | Tlačítko a tik ve stejnou chvíli můžou spustit kolo dvakrát | střední | běh se v seznamu objeví se zpožděním | tlačítko jen zapíše žádost, spouští výhradně tik |
| Claude | Architektura počítá s tím, že GitHub po spuštění nevrátí číslo běhu; od února 2026 ho vrací | nízká | [oznámení GitHubu](https://github.blog/changelog/2026-02-19-workflow-dispatch-api-now-returns-run-ids/), pokusem zatím ne | číslo běhu uložit hned po spuštění |
| oba | Starý výsledek může vypadat jako nový: po výpadku zůstane stav minulého pokusu, po ztrátě datové tabulky by se použilo číslo hotového kola | střední | `runner/keep.mjs`, `runner/start.mjs` | výsledek brát až po doběhnutí svého běhu i běhu Status; číslo kola vždy porovnat se `status.json` |
| Neon | Chybí pravidlo pro červený `log-check` | střední | v P8 ani v tabulce stavů není | zastavit měření, zvláštní e-mail, nic nezveřejnit |
| Neon | Rozpočet minut nepočítá job Status a předchozí pokusy téhož kola | nízká | `status.yml`, 10 minut | před každým pokusem znovu ověřit součet a rezervu |
| Neon | Neošetřený pád tiku by bez chybového workflow zůstal skrytý až 4 dny | střední | čtením návrhu | chyby služeb počítat v tiku, pád samotného workflow hlásit společným chybovým workflow serveru |
| Neon | Po ručním spuštění odpoledne by další kola běžela odpoledne | nízká | pravidlo „3 dny a po 3:00“ | počítat kalendářní dny, 3:00 pražského času |
| oba | Celou cestu přes n8n nejde vyzkoušet nanečisto, zkušební kolo souhrn pro n8n nepíše | střední | `runner/store.mjs` | zkušební režim: čte výsledek zkušebního kola, e-mail označí `[TEST]`, na stránku nezapíše |
| oba | Tokeny GitHubu nejdou omezit na složku: jeden přečte celé soukromé repo, druhý zapíše cokoli do veřejného | střední | známá mez GitHubu | uvést jako mez; platnost tokenů hlídat připomínkou |
| Neon | Hlídač zvenku se 4 dny má malou rezervu | nízká | v datech je jen den, ne čas | 5 dní; jednou ověřit, že e-mail přijde |
| Neon | Kritik a `disputes.json` jsou v popisu n8n, ale patří do části 5 | nízká | roadmapa | z části 3 vynechat |

## Odmítnuto

- Po `config_error` prý není jasné, s jakým commitem sady kolo opakovat: `docs/live-rounds.md` to určuje, stejné číslo a stejný commit.
