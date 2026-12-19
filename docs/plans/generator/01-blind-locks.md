# Krok 1: Zámky slepoty a testy při pushi

**Cíl:** session Claude Code nepřečte výstupy generátoru dřív, než první vzniknou, a testy tohoto repa běží i na GitHubu.
**Plní:** P9 (část); pravidla R21, R11.
**Soubory:** změnit `.claude/settings.json`, `tests/claude-settings.test.js`, `docs/architecture.md` (A11), `tests/workflows.test.js`; vytvořit `.github/workflows/ci.yml`.
**Přebírá:** seznam `PATTERNS` v `tests/claude-settings.test.js`, kontroly A8 v `tests/workflows.test.js`.
**Předává:** zakázané složky `model-trials/` a `rehearsals/` soukromého repa, zákaz stahování artefaktů.

## Postup
- [ ] Do `PATTERNS` přidat a nechat test selhat: `gh api *booking-qa-evaluator-runs/contents/model-trials*`, `gh api *booking-qa-evaluator-runs/contents/rehearsals*`, `gh api *booking-qa-evaluator-runs/commits*`, `gh api *booking-qa-evaluator-runs/compare*`, `gh api *booking-qa-evaluator-runs/tarball*`, `gh api *booking-qa-evaluator-runs/zipball*`, `gh api *booking-qa-evaluator-runs/actions/artifacts*`, `gh api *booking-qa-evaluator-runs/actions/runs/*/artifacts*`, `gh run download *` (schválně pro všechna repa: příkaz může mít repo až za přepínačem).
- [ ] Stejné vzory pro Bash i PowerShell do `.claude/settings.json`. Logy běhů (`gh run view --log`) zůstávají povolené: nesmí v nich nic být a bez nich nejde kolo ladit.
- [ ] A11 v architektuře: zkoušky generátoru jsou slepé jako ostrá kola, artefakty se nestahují vůbec, z `trials/` se čte dál, protože tam jsou jen kola s veřejnou zkušební chybou (jen text pravidla, žádný nový zákaz). Do první věty A11 doplnit `model-trials/` a `rehearsals/`. Změna podle oddílu „Změna“ (zápis do `docs/decisions.md`).
- [ ] `ci.yml`: `on: push` a `pull_request`, `permissions: contents: read`, checkout a setup-node na stejných commitech jako v `round.yml`, `node-version: '24.16.0'`, `npm test` (instalaci závislostí přidá krok 2). Kontroly A8 v `tests/workflows.test.js` platí i pro něj: `persist-credentials: false`, komentář s verzí akce, oprávnění jen nahoře a bez složených závorek. Do `PLANTED` přidat `ci.yml` s `contents: write`, které test odmítne.

## Hotovo, když
- [ ] `npm test` → 0 fail; bez nových vzorů v `settings.json` test padá
- [ ] příkaz `gh api` na `contents/model-trials` soukromého repa session odmítne (neexistující složka, pokus nic neprozradí)
- [ ] po Tomášově „pushni“: běh `ci.yml` na GitHubu je zelený (do té doby neodškrtnuté, další kroky na tom nestojí)

## Výsledek
