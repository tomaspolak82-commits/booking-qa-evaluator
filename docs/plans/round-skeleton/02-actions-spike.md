# Krok 2: Pokus v Actions: dva běhy v jednom jobu

**Cíl:** je ověřené, že v jednom jobu soukromého repa jde připravit sadu jednou a pustit jádro dvakrát (čistě a se zkušební chybou), a víme, kolik to trvá minut.
**Plní:** P2, P5
**Soubory:** vytvořit `runs-repo/.github/workflows/spike.yml` a `runs-repo/spike/trial.patch` (dočasné, smaže je krok 4).
**Přebírá:** přepínač sady pro běh se změněnou aplikací: `QA_ALLOW_DIRTY_APP=1` (jen spolu s `GITHUB_ACTIONS=true`), commit sady `7f4b82d`, na `main` od 2026-12-18. `HEAD` aplikace se musí rovnat `APP_COMMIT`; nový soubor v `app_src` nejdřív `git -C app_src add`, jinak se běh odmítne; při `build_fail` nevznikne `record.json`.
**Předává:** do Výsledku a do kroku 4: název přepínače sady, délku přípravy a každého běhu v minutách, cestu k `record.json` po běhu (`reports/last-run.json` a `reports/runs/<runId>/record.json`), jestli se databáze znovu založila, a text zkušební chyby (soubor, původní a nový úsek) pro `config/trial-bug.json`.

## Než začneš (Tomáš)
1. Hotovo 2026-12-18: přepínač v repu QA Suite je na `main`.
2. Tomáš napíše „pushni“ pro `spike.yml` a `trial.patch` do soukromého repa `booking-qa-evaluator-runs` (repo je prázdné, půjde o první commit).

## Postup
- [x] Vyber zkušební chybu: v `massage-booking` na commitu `APP_COMMIT` najdi chování, které ověřuje aspoň jeden test `@core` sady (`grep -r "@core" tests/` v sadě), a navrhni náhradu jednoho úseku, která ho rozbije a obsahuje text `QA-TRIAL-MARKER-5c1e` (např. v textu odpovědi nebo hlášky). Aplikace se s ní musí sestavit.
- [x] `spike.yml`: `on: workflow_dispatch`, `permissions: contents: read`, `concurrency: spike`, job `ubuntu-24.04`, `timeout-minutes: 45`. Kroky:
  1. checkout sady (`main`, `persist-credentials: false`) do `suite`, přečti `APP_COMMIT` stejně jako `e2e-core.yml` sady, checkout aplikace do `suite/app_src`;
  2. Node 24.16.0, `npm ci` sady a aplikace, instalace Chromium, databáze, role: přesně jako `e2e-core.yml`, výstup každého příkazu do `out/setup.log` (`> … 2>&1`);
  3. běh 1: `node scripts/ci-run.mjs > ../out/run1.log 2>&1` s `GITHUB_STEP_SUMMARY=` prázdnou, ulož kód; zkopíruj `reports/result.json` a `reports/last-run.json` do `out/run1-*`;
  4. kontrolní běh: druhý čistý běh stejně jako běh 1, kopie do `out/run1b-*` (měří, kolik testů přejde passed→failed/timedOut bez jakékoli chyby, tedy falešné „chyceno“ z nestabilních testů);
  5. sonda: `psql` jako admin vytvoří tabulku `spike_probe` v `booking_qa_test`;
  6. zkušební chyba přes `git -C app_src apply` ze souboru `spike/trial.patch` soukromého repa (checkout soukromého repa s `persist-credentials: false`; patch nikdy ve skriptu workflow: GitHub vypisuje text kroku `run:` do logu), běh 2 se stejným přesměrováním a s přepínačem sady, kopie do `out/run2-*`;
  7. kontrola sondy: existuje `spike_probe`? (očekáváno ne);
  8. do logu jen čísla: kódy běhů, počet testů všech běhů, počet ID z běhu 1 chybějících v běhu 2, počet testů passed→failed mezi během 1 a 1b a mezi během 1 a 2, počet výskytů značky v `out/`, minuty kroků;
  9. `actions/upload-artifact` se složkou `out/`, `retention-days: 7`.
- [ ] Po Tomášově „pushni“ spusť běh (`gh workflow run spike.yml -R tomaspolak82-commits/booking-qa-evaluator-runs`), počkej na konec (`gh run watch`) a stáhni artefakt (zkušební data, otázka 3).

## Rozdělané
- Hotové a commitnuté: `spike.yml` a `trial.patch`. Chyba: `src/texts/cs.ts` řádek 431, hláška `INVALID_LOCATION` dostane na konec značku; má ji chytit test jádra TC-01-08. Patch jde na `APP_COMMIT` použít (`git apply --check`), výpočet čísel ověřen na vzorku ze záznamu sady, actionlint hlásí jen styl SC1007 (záměrně prázdné proměnné).
- První krok po „pushni“: odeslat obsah `runs-repo/` do kořene soukromého repa. Repo se neklonuje (A11): ve scratchpadu `git init -b main`, zkopírovat soubory, commit, `git push`. Přes `gh api` workflow nejspíš nepůjde, token `gh` nemá rozsah `workflow`. `trial.patch` musí mít konce řádků LF (`git show HEAD:runs-repo/spike/trial.patch` je má).
- Značka nesmí být ve `spike.yml` ani v komentáři: GitHub vypisuje text kroků `run:` do logu.

## Hotovo, když
- [ ] `gh run view <id> -R …-runs --json conclusion` → `success`.
- [ ] `out/run1-result.json` má `status` `ok` nebo `known_bug`; běh 2 není `REFUSED` a jeho `record.json` má `app.dirty: true`.
- [ ] Každé `id` testu z běhu 1 je i v běhu 2; aspoň jeden test má v běhu 1 `passed` a v běhu 2 `failed` nebo `timedOut`.
- [ ] Kontrolní běh 1b proběhl a počet přechodů passed→failed/timedOut mezi během 1 a 1b je zapsaný ve Výsledku (očekáváno 0; jiné číslo je nález pro sadu a pro pravidlo R2, řeší Tomáš před krokem 3).
- [ ] Sonda: `spike_probe` po běhu 2 neexistuje (databáze se znovu založila).
- [ ] `gh run view <id> --log -R …-runs | Select-String QA-TRIAL-MARKER-5c1e` → žádný řádek.
- [ ] Minuty celého jobu zapsané do Výsledku a do `docs/spec.md` oddíl 8 (Minuty GitHubu).

## Výsledek
