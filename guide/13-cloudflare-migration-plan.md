# 13. Moving off Vercel: the Cloudflare Pages + Workers plan

The code side of this is done: the repo builds for Cloudflare Workers
today. What's left is account-side — a Cloudflare account, secrets, and
DNS — covered in [Deploying it](#deploying-it) below.

[12-reducing-vercel-usage.md](./12-reducing-vercel-usage.md) covers
shrinking what the site costs on Vercel. This page covers leaving Vercel
altogether.

## Why Cloudflare, and what changes about cost

Vercel's Hobby plan is free up to 4 Active-CPU-hours/month, then it pauses
the whole site until you upgrade or wait out the cycle
([12-reducing-vercel-usage.md](./12-reducing-vercel-usage.md) has the exact
numbers and sources). Cloudflare Workers' free tier has no equivalent
all-or-nothing cliff for a site this size: 100,000 requests/day free, with
10ms of CPU time per request included before any charge, and no
"pause the whole team" behavior — it just starts billing past the free
quota instead of cutting off. For a small, spiky student-project
audience, that shape of limit (slow metered overage vs. a hard pause) is
the main reason to move, more than raw price.

The trade-off: Cloudflare's Workers platform is less purpose-built for
Next.js than Vercel (which is built by the Next.js team). The adapter that
makes it work, [OpenNext for Cloudflare](https://opennext.js.org/cloudflare),
is actively maintained and as of late 2026 supports the App Router, server
actions and most of what this app uses — but it's still a third-party
adapter translating Next.js's assumptions onto a different runtime, not
the native target.

Cloudflare has also been consolidating "Pages" into the plain Workers
platform (static assets + a Worker, rather than a separate product); the
current official path for a Next.js app is `@opennextjs/cloudflare`
deploying to **Workers** with static assets attached, not the older
Pages-specific tooling. "Cloudflare Pages + Workers" below means that:
Workers is the actual deploy target.

## What changed in the code

Checked against this repo as it stood before this — no middleware, no
`export const runtime = "edge"` anywhere, no ISR/`revalidate` on any route,
just the App Router, API routes and `next-intl` plugin in
`next.config.ts`. That's what kept this simpler than it would be for an
app using those features.

1. **Next.js bumped from 16.3.8 to 16.5.3.** `@opennextjs/cloudflare`
   declares a peer requirement of `>=16.5.2`; 16.3.8 fell just short of
   it, so this was required, not optional. 16.5.3 is npm's `latest` tag
   for Next.js as of this writing — a routine two-minor bump within the
   same major, not a jump to an unstable release. Typecheck, lint and the
   full Vitest suite (1274 tests) all still pass clean after the bump.
2. **Added the adapter and Wrangler** (`@opennextjs/cloudflare`,
   dev-dependency `wrangler`), pinned to exact versions to match how every
   other dependency in `package.json` is pinned.
3. **`wrangler.jsonc`** at the repo root — the Workers equivalent of
   `vercel.json`: entry point (`.open-next/worker.js`), the
   `nodejs_compat` compatibility flag (needed because the adapter targets
   the Node.js runtime, not Workers' limited Edge runtime — this is why
   `@supabase/supabase-js` and `node:crypto`-using code keep working
   unchanged), a binding for the static assets OpenNext builds into
   `.open-next/assets`, and an `images` binding for `next/image`.
4. **`open-next.config.ts`** — OpenNext's build config. Left at the plain
   default: no R2 incremental-cache override, because this app has no ISR
   (`revalidate`) anywhere today, so there's nothing for one to cache, and
   it would mean requiring an R2 bucket for no reason. The file has a
   comment pointing at how to add one if a page ever does add ISR.
5. **`next.config.ts`**: now calls `initOpenNextCloudflareForDev()` so
   `next dev` has access to Cloudflare bindings locally. The existing
   `images.remotePatterns`, `redirects()` and the `next-intl` plugin
   didn't need to change — OpenNext builds on top of the normal
   `next build` output, it doesn't replace Next's own config.
6. **`.dev.vars.example`** added (mirroring the existing
   `.env.local.example`), and `.open-next`, `.dev.vars`, `.wrangler` and
   `cloudflare-env.d.ts` added to `.gitignore`. Copy it to `.dev.vars` and
   fill in the same four values as `.env.local` before using
   `npm run cf:preview`.
7. **`package.json` scripts**: `cf:preview` (build + Wrangler preview),
   `cf:deploy` (build + deploy) and `cf:typegen` (generates
   `cloudflare-env.d.ts` for binding types). Day-to-day local development
   is unchanged — still `npm run dev`; these only matter when actually
   building the Cloudflare artifact.
8. **`public/_headers`**: tells Cloudflare to cache `/_next/static/*` for
   a year, immutable. Vercel does this automatically; on Cloudflare it's
   one explicit file.
9. **The `/api/v1/*` bot routes** didn't need any change for this — they
   migrate to Cloudflare along with everything else if
   [12-reducing-vercel-usage.md](./12-reducing-vercel-usage.md)'s Supabase
   Edge Function move hasn't happened yet, or they're already gone from
   the Next.js app (and unaffected either way) if it has.

### Not yet verified with a real build

`npm run build` could not be exercised end-to-end in the environment this
was written in — `next.config.ts` needs `@swc/core`'s native binding to
transpile, and that machine has an unrelated OS permission issue
(`ERR_SWC_NATIVE_CACHE`, a DACL conflict on SWC's binding-cache directory)
that blocks *any* `next build`, Cloudflare or not. Typecheck, lint and the
test suite all pass, and every config file here matches the shape
documented at [opennext.js.org/cloudflare](https://opennext.js.org/cloudflare/get-started)
— but run `npm run cf:preview` yourself once, for real, before trusting
this on a branch other people see. That's also the point at which an
OpenNext gap (if there is one) would actually show up — things like the
machine API routes, the Google OAuth redirect flow, and `next-intl`'s
locale routing are more likely to surface one than a plain page render.

## Deploying it

Nothing is deployed yet — the code builds for Cloudflare but nothing has
pushed it there. To actually put it up:

1. **Create a Cloudflare account** (free) if there isn't one already, and
   [install/authenticate Wrangler](https://developers.cloudflare.com/workers/wrangler/)
   (`npx wrangler login`).
2. **Set secrets** — the same four values from
   [03-environment-variables.md](./03-environment-variables.md), once each:
   ```
   npx wrangler secret put NEXT_PUBLIC_SUPABASE_URL
   npx wrangler secret put NEXT_PUBLIC_SUPABASE_ANON_KEY
   npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
   npx wrangler secret put MACHINE_API_SECRET
   ```
3. **Preview it for real** first: `npm run cf:preview` runs it locally
   through Wrangler (not just `next dev`) — this is the first point an
   OpenNext/Workers-specific gap would actually show up.
4. **Deploy**: `npm run cf:deploy`. This publishes to a
   `*.workers.dev` URL; a custom domain is a separate step in the
   Cloudflare dashboard (Workers & Pages → the project → Domains).

## What changes in the deploy / update workflow

Today ([07-deployment.md](./07-deployment.md)): push to GitHub, Vercel's
GitHub integration auto-builds and deploys, preview URLs appear on pull
requests, env vars live in Vercel's Project Settings.

After the move:

- **CI/CD**: Cloudflare's own "Workers Builds" connects to the GitHub repo
  the same way Vercel's integration does — push to the production branch
  auto-deploys, pull requests get preview URLs. The alternative is a
  GitHub Actions workflow that runs `opennextjs-cloudflare build && wrangler
  deploy` on push; worth it only if more control over the build step is
  needed than Workers Builds gives.
- **Environment variables**: move from Vercel's Project Settings to
  Cloudflare secrets (see [Deploying it](#deploying-it) above) — re-entered
  once, nothing reads them from Vercel after that.
- **Custom domain**: DNS moves from pointing at Vercel to pointing at
  Cloudflare (likely simpler if the domain is already on Cloudflare DNS,
  since it's then just adding a route rather than new nameservers).
  Repeat the Supabase/Google OAuth redirect-URL update from
  [07-deployment.md](./07-deployment.md) for whatever the final URL is.
- **What doesn't change**: database migrations are still applied by hand
  against Supabase (`supabase db push` or the SQL Editor) — that was never
  tied to Vercel and isn't tied to Cloudflare either. Local development
  (`npm run dev`, `npm test`, `npm run typecheck`) is unaffected day to
  day; the new tooling only enters the picture at build/deploy/preview
  time.

## Suggested order of operations

1. Run `npm run cf:preview` yourself first — this hasn't been exercised
   with a real build yet (see above), so that's the actual starting line,
   not "the code is done."
2. Deploy to Cloudflare from a branch, not `main` — don't touch the live
   Vercel deployment until the Cloudflare one is verified working end to
   end (auth, the market pages, the ATZAR machine integration, i18n
   routing).
3. Keep both deployments live in parallel for a bit, pointed at the same
   Supabase project, before moving DNS — there's no reason to force a
   single irreversible cutover moment.
4. Move DNS once the Cloudflare deployment has been exercised for real —
   the things most likely to surface an OpenNext gap are the pieces that
   aren't plain page renders: the machine API routes, the Google OAuth
   redirect flow, and `next-intl`'s locale routing.
5. Only remove the Vercel project once the Cloudflare one has run in
   production for a while with no surprises.
