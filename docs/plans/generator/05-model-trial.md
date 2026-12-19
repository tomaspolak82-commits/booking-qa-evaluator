# Krok 5: Zkouška modelů

**Cíl:** víme, které modely vyrábějí použitelné chyby a kolik jedna stojí.
**Plní:** P4 (člověk); body 14 a 15, pravidla R19, R21.
**Soubory:** podle nálezů ze zkoušky; `config/models.json` (vybrané modely), `docs/decisions.md`.
**Přebírá:** workflow `model-trial.yml` z kroku 4a, `model-check.yml` a `trial-score.yml` z kroku 4c; klíč a pokyn v GitHub Secrets (vloží Tomáš).
**Předává:** konečný `config/models.json`; v soukromém repu zapsané otisky všech zkušebních chyb, které ostré kolo nesmí použít.

## Postup
Ruční kroky posílej Tomášovi po jednom a čekej na výsledek. Session nikdy neotvírá `model-trials/` ani artefakty; čte jen logy běhu.

1. Vysvětlit oba klíče (co, k čemu, kde budou, riziko při úniku), počkat na OK. Pak podle skillu `novy-klic`: klíč OpenRouteru (limit 5 USD s měsíčním obnovením, platnost, ZDR, poskytovatelé z `config/models.json`), klíč Gemini API (vlastní projekt, placená úroveň, limit útraty).
2. Tomáš vloží do Secrets soukromého repa `OPENROUTER_API_KEY`, `GEMINI_API_KEY` a `GENERATOR_PROMPT`. Obecný návrh pokynu bez příkladů chyb napsala na Tomášovo přání session (2026-12-19), Tomáš ho upraví a konečné znění session neukáže (R21); bez něj zkouška skončí `config_error` zdarma.
3. Po „pushni“: push tohoto repa, ověřit, že `ci.yml` prošlo. Pak ve volajících workflow zkoušky (`model-trial.yml`, `model-check.yml`, `trial-score.yml` v `runs-repo/.github/workflows/`) nastavit oba výskyty pinu (`uses:` a `evaluator_commit`) na pushnutý commit, commit, a soubory vloží do soukromého repa Tomáš přes předvyplněný formulář na webu (`gh` nemá scope `workflow`, zápis přes API vrací 404; viz Odchylka v `../round-skeleton/05-first-trial-round.md`), po uložení porovnat blob. Stav 2026-12-19: pushnuto, `ci.yml` prošlo, piny na `becddfe`, `GENERATOR_PROMPT` v Secrets.
4. Tomáš v soukromém repu spustí Actions → Model trial → Run workflow: `trial_id` 1 (pokaždé nové číslo), `suite_commit` = aktuální `main` repa QA Suite (40 znaků, dej mu ho).
5. Z logů: `generate` (řádek na pokus: oblast, kódy, `tried`, `made`, `checked` = pořadí v `config/models.json`, `cost`; `skipped bug/check` = kdo neodpověděl a proč), `build` (`attempt=N ok/failed`), `record`, `log-check` (`markers=0`). Spočítat úspěchy každého modelu: prázdné problémy, `made` = `tried` a sestavilo se.
6. Ještě před bodem 4 ověřit modely: Actions → Model check → Run workflow (bez vstupů, `GENERATOR_PROMPT` nepotřebuje). V logu jobu `check` má být 7 řádků `role …` s `answered=1` a `model-check: done roles=7 answered=7`. `http=400` = odmítnuté schéma nebo parametr, `401`/`403` = klíč, `404` = model nebo žádný povolený poskytovatel, `200` s `answered=0` = odpověď v jiném tvaru, bez `http` = výpadek nebo vypršel čas. Kód jako `original_not_found` nebo `not_confirmed` s `answered=1` není porucha.
7. Zkouška neumí zopakovat jednu oblast: když model neodpověděl, spustit novou zkoušku s dalším číslem a počítat z obou.
8. Tomáš otevře v soukromém repu `model-trials/<id>/rationales.md` a u každého čísla označí, jestli se to může stát a má to následek. Pak spustí Actions → Trial score → Run workflow: `trial_id` a `accepted` = čísla uznaných s čárkami (nic neuznal = prázdné). Session z logu jobu `score` přečte řádek za model: úspěchy = `accepted`; `unanswered` a `unjudged` nejsou neúspěch modelu, oblast se zopakuje (bod 7).
9. Výsledky a cenu zapsat do Výsledku a `docs/decisions.md`, upravit `config/models.json`.

## Hotovo, když
- [ ] klíč: limit 5 USD s měsíčním obnovením, datum platnosti, v OpenRouteru omezený na ZDR a poskytovatele z `config/models.json` (ne na modely, jinak by zablokoval nové verze)
- [ ] druhý klíč pro Gemini API: vlastní projekt u Googlu jen pro tento účel, placená úroveň, měsíční limit útraty projektu (zabírá asi s 10minutovým zpožděním), klíč omezený jen na Gemini API; ověřit, že projekt neukládá záznamy volání
- [ ] Gemini API přijme schéma v `generationConfig.responseFormat.text` (`mimeType: APPLICATION_JSON`); když ne, vrátit `responseMimeType` a `responseJsonSchema`
- [ ] záloha ověřená skutečným voláním: `gemini-flash-latest`, `gemini-pro-latest` a `~openai/gpt-terra-latest` odpoví podle schématu; `gemini-pro-latest` je v dokumentaci doložený jen starším záznamem změn
- [ ] po prvním běhu: v lozích všech jobů není klíč ani text pokynu (GitHub je má nahradit hvězdičkami), kontroluje je workflow a vypíše jen počet
- [ ] každý model vyrobil 5 chyb v 5 stejných oblastech, jeden pokus na oblast; v logu jen kódy, počty a cena
- [ ] Tomáš: v soukromém repu na GitHubu otevře jednu stránku se zamíchanými zdůvodněními všech platných chyb (nejvýš 10) bez jmen modelů a bez kódu a u každého označí, jestli se to může stát a má to následek pro uživatele
- [ ] model projde se 4 z 5 (neplatná chyba je neúspěch; když model neodpověděl, oblast se zopakuje a za neúspěch se nepočítá); neprojde-li Gemini Flash, opakuje se zkouška s dražší řadou Gemini; neprojde-li DeepSeek, zůstane jen jako kontrolor a Tomáš rozhodne, jestli zkusit jako druhého výrobce GPT Terra (jinak při výpadku Googlu nemá kdo vyrábět)
- [ ] skutečná cena jedné chyby a měsíční odhad ve Výsledku; nad 5 USD se zastavit a zeptat Tomáše

## Výsledek
- **Omezení klíče v OpenRouteru (2026-12-19):** guardrail `booking-qa-generator` (typ Model & provider access) je přiřazený klíči `booking-qa-generator`; klíč má strop 5 USD s měsíčním obnovením, platí do 2027-06-17 a je v Secrets soukromého repa jako `OPENROUTER_API_KEY` (ověřeno na stránce klíčů a přes `gh secret list`). Povolení jen `together`, `fireworks`, `google-vertex`, `openai`, modely bez omezení. ZDR: Google zapnuté s „Allow Safety Retention“, ostatní modely „ZDR only“.
- **ZDR u OpenAI je v guardrailu vypnuté:** přepínač by vypnul přímé OpenAI (zůstal by jen Azure) a s ním GPT Terra. OpenRouter vede OpenAI jako „safety retention“, stejně jako Google. `zdr: true` posílá každé volání; jestli s ním OpenAI odpoví, ukáže `model-check`.
- **„Allow provisional providers“ je zapnuté:** OpenRouter vede Together jako neprověřeného poskytovatele, bez této volby vypadne. Jiné neprověřené vyřazuje seznam povolených.
- **Klíč Gemini API, zbývá (Tomáš dal OK 2026-12-19, strop 5 USD měsíčně; postup z dokumentace Googlu z téhož dne).** Posílat po jednom kroku:
  1. HOTOVO 2026-12-19 (hlásí Tomáš). Nový projekt `booking-qa-generator` na `https://aistudio.google.com/projects` (název tlačítka dokumentace neuvádí; záložně `https://console.cloud.google.com/projectcreate` a pak v AI Studiu „Import projects“).
  2. HOTOVO 2026-12-19 (hlásí Tomáš): Tier 1. U projektu ve sloupci Billing Tier „Set up billing“, vybrat stávající fakturační účet. Předplacený kredit je společný pro všechny projekty účtu: když dojde, zastaví se i klíč Méně starostí. Automatické dobíjení nechat vypnuté.
  3. HOTOVO 2026-12-19 (hlásí Tomáš): zatím 70 Kč měsíčně místo 5 USD. Strop: `https://aistudio.google.com/spend` → Monthly spend cap → Edit spend cap. Funkce je pokusná, zpoždění asi 10 minut.
  4. HOTOVO 2026-12-19 (hlásí Tomáš): obojí vypnuté. Ukládání volání: `https://aistudio.google.com/logs` → Settings, vypnout pro generateContent i Interactions. U projektů založených od 2026-10-26 je na placené úrovni podle dokumentace zapnuté (55 dní), proto vypnout dřív, než klíč něco zavolá. Pojistka v kódu je hotová: `runner/gemini.mjs` posílá `store: false`, které má podle dokumentace přednost před nastavením projektu; skutečným voláním neověřeno.
  5. HOTOVO 2026-12-19: `GEMINI_API_KEY` je v Secrets (ověřeno `gh secret list`), datum platnosti Google neukazuje. Klíč: `https://aistudio.google.com/api-keys` → „Create API key“ v tomto projektu; nové klíče jsou samy omezené na Gemini API. Vložit do Secrets soukromého repa jako `GEMINI_API_KEY`, ověřit `gh secret list` a zapsat do přehledu přístupů (skill `novy-klic`).
- **Model check, první běh (50540626605, 2026-12-19): 6 ze 7.** Oba klíče i obě cesty fungují, schéma v `responseFormat` a `store: false` Gemini API přijalo, `gemini-flash-latest` a `gemini-pro-latest` odpověděly. Odhad útraty šesti odpovědí 0,03 USD. GPT Terra: `http=404` (cena 0,061 v logu je jen strop, nezaplacená).
- **Příčina 404 u Terry (podle dokumentace a seznamu `endpoints/zdr`, opravou neověřeno):** přímé OpenAI je na seznamu jen se `safety_retention: true`. Když je v guardrailu ZDR u OpenAI vypnuté, rozhoduje o `zdr: true` volba pro „All other models“ a ta je „ZDR only“. Oprava: v guardrailu `booking-qa-generator` u „All other models“ zvolit „Allow Safety Retention“. DeepSeeku se to nedotkne, Together a Fireworks mají `safety_retention: false`. Kód se nemění. Pak Model check znovu.
