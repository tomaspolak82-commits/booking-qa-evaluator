# booking-qa-evaluator

Slepé mutační měření sady testů [booking-qa-suite](https://github.com/tomaspolak82-commits/booking-qa-suite): do kopie rezervačního systému massage-booking se vloží chyba, kterou vymyslí jiný model AI než ten, který píše testy (střídavě Gemini a DeepSeek přes OpenRouter, při výpadku záložní modely), pustí se na ni sada testů a změří se, jestli ji testy chytí. Celé kolo bude řídit automatizace v n8n (spuštění, opakování při selhání prostředí, upozornění s odkazem na report).

Cíl: předvést malé softwarové firmě testování, AI a automatizaci jako jeden funkční výrobek.

## Stav

Rozpracováno. Hotový je skript zkušebního kola a jeho workflow pro GitHub Actions: čistý běh testů, pevná zkušební chyba, druhý běh a verdikt. Generátor chyb je napsaný a otestovaný, první celé kolo s vyrobenou chybou v GitHub Actions ho teprve čeká. Řízení přes n8n a veřejná stránka s výsledky teprve vzniknou.

Zadání je v `docs/spec.md`, architektura v `docs/architecture.md`, rozhodnutí v `docs/decisions.md`. Testy: `npm test` (Node 24.16.0).

## Slepota

Agenti, kteří píšou testy v booking-qa-suite, nesmí vědět, jaké chyby se vkládají. Konkrétní chyby proto vznikají až v GitHub Actions a na disk se neukládají (výjimkou je veřejná zkušební chyba `config/trial-bug.json`, kterou ostré kolo nikdy nepoužije); prompty generátoru nepatří do repozitáře.
