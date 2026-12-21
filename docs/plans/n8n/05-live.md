# Krok 5: Ostrý start

**Cíl:** měření běží samo.
**Plní:** P1, P8, P10.
**Soubory:** změnit `docs/live-rounds.md`, `.github/workflows/watchdog.yml` (zapnout plán), `docs/roadmap.md`.
**Přebírá:** `publish-rounds.yml` z kroku 2, ověřené workflow z kroku 4.
**Předává:** měření v provozu, první kolo z plánu.

## Postup
- [ ] `watchdog.yml`: do `on:` přidat `schedule` s `cron: '23 6 * * 1,4'` (pondělí a čtvrtek, UTC); e-mail o padlém běhu chodí tomu, kdo řádek naposledy změnil. Test, že plán ve workflow je.
- [ ] doplnit při uzavření kroku 4. Před zapnutím popsat Tomášovi dopad (co poběží, cena, co se objeví na stránce, vypínač) a počkat na jeho souhlas.

## Hotovo, když
- [ ] Tomáš workflow zveřejní a kolo 11 se spustí samo
- [ ] e-mail přijde jednou, kolo 11 je na stránce a posudky kol 1 až 10 zůstaly

## Výsledek
(vyplní se při uzavření)
