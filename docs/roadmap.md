# booking-qa-evaluator: pořadí částí

Plán další části se píše, až je předchozí hotová a prošla kontrolou souladu.

| # | Část | Plní (P…) | Plán | Stav |
|---|---|---|---|---|
| 1 | Hrubé kolo v Actions: test architektury, soukromé repo, čistý běh jádra, ručně podstrčená zkušební chyba ve zkušební kopii, verdikt po jednotlivých testech a záznam, jedno kolo najednou, spuštění ručně z GitHubu. Hned i základ slepoty: výstup podprocesů do souborů, zkušební značka v chybě se nesmí objevit v logu, kontrola souhrnu, zákazy v `.claude/settings.json` | P2, P5, P6, P9 (část), R1, R2, R4, R9, R13 | [round-skeleton](plans/round-skeleton/plan.md) | rozdělaná |
| 2 | Generátor: oblasti, Gemini API (placená úroveň, vlastní klíč a projekt se stropem; model Hydrogen nebo Neon podle zkoušky), změna A3 a A9 na knihovnu Googlu ověřenou v Context7, kontrola platnosti, otisky, zdůvodnění, 3 pokusy, výpočet útraty; zkouší se jen ve zkušební kopii. Oblasti jen ty, které pokrývají testy `@core` (Tomáš 2026-12-18; seznam z testů jádra sady). Generátor dostane zdroj souborů oblasti a zdůvodnění dřívějších chyb jen z vybrané oblasti (otisky kontroluje kód); oblasti se ověří proti aktuálnímu `APP_COMMIT` (chybějící soubor = chyba nastavení, ne `invalid`) | P3, P4, P12 (útrata), R5, R10, R12 | zatím ne | čeká |
| 3 | n8n: tik, spuštění a hlídání běhu, opakování po výpadku (8 tiků za sebou), hlídač, rozpočet, zastavení, tři druhy e-mailů s větou „otevři složku … a napiš …“, zápis souhrnu; hlídač zvenku v GitHubu (4 dny bez kola) | P1, P7, P8, P12, R7, R8, R13 | zatím ne | čeká |
| 4 | Veřejná stránka a README: historie kol, skóre od 10 platných kol, počtem („jádro sady chytilo 7 z 10“), ne procenty, vysvětlení slepoty a mezí | P10, P11, R3, R4, R6 | zatím ne | čeká |
| 5 | Měsíční kritik a zpochybnění kol, odloženo až po prvních 10 ostrých kolech (Tomáš 2026-12-18); do té doby Tomáš čte ručně náhodný vzorek kol. Před první zprávou vypnout e-mailová upozornění GitHubu na issues soukromého repa (jinak přijde text kritika e-mailem) a ověřit cvičným issue | P13 | zatím ne | čeká |
| 6 | Slepota a ostrý start: kontrola úniku, zákaz v sadě pro soukromé repo, zákaz `gh run view --log` a `gh run download` soukromého repa v `.claude/settings.json` tohoto repa (v části 1 povolené kvůli zkušebním během), první ostré kolo, Tomášova kontrola | P9, P4 a P5 (člověk), R4, R11 | zatím ne | čeká |
