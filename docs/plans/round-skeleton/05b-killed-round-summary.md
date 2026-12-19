# Krok 5b: Souhrn i pro násilně ukončené kolo

**Cíl:** kolo, které GitHub ukončí uprostřed testů, má vedle konečného `verdict.json` i platný `summary.json`, takže ho n8n pozná jako skončené.
**Plní:** P6
**Soubory:** změnit `runner/round.mjs`, `runner/exec.mjs` (jen komentář), `docs/architecture.md`, `docs/decisions.md`; testy `tests/round.test.js`.
**Přebírá:** nález `critic` z druhého průchodu kroku 6 (2026-12-19); z kroku 5a `LIMIT_MINUTES`, `UNFINISHED_ROUND`, předběžný `verdict.json` v `runRound`; plán `killed` v `tests/fixtures/round-child.mjs`.
**Předává:** každé kolo s konečným `verdict.json` má i `summary.json`; jediná výjimka je souhrn, který neprošel kontrolou (A4).

Proč: předběžný `verdict.json` dělá z násilně ukončeného kola konečné, další pokus se přeskočí a souhrn už nevznikne. Architektura přitom říká, že běh s chybou a bez souhrnu je pád před skriptem kola; n8n by kolo zbytečně opakovalo a po 4 hodinách by hlídač zastavil měření.

## Postup
- [x] Test napřed, v „a round killed in the middle of the tests already has the final infra_fail“: pro oba případy `summary.json` projde `summaryProblems` (oblast `trial`), má `state` `infra_fail` a `minutes` 114.3. Spustit a vidět selhání.
- [x] `runRound` v `runner/round.mjs`: sestavení, kontrolu a zápis souhrnu vyčlenit do jedné funkce pro daný stav a minuty. Zavolat ji před zápisem předběžného `verdict.json` (stav `infra_fail`) a znovu na konci se skutečným stavem.
- [x] Minuty předběžného souhrnu = čas od začátku kola + součet `LIMIT_MINUTES` (horní mez, aby rozpočet n8n útratu minut nepodhodnotil); minuty konečného se počítají jako dosud.
- [x] Souhrn, který neprojde kontrolou, se nezapíše a případný předběžný `summary.json` se smaže. Když neprojde už předběžný, kolo pokračuje jako dnes a skončí `infra_fail` bez souhrnu; hlídá to stávající test „a summary that does not pass the check is not written…“.
- [x] Hodiny v `tests/fixtures/round-child.mjs` se posouvají o 14,26 minuty při každém volání `now()`. Volání navíc změní v testu „a caught bug…“ očekávané `minutes` z 14.3 na 28.5; očekávanou hodnotu uprav, je to vlastnost testu, ne chyba.
- [x] `runner/exec.mjs`, komentář u `killTree`: ukončí skupinu procesů; proces, který si založil vlastní skupinu, na Linuxu přežije do konce jobu. Nevadí to, po překročení limitu už kolo nic nespouští.
- [x] `docs/architecture.md`, „Kolo v Actions“, odstavec „Číslo kola přidělí n8n“: předběžně se zapíše i souhrn (minuty jako horní mez). Doplnit mez: když zmizí celý runner, nenahraje se nic a kolo se smí pustit znovu. `rounds/` v tom odstavci nech, zkušební `trials/` popisuje architektura zvlášť. `docs/decisions.md`: k existujícímu zápisu „2026-12-19 Kolo přežije násilné ukončení…“ připsat bod „Doplněno“, nový zápis nezakládat.

## Hotovo, když
- [x] `npm test` → 95 pass, 0 fail.
- [x] Nový test před opravou selhal na chybějícím `summary.json`.
- [x] Nové kolo v Actions se kvůli kroku nepouští: běžný průběh hlídají testy a násilné ukončení se v Actions spolehlivě vyvolat nedá. Push a nový pin v soukromém repu se udělají s nejbližší změnou kola v části 2, po Tomášově „pushni“.

## Výsledek
Hotovo 2026-12-19. `runRound` sestavuje, kontroluje a zapisuje souhrn v jedné funkci `writeSummary(state, minutes)`; volá ji před čistým během (`infra_fail`, čas + 100 minut) a znovu na konci. Neplatný souhrn smaže i předběžný.
- Nový test před opravou selhal na chybějícím `summary.json` (94 pass, 1 fail), po ní `npm test` → 95 pass, 0 fail.
- Souhrn se zapisuje těsně před předběžným `verdict.json`, takže verdikt bez souhrnu nevznikne ani při ukončení mezi oběma zápisy.
- V Actions neověřeno (záměrně, viz „Hotovo, když“): soukromé repo pouští starší kód kola až do pushe a nového pinu.
