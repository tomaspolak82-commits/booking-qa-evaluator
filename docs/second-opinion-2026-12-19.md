# Druhý názor na plán a bezpečnost (2026-12-19)

Oponent: Gemini 4 Neon, úsilí high, dva samostatné dotazy (plán 12 nálezů, bezpečnost 11). Každý nález ověřil Claude v kódu, pokusem v dočasné kopii repa nebo v dokumentaci. Tomáš 2026-12-19 schválil všechny čtyři návrhy (oddíl Otázky); oddíl „Opravit v části 1“ je v kódu hotový, ostatní body čekají na své části podle `docs/roadmap.md`. Řádky a čísla platí pro commit `cb05b6c`.

## Otázky pro Tomáše (návrhy schválené 2026-12-19)

1. **Hlídač 4 hodiny.** P7 dovoluje opakovat po výpadku 2 hodiny a samotné měření smí trvat až 115 minut; s generátorem a ukládáním to dá víc než 4 hodiny. Hlídač by pak zastavil měření, i když kolo řádně běží. Návrh: 4 hodiny počítat od začátku posledního pokusu, ne od prvního.
2. **Vyřazení vadného kola.** Skóre se ukáže od 10 kol (část 4), ale vyřadit zpochybněné kolo půjde až v části 5. Návrh: ruční vyřazení (číslo kola v tlačítku na GitHubu) udělat už v části 4, bez kritika.
3. **Kontrola úniku (P9).** Má prohledat i e-maily, historii n8n a knowledge-base, ale podle A11 běží v GitHub Actions, kam nic z toho nevidí. Návrh: v Actions prohledat veřejné repo, stránku, repo sady a logy; e-maily a n8n ověřit jednou zkušebním kolem se značkou v části 3; knowledge-base z P9 vypustit, protože do ní kola nic nezapisují.
4. **Opravy části 1 před generátorem.** Návrh: oddíl „Opravit v části 1“ udělat jako první krok části 2.

## Opravit v části 1 (hotovo 2026-12-19)

| Nález | Závažnost | Ověřeno |
|---|---|---|
| Job `measure` spouští `scripts/lib/config.mjs` sady přímo v kroku workflow, mimo `runner/exec.mjs`, a výsledek nekontroluje. Job má přitom token, který přečte celé soukromé repo. Oprava: `APP_COMMIT` přečíst jako text a ověřit 40 znaků 0–9a–f; kontrolu `verdict.json` přesunout do jobu před ním a `measure` nechat bez práv k soukromému repu. Dnes v repu žádná skrytá chyba není, vadit to začne s generátorem. | střední | `round.yml`, krok „Read the pinned app commit“; runner GitHubu má `sudo` bez hesla, takže kód v jobu token získat může (dokumentace GitHubu) |
| `record` uloží celou složku `out/` bez kontroly, i když ji mohl změnit kód sady. Oprava: povolený seznam souborů a znovu `summaryProblems` před uložením; podprocesům nedávat `OUT_DIR`, `RUNS_DIR`, `SUITE_DIR`. | střední | pokus: podproces obě cesty vidí |
| Testy nechytí `console.log` v té větvi `src/`, kterou žádný test se značkou neprojde. Oprava: zákaz z A5 rozšířit na `src/`. | střední | pokus: výpis ve větvi `build_fail` ve `verdict.js` → 100 pass; výpis v `apply-bug.js` testy chytily |
| Testy nechytí cizí token u stažení repa sady ani `curl` ve skriptu workflow. Oprava: zakázat `token:` u `actions/checkout`, `curl`, `wget` a `actions/github-script`. | střední | pokus: obojí → 100 pass |
| Akce GitHubu jsou připnuté na `@v7`/`@v8`, ne na commit. Jsou přímo od GitHubu, riziko je malé. | nízká | `round.yml` |

Potvrzeno v GitHub Actions zkušebním kolem 4 (2026-12-19, běh 50485038325, spustil Tomáš, pin `292cddd`): všechny čtyři joby `success`, `caught`, 15,6 minuty, `record: ok files=10 refused=0 problems=0`, `log-check: done logs=3 markers=0` a 0 značek i ve staženém logu na PC. Token jobu `measure` měl jen `Metadata: read`, tedy žádný přístup k obsahu soukromého repa.

## Doplnit do zadání části 2 (generátor)

- **Sestavení nesmí běžet vedle klíče.** Architektura chce v kroku 2 chybu ověřit sestavením aplikace, a to v jobu, který má klíč ke Gemini, tajný pokyn a `ledger.json`. Kód aplikace a jejích knihoven by je mohl přečíst. Návrh: generátor vyrobí najednou až 3 kandidáty a zkontroluje je jen čtením (`@babel/parser`, otisk, zdůvodnění, soubor z oblasti); sestaví je až `measure` bez klíčů, jednoho po druhém.
- **Nejdřív sestavit čistou aplikaci.** Jinak rozbitá aplikace vyjde jako 3 neplatné chyby místo `baseline_build_fail` a po 3 kolech se měření zastaví.
- **Cesta k souboru od modelu** musí být přesně ze seznamu oblasti. `join` dnes pustí `../scripts/ci-run.mjs` (pokus).
- **Trvalá chyba není výpadek.** Špatný klíč nebo chybějící soubor v `config/areas.json` se nesmí 2 hodiny opakovat; tabulka stavů pro to nemá stav.
- **Záznam z generátoru jde do `record` přímo**, ne přes `measure`, jinak se po zabití `measure` ztratí spotřebovaná chyba i útrata.
- **Opakování po pádu přípravy** nemá vyrobit a zaplatit novou chybu, když první nebyla použita (nález Clauda).
- **Chyby ze zkoušení generátoru** se musí zapsat mezi použité, jinak je ostré kolo může vyrobit znovu (spec, oddíl 8, to zakazuje, ale nikde není jak).
- **Výstup knihovny Googlu** jen do souboru; `log-check` hledá jen zkušební značku a nový job nezná.
- **Peníze:** u Google předplacený kredit s vypnutým automatickým dobíjením. Při nule se klíče zastaví, se zpožděním asi 10 minut (aistudio.google.com/docs/billing, 2026-12-19). Limit na projekt je označený jako pokusný a dokumentace neříká, že požadavky zastaví.
- **`ci.yml`** (testy při pushi) přesunout z části 6 na začátek části 2.

## Doplnit do zadání dalších částí

- **Část 3:** rozpočet počítá tři joby, budou čtyři, a minuty neúspěšných pokusů se nikde nezapisují; tabulka n8n nemá počítadlo neplatných kol za sebou; e-mail o výpadku jen jednou, ne při každém dalším tiku; zápis `rounds.json` a e-mail jako dva samostatně opakovatelné kroky; zkušební kolo nezapisuje do `summaries/`, takže n8n zatím nejde celé vyzkoušet; dva tokeny GitHubu místo jednoho (čtení soukromého repa, zápis do veřejného).
- **Část 3, hlídač zvenku:** při záměrném zastavení nebo před ostrým startem by každý den posílal planý poplach. n8n má do `rounds.json` zapsat i zastavení a hlídač se má zapnout až s ostrým startem.
- **Část 6:** mezi zákazy chybí čtení běhů n8n, `gh search`, `gh auth token` a `gh run view --log-failed`.

## Vyvráceno nebo odmítnuto

- „U Googlu nejde útratu tvrdě zastavit“: předplacený kredit to umí (viz Peníze).
- „Chyba, která shodí start serveru, vyjde `caught`“: `src/verdict.js` ji hlásí jako `invalid` (`SERVER_DID_NOT_START`).
- „Agenti sady mají zákaz čtení evaluatoru až v části 6“: `.claude/settings.json` sady už blokuje složku i každý příkaz se jménem `booking-qa-evaluator`.
- „Oblast `trial` zakazuje A4“: kontrola souhrnu ji u zkušebního kola povoluje (`runner/round.mjs`). Nález, že zkušební kolo nepíše do `summaries/`, platí.
- „Není jisté, že jádro pokrývá 8 oblastí“: testy `@core` jsou ve všech 18 user stories a v 6 technických skupinách. Pokrytí po souborech aplikace se musí ověřit při tvorbě `config/areas.json`.

## Vědomě neřešíme

- Skóre od začátku historie reaguje pomalu na zlepšení sady: P10 u něj ukazuje období, stačí věta v README.
- Chybové hlášky `cp` a `git` v jobu `record` jdou do logu: jen v soukromém repu a jen názvy souborů; povolený seznam souborů to omezí.
