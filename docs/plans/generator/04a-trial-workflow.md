# Krok 4a: Workflow zkoušky modelů

**Cíl:** zkoušku modelů jde spustit jedním ručním workflow v soukromém repu a její výsledek se zapíše slepě.
**Plní:** P4, P12 (útrata); bod 15, pravidla R14, R19, R21.
**Soubory:** vytvořit `runner/model-trial.mjs`, `.github/workflows/model-trial.yml`, `runs-repo/.github/workflows/model-trial.yml`, `tests/model-trial.test.js`; změnit `tests/workflows.test.js`, `docs/architecture.md`.
**Přebírá:** `generateMutant`, `apiFailure`, `config/models.json`, `config/limits.json` z kroku 4; `logStep` a `guard` z `runner/log.mjs`.
**Předává:** `model-trials/<id>/` v soukromém repu: `mutants.json` (chyby s otiskem, oblastí, modelem, zdůvodněním a útratou) a `rationales.md` (zamíchaná zdůvodnění bez jmen modelů a bez kódu).

## Postup
(doplnit při uzavření kroku 4)

## Hotovo, když
- [ ] `npm test` → 0 fail; test: do logu nejde text chyby, odpovědi API ani pokynu
- [ ] test: job s klíčem nespouští kód aplikace, sestavení chyb běží v jobu bez oprávnění a bez klíče, zapisuje jen job bez cizího kódu
- [ ] test: `rationales.md` nemá jméno modelu ani kód; útrata se zapíše i po selhání

## Výsledek
