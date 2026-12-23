# 12. Reducing Vercel usage: caching and the bot API

Vercel's free Hobby plan includes 4 hours of Fluid Active CPU a month. If a
Hobby team goes over that (or the 360 GB-hr memory or 1M invocation
allowances that come with it), Vercel pauses every deployment —
`503 DEPLOYMENT_PAUSED` for every visitor — and a paused Hobby team does
**not** resume on its own after the 30-day cycle; you have to
[contact support](https://vercel.com/help) or move to Pro. See
[Vercel's pricing docs](https://vercel.com/docs/functions/usage-and-pricing)
for the exact numbers, which change over time.

## If the site is paused right now

None of the hosts below are a real replacement for Vercel — they're ways
to get the site reachable again *today* while you work through the
caching/Edge-Function changes below, or the move to Cloudflare in
[13-cloudflare-migration-plan.md](./13-cloudflare-migration-plan.md). Treat
anything here as temporary; moving the whole repo's deploy target twice is
more work than doing it once, properly.

- **Render** (genuinely free, no time limit): a free web service — 750
  instance-hours/month, spins down after 15 minutes idle (so the first
  request after a quiet spell is slow), 0.1 CPU / 512 MB. It's a plain
  Node process, so `npm run build && npm run start` works unchanged — no
  adapter, no code changes, just point it at this repo and set the same
  four environment variables from
  [03-environment-variables.md](./03-environment-variables.md). As of late
  2026 it's one of the only mainstream platforms with an actual
  free-forever compute tier, which is exactly why it fits as a stopgap.
- **Netlify**: closest like-for-like swap for Vercel — same
  git-push-to-deploy flow, same general shape of free tier (metered
  function invocations with its own monthly cap). Worth knowing it exists,
  but it won't dodge the same kind of limit that got hit on Vercel; check
  [netlify.com/pricing](https://www.netlify.com/pricing/) for its current
  numbers before relying on it for more than a few days.
- **Fly.io**: brought back a "Free" plan in November 2026, but it's **$5 a
  month**, not $0 — up to 3 shared-CPU machines, a card required. Only
  worth it if you're fine paying a little for the time this buys.
- **Railway**: no longer meaningfully free — a one-time $5 trial, then
  about $1/month of credit, which covers roughly 100 MB of memory for a
  month. Not a real option for keeping a live site up beyond the trial.
- **GitHub Pages**: free and has no CPU/invocation limit to hit at all,
  but only because it serves **static files, nothing else** — no server
  rendering, no API routes, no server actions, no reading cookies for
  Supabase auth. This app's login, the market pages, the admin console,
  the ATZAR machine integration and the bot API all need a server, so none
  of that works on Pages. The one thing it's genuinely useful for: a
  static holding page ("we're moving servers, back soon") while the real
  fix lands, or a static export of just the public marketing pages (home,
  propaganda, recruitment) with the dynamic parts of the site openly
  broken. Given how much of this app is dynamic, that's a narrow win — the
  options above get you the *whole* site back, Pages gets you a sign on
  the door.

Two things make Vercel specifically the thing to hit a limit, instead of
actually making the site more expensive for a given amount of real
traffic:

1. The webpage's own pages mostly talk to Supabase straight from the
   browser (see `useMarketRefresh` in
   [10-stock-market.md](./10-stock-market.md)), so browsing the site barely
   touches Vercel functions.
2. The [bot API](./11-market-bots.md), `/api/v1/*`, is pure machine traffic:
   up to 60 requests a minute, per key, up to 5 keys a citizen. Every one of
   those is a Vercel function invocation, and if several citizens run bots
   at once it adds up fast — unlike the webpage, nothing here was caching
   anything.

This page covers the two changes made to shrink that: CDN caching on the
read endpoints, and a draft of moving the whole bot API off Vercel onto a
Supabase Edge Function, so bot traffic stops competing with the website's
own budget. If you're moving the whole site off Vercel instead,
[13-cloudflare-migration-plan.md](./13-cloudflare-migration-plan.md) covers
that.

## Caching the read endpoints

Five of the nine `/api/v1` endpoints answer the same thing for every
citizen: `GET /market`, `GET /market/{symbol}`, `GET /market/{symbol}/history`,
`GET /news` and `GET /leaderboard`. The other four (`/me`, `/portfolio`,
`/trades`, `POST /orders`) are personal or mutating and must never be
cached.

Those five now go through `cached()` in `src/lib/api/bot.ts`, which sets:

```
Cache-Control: public, s-maxage=<N>, stale-while-revalidate=<4N>
```

`s-maxage` is how long Vercel's CDN may answer from cache without calling
the function again; `stale-while-revalidate` lets it keep serving the old
copy a little longer while it refreshes in the background, so nobody is
stuck waiting on a cache miss. The numbers used: 20s for market and news,
30s for history, 60s for the leaderboard — all comfortably under a minute,
which is how often prices move anyway (see
[10-stock-market.md](./10-stock-market.md)).

**The trade-off to know about:** `public` tells the CDN it may cache the
response even though the request carried an `Authorization: Bearer dpra_...`
header (shared caches normally refuse to cache anything behind one). That
means the *first* request with a valid key populates the cache, and every
other request to that exact URL — including one with no key, or an
invalid one — gets served the same cached answer until it expires. In
effect, these five endpoints become key-optional for the life of the cache
entry.

That's an acceptable trade here because none of this data is more secret
than the site already makes it: anyone can watch `/games/market` without
logging in. It would **not** be acceptable to do this to `/portfolio`,
`/trades` or `/me`, which is why they don't.

## Moving the bot API off Vercel: the Edge Function draft

Caching cuts repeat calls, but a bot that asks something new every time (a
fresh page of `/trades`, a `POST /orders`) still invokes a Vercel function.
The fix for that is to stop running the bot API on Vercel at all — bots are
server-to-server clients, not browsers, so nothing requires them to hit the
same host as the webpage.

`supabase/functions/api-v1/` is a line-for-line port of
`src/app/api/v1/*/route.ts` to a Supabase Edge Function:

- `supabase/functions/api-v1/index.ts` — one `Deno.serve()` handler doing
  its own routing (an Edge Function is one URL;
  `https://<project-ref>.functions.supabase.co/api-v1/market`,
  `.../api-v1/orders`, etc. all hit this same file, routed on
  `req.method` and the path after `/api-v1`).
- `supabase/functions/_shared/bot.ts` — the Deno equivalent of
  `src/lib/api/bot.ts`: same key hashing (Web Crypto instead of
  `node:crypto`), same `apiError`/`cached`/`intParam`/`language` helpers,
  same error codes and messages.
- `supabase/functions/_shared/market.ts` — the Deno equivalent of
  `src/lib/api/market.ts`.

Both import `src/lib/market/quote.ts` directly by relative path, rather
than duplicating the pricing formulas — it's plain TypeScript with no
Node-specific APIs, so Deno runs it unchanged. The three `market.json`
message files (`src/messages/{en,es,ca}/market.json`) are imported the same
way, so company names and news headlines stay in one place too. All the
actual business logic (`market_advance`, `market_overview`,
`market_buy_for`, `api_key_use`, …) already lived in Postgres functions,
not in the route handlers, which is what makes this port this
straightforward — the only thing moving is the thin HTTP layer on top.

### This is a draft, not yet live

Nothing currently points at it. `/api/v1/*` on Vercel is still what bots
talk to. To actually cut over:

1. **Deploy it**, with the Supabase CLI logged in and linked to the
   project:
   ```
   supabase functions deploy api-v1 --no-verify-jwt
   ```
   `--no-verify-jwt` is required: bots authenticate with their own
   `dpra_...` key, not a Supabase auth JWT, so Supabase's own JWT check
   (which runs before your code otherwise) must be off for this function.
2. **Test it** against a real key before telling anyone to switch:
   ```
   curl https://<project-ref>.functions.supabase.co/api-v1/market \
     -H "Authorization: Bearer dpra_..."
   ```
   Compare the response against the same call to `/api/v1/market` on the
   live site — they should be identical.
3. **Run both for a while.** The Vercel routes and the Edge Function can
   coexist indefinitely; nothing forces an immediate switch.
4. **Repoint bots at the new URL.** `/games/market/bots` documents the
   base URL citizens' bots use
   (`src/app/[locale]/games/market/bots/page.tsx`, `SDK_URL`) — update it to
   the Supabase Functions URL, and update the SDK's default base URL in
   [Reivaxmar/DPRA-Stock](https://github.com/Reivaxmar/DPRA-Stock) too (see
   [sdk/README.md](../sdk/README.md) for how the site and the SDKs stay in
   step). Existing bots keep working against the old URL until you remove
   the Vercel routes, so there's no hard cutover deadline.
5. **Once nothing hits `/api/v1/*` on Vercel anymore**, delete
   `src/app/api/v1/` — the Edge Function is now the only copy of the API.

### What doesn't change

- **API keys**: the same `api_keys` table and `api_key_use()` RPC, so
  existing keys keep working with no migration.
- **Rate limiting**: still 60 requests/minute per key, enforced in
  `api_key_use()` in Postgres — that's unrelated to which HTTP layer calls
  it.
- **Errors and response shapes**: identical, so the SDKs
  (`Reivaxmar/DPRA-Stock`) don't need any changes beyond the base URL.

### Limits on Supabase's side

Supabase Edge Functions have their own free-tier allowance (separate from
Vercel's, and from the Supabase database limits already discussed in
[11-market-bots.md](./11-market-bots.md)) — check
[supabase.com/pricing](https://supabase.com/pricing) for the current
numbers before assuming it's unlimited. For the traffic this bot API sees
today it's very unlikely to matter, but it's a real budget, not an
infinite one.
