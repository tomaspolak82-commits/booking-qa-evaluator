# Krok 6b: Ukládání dat u OpenAI v dokumentech

**Cíl:** zadání a architektura říkají o ukládání dat totéž, co dělá kód a nastavení OpenRouteru.
**Plní:** bod 18, A3 (nález 1 z kroku 6).
**Soubory:** `docs/spec.md` (bod 18), `docs/architecture.md` (A3), `docs/decisions.md`, `docs/plans/generator/plan.md` (řádek „Data“).
**Přebírá:** Tomášovo rozhodnutí, jestli OpenAI smí text uložit kvůli kontrole zneužití.
**Předává:** platné znění A3 a bodu 18 pro kontrolu celku (krok 10).

## Co je špatně
- A3 tvrdí, že každé volání přes OpenRouter zakazuje ukládání dat. Bod 18 dovoluje uložení jen Googlu.
- Skutečnost: `zdr: true` se řídí i nastavením účtu a guardrailu. S volbou „Allow Safety Retention“ (krok 5, zapnutá pro Google i pro ostatní modely) smí OpenRouter nebo poskytovatel text uložit kvůli kontrole zneužití, i bez označení požadavku za podezřelý; netrénuje na něm (`https://openrouter.ai/docs/guides/features/zdr`, ověřeno 2026-12-20).
- Týká se GPT Terra: jen záloha na kontrolu, dostane jeden soubor aplikace, změnu a zdůvodnění, nikdy pokyn ani dřívější chyby. Gemini Flash přes OpenRouter má stejnou výjimku, kterou bod 18 už dovoluje, ale A3 ne.

## Postup
- [x] Tomáš souhlasí (2026-12-20): A3 a bod 18 dostanou výjimku pro Google i OpenAI (uložení jen kvůli zneužití, bez trénování), zápis do `docs/decisions.md`, řádek „Data“ v plánu podle toho. Kód se nemění.
- Nepoužije se, Tomáš souhlasil. Kdyby nesouhlasil: odebrat GPT Terra z `config/models.json` a opravit testy, bod 17, A3 a zápis „Záložní modely“; při výpadku druhého hlavního modelu pak kontroluje Gemini Pro. V guardrailu vrátit u „All other models“ volbu „ZDR only“ (Tomáš).

## Hotovo, když
- [x] A3, bod 18, `docs/decisions.md` a řádek „Data“ v plánu si neodporují a odpovídají `config/models.json`
- [x] `npm test` → 0 fail

## Výsledek
Tomáš 2026-12-20: OpenAI text uložit smí. Upravené A3, bod 18, řádek „Data“ a zápis „OpenAI smí text uložit kvůli kontrole zneužití“ v `docs/decisions.md`; kód beze změny. `npm test` → 280 pass, 0 fail.
