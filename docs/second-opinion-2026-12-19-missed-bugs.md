# Druhý názor: co s chybou, kterou jádro nechytí (2026-12-19)

Model: gpt-6.3-astra, hloubka high (Codex CLI). Posuzoval návrh pustit po nechycené chybě navíc testy oblasti.

## Ověření nálezů (Claude)

- **Platí:** 1 až 7. Skripty sady berou jednu značku na běh a pokaždé znovu sestavují aplikaci, takže dva běhy na oblast stačí jen u oblastí s jednou značkou; průměr je 3,85 běhu, nejvíc 10. Verdikt jádra se musí uložit dřív, než dodatečné testy začnou. Testy jádra se znovu pouštět nesmí (R8).
- **Neplatí v části o souhrnu běhu (nález 8):** `runner/exec.mjs` proměnnou `GITHUB_STEP_SUMMARY` podprocesům odebírá a hlídá to `tests/exec.test.js`. Soubor konzultant nedostal.
- **Doplnění:** stačí pustit nejdřív kopii s chybou; čistý běh je potřeba, jen když na ní něco spadne.
- **Minuty celé sady:** odhad 72 minut na nechycenou chybu. Při 3 nechycených z 10 kol asi 216 minut měsíčně navíc, do stropu 1 000 se to vejde.

## Odpověď konzultanta

### Verdikt

**Postavit jinak, až po prvních ostrých kolech.** Návrh umí odhalit některé chyby zachycené mimo jádro. Neumí spolehlivě rozlišit obě příčiny nechycení, kvůli kterým vznikl.

### Nálezy podle závažnosti

#### 1. Vysoká — Negativní výsledek neprokazuje chybějící test

- **Místo:** `suite/docs/core-selection.md:204, 206, 222, 226`, pravidlo R16.
- **Problém:** Oblast změněného kódu a oblast testu nejsou totéž. Například potvrzení rezervace z přehledu kryje TC-16-03. Selhání zápisu auditu ověřují testy několika různých oblastí. R16 omezuje místo změny kódu, nikoli všechny testy schopné změnu odhalit.
- **Dopad:** Výsledek „test chybí“ by mohl být nepravdivý. Ani neúspěch celé sady by sám o sobě nedokazoval absenci testu. Existující test může mít slabou kontrolu.
- **Ověření:** U několika zkušebních chyb porovnat množinu zachycujících testů vybrané oblasti s celou sadou.
- **Jistota:** jisté.

#### 2. Vysoká — Suite neumí požadovaný výběr jedním běžným příkazem

- **Místo:** `ci-run.mjs:12–17`, `run-tests.mjs:7–15`, `run-suite.mjs:13, 77–86, 140–151`.
- **Problém:** CI skript má natvrdo `@core`. Běžný skript přijímá jedinou značku, nepodporuje sjednocení značek ani vyloučení jádra. Interní `gate.only` existuje, ale není součástí CLI. Běžný skript navíc sám nevytváří CI `result.json`.
- **Dopad:** Návrh vyžaduje více běhů, vlastní integrační kód v evaluatoru nebo samostatnou schválenou úpravu suite. R9 zakazuje evaluatoru zápis do jejího repa.
- **Ověření:** Na zkušebním kole ověřit výběr pěti značek oblasti odeslání rezervace, vyloučení jádra a vznik obou potřebných reportů.
- **Jistota:** jisté.

#### 3. Vysoká — Pád diagnostiky může znehodnotit hotový výsledek jádra

- **Místo:** `round.mjs:142–159`, `round.yml:109–110, 159–175`, P6, R3, R8.
- **Problém:** Runner před měřením uloží předběžné `infra_fail`. Skutečný verdikt zapisuje až po návratu z `measure()`. Pokud se diagnostika přidá dovnitř a vyhodí výjimku nebo job vyprší, hotový verdikt jádra může být ztracen. Při ukončení jobu nemusí být dostupný ani artefakt.
- **Dopad:** Platné nechycené kolo může vypadnout ze skóre. Případné opakování může porušit R8. Skóre by se mohlo systematicky zlepšovat právě ztrátou nechycených kol.
- **Ověření:** Po dokončeném `not_caught` simulovat výjimku, timeout procesu a ukončení jobu. Ověřit zachování verdiktu, skóre a neopakování testů.
- **Jistota:** jisté při popsaném způsobu začlenění. Budoucí implementace zatím neexistuje.

#### 4. Vysoká — Opakování jádra zkreslí diagnózu

- **Místo:** Tabulka oblastí, `verdict.js:100–110`, R2, R8.
- **Problém:** Všechny oblasti obsahují testy jádra. Při opětovném spuštění může některý původně úspěšný test náhodně spadnout. U známých chyb se navíc může opakovat i již zaznamenaný pád.
- **Dopad:** Bez rozlišení ID by diagnostika mohla připsat zásluhu testům mimo jádro. Automatické opakování již padlého testu by odporovalo R8.
- **Ověření:** Podstrčit diagnostice pád testu, který už jádro provedlo. Nesmí být vykázán jako záchyt mimo jádro. Porovnávat skutečná ID z reportů.
- **Jistota:** jisté jako vlastnost výběru, konkrétní výskyt náhodného pádu je domněnka.

#### 5. Střední — Čas nelze odvodit prostým poměrem počtu testů

- **Místo:** `run-suite.mjs:110–120, 154–168`, `round.mjs:18–21, 146`, `round.yml:110`, P12, R7.
- **Problém:** Každé spuštění znovu sestavuje aplikaci. Při použití současného CLI znamená pět značek deset dodatečných sestavení. Počty definic nezahrnují jednotlivé parametrizované případy.

| Varianta | Dodatečné běhy při nechycení |
|---|---:|
| Oblast s jednou značkou | 2 |
| Oblast se třemi značkami | 6 |
| Oblast s pěti značkami | 10 |
| Průměr přes 13 oblastí při rovnoměrném zastoupení | 3,85 |

- **Dopad:** Současný limit jobu je 115 minut, z toho limity jádra zabírají 20 + 80 minut. Předběžná rezervace minut diagnostiku nezahrnuje.
- **Ověření:** Změřit samostatně sestavení, běh testů a skutečné účtované minuty několika reprezentativních oblastí. Upravit rezervaci i timeout.
- **Jistota:** jisté u počtu spuštění současným CLI, skutečná délka neznámá.

**Rozpočtová kontrola podle dodaných údajů**

- Deset běžných kol znamená 140–200 minut měsíčně.
- Zbývá 800–860 minut před dalšími výdaji.
- Dokonce dvě celé sady navíc ve všech deseti kolech by při odhadu 36 minut znamenaly celkem 860–920 minut měsíčně.
- Poslední výpočet je pouze scénář. Nezahrnuje další režii, výpadky ani prodloužení běhu způsobené chybou. Pro splnění R7 nestačí.

#### 6. Střední — Zelený běh neznamená, že všechny testy prošly

- **Místo:** `ci-result.mjs:11–24`, `verdict.js:7, 106–110`, `core-selection.md:206`.
- **Problém:** `known_bug` je zelený stav. Mimo jádro jsou doložené testy padající na BUG-010. Samotné porovnání stavů běhů nebo návratových kódů nestačí.
- **Dopad:** Již existující chyba může být nesprávně vydávána za záchyt vložené chyby.
- **Ověření:** Otestovat kombinace pád/pád, průchod/pád, očekávaný pád a nedokončený běh. Použít stejnou logiku párování jako u jádra.
- **Jistota:** jisté.

#### 7. Střední — Dodatečný čistý běh vyžaduje obnovení aplikace

- **Místo:** `round.mjs:93–98`, `run-suite.mjs:32–37, 208–210`.
- **Problém:** Po změření jádra zůstává pracovní kopie změněná. Další čistý běh vyžaduje obnovit původní obsah a následně použít přesně tutéž chybu.
- **Dopad:** Při chybném přepínání lze porovnat dvě změněné kopie nebo dvě různé změny.
- **Ověření:** Kontrolovat stejný commit, `dirty: false` na čisté kopii a shodný `diffHash` obou změněných běhů.
- **Jistota:** jisté.

#### 8. Střední — Další reporty rozšiřují riziko prozrazení chyby

- **Místo:** `ci-run.mjs:34–36`, `run-suite.mjs:101, 219–224`, P9, R4, R11, R13.
- **Problém:** CI skript zapisuje také do `GITHUB_STEP_SUMMARY`. Přesměrování standardního výstupu samo tuto cestu neřeší. Některé chybové zprávy mohou obsahovat podrobnosti.
- **Dopad:** Diagnostika může rozšířit počet míst, ze kterých se informace dostanou mimo povolený soukromý report.
- **Ověření:** Zkušební značku podstrčit také do chybové zprávy diagnostiky a zkontrolovat logy, souhrn Actions, e-mail a n8n.
- **Jistota:** jistá existence cesty zápisu, skutečný únik je domněnka.

### Jak výsledky správně vykládat

| Výsledek diagnostiky | Oprávněný závěr |
|---|---|
| Zachytil test mimo jádro | Existuje test mimo jádro, který splnil podmínku R2. |
| Vybrané testy nezachytily | Ve vybraných testech nebyl pozorován záchyt. |
| Čistý běh selhal, timeout, neúplný report | Nelze rozhodnout. |
| Diagnostika neproběhla | Nezjišťováno. |

Ani první výsledek automaticky neznamená špatný výběr jádra. Vynechání málo rizikového scénáře může být správné rozhodnutí.

### Doporučení — postavit jinak a později

**Nejmenší rozumná podoba:**

1. Dokončit krok 8 bez diagnostiky. Změřit první ostrá kola a skutečnou četnost nechycení.
2. U několika nechycených kol nechat Tomáše soukromě posoudit zdůvodnění a existující testy. Bez zpřístupnění chyby agentům.
3. Pokud se potřeba potvrdí, přidat volitelnou diagnostiku v soukromých Actions po bezpečném uložení výsledku jádra, stále v rámci stejného kola a stejné chyby.
4. Spouštět pouze testy mimo jádro. Pro výběr preferovat samostatnou, vlastníkem schválenou podporu sjednocení značek v suite.
5. Ukládat výsledek odděleně od `verdict.json`, pouze soukromě. Při nedostatku minut diagnostiku vynechat. Její selhání nesmí změnit stav kola.
6. Před automatizací porovnat cenu této varianty s občasným měřením celé sady mimo jádro. To poskytne silnější odpověď na původní otázku.

**Pokud mají být výsledkem přesně dvě kategorie „test existuje / test chybí“, navrženou oblastní diagnostiku bych nestavěl.** Takový závěr její data neumožňují.

### Co jsem nemohl posoudit

- Skutečné časy oblastí, celé sady v Actions a četnost nechycení. Chybějí měření.
- Přesné počty spouštěných testů a překryvy značek. Chybí výpis skutečných ID parametrizovaných testů.
- Úplnost ochrany reportů, účtování minut a obnovu po pádu. Chybějí mimo jiné `store.mjs`, `exec.mjs`, konfigurace n8n a rozpočtová implementace.
- Konkrétní rozpory budoucí implementace kroku 8. Jeho postup dosud není napsaný.

**Nic jsem nezměnil a žádný příkaz nespustil.** Ověření bylo výhradně statické nad vloženými podklady, včetně ručního přepočtu minut a počtu běhů.
