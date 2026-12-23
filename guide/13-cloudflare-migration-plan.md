# 13. Moving off Vercel: the Cloudflare Pages + Workers plan

This is a plan, not a change log — nothing in the app has been touched for
this yet. It exists so that *when* the move happens, it's a checklist
instead of a research project, and so the decision to do it can be made
with the real scope in view instead of guessed at.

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

## What changes in the code

Checked against this repo as it stands today — no middleware, no
`export const runtime = "edge"` anywhere, no ISR/`revalidate` on any route,
just the App Router, API routes and `next-intl` plugin in
`next.config.ts`. That keeps this migration simpler than it would be for
an app using those features.

1. **Add the adapter and Wrangler**:
   ```
   npm install @opennextjs/cloudflare@latest
   npm install --save-dev wrangler@latest
   ```
2. **Add `wrangler.jsonc`** at the repo root — the Workers equivalent of
   `vercel.json`: entry point (`.open-next/worker.js`), the
   `nodejs_compat` compatibility flag (needed because the adapter targets
   the Node.js runtime, not Workers' limited Edge runtime — this is why
   things like `@supabase/supabase-js` and `node:crypto`-using code keep
   working unchanged), and a binding for the static assets OpenNext
   builds into `.open-next/assets`.
3. **Add `open-next.config.ts`** — OpenNext's own build config. At minimum
   this wires up an incremental cache backend (an R2 bucket) for ISR; this
   app has no ISR today, so this can start minimal and only matter if a
   future page adds `revalidate`.
4. **Update `next.config.ts`**: call `initOpenNextCloudflareForDev()` so
   `next dev` has access to Cloudflare bindings locally. The existing
   `images.remotePatterns`, `redirects()` and the `next-intl` plugin don't
   need to change — OpenNext builds on top of the normal `next build`
   output, it doesn't replace Next's own config.
5. **`next/image`**: Cloudflare has its own image resizing, wired up via
   an `"images"` binding in `wrangler.jsonc` rather than Vercel's built-in
   one. The two `remotePatterns` hosts (`lh3.googleusercontent.com`,
   `*.supabase.co`) carry over unchanged; only the binding that actually
   performs the resize is Cloudflare's.
6. **Add `.dev.vars`** for local environment variables (Wrangler's
   equivalent of `.env.local` for the Cloudflare-specific parts of local
   dev) and add `.open-next/` to `.gitignore`.
7. **`package.json` scripts** gain Cloudflare-specific build/deploy/preview
   commands (`opennextjs-cloudflare build`, `... preview`,
   `... deploy`) alongside the existing `next dev`/`next build` — day-to-day
   local development stays `npm run dev`, these new scripts are only for
   building the Cloudflare artifact and deploying/previewing it.
8. **Static asset caching**: a `public/_headers` file telling Cloudflare to
   cache `/_next/static/*` for a year, immutable — Vercel does this
   automatically; on Cloudflare it's one explicit file.
9. **The `/api/v1/*` bot routes**: if
   [12-reducing-vercel-usage.md](./12-reducing-vercel-usage.md)'s Edge
   Function move already happened by the time this migration starts, those
   routes are already gone from the Next.js app and there's nothing extra
   to do for them here. If it hasn't, they migrate with everything else —
   OpenNext supports API routes, so no special handling is needed, but
   note the Edge Function version is Supabase-hosted and unaffected by
   this move either way, since it was never on Vercel.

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
- **Environment variables**: the same four values
  (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY`, `MACHINE_API_SECRET`) move from Vercel's
  Project Settings to Cloudflare: `wrangler secret put <NAME>` per
  variable, or the equivalent dashboard screen under the Worker's Settings.
  They need to be re-entered once; nothing reads them from Vercel after
  that.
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

## Suggested order of operations, when this actually happens

1. Do this on a branch, not `main` — don't touch the live Vercel
   deployment until the Cloudflare one is verified working end to end
   (auth, the market pages, the ATZAR machine integration, i18n routing).
2. Keep both deployments live in parallel for a bit, pointed at the same
   Supabase project, before moving DNS — there's no reason to force a
   single irreversible cutover moment.
3. Move DNS once the Cloudflare deployment has been exercised for real
   (not just `next build` succeeding) — the things most likely to surface
   an OpenNext gap are the pieces that aren't plain page renders: the
   machine API routes, the Google OAuth redirect flow, and `next-intl`'s
   locale routing.
4. Only remove the Vercel project once the Cloudflare one has run in
   production for a while with no surprises.
