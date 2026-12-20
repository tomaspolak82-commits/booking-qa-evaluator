# Druhý názor na strukturu a plán (2026-12-20)

Oponenti: Codex gpt-6.3-astra (high, 12 nálezů) a Gemini 4 Neon (high, 10 nálezů), ke commitu `460ff5b`. Dostali dokumenty, kód, workflow kola a test architektury, bez pokynu generátoru a bez výstupů ze soukromého repa. Nálezy ověřil Claude v kódu nebo pokusem na vymyšlených datech; závažnost je po ověření.

Závěr obou: struktura i pořadí částí jsou dobré, kolo nanečisto č. 3 ano, s úpravou.

## Opraveno před kolem nanečisto č. 3

| Kdo | Nález | Závažnost |
|---|---|---|
| Neon | Kontrolor odpovídal jen ano nebo ne, po odmítnutí nešlo zjistit proč | střední |
| Astra | Název běhu neobsahoval režim, zkušební, nanečisto i ostré kolo se stejným číslem by n8n nerozlišil | střední |
| oba | Krok 9a nekontroloval, které modely odpověděly, ani soubor `rationale.md` | střední |

## Přijato na později

Všechno je zapsané v `docs/roadmap.md`.

| Kdo | Nález | Závažnost | Ověřeno |
|---|---|---|---|
| oba | Chyběla kritéria pro rozhodnutí po 5 kolech | vysoká | čtením; kritéria jsou zapsaná |
| Neon | Roadmapa dávala před ostrá kola celou část 6, rozhodnutí jen zákazy | střední | čtením |
| oba | Chybí návod pro ruční kola | střední | čtením |
| Astra | Souhrn vzniká před kontrolou úniku, plán n8n na ni nečeká | střední | `round.yml` |
| Astra | Oblast bez použitelných chyb se po 12 ostatních losuje pořád | střední | pokus |
| Astra | Srovnání verzí sady nedokazuje zlepšení | střední | úvaha, chyby se neopakují |
| Astra | Test, který je jen v běhu s chybou, se ignoruje | nízká | pokus: `not_caught` |
| Astra | Opakovaný job `keep` vrátí odmítnutou chybu | nízká | pokus |
| oba | README a architektura jsou místy nepřesné | nízká | čtením |

## Vědomě neřešíme

- Stejná změna s přidaným komentářem má jiný otisk (Astra, pokus potvrdil). Oprava by změnila uložené otisky a model dostává dřívější chyby oblasti s pokynem neopakovat je.
- Oblasti se s jádrem sady porovnávají jen ručně (Astra). 2026-12-20 sedí: všech 24 skupin scénářů má v sadě `4dea74e` aspoň jeden soubor s testy jádra.
- Skripty zkoušky modelů by šlo přesunout do vlastní složky nebo sloučit (oba). Nic to teď nezlepší.

## Odmítnuto

- Chybějící měsíční rozpočet jako vysoký nález (Astra): vědomě přijato v zápisu „Ostrá kola před n8n a stránkou“, drží ho limity na klíčích.
- n8n nerozliší nesestavenou chybu od selhaného zápisu (Neon): `record` po `no_bug` skončí úspěchem (pokus).
- Špatná verze `@babel/parser` v architektuře (Neon): text uvádí verzi sady a ta sedí.
- Další kontrola zdůvodnění u všech 5 kol (Neon): dělá ji druhý model před testy.
- Nečíst v kole `model-trials/` (Neon): je to pojistka R14.
