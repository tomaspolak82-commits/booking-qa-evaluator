# Automatická kola přes GitHub Actions: plán

Krok prováděj podle skillu `planovani`, oddíl „Provedení kroku“. Čti jen tento soubor, soubor svého kroku a architekturu z řádku Architektura.

**Cíl:** kolo se jednou za 3 dny samo spustí, vyhodnotí, posoudí nezávislou AI a objeví na stránce; stojí nejvýš polovinu dnešních 0,10 USD.
**Zadání:** `docs/decisions.md`, zápis „2026-12-27 Kola spouští GitHub Actions a posuzuje je nezávislá AI“; `docs/spec.md` (P1, P7, P8, P10, P12, P13, R3, R4, R7, R8).
**Přístup:** plánovač je workflow v soukromém repu, dvakrát za noc zavolá testovanou funkci a ta vybere nejvýš jednu akci. Paměť nemá, všechno pozná ze seznamu běhů a `status.json`. Po kole posudek AI, `status.json` a zápis na stránku hotovým `publish-rounds.yml`.
**Architektura:** `docs/architecture.md`; kde ještě mluví o n8n, platí zápis v `docs/decisions.md` a opraví ji krok, který část staví.

## Platí pro všechny kroky
- Tomáš schválil 2026-12-27: GitHub místo n8n, posudek nezávislou AI s pravdivým textem na webu a v README, jeden token. Provést v jednom sledu, mezi kroky se nezastavovat.
- Push i každá změna v soukromém repu (`gh api` na `contents/.github/workflows/…`, stahovat ho session nesmí) jen na zprávu se slovem „push“ nebo „pushni“. Nejdřív proto postavit a místně ověřit co nejvíc, pak se zeptat jednou.
- Soukromá workflow volají veřejný kód na pevném commitu: po pushi veřejného repa posunout pin v soukromých workflow (`uses:` i `evaluator_commit`).
- Do 31. 12. 2026 žádné kolo ani kolo nanečisto: v prosinci je utraceno 3,04 USD a s rezervou 2 USD by se překročil strop 5 USD.
- Stropy: 5 USD a 1 000 minut za měsíc, rezerva před kolem 2 USD a 250 minut. Neznámé číslo znamená nespustit.
- Testy se nikdy neopakují (R8). Session nečte obsah ostrých kol, jen `status.json`, seznam běhů a stavy jobů (R11).
- Výrobce chyby, kontrolor a porotce jsou v každém kole od tří různých firem: Google, DeepSeek, OpenAI. Jiná firma obsah chyby nedostane. Žádný není Claude.
- Sporné kolo (AI ho nepotvrdila) zůstává ve skóre a má štítek; vyřadit ho smí jen Tomáš polem `disputed`.
- Ze stránky a README se mění jen věty o tom, kdo výsledek posuzuje, a co s nimi přímo souvisí. Znění ukázat Tomášovi před pushem.

## Kroky
| # | Krok | Co půjde vidět nebo ověřit | Závisí na | Stav |
|---|---|---|---|---|
| 1 | [Plánovač a zápis na stránku](01-planner.md) | testy se simulovaným časem spustí kolo, zopakují výpadek a zastaví se | – | hotový |
| 2 | [Levnější volání modelů](02-cheaper-calls.md) | testy ukážou omezené přemýšlení a levného kontrolora | – | hotový |
| 3 | [Posudek nezávislou AI](03-ai-review.md) | testy posoudí kolo falešným modelem a nic z popisu chyby neprojde ven | 2 | hotový |
| 4 | [Stránka a README](04-page.md) | náhled ukáže, která kola posoudil člověk a která AI | 3 | hotový |
| 5 | [Zapnutí](05-turn-on.md) | kolo spuštěné plánovačem je s posudkem na stránce | 1, 4, Tomáš: „pushni“ a token | rozdělaný |
| 6 | [Kontrola celku](06-final-check.md) | zadání bod po bodu s důkazem | 5 | čeká |

## Předpoklady a otázky
- Vlastní e-mail po úspěšném kole nebude; GitHub píše o padlých bězích a `watchdog.yml` hlásí, když 5 dní nepřibylo kolo. Od kroku 1.
- Odhad kola není změřený. Podle velikosti oblastí a ceníku stojí kolo, kde vyrábí Gemini Flash, nejvýš asi 0,08 USD (samotný vstup asi 0,045), kolo s DeepSeekem asi 0,03; průměr asi 0,05. Když kolo s Gemini v lednu přesáhne 0,05 USD, platí přechod na `google/gemini-3.8-flash` z kroku 2.
- Zlepšování testů z uniklých chyb je další část. Teď se jen ukládá obecný typ mezery. Od kroku 3.

## Kde to nejspíš selže
1. GitHub plánovaný běh vynechá: další kontrola za 2 hodiny nebo další noc kolo spustí (krok 1).
2. Dvě kontroly nebo ruční spuštění těsně po sobě: kolo se spustí jednou (krok 1).
3. Levné modely s omezeným přemýšlením vyrábějí neplatné chyby: po třech `invalid` za sebou se plánovač vypne (krok 1).
4. Porotce všechno odkývá: vadné příklady v pravidelné kontrole (krok 3).
5. Token vyprší: zápis na stránku spadne, GitHub pošle e-mail; kolo se zapíše příště, protože se posílají vždy všechna (krok 1).

## Rozhodnutí během práce
- `status.json` má `writtenAt` a u kola `suiteCommit` (krok 1). Placený běh, který skončil po `writtenAt`, znamená neznámou útratu, plánovač počká. Krok 3 proto musí cenu posudků zapsat do `status.json` ve stejném běhu Status.
- Job `publish` ve `status.yml` vyžaduje `needs: status` a test hlídá, že workflow má právě dva joby a dva skripty; krok 3 seznam v `checkStatus` rozšíří.
- Vstup workflow Status má nově povinný klíč `OPENROUTER_API_KEY`; volající soubory v `runs-repo/` ho předávají, v soukromém repu se změní až v kroku 5 zároveň s pinem. `review-check.yml` je tam nový (krok 3).
- Útrata kola ve `status.json` je bez posudku, posudky jsou jen v měsíčním součtu. Text o ceně kola na stránce tomu musí odpovídat (krok 4).
- Porotce od Googlu je Gemini 3.8 Flash, ne řada Gemini Flash: ta by za posudek stála asi dvojnásobek. Flash Lite z kroku 3 zkouškou neprošel (krok 5).
