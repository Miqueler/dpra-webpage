# 13. Moving off Vercel: the Cloudflare Pages + Workers plan

The code side of this is already done: the repo is set up to build and run
on Cloudflare Workers. Nothing is actually deployed there yet, and no
Cloudflare account exists for this project. [Getting it deployed](#getting-it-deployed-from-the-beginning)
below is the checklist for that, start to finish; [Keeping it updated](#keeping-it-updated)
covers what day-to-day work looks like once it's live.

[12-reducing-vercel-usage.md](./12-reducing-vercel-usage.md) covers
shrinking what the site costs on Vercel without leaving it. This page is
about leaving Vercel altogether.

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
Pages-specific tooling. "Cloudflare Pages + Workers" in this guide's title
means that: Workers is the actual deploy target.

## Getting it deployed, from the beginning

Everything up through step 3 is already done in this repo. Steps 4 onward
are what's left — nothing past this point has happened yet.

1. **The code was made to build for Cloudflare.** This needed, in order:
   Next.js bumped from 16.3.8 to 16.5.3 (the Cloudflare adapter requires
   `>=16.5.2`; this was non-optional, not a style choice — 16.5.3 is npm's
   current stable release, a routine bump within the same major version),
   then the adapter and Wrangler installed
   (`@opennextjs/cloudflare`, dev-dependency `wrangler`).
2. **Config files were added**: `wrangler.jsonc` (the Workers equivalent
   of `vercel.json` — where it runs from, that it needs Node.js
   compatibility rather than the more limited default Workers runtime,
   and where the static files live), `open-next.config.ts` (the adapter's
   own build settings — left at the plain default, since this app has no
   ISR pages that would need the optional caching add-on), and a call to
   `initOpenNextCloudflareForDev()` added to `next.config.ts` so local
   dev has access to Cloudflare-specific features. None of the app's own
   config — image domains, redirects, the `next-intl` setup — needed to
   change; the adapter builds on top of the normal `next build` output
   rather than replacing it.
3. **New npm scripts were added**: `cf:preview` and `cf:deploy`.
   Day-to-day local development is unaffected — still `npm run dev`;
   these only come into play when actually building the Cloudflare
   version of the site.
4. **Verify the build actually works, for real.** This hasn't happened
   yet — the environment this was built in had an unrelated local
   permissions issue that blocked running *any* Next.js build, Cloudflare
   or not (now fixed, see the note at the end of this file). Before going
   any further:
   - Copy `.dev.vars.example` to `.dev.vars` and fill in the same four
     values as `.env.local` ([03-environment-variables.md](./03-environment-variables.md)).
   - Run `npm run cf:preview`. This actually builds and runs the site the
     way Cloudflare will, locally — not just `next dev`. This is the
     point where any real incompatibility would show up, and the parts
     most likely to break first are the ones that aren't a plain page
     load: the machine API routes, the Google OAuth redirect flow, and
     `next-intl`'s language routing.
5. **Create a Cloudflare account** (free) if there isn't one already, and
   log in from the command line: `npx wrangler login`.
6. **Give Cloudflare the same secrets Vercel has.** The same four values
   from [03-environment-variables.md](./03-environment-variables.md), set
   once each:
   ```
   npx wrangler secret put NEXT_PUBLIC_SUPABASE_URL
   npx wrangler secret put NEXT_PUBLIC_SUPABASE_ANON_KEY
   npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
   npx wrangler secret put MACHINE_API_SECRET
   ```
7. **Deploy it**: `npm run cf:deploy`. This publishes to a free
   `*.workers.dev` URL — a real, working, public link, just not your
   domain yet.
8. **Try the deployed site for real**, on that `*.workers.dev` URL: log
   in with Google, open the market pages, check a couple of pages in each
   language. Don't move on until this actually works, not just "the
   build succeeded."
9. **Run it alongside Vercel for a while**, both pointed at the same
   Supabase project, before touching your domain. There's no reason to
   force a single irreversible cutover moment — nothing about having two
   working deployments of the same site is a problem.
10. **Move your domain over**, once you trust the Cloudflare one: in the
    Cloudflare dashboard, Workers & Pages → the project → Domains, add
    your custom domain (simplest if the domain's DNS is already on
    Cloudflare). Then repeat the Supabase/Google OAuth redirect-URL
    update from [07-deployment.md](./07-deployment.md) for the final URL
    — same step as any domain change, Vercel or not.
11. **Only remove the Vercel project once Cloudflare has been running in
    production for a while with no surprises.**

## Keeping it updated

This is what changes about your everyday workflow once Cloudflare is the
live site — not a one-time migration step, but how updates happen from
then on.

- **Pushing a change**: today, pushing to GitHub triggers Vercel's own
  integration, which builds and deploys automatically, with a preview URL
  on every pull request. Cloudflare has the equivalent —
  **"Workers Builds"** — connect it to the same GitHub repo in the
  Cloudflare dashboard and it behaves the same way: push to the
  production branch auto-deploys, pull requests get preview URLs. If
  more control over the build step is ever needed than that gives, the
  alternative is a GitHub Actions workflow that runs
  `opennextjs-cloudflare build && wrangler deploy` — most projects won't
  need this.
- **Changing an environment variable or secret**: `npx wrangler secret
  put <NAME>` (or the dashboard, under the Worker's Settings) instead of
  Vercel's Project Settings page. Nothing reads the Vercel-side copies
  once the domain has moved, so they can be left alone or removed later.
- **Database changes**: unaffected either way. Migrations under
  `supabase/migrations/` are still applied by hand against Supabase
  (`supabase db push`, or the SQL Editor) — that was never automatic on
  Vercel and doesn't become automatic on Cloudflare either.
- **Local development, testing, linting**: unaffected. `npm run dev`,
  `npm test`, `npm run typecheck`, `npm run lint` all work exactly as
  they did before any of this — the Cloudflare-specific tooling
  (`cf:preview`, `cf:deploy`) only enters the picture when actually
  building the deployable artifact, not during normal day-to-day coding.
- **The bot API** (`/api/v1/*`): if the move to a Supabase Edge Function
  from [12-reducing-vercel-usage.md](./12-reducing-vercel-usage.md)
  happens, it's already independent of whichever host serves the rest of
  the site, so nothing about it changes here either way.

### A note on the local build issue mentioned above

`npm run build`/`npm run dev` were failing on the machine this was set up
on with an error unrelated to any of this (`ERR_SWC_NATIVE_CACHE` — a
Windows permissions quirk, a second account on that machine had leftover
access to a cache folder a build tool didn't trust). That's now fixed on
that machine specifically; it isn't a code issue and doesn't affect
anyone else working on this repo. It's mentioned here only because it's
*why* step 4 above — actually running `cf:preview` — hadn't been done
before this plan was written.
