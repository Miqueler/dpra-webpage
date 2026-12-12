# The stock market

`/games/market` is the People's Stock Exchange: sixteen fictional companies of
the Republic, traded with the site's coins. Each company has its own page at
`/games/market/<SYMBOL>`, with a price chart, the trade form and its news.

It needs `supabase/migrations/0029_stock_market.sql` to have been run.

## How often it updates, on the free plans

The market moves **every minute**, and the clock is the database, not Vercel:

- Vercel's free plan runs scheduled jobs at most once a day, which is far too
  slow for a market, so Vercel isn't involved.
- Supabase Cron (the `pg_cron` extension) is on the free plan and can run a
  database function every minute. The migration enables it and schedules
  `market_advance()` every minute as the job `market-tick`.
- The pages call `market_advance()` too, when they load and every minute while
  open. It only ever moves the market up to the current minute, so calling it
  more often doesn't make the market move faster. If Cron isn't available, or
  the Supabase project was paused (free projects pause after 7 days of low
  activity), the first visit catches up on the missed time, an hour at a time,
  at most a week back.
- Open pages read prices straight from Supabase every minute, so watching the
  market costs no Vercel function calls. A new price on the page is one small
  request per minute per open tab.

To check that Cron is running, run this in the SQL editor:
`select * from cron.job_run_details order by start_time desc limit 5;`
If the migration couldn't schedule the job, it printed a notice saying so. In
that case, enable **Integrations → Cron** in the Supabase dashboard and run:

```sql
select cron.schedule('market-tick', '* * * * *', 'select public.market_advance()');
```

**Storage.** Prices are kept by the minute for two days, by the hour for thirty
days, and by the day after that. That's about 50,000 rows at any time, a few
MB of the 500 MB free database.

## How prices move

Every company has a **price** and a **fair value**, its real worth, which the
site never shows. Every minute:

1. Now and then **news** breaks about a company: about one item every two days
   per company, and one item about the whole market every four days. The event
   is drawn at random by weight from the ones that fit the company's sector.
   It moves the price at once (the *shock*) and the fair value for good (the
   *fair* move). A bubble, like a company renaming itself "Blockchain", has a
   big shock and no fair move, so the price rises and then deflates.
2. The fair value wanders slowly. It grows by the average loss that news causes
   in its sector, since bad news is commoner than good, and over weeks it is
   pulled back towards the listing price (half-life about 10 days). So no
   company is ruined, or made, for ever.
3. The price wanders faster, and is pulled towards the fair value (half-life
   about 6 hours).

**Trading moves prices.** Each company has a liquidity L, in shares
(`depth / listing_price`). Buying n shares at price p costs
p × L × (e^(n/L) − 1) coins and leaves the price at p × e^(n/L). Selling does
the reverse. A sale undoes a purchase exactly, so buying and selling straight
back costs only the Ministry of Plenty's 1% levy on each side. One trade can buy
at most L shares (a price move of a factor of e). Because buying pushes the
price above the fair value and it then drifts back, a crowd piling into one
company inflates it, and late buyers lose.

`src/lib/market/quote.ts` does the same sums in the browser, to quote a trade
before the citizen confirms. The database has the last word.

**Ranking.** The best traders are ranked by coins received from sales, minus
coins spent on purchases, plus what selling their remaining shares would bring
in now. Shares are valued at their sale price, not at the current price,
because the current price is the one their own purchase pushed up. Balances
stay private.

## The news

Every event is based on something that really happened to a real company, and
the news feed shows that case and a link to its source next to each headline.
The companies in the game are fictional: the events happen to them, never to
the real companies.

There are 67 events: chief executives' scandals, telescreen mishaps, product
recalls, frauds and short sellers, disasters, banks and bubbles, results and
rivals, and a set about mathematics: the Pentium division bug, the Vancouver
Stock Exchange's truncated index, LTCM, the London Whale's spreadsheet, Knight
Capital's algorithm, the Mars Climate Orbiter's units, Ariane 5's integer
overflow, the Gaussian copula, Reinhart and Rogoff's Excel error, RSA
factoring, Renaissance Technologies and Y2K.

### Adding an event

1. Add a row to `market_event_kinds` in a new migration: an `id`, the `scope`
   (`company`, or `market` for the whole market), the `sectors` it can happen
   to (null for any), a `weight` (how often, relative to the others), the
   shock and fair moves in percent (each drawn evenly between its bounds,
   above −95), and a `reference` link to the real case.
2. Add `events.<id>.headline` and `events.<id>.real` to
   `src/messages/{en,es,ca}/market.json`. A company headline must contain
   `{company}`. The tests check both.

An event whose messages are missing is kept in the database but not shown.

### Adding a company

Add a row to `market_companies` (symbol, sector, price, fair value and listing
price equal, volatility per minute, depth, position), its symbol to
`src/lib/market/companies.ts`, and its name and description to
`market.json`. Copy the first price into `market_prices` so its charts start
at once.

## Closing it

The **Stock market** switch in the admin console's Switches tab stops buying
and selling. Prices and news keep moving, and everyone keeps their shares.
Trades appear in the Activity tab's ledger as "Share purchase" and "Share
sale".
