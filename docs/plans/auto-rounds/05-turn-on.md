# Krok 5: Zapnutí

**Cíl:** měření běží samo.
**Plní:** P1, P8, P10, P12.
**Soubory:** změnit `docs/live-rounds.md`, `docs/roadmap.md`; v soukromém repu `plan-round.yml`, `review-check.yml` (nové), `round.yml`, `status.yml`, `model-check.yml` (pin).
**Přebírá:** vše z kroků 1 až 4.
**Předává:** měření v provozu.

## Postup
- [ ] Token (skill `novy-klic`, vznik schválil Tomáš 2026-12-27): fine-grained, jen repo `booking-qa-evaluator`, jen `Actions: write`, platnost rok s připomínkou. Tomáš ho vloží jako secret `PUBLISH_TOKEN` do soukromého repa; vést ho po jednom kroku. Riziko zapsat do `docs/security.md`.
- [ ] Ukázat Tomášovi commity, nové věty stránky a dopad: kdy poběží, cena, co se objeví na webu, jak to vypnout (Actions → Plan round → Disable workflow). Počkat na „pushni“.
- [ ] Push veřejného repa, posunout piny a nahrát workflow do soukromého přes `gh api`.
- [ ] Hned, bez nového kola: `model-check` (každý model odpověděl, cenu zapsat) a `review-check` (vadné příklady odmítnuté, správné potvrzené u všech tří modelů; kdo neprojde, dostane vyšší `effort`, a když ani tak, silnější model stejné firmy). Stránka a README už říkají, že kola spouští plánovač a od čísla 12 je posuzuje AI: platí to až po tomto kroku, proto ho po pushi neodkládat a při neúspěchu věty vrátit. Až projdou, Status: posudky kol 12 až 16 a jejich zápis na stránku.
- [ ] Nejdřív pustit Status: uložený `status.json` nemá `writtenAt` a plánovač by čekal (`no status`).
- [ ] Ověřit s `GITHUB_TOKEN` plánovače: čte commit repa QA Suite, smí spustit `round.yml` a vypnout sám sebe.
- [ ] Ověřit, že se po kole spuštěném plánovačem sám rozběhl Status (`workflow_run`). Dokumentace to u běhu spuštěného přes `GITHUB_TOKEN` neříká. Když ne, pustí ho až další kontrola plánovače a výsledek se na stránce zpozdí; oprava: `round.yml` soukromého repa pustí Status jako poslední job.
- [ ] Od 1. ledna 2027 nechat plánovač spustit kolo 17 (nebo ho pustit tlačítkem plánovače).

## Rozdělané
- Hotové: veřejné repo je pushnuté (`cafc050`, CI i Pages prošly, nová stránka je na webu). Piny na `cafc050` jsou v `runs-repo/` (model-check, review-check, round, status, plan-round); v soukromém repu zatím jen první dva.
- 2026-12-28: v soukromém repu jsou nové `model-check.yml` a `review-check.yml` (obsah ověřený proti `runs-repo/`). Model check (běh 52354690097) prošel: 7 rolí ze 7 odpovědělo, cena 0,0169 USD. Záložní kontrolor GPT Terra přitom odmítl správnou vymyšlenou chybu, hlavní kontroloři ne. Review check (běh 52354697013, cena 0,0126 USD) neprošel: DeepSeek potvrdil 1 ze 3 vadných kol, Gemini 3.5 Flash Lite 2 ze 3, GPT Luna žádné; správná kola potvrdili všichni.
- Oprava v kódu: `reviewEffort` v `config/models.json`, DeepSeek a Gemini Flash Lite přemýšlejí u posudků víc (`high`), v ostatních rolích dál `low`. Na skutečných modelech ještě nevyzkoušeno.
- Jako první: vyzkoušet nové nastavení na vymyšlených kolech, každé víckrát. Kdo ani tak neprojde, nahradí ho silnější model stejné firmy. Potom zápis do rozhodnutí, posunout piny a Review check zopakovat. Až projde, `status.yml` a `round.yml`, spustit Status. `plan-round.yml` úplně nakonec, jeho nahráním se plánovač zapne.
- Po nahrání všech pěti souborů a ověření, že běží, dokončit B5 z `docs/security.md`.

## Hotovo, když
- [ ] kola 12 až 16 mají na stránce posudek AI
- [ ] kolo 17 spustil plánovač, prošlo bez zásahu a je na stránce i s posudkem
- [ ] `status.json`: cena kola 17 i s posudkem nejvýš 0,05 USD

## Výsledek
(vyplní se při uzavření)
