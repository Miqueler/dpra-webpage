# 1. Supabase project setup

Supabase provides the database, auth, and RLS (row-level security) the whole
app is built on.

## Create the project

1. Go to [supabase.com](https://supabase.com) and sign in (a GitHub login is
   easiest).
2. **New project** → pick an organization → give it a name (e.g.
   `dpra-webpage`) → choose a region close to you/your users → set a strong
   database password (save it somewhere — you won't need it day-to-day, but
   you'll need it if you ever connect a raw Postgres client).
3. Wait ~2 minutes for provisioning.

## Run the schema migration

The full schema (tables, RLS policies, triggers, RPC functions) lives at
`supabase/migrations/0001_init.sql` in this repo. It is **not** applied
automatically — you need to run it once against your new project.

Easiest path (no CLI install needed):

1. In the Supabase dashboard, open **SQL Editor** (left sidebar).
2. **New query**.
3. Open `supabase/migrations/0001_init.sql` from this repo, copy its entire
   contents, paste into the editor.
4. **Run**. It should finish with no errors and create:
   - Tables: `profiles`, `coin_transactions`, `daily_rolls`, `rng_sessions`, `friendships`
   - A view: `leaderboard`
   - A trigger (`on_auth_user_created`) that auto-creates a `profiles` row
     (with a generated 6-character machine code and a 50-coin signup bonus)
     whenever someone signs up via Google
   - RPC functions: `grant_coins`, `claim_daily_bonus`, `redeem_invite`, `buy_roll`
5. Repeat with `supabase/migrations/0002_email_signup.sql` (email sign-up
   support, plus a fix that lets the coin functions above actually move
   coins), then `supabase/migrations/0003_choose_username.sql` (lets
   citizens pick their username at email sign-up, and checks the format when
   they change it from their profile), then
   `supabase/migrations/0004_admin_panel.sql` (lets admins assign ranks and
   see each citizen's full file on `/admin`), then
   `supabase/migrations/0005_leaderboard_security_invoker.sql` (clears the
   "Security Definer View" error Supabase reports for `leaderboard`), then
   `supabase/migrations/0006_machine_sessions.sql` (the codes the ATZAR
   machine shows when someone presses play — see
   [06-atzar-machine-integration.md](./06-atzar-machine-integration.md)), then
   `supabase/migrations/0007_online_machine.sql` (the online ATZAR machine
   and its on/off switch — see
   [08-online-machine-and-badges.md](./08-online-machine-and-badges.md)), then
   `supabase/migrations/0008_online_machine_switch_fix.sql` (without it the
   on/off switch fails with "UPDATE requires a WHERE clause"), then
   `supabase/migrations/0009_privacy_acceptance.sql` (records who accepted
   the privacy policy; everyone who already has an account is marked as
   having accepted), then
   `supabase/migrations/0010_email_login_toggle.sql` (lets admins hide the
   email/password login form from `/admin` — see
   [02b-email-login.md](./02b-email-login.md#turning-it-off)), then
   `supabase/migrations/0011_admin_rolls_ranks_deletion.sql` (admins see
   everyone's rolls and can delete citizens, and ranks become a fixed list —
   a rank typed in by hand before this that matches none of the new ones is
   reset to `citizen`), then
   `supabase/migrations/0012_weekly_bulletin.sql` (the weekly bulletin at
   `/bulletin`: admins can always post, and can let other citizens post from
   their file in `/admin`), then
   `supabase/migrations/0013_sticker_spots.sql` (Operation Sticker Takeover
   at `/stickers`: creates the public `sticker-photos` storage bucket, 1 MB
   per file, and the map of reported spots; admins see the storage used in
   `/admin`), then
   `supabase/migrations/0014_daily_games.sql` (the daily games at `/games`:
   stores each citizen's moves and results; the puzzles themselves are worked
   out by the site and never stored), then
   `supabase/migrations/0015_newspeak_languages.sql` (Newspeak can be played
   in each language, with its own results), then
   `supabase/migrations/0016_streaks_and_game_rewards.sql` (DPRA coins for
   finishing daily games, and the activity streak shown in `/profile`, which
   pays coins at each milestone; the milestones are the rows of
   `streak_milestones` and can be changed there), then
   `supabase/migrations/0017_best_rolls.sql` (the best ATZAR rolls of the
   day, the week and all time, shown on `/atzar`), then
   `supabase/migrations/0018_stickers.sql` (the sticker album at
   `/games/achievements` and the shop at `/games/shop`; the shop's prices are in
   the `stickers` table, and must match `src/lib/cosmetics/catalog.ts`), then
   `supabase/migrations/0019_lootboxes_and_hats.sql` (supply crates at
   `/games/lootbox` and the hats worn on profile pictures; the odds and the
   coins a duplicate pays are in `hat_rarities`, and must match
   `src/lib/cosmetics/hats.ts`), then
   `supabase/migrations/0020_admin_remove_stickers.sql` (admins see each
   citizen's stickers in `/admin` and can remove them), then
   `supabase/migrations/0021_sticker_likes.sql` (likes on the sticker
   conquests at `/stickers`, and the feed sorted by them), then
   `supabase/migrations/0022_database_usage.sql` (lets `/admin` show how much
   of the free plan's 500 MB database is used), then
   `supabase/migrations/0023_atzar_tier_achievements.sql` (an achievement for
   each tier an ATZAR roll can land in, given for past rolls too), then
   `supabase/migrations/0024_badge_proposals.sql` (citizens propose badges at
   `/atzar/badges`, and admins review them in `/admin`), then
   `supabase/migrations/0025_daily_results_with_avatars.sql` (each game's
   results of the day show every citizen's picture and hat), then
   `supabase/migrations/0026_gifts.sql` (citizens gift supply crates to each
   other, and admins gift crates, hats and achievements), then
   `supabase/migrations/0027_admin_console.sql` (the admin console's
   statistics, bulk gifts and feature switches — see
   [09-admin-console.md](./09-admin-console.md)), then
   `supabase/migrations/0028_news.sql` (the bulletin becomes News at
   `/news`: each post is a weekly bulletin, a website update or an
   announcement; existing issues become weekly bulletins, and `/bulletin`
   now leads to them), then
   `supabase/migrations/0029_stock_market.sql` (the stock market at
   `/games/market`, which moves every minute through Supabase Cron — see
   [10-stock-market.md](./10-stock-market.md)), then
   `supabase/migrations/0030_practice_achievements.sql` (achievements for
   practice mode in each daily game, and the practice wins they count), then
   `supabase/migrations/0031_hat_exchange.sql` (the hat exchange at
   `/games/hats`: crafting spare hats into rarer ones, and a market where
   citizens sell hats to each other, even at a negative price), then
   `supabase/migrations/0032_hat_finishes.sql` (shiny, golden and official
   versions of hats, found in about one crate in a hundred), then
   `supabase/migrations/0033_more_coins.sql` (more coins: a bigger daily
   ration that grows with the streak, bigger game rewards, practice
   rewards and ATZAR prizes; see [PROP.md](./PROP.md), "The coin supply"),
   then `supabase/migrations/0034_roll_champions.sql` (100¤ for the best
   ATZAR roll of each day and 500¤ for the best of each week, paid by an
   hourly Supabase Cron job or when `/atzar` is opened; it also puts the
   duplicate hat refunds back to what they were), then
   `supabase/migrations/0035_rigged_rolls.sql` (admins can set a citizen's
   next online ATZAR roll and a message, from the citizen's page in `/admin`;
   that roll counts for nothing), then
   `supabase/migrations/0036_market_api.sql` (API keys, so bots can use the
   stock market: see [the market bots guide](./11-market-bots.md)), then
   `supabase/migrations/0037_proposals.sql` (citizens' proposals for the site,
   and coin rewards for implemented ones: see
   [the admin console guide](./09-admin-console.md#proposals)), then
   `supabase/migrations/0038_multi_rolls.sql` (buying several ATZAR rolls in
   one purchase, and the 3x roll on the online machine).
   Run the files in number order.

### Alternative: Supabase CLI

If you'd rather use the CLI and keep migrations versioned/repeatable:

```bash
npm install -g supabase
supabase login
supabase link --project-ref <your-project-ref>   # found in Project Settings > General
supabase db push
```

`supabase db push` applies every file under `supabase/migrations/` in order.

## Where to find your API keys

**Project Settings → API** (gear icon → API, or `/project/_/settings/api`):

- **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
- **anon public key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- **service_role key** (click "Reveal") → `SUPABASE_SERVICE_ROLE_KEY`

The service role key bypasses every RLS policy — never commit it, never
expose it to the browser. It's only read server-side, in
`src/lib/supabase/admin.ts`, used by the `/api/machine/*` routes that the
physical ATZAR machine calls.

Next: [Google OAuth login](./02-google-oauth.md).
