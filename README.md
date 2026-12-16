# booking-qa-evaluator

Slepé mutační měření sady testů [booking-qa-suite](https://github.com/tomaspolak82-commits/booking-qa-suite): do kopie rezervačního systému massage-booking se přes Claude API vloží chyba, pustí se na ni sada testů a změří se, jestli ji testy chytí. Celé kolo řídí automatizace v n8n (spuštění, opakování při selhání prostředí, upozornění s odkazem na report).

Cíl: předvést malé softwarové firmě testování, AI a automatizaci jako jeden funkční výrobek.

## Stav

Návrh specifikace je v `docs/spec.md` a čeká na Tomášovo schválení (sekce 5 a 7). Stavba začne až po kroku B v booking-qa-suite (sada běží v GitHub Actions na Linuxu).

## Slepota

Agenti, kteří píšou testy v booking-qa-suite, nesmí vědět, jaké chyby se vkládají. Konkrétní chyby proto vznikají až v GitHub Actions a na disk se neukládají; prompty generátoru nepatří do repozitáře.
