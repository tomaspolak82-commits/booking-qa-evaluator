# Krok 1: Základ repa a test architektury

**Cíl:** repo má `npm test`, test architektury hlídá A1, A2, A3, A5 a A9, podprocesy jdou spustit jen s výstupem do souboru a Claude Code tohoto repa má zákazy podle A11.
**Plní:** P9
**Soubory:** vytvořit `package.json`, `tests/architecture.test.js`, `runner/log.mjs`, `runner/exec.mjs`, `tests/exec.test.js`, `tests/fixtures/exec-child.mjs`, `.claude/settings.json`, `tests/claude-settings.test.js`.
**Přebírá:** `docs/architecture.md` (tabulka Díly, A1–A13), `.gitignore`.
**Předává:**
- `runner/log.mjs`: `logStep(name, status, numbers = {})` vypíše jeden řádek `<name>: <status> k=v …`; `name` a `status` jen `/^[a-z0-9_ -]+$/i`, hodnoty v `numbers` jen konečná čísla, jinak vyhodí chybu. `guard(fn, errorFile)` spustí `fn`, neošetřenou chybu zapíše celou do `errorFile`, do logu jen `error: <kód>` (`error.code` nebo `unhandled`) a vrátí kód 1.
- `runner/exec.mjs`: `run(command, args, { cwd, env, logFile })` → `{ code, durationMs }`; stdout i stderr jdou do `logFile` (připisuje), z `env` (výchozí `process.env`) vždy odebere `GITHUB_STEP_SUMMARY` a `GITHUB_OUTPUT`; nikdy nevyhazuje kvůli nenulovému kódu. Když se příkaz nespustí vůbec (chybí program), zapíše chybu do `logFile` a vrátí `{ code: null, durationMs, error: <error.code> }`.

## Postup
- [ ] `package.json`: `"name": "booking-qa-evaluator"`, `"private": true`, `"type": "module"`, `"engines": { "node": "24.16.0" }`, `"scripts": { "test": "node --test tests/" }`, žádné `dependencies`. Ověř spuštěním: `npm test` s jedním prázdným testem v `tests/` vypíše `# tests 1`; když `node --test tests/` soubory nenajde, použij `node --test "tests/**/*.test.js"` a zapiš to do Výsledku.
- [ ] `tests/architecture.test.js`: kontroly jako čisté funkce nad seznamem souborů a jejich textem (cesty z `git ls-files --cached --others --exclude-standard`, spuštěné v testu přes `node:child_process`; `tests/` to smí), a k nim testy:
  - A1: každý soubor je v kořeni ze seznamu (`README.md`, `package.json`, `package-lock.json`, `.gitignore`, `LICENSE`) nebo ve složce z tabulky Díly; importy (`import … from`, `import(…)`) jen podle sloupce „Smí používat“ (relativní cesty přeložit na díl).
  - A2: v `src/` a `site/lib/` žádný import `node:fs`, `node:child_process`, `node:net`, `node:http`, `node:https` (i bez `node:`) ani `fetch(`.
  - A3: import `@anthropic-ai/sdk` a text `api.anthropic.com` jen v `runner/generate.mjs` a `runner/critic.mjs`. Čtení pokynu generátoru z `process.env` (druhá část A3) se přidá v části 2, kde pokyn vzniká.
  - A5: v `runner/` žádné `console.`, `process.stdout`, `process.stderr` ani `child_process` mimo `runner/log.mjs` a `runner/exec.mjs`.
  - A9: `dependencies` a `devDependencies` jen `@anthropic-ai/sdk` a `@babel/parser`, verze bez `^` a `~`.
  - Ke každému pravidlu test „opačně“: funkce dostane podstrčený soubor s porušením (text v testu) a musí vrátit nález.
- [ ] `runner/log.mjs` a `runner/exec.mjs` podle Předává (`exec` otevře `logFile` přes `fs.openSync(…, 'a')` a předá deskriptor do `stdio`).
- [ ] `tests/fixtures/exec-child.mjs` zavolá `run(process.execPath, ['-e', "console.log('QA-TRIAL-MARKER-5c1e'); console.error('QA-TRIAL-MARKER-5c1e')"], …)`. `tests/exec.test.js` ho spustí a ověří: výstup rodiče značku neobsahuje, `logFile` ji obsahuje dvakrát, podproces nevidí `GITHUB_STEP_SUMMARY` ani `GITHUB_OUTPUT`, nenulový kód vrátí bez výjimky. Test pro `logStep` (text místo čísla vyhodí chybu) a `guard` (chyba jde do souboru, ne do výstupu).
- [ ] `.claude/settings.json`, `permissions.deny` podle A11: čtení `rounds/`, `ledger.json`, `summaries/` soukromého repa přes `gh api`, `gh issue` v soukromém repu, `git clone` soukromého repa, stejné pro nástroj PowerShell. Syntaxi pravidel ověř v dokumentaci Claude Code (agent `claude-code-guide`). `trials/` a logy a artefakty zkušebních běhů zakázané nejsou (Tomáš 2026-12-17); Pravidla rozlišit zkušební a ostrý běh neumí (`gh run view` dostává jen číslo běhu), proto `gh run view --log` a `gh run download` v části 1 nezakazuj. Zákaz přidá část 6 před prvním ostrým kolem; zapiš to do `docs/roadmap.md` k části 6.
- [ ] `tests/claude-settings.test.js`: soubor je platný JSON a obsahuje každé zakázané pravidlo z předchozího bodu.

## Hotovo, když
- [ ] `npm test` → všechny testy projdou, 0 selhání.
- [ ] Opačná zkouška naostro: dočasný soubor `runner/tmp-violation.mjs` s `console.log('x')` → `npm test` spadne na A5; po smazání zase projde.
- [ ] `node --version` → `v24.16.0` (jinak to zapiš do Výsledku jako odchylku prostředí).

## Výsledek
