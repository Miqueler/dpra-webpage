# dpra-market

Write bots for the DPRA stock market. This package reads prices, price
history, news, your portfolio and your trades, and buys and sells shares with
your coins. It has no dependencies, and works on Node 18 or newer, Deno, Bun
and browsers.

## A key

Log in to the site and go to **Games → Stock market → Write a bot**
(`/games/market/bots`). Make a key there. Turn on **This key can buy and
sell** only if your program should trade. Copy the key straight away: it is
shown only once.

Keep the key secret, as you would a password. Put it in an environment
variable, not in your code:

```sh
export DPRA_URL=https://dpra.example.com   # the site's address
export DPRA_API_KEY=dpra_...
```

## Use

```ts
import { DpraMarket } from "dpra-market";

const market = DpraMarket.fromEnv(); // or new DpraMarket({ apiKey, baseUrl })

const me = await market.me();                    // { username, coins, key: { can_trade, ... } }
const { open, companies } = await market.market(); // every company and its price
const tlsc = await market.company("TLSC");
const { prices } = await market.history("TLSC", { hours: 48 });
const news = await market.news({ symbol: "TLSC", limit: 10 });
const portfolio = await market.portfolio();       // { coins, holdings, worth }
const trades = await market.trades({ limit: 20 });
const leaders = await market.leaderboard();

await market.buy("TLSC", 5);   // { coins: paid, price: after the trade, balance }
await market.sell("TLSC", 5);
```

Company names and headlines are in English by default; pass
`lang: "es"` or `lang: "ca"` to the constructor for Spanish or Catalan.

### What a trade will cost

Each purchase pushes the price up and each sale pushes it down, and the
Ministry of Plenty takes 1% of every trade. These functions work out the cost
before you send the order, with no request:

```ts
import { affordableShares, buyQuote, sellQuote } from "dpra-market";

// With TLSC at 120 and a liquidity of 500:
buyQuote(tlsc, 10);              // { shares: 10, coins: 1225, after: 122.42… }
sellQuote(tlsc, 10);             // what selling 10 would bring in
affordableShares(tlsc, 500);     // the most shares 500 coins can buy
```

One purchase can take at most `company.max_buy` shares.

### A bot that runs by itself

`runBot` calls your function every minute (the market moves once a minute).
If one turn fails, it logs the error and goes on to the next.

```ts
import { DpraMarket, runBot } from "dpra-market";

await runBot({
  client: DpraMarket.fromEnv(),
  every: 60_000,
  async tick(market, turn) {
    const { companies } = await market.market();
    // ...decide, then market.buy(...) or market.sell(...)
  },
});
```

It stops when its key is refused, after `turns` turns, or when the `signal`
you pass is aborted. [examples/mean-reversion.ts](examples/mean-reversion.ts)
is a complete bot.

### Errors

Every refusal throws a `DpraApiError` with a `code`:

```ts
import { DpraApiError } from "dpra-market";

try {
  await market.buy("TLSC", 1000);
} catch (error) {
  if (error instanceof DpraApiError && error.code === "insufficient_coins") {
    // ...
  }
}
```

The codes are `unauthorized`, `forbidden` (a key that can only read),
`rate_limited`, `bad_request`, `invalid_shares`, `unknown_company`,
`insufficient_coins`, `not_enough_shares`, `too_large`, `market_closed`,
`failed`, and `network` when no answer came back.

The client retries for you:

- After a rate limit, it waits as long as the server asks.
- After a server or network failure, it retries reads.
- It never retries an order after a failure, because the order may have gone
  through.

Use `retries` to change how many times it tries again (2 by default).

## Limits

- Each key may make 60 requests a minute.
- Bots trade at the same prices and with the same levy and limits as citizens
  on the site.
- A citizen may have 5 keys.

## Without the SDK

The API is plain HTTP and JSON, so any language works. The endpoints are
listed on `/games/market/bots` and in
[guide/11-market-bots.md](../guide/11-market-bots.md).

```sh
curl -H "Authorization: Bearer $DPRA_API_KEY" "$DPRA_URL/api/v1/portfolio"
```

## Building

```sh
cd sdk
npm install
npm run build   # writes dist/
```

The tests run with the site's: `npx vitest run tests/sdk.test.ts` from the
repository's root.
