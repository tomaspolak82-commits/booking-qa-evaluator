# Krok 5a: Opravy po kontrole celku

**Cíl:** kolo má konečný výsledek i po násilném ukončení, jeho záznam stačí k dohledání příčiny a měření nevidí dřívější chyby.
**Plní:** P2, P5, P6, P9
**Soubory:** změnit `runner/exec.mjs`, `runner/round.mjs`, `src/verdict.js`, `.github/workflows/round.yml`, `runs-repo/.github/workflows/round.yml`, `docs/architecture.md`, `docs/decisions.md`, `docs/roadmap.md`; testy `tests/exec.test.js`, `tests/round.test.js`, `tests/workflows.test.js` a jejich `tests/fixtures/`.
**Přebírá:** nálezy `critic` a `/code-review` z kroku 6 (2026-12-19).
**Předává:** `run(…, { timeoutMs })` vrací `error: 'timeout'`; `LIMIT_MINUTES` z `runner/round.mjs`; `isGreen`, `UNFINISHED_ROUND` z `src/verdict.js`; v záznamu kola navíc `<běh>-result.json` a `logs/<běh>-build.log`.

## Postup
- [x] Předběžný `verdict.json`, časové limity běhů, výstup sestavení v záznamu, rozhodnutí o zeleném běhu v `src/`; testy napřed.
- [x] `round.yml`: jen verdikt svého kola, opakovaný zápis, limit jobu; volající workflow: `queue: max`.
- [x] Architektura, rozhodnutí, roadmapa.
- [x] Druhý názor (Gemini 4 Neon high): zpřísněné testy A5 a A8, test stavu `known_bug`, generátor v části 2 v samostatném jobu.
- [x] Tomáš: „pushni“ pro toto repo (2026-12-19, `7cb6e85`).
- [x] Soukromé repo: `round.yml` nahradit obsahem `runs-repo/.github/workflows/round.yml` přes web GitHubu (Výsledek kroku 5) a porovnat hash blobu.
- [x] Tomáš: ručně spustit kolo 2, `attempt` 1, `mode` trial, `suite_commit` = `4dea74ea65b11cebfb8d35762223265832e9003a` (`main` repa QA Suite 2026-12-19).

## Hotovo, když
- [x] `npm test` → 95 pass, 0 fail na Windows i na Linuxu (kontejner `node:24.16.0`).
- [x] GitHub přijme volající workflow s `queue: max` (`actionlint` volbu zatím nezná, dokumentace GitHubu ano).
- [x] Kolo 2: `trials/2/verdict.json` má `state` `caught`, `log-check` napíše `markers=0`, v `trials/2/logs/` jsou `baseline-build.log` a `mutant-build.log`.

## Výsledek
- Kolo 2 (2026-12-19, běh 50460052298, spustil Tomáš): tři joby `success`, verdikt `caught`. Chybu chytil stejný test jako v kole 1 (TC-01-08); čistý běh 148 prošlo, běh s chybou 147 prošlo a 1 spadl. `log-check: done logs=2 markers=0`, totéž hledáním ve staženém logu na PC. Měření 15,5 minuty.
- V `trials/2/` jsou `baseline-result.json`, `mutant-result.json` a v `logs/` oba výstupy sestavení.
- Soukromé `round.yml` je shodné s předlohou, GitHub ho s `queue: max` přijal a spustil. Samotné čekání více kol ve frontě vyzkoušené není.
- `npm test` → 95 pass, 0 fail.
- Nález (nízká): `commit` v `<běh>-result.json` je commit soukromého repa, ne sady. `scripts/ci-run.mjs` sady ho bere z `GITHUB_SHA`, který v kole patří soukromému repu. Verdikt ani souhrn pole nečtou, správný commit je `suiteCommit` v `summary.json`. Návrh: v části 2 předat sadě `GITHUB_SHA` = commit sady, spolu s nejbližším novým pinem.
