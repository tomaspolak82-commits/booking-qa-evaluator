# Krok 5d: Výpadek prostředí v obou bězích

**Cíl:** test, který selhal na databázi nebo na spuštění prohlížeče, se nepočítá jako chycená chyba, a pád procesu testů v čistém běhu není „pád testu na čisté kopii“.
**Plní:** P5, P6, R2
**Soubory:** změnit `src/verdict.js`, `docs/architecture.md`, `docs/decisions.md`; testy `tests/verdict.test.js`, `tests/exec.test.js`.
**Přebírá:** dva střední nálezy a jednu drobnost `critic` ze čtvrtého průchodu kroku 6 (2026-12-19), oba střední zopakované na skutečných záznamech sady; z kroku 5c `TEST_PROCESS_CRASHED` a čtení `error.message` v `roundVerdict`.
**Předává:** `roundVerdict` pozná selhání prostředí podle jednoho vzoru v čistém běhu i v běhu s chybou.

Proč: záznam sady `../booking-qa-suite/reports/runs/2026-12-16T12-52-26-401Z-all/record.json` (repo sady leží na PC vedle tohoto, záznam není v Gitu; čistá aplikace) obsahuje vedle pádů procesu i 98 testů s odmítnutým přihlášením k databázi, 1 s ukončeným spojením a 1 s nespuštěným prohlížečem. Když se nechá selhat jen jeden z těchto druhů, `roundVerdict` vrátí `caught`. Oba záznamy s pádem procesu (tento a `2026-12-11T21-09-22-276Z-_US-02`) předané jako čistý běh vrátí `baseline_test_fail`; architektura by pak e-mailem poslala Tomáše opravovat repo sady, ve kterém chyba není.

## Postup
- [x] Testy napřed, vidět selhání. `tests/verdict.test.js`: (a) test „a crashed test process is infra_fail…“ rozšířit o zprávy `error: password authentication failed for user "massage_app"`, `error: terminating connection due to administrator command` a `Error: browserType.launch: Target page, context or browser has been closed`, každá → `infra_fail`; chyba z `expect`, jejíž text uvnitř obsahuje `password authentication failed`, zůstane `caught`; (b) nový test: čistý běh `test_fail` s kteroukoli z těchto zpráv nebo s pádem procesu → `infra_fail`, s běžnou chybou z `expect` dál `baseline_test_fail`.
- [x] `src/verdict.js`: místo `TEST_PROCESS_CRASHED` jeden vzor pro selhání prostředí. Databáze a prohlížeč jen na začátku zprávy (`error: …` z knihovny `pg`, `Error: browserType.launch:`), aby text z aplikace uvnitř zprávy verdikt nezměnil. Použít ho i na čistý běh před návratem `baseline_test_fail`.
- [x] `tests/exec.test.js`, test „guard: a code that is not a code of Node is not logged“: přidat kód `SOME_TEXT` (dnešní případ neprojde už kvůli pomlčkám, takže pravidlo „začíná na E“ nehlídá).
- [x] `docs/architecture.md`: bod 5 „Kolo v Actions“ a řádek `infra_fail` v tabulce „Stavy kola“. `docs/decisions.md`: bod „Doplněno“ k zápisu, ve kterém je doplnění o pádu procesu testů (Codex, 2026-12-19); nový zápis nezakládat.

## Hotovo, když
- [x] Nové případy před opravou selhaly, po ní `npm test` → 100 pass, 0 fail.
- [x] Skutečné záznamy: každý ze tří druhů z 2026-12-16 samostatně → `infra_fail`; oba záznamy s pádem jako čistý běh → `infra_fail`. Druh se zkouší tak, že ostatním testům záznamu se nastaví `status: 'passed'` a čistý běh má všechny testy `passed`.
- [x] Push ani nové kolo v Actions se kvůli kroku nedělá; projeví se s 5b a 5c až po Tomášově „pushni“ a novém pinu v soukromém repu.

## Výsledek
Hotovo 2026-12-19. Před opravou selhaly oba testy verdiktu, po ní `npm test` → 100 pass, 0 fail.
- Skutečné záznamy: 98 odmítnutých přihlášení, 1 ukončené spojení a 1 nespuštěný prohlížeč, každý druh samostatně → `infra_fail` v běhu s chybou i v čistém běhu; oba záznamy s pádem procesu jako čistý běh → `infra_fail`.
- Test kódu `SOME_TEXT` prošel hned (pravidlo už platilo); po dočasném uvolnění pravidla „začíná na E“ selhal, takže ho hlídá.
- Upřesnění: vzor `ENVIRONMENT_FAILURE` jmenuje konkrétní texty, ne každé `error: …` z `pg`. Porušené omezení databáze (v záznamech sady je) může způsobit aplikace a zůstává selháním testu; má vlastní případ v testu. Na začátek zprávy je vázaný i pád procesu testů.
- Mez: vzor zná jen texty viděné v záznamech. Jiný výpadek, třeba nedostupná databáze (`ECONNREFUSED`), vyjde dál jako selhání testu.
- V Actions neověřeno: projeví se s 5b a 5c až po pushi a novém pinu.
