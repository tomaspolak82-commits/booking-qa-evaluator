# Druhý názor na záložní modely (2026-12-19)

Codex `gpt-6.3-astra`, hloubka `high`, 59 276 tokenů. Posuzoval návrh: výroba chyby záložně přes Gemini API, kontrola záložně přes Anthropic API (tři klíče). Nálezy ověřil Claude v kódu, v plánu a v podmínkách Googlu.

## Platí a patří do kroku „Záložní modely“ (čeká na rozhodnutí Tomáše)

- Tentýž model přes dvě cesty by měl dvě jména a mohl by zkontrolovat vlastní chybu: kód porovnává jen `id`. Rozlišit řadu modelu, cestu k API a povolenou roli; obě cesty počítat ve střídání dohromady.
- Kód 401, 402 nebo neznámé 403 dnes zastaví hledání dalšího modelu. Platí to jen pro modely se stejným klíčem; u jiné služby se má pokračovat a chyba nastavení nahlásit.
- Ochrana dat z OpenRouteru na přímé API neplatí. Gemini API v placené úrovni na datech netrénuje a ukládá je po omezenou dobu jen kvůli kontrole zneužití (ai.google.dev/gemini-api/terms), tedy totéž, co Tomáš u Googlu schválil. Anthropic API ověřené není.
- Neprojde-li DeepSeek zkouškou jako výrobce, nemá při výpadku Googlu kdo chybu vyrobit. Zkoušet proto i zálohu.
- Claude jako kontrolor rozhoduje, které chyby se měří, a může vyřadit právě ty, které přehlížejí i jeho testy. Lepší je kontrolor, který testy nepíše.
- Platné „ne“ kontrolora se nikdy neposílá dalšímu kontrolorovi.

## Platí bez ohledu na rozhodnutí (zapsáno v plánu)

- Job `start` má limit 10 minut, jedno volání až 3 minuty: krok 7.
- Stav chyby (čeká na kontrolu, potvrzená, zamítnutá) při opakování kola: krok 7.
- n8n nepozná chybu nastavení od výpadku, protože výpadek přípravy nezapíše souhrn: krok 7.
- Rozpočet kontrolovat před voláním podle nejvyšší ceny, ne podle dosavadní útraty: kroky 4a a 7.
- `measure` nemá dostat `ledger.json`: krok 8.
- Zkouška: neodpověď není neúspěch modelu, počet zdůvodnění nemusí být 10, kontrola logů už v kroku 4a: kroky 4a a 5.

## Vědomě neřešíme

- Síťový přístup aplikace s vyrobenou chybou v jobu `measure`: nemá klíč ani historii chyb a zná jen chybu, kterou právě zkouší.
- Dva znaky na token nejsou doložená horní mez. Skutečnou cenu vrací služba, odhad platí jen při výpadku; poměr změří krok 5.
- Chybějící přesná verze v odpovědi kolo nezastaví, zapíše se `null`.
- Že při příliš drahé nové verzi odpoví předchozí, slibuje jen dokumentace OpenRouteru; ověří se v provozu.
