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
3. **The TypeScript SDK**, in `sdk/`, which wraps the API. See
   [sdk/README.md](../sdk/README.md).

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
(the SDK has the same functions).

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

## Should the SDK live in this repo?

**For now, yes: in `sdk/`, as its own package.** The reasons:

- **The API and the SDK change together.** A new field or endpoint is one
  commit and one review, not two pull requests that must be released in
  step.
- **The tests check both together.** `tests/sdk.test.ts` runs the SDK against
  the real route handlers, and checks that its quote formulas match the
  site's. A separate repo would need a published API spec, or a running site,
  to catch the two drifting apart.
- **The API is new.** It will change while citizens try it, and the SDK is
  small (no dependencies, a few hundred lines).

The SDK is kept separate inside the repo: it has its own `package.json` and
`tsconfig.json`, imports nothing from `src/`, and builds on its own
(`cd sdk && npm install && npm run build`). Moving it out later is a copy.

**Move it to its own repo when** any of these happen:

- it is published to npm and gets its own version numbers and changelog;
- people outside the project want to contribute to it, but should not need
  the site's code (or access to it, if this repo is private);
- SDKs in other languages (Python, for example) are added, which are easier
  to keep together in one SDK repo; or
- the API is stable, versioned (`/api/v1` already is), and described by an
  OpenAPI spec that the SDK repos can be generated from or tested against.

Note: the link on `/games/market/bots` points to `sdk/` on GitHub. If this
repo is private, citizens cannot read it there: publish the SDK to npm, or
move it to a public repo, first.
