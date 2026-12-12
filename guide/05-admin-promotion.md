# 5. Becoming an admin (the Commissariat)

There's no sign-up flow for admins — the very first admin has to be promoted
by hand directly in the database, since the admin page (`/admin`) itself
requires `is_admin = true` to even load.

1. Log in once through the normal Google login flow, so your `profiles` row
   exists.
2. In Supabase, go to **SQL Editor** and run:

   ```sql
   update public.profiles
   set is_admin = true
   where username = 'your_username';
   ```

   (Find your username on your `/profile` page, or via **Table Editor →
   profiles** in the dashboard.)

3. Refresh the site — the header nav should now show a "Commissariat" link,
   and `/admin` should load.

From then on, that admin can open any citizen's file from the **Citizens**
tab of `/admin` (email, sign-up date, sponsor, machine code, ATZAR activity and rolls),
assign them a rank, grant them coins and delete them — this needs
`supabase/migrations/0004_admin_panel.sql` and
`supabase/migrations/0011_admin_rolls_ranks_deletion.sql` to have been run.
Deleting a citizen is permanent and takes their coins, rolls and friendships
with them. Admins cannot be deleted from the page: set `is_admin = false` in
the database first.

Ranks are a fixed list. To add or rename one, change `RANKS` in
`src/lib/ranks.ts`, the `ranks` names in each `src/messages/*/common.json`,
and the `profiles_rank_check` constraint in a new migration; the tests fail
if the three disagree.

Promoting
*other* citizens to admin still has to be done the same way (directly in
the database), since there's no "make this person an admin" UI.
That's intentional for v1: it's a rare, high-trust action.

### Why a citizen can't just set `is_admin` themselves

`profiles` has a trigger (`protect_profile_columns`, in
`supabase/migrations/0001_init.sql`) that blocks changes to `coins`, `rank`,
`is_admin`, `machine_code`, `invited_by`, and `last_daily_bonus_at` from
anyone except the service role. Row Level Security alone can't restrict
individual columns, so this trigger is the actual enforcement — editing via
the Supabase dashboard's SQL Editor works because that connection uses
elevated Postgres privileges, not your app's `anon`/`authenticated` role.

Next: [ATZAR machine integration](./06-atzar-machine-integration.md).
