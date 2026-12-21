# Krok 4: E-maily a výpadky

**Cíl:** Tomáš z předmětu pozná, co se stalo, a krátký výpadek ho neruší.
**Plní:** P7, P8, P12, R7, R8, R18.
**Soubory:** změnit `n8n/code/mail.js`, `n8n/workflow.json`, `tests/n8n-mail.test.js`.
**Přebírá:** workflow a `mail` z kroku 3.
**Předává:** ověřené e-maily všech druhů z `kind`.

## Postup
- [ ] E-mail `budget` rozliší tři případy: strop, kolo narazilo na vlastní limit (`stopped` je `null`), útrata není známá, protože selhal běh Status (akce: pustit workflow Status a pak tlačítko).
- [ ] Neúspěšný `publish-rounds.yml`: `decide` ho chce znovu každý tik, GitHub by tak posílal e-mail o padlém běhu každých 15 minut. Opakování omezit a po posledním poslat jeden e-mail.
- [ ] doplnit při uzavření kroku 3

## Hotovo, když
- [ ] Tomáš dostane tři zkušební e-maily (výsledek, selhání prostředí, pád testu) a podle předmětu bez otevření pozná, o který jde
- [ ] e-mail, který chce akci, má složku a hotový text pro novou session
- [ ] nedostupný GitHub 30 minut → žádný e-mail; déle než 2 h → jeden
- [ ] strop 0 USD a strop 0 minut → kolo se nespustí, jeden e-mail

## Výsledek
(vyplní se při uzavření)
