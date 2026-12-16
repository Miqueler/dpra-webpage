# 9. The admin console

`/admin` is split into tabs, each a page of its own. Only admins can open
them (see [05-admin-promotion.md](./05-admin-promotion.md)). The statistics,
bulk gifts and feature switches need
`supabase/migrations/0027_admin_console.sql` to have been run (see
[01-supabase-setup.md](./01-supabase-setup.md)).

| Tab | Address | What it is for |
|-----|---------|----------------|
| Overview | `/admin` | The statistics dashboard, and how much of Supabase's free plan is used |
| Citizens | `/admin/citizens` | The register, searchable and sortable; each citizen's file is a page of its own |
| Gifts | `/admin/gifts` | Coins and crates for many citizens at once |
| Switches | `/admin/switches` | Opening and closing parts of the site |
| Proposals | `/admin/proposals` | Citizens' proposals and badge proposals to review, and rewards for implemented ones; the tab counts the waiting ones |
| Activity | `/admin/activity` | The latest coin movements, filtered by reason, and the latest ATZAR rolls |

## Overview: the statistics

The figures cover the last 7, 30 or 90 days (30 by default), counted in
Barcelona's days, like the daily games. They all come from one database
function, `admin_statistics(window_days)`, so the page makes a single query
however big the Republic grows.

- **Headline figures:** citizens and new citizens, citizens active today,
  this week and in the period, coins in circulation and how much that changed,
  daily games finished, ATZAR rolls, crates opened and waiting, stickers stuck
  and badge proposals waiting.
- **Daily charts:** active citizens, new citizens, games, rolls, and coins
  created and destroyed. Hover a bar for its day and value, or open "Show as
  a table".
- **Economy:** coins created and destroyed by reason. If coins created keep
  outrunning coins destroyed, the economy is inflating, and it may be time for
  something new to spend them on.
- **Daily games:** players, games solved and the solve rate for each game.
- **Hats:** for each rarity, how many citizens own one and how many copies
  exist.
- **Most active and richest:** the top five citizens.

A citizen is **active** on a day they finish a daily game, roll ATZAR or
claim the daily ration (the `activity_days` table, which also drives
streaks).

## Citizens

The register lists every citizen, with a search by username or email and a
sort by username, coins, newest, last sign-in or ATZAR plays. Each one opens
the citizen's file at `/admin/citizens/<id>`: their details, rank, coin
grants, gifts, permission to write in News, achievements, their latest coin
movements and rolls, and deleting them. Deleting a citizen returns to the
register.

## Gifts: bulk gifting

Give coins, crates or both to:

- **everyone**, every citizen in the register;
- **active citizens**, active in the last so many days (7 by default);
- **a list** of usernames, one per line or separated by commas, for example
  everyone who came to an event. Names that aren't in the register are pointed
  out, and skipped.

Pressing **Review** only counts who would get the gift. Nothing is given until
the admin confirms that count. Each citizen can get up to 10,000 coins and 10
crates per gift. Coins are recorded in the ledger as a *special event grant*,
with the note, and the latest ones are listed under the form. Crates arrive as
gifts from the Commissariat, waiting to be opened on `/games/lootbox`.

## Switches: closing parts of the site

Each feature can be closed and reopened at once, without a deploy. This is
useful during exams, or while something is broken:

| Switch | While it is closed |
|--------|--------------------|
| Newspeak, The Interrogation, Five-Year Plan | The game's page says it is closed, and neither the daily puzzle nor practice can be played. The games page marks it as closed. |
| Achievement shop | Achievements can't be bought. |
| Supply crates | Crates can't be bought or opened, including gifted ones, which wait until crates reopen. |
| Gifting crates | Citizens can't buy crates for each other. The Commissariat's gifts are unaffected. |
| Daily ration | The 10¤ daily bonus can't be claimed. |
| Stock market | Shares can't be bought or sold. Prices and news keep moving, and everyone keeps their shares (see [10-stock-market.md](./10-stock-market.md)). |

Closing a feature takes nothing away from anyone. The check is in the
database (a trigger on the coin ledger, plus one on gifted crates), so a
purchase sent while the switch flips is refused whole and costs nothing.
Every feature starts open. The switches are the rows of the
`feature_switches` table, and each row records who last flipped it and when.

The online ATZAR machine and email login keep their own switches, now on
the same tab.

## Proposals

Citizens propose anything for the site on `/proposals`, linked from the footer
and their profile: a game, a feature, a hat, a change to the market or to
ATZAR, or something else. ATZAR badges keep their own form, on `/atzar/badges`.
A citizen may have 5 proposals waiting at once, and can withdraw one until it
is reviewed. Only the citizen and the admins see a proposal.

The **Proposals** tab lists citizens' proposals first, then badge proposals,
the waiting ones first in each. For a citizen's proposal an admin can:

- **Approve** or **Reject** it, or put it **Back to review**, as with badges;
- mark it **Implemented** once it is on the site;
- **Reward** its citizen with 1 to 10,000 coins. This marks it implemented
  too, and can be done only once: after that its status stays implemented,
  though it can still be deleted. An admin cannot reward their own proposal.

Rewards are paid through the ledger with the reason "Proposal implemented"
(`proposal_reward`), with the proposal's title as the note, so they show in
**Activity** and in the economy figures. The citizen sees the reward on
`/proposals`. Nothing is built automatically: an approved proposal is a
starting point for a change to the code.

Migration `0037_proposals.sql` adds the `proposals` table and the functions
`review_proposal()` and `reward_proposal()`.

