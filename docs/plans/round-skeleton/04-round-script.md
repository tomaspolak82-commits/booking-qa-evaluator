# Krok 4: Skript kola a workflow

**Cíl:** v repu je celé zkušební kolo: skript kola v `runner/`, znovupoužitelné workflow a volající workflow pro soukromé repo, s testem oprávnění (A8).
**Plní:** P2, P5, P9
**Soubory:** vytvořit `runner/round.mjs`, `config/trial-bug.json`, `.github/workflows/round.yml`, `runs-repo/.github/workflows/round.yml`, `tests/workflows.test.js`; smazat `runs-repo/.github/workflows/spike.yml` a `runs-repo/spike/trial.patch`; změnit `docs/architecture.md` a `tests/architecture.test.js` podle odpovědi na otázku 3 (zkušební režim, `trials/`, `config/trial-bug.json`), s zápisem do `docs/decisions.md`.
**Přebírá:** `runner/exec.mjs` `run`, `runner/log.mjs` `logStep` a `guard` (krok 1); `roundVerdict`, `isFinal`, `buildSummary`, `summaryProblems` (krok 3); přepínač sady, cesty k `record.json`, minuty a zkušební chyba (Výsledek kroku 2).
**Předává:**
- `.github/workflows/round.yml`: `on: workflow_call` se vstupy `round_id` (číslo), `suite_commit` (40 znaků), `evaluator_commit` (40 znaků, stejný jako pin v `uses:`), `mode` (v části 1 jen `trial`).
- `runs-repo/.github/workflows/round.yml`: `on: workflow_dispatch` se stejnými vstupy kromě `evaluator_commit`, vstup `attempt` (číslo pokusu), `run-name` obsahuje číslo kola i pokusu, `concurrency: { group: round, cancel-in-progress: false }`, `permissions: { contents: write, actions: read }` (jen soukromé repo; `actions: read` potřebuje job `log-check` z kroku 5, volané workflow oprávnění jen snižuje, ověřeno v dokumentaci GitHubu 2026-12-18). Job měření má `contents: read`; zápis záznamu do soukromého repa dělá samostatný job (`needs`), který dostane jen artefakt `out/`, takže sestavení a testy upravené aplikace neběží s tokenem pro zápis.
- Záznam kola v soukromém repu: `trials/<id>/verdict.json` (`state`, `caughtBy`), `trials/<id>/summary.json` (souhrn podle A4, oblast `trial`), `trials/<id>/baseline-record.json`, `trials/<id>/mutant-record.json`, `trials/<id>/logs/*.log`.
- Záznam pokusu: selhání přípravy nebo `api_unavailable` (před čistým během) zapíše jen `trials/<id>/attempts/<attempt>.json` a `verdict.json` nezapíše; opakování téhož kola s dalším `attempt` proto proběhne (architektura, Kolo v Actions).
- Kontrola opakování: když `trials/<id>/verdict.json` už má stav, pro který `isFinal` vrátí `true`, skript skončí kódem 0 bez práce a zaloguje `round: skipped`.

## Postup
- doplnit při uzavření kroku 3 (a podle Výsledku kroku 2)

## Hotovo, když
- [ ] `npm test` → vše projde včetně `tests/workflows.test.js` (A8: nejmenší oprávnění, `persist-credentials: false` u cizích rep, žádný zápis do repa sady ani aplikace, `evaluator_commit` = pin v `uses:`; test `no-write-access-to-other-repos`).
- [ ] Opačná zkouška: dočasně `permissions: write-all` v `round.yml` → `tests/workflows.test.js` spadne; vrátit.
- [ ] `runner/round.mjs` spuštěný na PC se zástupným `exec` (podstrčené `result.json` a `record.json` obou běhů) zapíše `verdict.json` se stavem `caught` a platný `summary.json`; druhé spuštění se stejným číslem nic nezmění.

## Výsledek
