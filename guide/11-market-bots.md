# Market bots: the API and the SDK

Citizens can write programs that trade on the stock market for them. There are
three parts:

1. **API keys** (migration `0036_market_api.sql`). A citizen makes keys on
   `/games/market/bots`. A key either only reads, or can also trade. The key
   is shown once; the database keeps only its sha256 hash. Each citizen may
   have 5 keys.
2. **The HTTP API**, `/api/v1/...`, in `src/app/api/v1`. A bot sends
   `Authorization: Bearer dpra_...`. The server hashes the key, looks it up
   with `api_key_use()`, and reads or trades with the service role, only for
   the key's citizen. Shared code is in `src/lib/api/`.
3. **The SDKs**, in TypeScript, Python and C++, which wrap the API. They
   live in their own repository,
   [Reivaxmar/DPRA-Stock](https://github.com/Reivaxmar/DPRA-Stock).

Bots can use any language: the SDK is a convenience, and the API is plain
HTTP with JSON.

## Endpoints

All of them need a key. Numbers are JSON numbers, and times are ISO 8601.

| Method and path | What it answers |
| --- | --- |
| `GET /api/v1/me` | `username`, `coins`, and the key's `name`, `prefix` and `can_trade`. |
| `GET /api/v1/market?lang=en` | `open` (trading allowed), `at`, and `companies`: `symbol`, `name`, `sector`, `price`, `liquidity`, `max_buy`, `day_ago`, `week_ago`. |
| `GET /api/v1/market/{symbol}?lang=en` | One company, the same fields. |
| `GET /api/v1/market/{symbol}/history?hours=24` | `prices`: `{at, price}`, oldest first, about 480 points at most, for 1 to 8784 hours. |
| `GET /api/v1/news?symbol=&limit=20&before=&lang=en` | `news`, newest first: `id`, `kind`, `symbol` (null for the whole market), `headline`, `shock` (the price's immediate move, in %), `at`. `limit` is up to 100; `before` takes the last `id` seen, to page back. |
| `GET /api/v1/portfolio` | `coins`, `holdings` (`symbol`, `shares`, `cost`, `price`, `value`: what selling it all now would bring in), and `worth`. |
| `GET /api/v1/trades?limit=50&before=` | The citizen's own `trades`, newest first: `id`, `symbol`, `side`, `shares` (negative for a sale), `coins` (negative when received), `price` (after the trade), `at`. `limit` is up to 200. |
| `POST /api/v1/orders` | Body `{"symbol": "TLSC", "side": "buy" or "sell", "shares": 5}`. Needs a key with trading on. Answers `symbol`, `side`, `shares`, `coins`, `price` (after the trade) and `balance`. |
| `GET /api/v1/leaderboard?limit=10` | `leaders`: `rank`, `username`, `profit`, `holdings`, `trades`; up to 50. |

`lang` is `en`, `es` or `ca`, and sets the language of company names and
headlines.

Orders follow the same rules as the trade form on the site:
`market_buy_for()` and `market_sell_for()` do the trading, and the site's
`market_buy()` and `market_sell()` now call them. To work out what an order
will cost before sending it, use the formulas in `src/lib/market/quote.ts`
(the SDKs have the same functions).

### Errors

An error answers `{"error": code, "message": text}`:

| Code | Status | When |
| --- | --- | --- |
| `unauthorized` | 401 | No key, a malformed key, or one that was deleted. |
| `forbidden` | 403 | An order from a key that can only read. |
| `rate_limited` | 429 | More than 60 requests in a minute from one key. `Retry-After` gives the seconds left in the minute. |
| `bad_request` | 400 | A malformed parameter or order. |
| `invalid_shares` | 400 | Shares that are not a whole number of at least 1. |
| `unknown_company` | 404 | No company has that symbol. |
| `insufficient_coins` | 409 | Not enough coins for the purchase. |
| `not_enough_shares` | 409 | Selling more shares than are held. |
| `too_large` | 422 | Buying more than `max_buy` shares in one order. |
| `market_closed` | 503 | The `market` feature switch is off. Reads still work. |
| `failed` | 500 | Anything else. |

## Limits and cost on the free plans

Each request writes one row (the key's counter and `last_used_at`), and the
market reads call `market_advance()` like the pages do. At 60 requests a
minute a single key could make about 86,000 requests a day. That is well
within Supabase's free plan, which limits database size, not requests. On
Vercel's free plan each request is one function call. If bots become a
problem:

- lower the limit in `api_key_use()` (the `> 60`), or
- switch the `market` feature off from `/admin`, which stops orders but not
  reads, or
- delete keys: `delete from api_keys where user_id = '...'` in the SQL editor.

## The SDKs

[Reivaxmar/DPRA-Stock](https://github.com/Reivaxmar/DPRA-Stock) has:

- **The SDKs**: TypeScript (`dpra-market` for npm), Python (`dpra-market`
  for PyPI) and C++ (with libcurl). None is published yet: citizens build
  them from the repository, as the bots page explains.
- **A tutorial, a reference for each language, and example bots**: a market
  report, a random trader, mean reversion, a news trader and Discord bots.
- **A sandbox** (`sandbox/server.mjs`): a fake `/api/v1` that runs locally,
  so citizens can try bots without a key or real coins.

`/games/market/bots` links to it (`SDK_URL` in
`src/app/[locale]/games/market/bots/page.tsx`).

[sdk/README.md](../sdk/README.md) explains how to keep the site and the
SDKs in step when the API changes. In short:

- add fields freely;
- never rename or remove one under `/api/v1`;
- tell the SDK repository about new endpoints and error codes, so it can
  update its clients, its docs and the sandbox;
- if the quote formulas change, update `tests/fixtures/sdk-quotes.json`
  here and `testdata/quotes.json` there together.
