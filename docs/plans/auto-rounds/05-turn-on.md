# Krok 5: Zapnutí

**Cíl:** měření běží samo.
**Plní:** P1, P8, P10, P12.
**Soubory:** změnit `docs/live-rounds.md`, `docs/roadmap.md`; v soukromém repu `plan-round.yml`, `review-check.yml` (nové), `round.yml`, `status.yml`, `model-check.yml` (pin).
**Přebírá:** vše z kroků 1 až 4.
**Předává:** měření v provozu.

## Postup
- [ ] Token (skill `novy-klic`, vznik schválil Tomáš 2026-12-27): fine-grained, jen repo `booking-qa-evaluator`, jen `Actions: write`, platnost rok s připomínkou. Tomáš ho vloží jako secret `PUBLISH_TOKEN` do soukromého repa; vést ho po jednom kroku. Riziko zapsat do `docs/security.md`.
- [x] Ukázat Tomášovi commity, nové věty stránky a dopad: kdy poběží, cena, co se objeví na webu, jak to vypnout (Actions → Plan round → Disable workflow). Počkat na „pushni“.
- [x] Push veřejného repa, posunout piny a nahrát workflow do soukromého přes `gh api`.
- [x] Hned, bez nového kola: `model-check` (každý model odpověděl, cenu zapsat) a `review-check` (vadné příklady odmítnuté, správné potvrzené u všech tří modelů; kdo neprojde, dostane vyšší `effort`, a když ani tak, silnější model stejné firmy). Stránka a README už říkají, že kola spouští plánovač a od čísla 12 je posuzuje AI: platí to až po tomto kroku, proto ho po pushi neodkládat a při neúspěchu věty vrátit. Až projdou, Status: posudky kol 12 až 16 a jejich zápis na stránku.
- [x] Nejdřív pustit Status: uložený `status.json` nemá `writtenAt` a plánovač by čekal (`no status`).
- [ ] Ověřit s `GITHUB_TOKEN` plánovače: čte commit repa QA Suite, smí spustit `round.yml` a vypnout sám sebe.
- [ ] Ověřit, že se po kole spuštěném plánovačem sám rozběhl Status (`workflow_run`). Dokumentace to u běhu spuštěného přes `GITHUB_TOKEN` neříká. Když ne, pustí ho až další kontrola plánovače a výsledek se na stránce zpozdí; oprava: `round.yml` soukromého repa pustí Status jako poslední job.
- [ ] Od 1. ledna 2027 nechat plánovač spustit kolo 17 (nebo ho pustit tlačítkem plánovače).

## Rozdělané
- Hotové 2026-12-29: všech pět workflow je v soukromém repu s piny na `53821fa` (obsah ověřený proti `runs-repo/`). Model check a Review check prošly. Status posoudil kola 12 až 16: čtyři potvrdil, kolo 15 je sporné (zůstává ve skóre). Všechny čtyři joby prošly.
- Plánovač je zapnutý. Ruční kontrola (běh 52476853560) skončila `wait budget`, tedy `GITHUB_TOKEN` stav i commit repa QA Suite přečte. Výpočet nad skutečnými daty: do konce prosince čeká, kolo 17 spustí 1. ledna 2027 v noci. Spuštění `round.yml` a vypnutí sama sebe na GitHubu ještě ověřené není.
- Jako první: opravená věta stránky o porotcích (Gemini Flash místo Flash Lite) čeká na nahrání. Potom token `PUBLISH_TOKEN` podle prvního bodu postupu, bez něj se posudky ani kola na stránku nedostanou. Po vložení pustit Status a zkontrolovat stránku.
- Dokončit B5 z `docs/security.md`, nahrávání workflow je hotové.
- Od 1. ledna: kolo 17, rozběh Statusu po něm (`workflow_run`) a cena kola.

## Hotovo, když
- [ ] kola 12 až 16 mají na stránce posudek AI
- [ ] kolo 17 spustil plánovač, prošlo bez zásahu a je na stránce i s posudkem
- [ ] `status.json`: cena kola 17 i s posudkem nejvýš 0,05 USD

## Výsledek
(vyplní se při uzavření)
