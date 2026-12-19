# Krok 5: Zkouška modelů

**Cíl:** víme, které modely vyrábějí použitelné chyby a kolik jedna stojí.
**Plní:** P4 (člověk); body 14 a 15, pravidla R19, R21.
**Soubory:** podle nálezů ze zkoušky; `config/models.json` (vybrané modely), `docs/decisions.md`.
**Přebírá:** workflow `model-trial.yml` z kroku 4a; klíč a pokyn v GitHub Secrets (vloží Tomáš).
**Předává:** konečný `config/models.json`; v soukromém repu zapsané otisky všech zkušebních chyb, které ostré kolo nesmí použít.

## Postup
(doplnit při uzavření kroku 4a; každý ruční krok Tomáše zvlášť: klíč podle skillu `novy-klic`, vložení pokynu, spuštění, posouzení)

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
