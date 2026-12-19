# Krok 2: Oblasti aplikace

**Cíl:** existuje veřejný seznam oblastí s přesným vymezením kódu a testů jádra, který jde strojově ověřit proti aplikaci.
**Plní:** P3 (oblasti); bod 13, pravidlo R16.
**Soubory:** vytvořit `config/areas.json`, `src/areas.js`, `tests/areas.test.js`; změnit `package.json`, `package-lock.json`, `.github/workflows/ci.yml` (když už existuje z kroku 1).
**Přebírá:** nic. Aplikace na `APP_COMMIT` sady a seznam testů jádra se jen čtou.
**Předává:** `config/areas.json` = pole `{ id, name, parts: [{ file, names }], coreScenarios }`; `names` jsou jména funkcí nebo konstant na nejvyšší úrovni souboru, `["*"]` celý soubor. `src/areas.js`: `partRanges(text, names)` → `[{ name, start, end }]` nebo chyba, `areaProblems(areas, files)` → seznam textů.

## Postup
- [ ] Přidat `@babel/parser` 8.1.9 (`npm install --save-exact`), zkontrolovat, že A9 projde. Do `ci.yml` přidat před testy `npm ci --ignore-scripts`; když krok 1 ještě není hotový, zapsat to do něj. Job `measure` tohoto repa nic neinstaluje, proto v něm soubor s `@babel/parser` nesmí být importovaný (hlídat v kroku 8).
- [ ] Testy `partRanges` na vymyšleném TypeScriptu a TSX: exportovaná i neexportovaná funkce, konstanta se šipkovou funkcí, neznámé jméno = chyba, `*` = celý soubor.
- [ ] Testy `areaProblems`: méně než 8 oblastí, dvojí `id`, prázdné `parts`, oblast bez scénářů jádra, chybějící soubor nebo jméno, `*` u souboru, který má i jiná oblast.
- [ ] Sestavit oblasti z 12 názvů v bodě 13 spec. `src/modules/bookings/api.ts` (935 řádků) se dělí po funkcích, ostatní moduly po souborech. Vynechat schémata databáze, styly, testy a `src/texts/cs.ts`. Sdílená funkce patří jen do jedné oblasti.
- [ ] U každé oblasti ověřit v testech jádra, že její scénáře (US-xx, TK-xx) volají právě tyto části; oblast bez pokrytí sloučit. Vyjde-li méně než 8, zeptat se Tomáše.
- [ ] Skutečnou aplikaci zkontrolovat jednorázově na PC proti složce `app_src` sady (jen čtení) a výsledek zapsat; v každém kole totéž udělá krok 7.

## Hotovo, když
- [ ] `npm test` → 0 fail
- [ ] `areaProblems` nad aplikací na aktuálním `APP_COMMIT` vrátí prázdný seznam; příkaz a počet oblastí ve Výsledku
- [ ] tabulka oblast → části → scénáře jádra ve Výsledku, nejméně 8 řádků

## Výsledek
