# Krok 1: Zámky slepoty a testy při pushi

**Cíl:** session Claude Code nepřečte výstupy generátoru dřív, než první vzniknou, a testy tohoto repa běží i na GitHubu.
**Plní:** P9 (část); pravidla R21, R11.
**Soubory:** změnit `.claude/settings.json`, `tests/claude-settings.test.js`, `docs/architecture.md` (A11), `tests/workflows.test.js`; vytvořit `.github/workflows/ci.yml`.
**Přebírá:** seznam `PATTERNS` v `tests/claude-settings.test.js`, kontroly A8 v `tests/workflows.test.js`.
**Předává:** zakázané složky `model-trials/` a `rehearsals/` soukromého repa, zákaz stahování artefaktů.

## Postup
- [x] Do `PATTERNS` přidat a nechat test selhat: `gh api *booking-qa-evaluator-runs/contents/model-trials*`, `gh api *booking-qa-evaluator-runs/contents/rehearsals*`, `gh api *booking-qa-evaluator-runs/commits*`, `gh api *booking-qa-evaluator-runs/compare*`, `gh api *booking-qa-evaluator-runs/tarball*`, `gh api *booking-qa-evaluator-runs/zipball*`, `gh api *booking-qa-evaluator-runs/actions/artifacts*`, `gh api *booking-qa-evaluator-runs/actions/runs/*/artifacts*`, `gh run download *` (schválně pro všechna repa: příkaz může mít repo až za přepínačem).
- [x] Stejné vzory pro Bash i PowerShell do `.claude/settings.json`. Logy běhů (`gh run view --log`) zůstávají povolené: nesmí v nich nic být a bez nich nejde kolo ladit.
- [x] A11 v architektuře: zkoušky generátoru jsou slepé jako ostrá kola, artefakty se nestahují vůbec, z `trials/` se čte dál, protože tam jsou jen kola s veřejnou zkušební chybou (jen text pravidla, žádný nový zákaz). Do první věty A11 doplnit `model-trials/` a `rehearsals/`. Změna podle oddílu „Změna“ (zápis do `docs/decisions.md`).
- [x] `ci.yml`: `on: push` a `pull_request`, `permissions: contents: read`, checkout a setup-node na stejných commitech jako v `round.yml`, `node-version: '24.16.0'`, `npm test` (instalaci závislostí přidá krok 2). Kontroly A8 v `tests/workflows.test.js` platí i pro něj: `persist-credentials: false`, komentář s verzí akce, oprávnění jen nahoře a bez složených závorek. Do `PLANTED` přidat `ci.yml` s `contents: write`, které test odmítne.

## Hotovo, když
- [x] `npm test` → 0 fail; bez nových vzorů v `settings.json` test padá
- [x] příkaz `gh api` na `contents/model-trials` soukromého repa session odmítne (neexistující složka, pokus nic neprozradí)
- [ ] po Tomášově „pushni“: běh `ci.yml` na GitHubu je zelený (do té doby neodškrtnuté, další kroky na tom nestojí)

## Výsledek

- Vzniklo: 9 nových zákazů pro Bash i PowerShell, `.github/workflows/ci.yml`, nové znění A11, zápis v `docs/decisions.md`, tři nové testy workflow. V `docs/roadmap.md` (část 6) je poznamenané, co už je zakázané tady a co chybí v repu QA Suite.
- `npm test` → 124 pass, 0 fail. Před změnou padaly čtyři testy: chybějící zákazy a chybějící `ci.yml`.
- `gh api` na `contents/model-trials` soukromého repa → odmítnuto v Bash i v PowerShellu (2026-12-19).
- Zbývá: běh `ci.yml` na GitHubu po Tomášově „pushni“. Na Linuxu testy tohoto repa zatím neběžely. Kroky 2 až 4 na tom nestojí; i závislost kroku 4 na kroku 1 je splněná (zákazy a `ci.yml` existují).
