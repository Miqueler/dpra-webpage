# DPRA Webpage — Setup Guide

This directory walks through everything needed to get the site running, from
an empty Supabase account to a working deployment. Read the files in order
the first time; after that, use them as reference.

1. [Supabase project setup](./01-supabase-setup.md) — create the project, run the schema migration.
2. [Google OAuth login](./02-google-oauth.md) — wire up "Continue with Google".
   - [Email + password login](./02b-email-login.md) — email sign-up with mandatory verification.
3. [Environment variables](./03-environment-variables.md) — what each `.env.local` value is and where to find it.
4. [Running locally](./04-running-locally.md) — install, dev server, typecheck/lint/build.
5. [Becoming an admin](./05-admin-promotion.md) — promote the first Commissariat account.
6. [ATZAR machine integration](./06-atzar-machine-integration.md) — how the physical slot machine talks to the website.
7. [Deploying](./07-deployment.md) — putting it on the internet (Vercel).
8. [The online machine and its badges](./08-online-machine-and-badges.md) — switching the online ATZAR machine on and off, and how to create and remove badges.
9. [The admin console](./09-admin-console.md) — what each tab of `/admin` does: statistics, citizens, bulk gifts and feature switches.
10. [The stock market](./10-stock-market.md) — how prices and news move, how often it updates on the free plans, and how to add companies and events.
11. [Market bots](./11-market-bots.md) — the API keys, the `/api/v1` endpoints, and the SDKs, in [their own repository](https://github.com/Reivaxmar/DPRA-Stock).
12. [Reducing Vercel usage](./12-reducing-vercel-usage.md) — caching the bot API's read endpoints, and the draft Supabase Edge Function that moves it off Vercel entirely.
13. [Moving off Vercel: the Cloudflare plan](./13-cloudflare-migration-plan.md) — the repo already builds for Cloudflare Workers; what's left is the account-side setup (secrets, DNS) and the deploy workflow changes.

Nothing in the app will work — login, profile, ATZAR, admin — until step 1–3
are done. The app is fully built and typechecks/builds/lints clean with no
Supabase project connected, but every page that touches the database will
error at runtime against placeholder credentials.
