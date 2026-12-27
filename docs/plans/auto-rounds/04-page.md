# Krok 4: Stránka a README

**Cíl:** web a README pravdivě říkají, která kola posoudil člověk a která AI.
**Plní:** P10, P11, R3, R4, R6.
**Soubory:** změnit `src/site-data.js`, `runner/publish-input.mjs`, `site/index.html`, `site/app.js`, `site/ui.js`, `site/overview.js`, `README.md`, `docs/live-rounds.md`, testy `tests/site-data.test.js`, `tests/site.test.js`, `tests/score.test.js`, `tests/publish-rounds.test.js`.
**Přebírá:** `review: { by: 'ai', confirmed }` ze `status.json`, `publishInput` z kroku 1.
**Předává:** řádek kola s `review` od člověka (dnešní tvar, kola 1 až 10) nebo od AI.

## Postup
Z kroku 3: `status.json` má u kola `review` (`null` nebo `{ by: 'ai', confirmed }`). `publishInput` v `runner/publish-input.mjs` ho zatím nepřenáší a `src/site-data.js` by ho jako neznámé pole odmítl; změnit obojí a pravidlo A7 a R13 v dokumentech („ven jde jen…“). Útrata kola je bez posudku: kde stránka mluví o ceně kola, zkontrolovat, že to platí.

- [x] Vstup `publish-rounds.yml` smí mít u kola `review` od AI nebo `null`. Posudek člověka na stránce AI nikdy nepřepíše. Tabulka v `docs/live-rounds.md` se dál srovnává jen s posudky člověka.
- [x] Karta „Posouzeno člověkem“ ukáže obojí (člověk 10, nezávislá AI N). Nepotvrzené kolo má v tabulce štítek „sporné“ a ve skóre zůstává. Ve spec R3 rozlišit: „sporné“ = nepotvrdila AI, počítá se; „zpochybněné“ = vyřadil Tomáš (`disputed`), nepočítá se.
- [x] Opravit všechna místa, kde výsledek posuzuje člověk: `site/index.html` (karta, úvod oddílu „Jak prověřujeme automatické testy“, krok 5 s ikonami, „Uniklá chyba nemusí být vina testů“, patička), `site/app.js` (věta „Každou chybu posoudil člověk“), `README.md` (výsledek, tabulka rolí, meze). V README i n8n, kde se o něm píše.
- [x] Mez napsat na stránku: posudek AI člověka plně nenahrazuje, její spolehlivost se zkouší na schválně vadných příkladech.
- [x] Tomášovi ukázat v chatu původní a nové znění vět a snímek. Push je v kroku 5.

## Hotovo, když
- [x] `npm test` → 0 fail
- [x] `node scripts/shoot-site.mjs` → PASS na 360, 390, 768 a 1280 px
- [x] hledání slova „člověk“ v `site/` a `README.md`: žádná věta netvrdí, že člověk posuzuje každé kolo

## Výsledek
- Posudek kola na stránce má dva tvary: člověk `{ realistic, agrees }`, AI `{ by: 'ai', confirmed }`. AI nikdy nepřepíše člověka a její posudek na stránce se nesmí změnit ani zmizet, jinak zápis skončí chybou.
- Karta „Posouzená kola“ ukazuje počet od člověka, od AI a sporná kola. Štítek „sporné“ je v tabulce vedle výsledku, skóre se nemění.
- Odchylka: změnila se i věta o kontrole chyby (stránka a README). „Ten druhý ověří“ od kroku 2 neplatí, chybu od DeepSeeku kontroluje GPT Luna. Cena kola má dovětek „bez posudku“.
- Ověřeno: `npm test` 547 pass, 0 fail; `shoot-site.mjs` PASS na všech čtyřech šířkách se skutečnými daty i se zkušebními posudky AI.
