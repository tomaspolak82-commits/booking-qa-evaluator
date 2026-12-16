# Rozhodnutí

## 2026-12-16 Repozitář na tomto PC, slepota pravidly

- **Co:** evaluator je lokální repozitář `C:\git\projects\booking-qa-evaluator`, ne repo jen v cloudu. Konkrétní chyby (mutanty) vznikají až v GitHub Actions a na disk se neukládají; prompty generátoru jsou jen v GitHub Secrets. V booking-qa-suite se má zakázat čtení této složky (návrh změny `.claude/settings.json` sady, schvaluje Tomáš).
- **Proč:** práce zůstává ve VS Code jako u ostatních projektů; na disku není nic, z čeho by šly poznat konkrétní chyby. Nahrazuje starší poznámku „repo evaluatoru se na tom PC neklonuje“.
- **Přehodnotit:** když by se na disk dostal seznam chyb nebo prompty generátoru.

## 2026-12-16 Orchestrace přes n8n

- **Co:** kolo měření řídí n8n, ne jen GitHub Actions.
- **Proč:** projekt má předvést testování i automatizaci dohromady (Tomáš 2026-12-16). Ruší starší poznámku, že orchestrace přes n8n neplatí.
- **Přehodnotit:** při spec, pokud n8n nebude mít kde běžet.
