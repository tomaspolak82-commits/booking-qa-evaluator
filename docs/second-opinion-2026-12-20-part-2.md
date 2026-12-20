# Druhý názor na plán, bezpečnost a únik před krokem 9 (2026-12-20)

Oponenti: Codex gpt-6.3-astra (high, 10 nálezů) a Gemini 4 Neon (high, 14 nálezů), ke commitu `288f8c2`. Dostali dokumenty, kód, workflow a názvy testů, bez pokynu generátoru a bez výstupů ze soukromého repa. Nálezy jsou ověřené v kódu nebo pokusem na vymyšlených datech; závažnost je po ověření.

Závěr obou: směr je dobrý, odeslání commitů na GitHub nic nebrání, klíč ani pokyn nenašli. Historie neodeslaných commitů prošla `gitleaks` bez nálezu.

## Opraveno před krokem 9

| Kdo | Nález | Závažnost | Ověřeno |
|---|---|---|---|
| oba | Opakování kola s jiným commitem sady přepsalo, pro kterou sadu chyby vznikly; další pokus je pak změřil proti jiné verzi | střední | pokus: třetí spuštění skončilo `ready` |
| Astra | Když zmizí `prepared.json` kola a `ledger.json` zůstane, nové chyby přepsaly otisky starých (R5, R14) | střední | pokus: zůstalo 0 ze 3 otisků |
| oba | `log-check` skončil bez nálezu, i když v seznamu chyběl log `keep` nebo `record`, nebo když se nenahrály texty chyb | střední | pokus: `markers=0`, kód 0 |
| Astra | Aplikace s vyzkoušenou chybou mohla v jobu `measure` přečíst i další připravené chyby | nízká | čtením; soubor se teď maže hned po načtení |
| Neon | Po kontrole zůstalo sestavení s chybou v `.next` těsně před čistým během; sada před svým sestavením složku nemaže | nízká | `scripts/lib/run-suite.mjs` sady |
| Neon | Krok s měřením neměl limit kratší než job | nízká | `round.yml`, teď 140 ze 145 minut |
| oba | Diagram sliboval skóre od 5 kol místo 10, README uváděl generátor jako budoucí práci | nízká | zadání, R6 |

## Přijato na později

| Kdo | Nález | Závažnost | Kam |
|---|---|---|---|
| Neon | Kontrolní model vidí jen změněný soubor, ne zbytek oblasti. Může potvrdit chybu, kterou zachytí jiná vrstva, a ta pak neprávem sníží skóre | střední | krok 10, před prvním ostrým kolem |
| Neon | Oblast s 26 řádky (lhůty pro rezervaci) zkouška modelů nevylosovala, takže nevíme, jestli v ní půjdou vyrábět chyby | střední | krok 10 |
| Neon | Tři chyby předem stojí trojnásobek, přitom ve zkoušce se sestavilo 10 z 10 | nízká | krok 10, podle čísel z kroku 9 |
| Astra | Když testy doběhnou a selže jen zápis záznamu, nové spuštění kola je zopakuje (R8) | střední | část 3: n8n neopakuje kolo, ve kterém job `measure` začal testy |
| Neon | Konečný `infra_fail` bez souhrnu by n8n opakoval až do zásahu hlídače | střední | část 3 |

## Vědomě neřešíme

- Otisk se liší, když se aplikace přeformátuje a řádek se zalomí jinde (Astra, pokus potvrdil). Aplikace je na pevném commitu; oprava by změnila už uložené otisky.
- Při přerušení uprostřed volání se ztratí cena nejvýš jednoho volání (Astra). Útratu drží i limit na klíči.
- Když se aplikace s chybou sestaví při kontrole, ale ne při měření, kolo skončí `invalid` (Astra). Do skóre se nepočítá.
- Úplné oddělení aplikace s chybou od sady a síť v jobu `measure` (Astra). Job nemá klíče ani práva; úmyslně škodlivou chybu od modelu nečekáme.
- `log-check` nehledá chyby z dřívějších kol ani části řádků (Neon). Do logu jdou jen kódy a čísla přes `runner/log.mjs`.
- Konflikt při zápisu do soukromého repa se ve smyčce nevyřeší (Neon). Skupina souběhu pouští kola po jednom.
- Starý pin zkoušky modelů (Neon). Posunout před další zkouškou.
- Kolo bez použitelné chyby zbytečně instaluje prohlížeč a databázi (Neon). Stojí to pár minut a bude vzácné.

## Odmítnuto

- Pevná adresa databáze v kontrole startu je nejpravděpodobnější příčina pádu (Neon): sedí se skripty sady (`scripts/ci/db-up.sh`) a aplikace za běhu čte jen `DATABASE_URL` a `ALTCHA_HMAC_KEY`. Skutečný běh ověří kolo `trial`.
- `allow_fallbacks: false` (Neon): vypnulo by i přechod mezi povolenými poskytovateli, výběr už omezuje `only`.
- Chyba z běhu, který spadl na prostředí, se nemá počítat do střídání oblastí (Neon): R14 počítá každou použitou chybu.
- Přerušení v kroku 9 je závod s časem (Astra): mezi `keep` a testy je instalace, databáze a sestavení, tedy několik minut, a log sleduje člověk, ne session.
