# Proposals for the DPRA webpage

A collection of ideas for new games and features, written against what the
site already has (December 2026). Nothing here is built yet. Each idea is
short on purpose: enough to judge whether it is worth doing, not a spec.

**Effort** is a rough guess: **S** is an afternoon, **M** is a few evenings,
**L** is a project of its own. **Reuses** names the parts of the site an idea
can lean on, which is usually what makes it cheap.

## What the site already has

So the proposals below don't repeat it:

- **Accounts**: Google and email login, username, avatar, rank, privacy
  acceptance, admins (the Commissariat).
- **ATZAR**: the physical and online slot machine, rolls scored by rarity,
  badges and badge proposals, friends, leaderboard.
- **Daily games**: Newspeak (a word game), The Interrogation (find the number,
  one lie) and the Five-Year Plan (hit the quota with + − × ÷). Each has
  streaks, coin rewards and unlimited practice.
- **Economy and cosmetics**: DPRA coins (¤), the achievements album, the
  achievement shop, supply crates with hats by rarity, gifting crates, and
  admin gifts.
- **Party life**: the weekly bulletin, the sticker takeover map with photos and
  likes, projects, recruitment, propaganda, the admin panel.

---

## 1. Games that aren't daily

The daily games are puzzles you play once a day. These games are meant to be
played whenever you like, for as long as you like: arcade games, games
against other citizens, and games that happen in the real faculty.

### 1.1 Solo and arcade games

**Ration Run** (M)
: An endless runner through the corridors of the faculty. Dodge CASA
  inspectors, jump over exam papers, collect ration coupons. Speed rises every
  100 m. The weekly top distance wins coins and a mention in the bulletin.
  *Reuses*: leaderboard, coins, hats (the runner wears your equipped hat).

**Thought Police: Speed Round** (S)
: Statements about the Party scroll past, and you swipe each one left
  (thoughtcrime) or right (doublethink-approved) before the timer runs out.
  The rules change mid-round ("from now on, Eurasia is our ally"), so what
  was correct a second ago becomes a crime. It's a test of reflexes and of
  obedience.

**Memory Hole** (S)
: A rewritten-history memory game. You get five seconds to look at a
  "historical record", which is then altered. Spot every change before it
  falls down the memory hole. Difficulty goes up with each record.

**Ministry of Plenty: Factory** (L)
: An incremental (idle) game. You start by stamping forms by hand, then
  automate the work with clerks, typewriters and five-year plans. Production
  figures are always "revised upwards" by the Ministry. Your progress is saved
  to your account, and prestiging ("purges") gives permanent bonuses and an
  achievement.
  *Reuses*: achievements, coins (converted at a ruinous official exchange rate).

**Proof by Intimidation** (M)
: Math speed drills dressed up as a Party exam: derivatives, limits, matrix
  determinants and modular arithmetic, with 60 seconds per round. Separate
  ladders per subject, aimed squarely at CFIS students.
  *Reuses*: the Five-Year Plan's expression engine, achievements.

**Censor's Desk** (M)
: You are a censor at the Ministry of Truth. A newspaper article shows up and
  you black out every forbidden word before the deadline, without
  over-censoring. The forbidden list grows with each article. You're scored
  on precision and speed.
  *Reuses*: Newspeak's word lists in three languages.

**Border Control: Faculty Gate** (M)
: A document-checking game inspired by the genre (with original art and
  rules). Students arrive with student cards, exam permits and CFIS
  stamps, and you admit or deny each one. A new rule is added every day of
  the shift. Mistakes cost you coins, and a perfect shift earns a hat.

**Minesweeper of the Revolution** (S)
: Mines are hidden dissidents, and numbers say how many traitors border a
  cell. A daily seeded board plus a free mode. It's a quick win that fits the
  existing game framework.

**Snake on the Party Line** (S)
: A snake made of loyal citizens recruits whoever it touches. Each recruit
  makes it longer, and touching the walls (CASA) ends the game. A simple,
  nostalgic leaderboard filler.

### 1.2 Multiplayer and social games

**Who Is the Traitor?** (L)
: A social deduction party game for 5–12 citizens on their phones, built for
  association meetings. Most players are loyal and one or two are revolutionaries.
  Each round, everyone gets a secret word (the traitors get a slightly
  different one), gives a one-word clue, and then votes on whom to denounce.
  Built on Supabase Realtime, with a "room code" lobby shown on a projector.
  *Reuses*: accounts, avatars, hats, Supabase.

**The Tribunal** (M)
: An asynchronous bluffing game. Every day a citizen is "accused" of an absurd
  crime, and the others write the most convincing fake confession. Everyone
  votes for the best one, and the winner gets coins. It works like a daily
  caption contest, but in the lore.

**Duel at the Quota** (M)
: A head-to-head Five-Year Plan where two citizens race to hit the same
  target number. You can challenge a friend from the friends page, and an
  ELO rating per citizen feeds a "Hero of Labour" title.
  *Reuses*: quota engine, friends list.

**Interrogation, two-player** (M)
: One citizen picks the number and gets to lie once, and the other asks
  the questions. The roles swap, and whoever needs fewer questions wins.
  *Reuses*: Interrogation's logic.

**Party Congress Quiz Night** (M)
: A live, Kahoot-style quiz (with its own look) that an admin hosts at events.
  The questions are on the screen, answers go in on phones, and the podium
  gets coins. The admin writes the question sets in the admin panel.
  It's useful for recruitment events.

**Territory War** (L)
: A map of the UPC campus split into zones, where citizens grouped by
  faculty, year or "regiment" claim zones by playing the daily games. A
  zone's owner is whoever scored most in it this week. It ties the expansion
  lore to actual play.
  *Reuses*: sticker spot map (same map component), game scores.

**Chess against the Leader** (M)
: Chess against an engine called "Abril", which always wins. If it's about to
  lose, it changes the rules ("pawns may now move backwards, as they always
  could"). It's a joke game with a real engine underneath until the cheating
  kicks in. The few citizens who reach the "cheating" phase get an achievement.

### 1.3 Games in the real world

**Sticker Hunt** (M)
: Admins hide special numbered stickers around the university, each with a QR
  code. Scanning one with your account logged in claims it, and the first
  citizen to claim one gets a rare hat or achievement. Claims show up on the
  sticker map.
  *Reuses*: sticker spots, achievements, hats.

**Operation Census** (S)
: A scavenger hunt with photo missions ("a sticker next to a blackboard full
  of integrals", "a sticker on a different faculty") that admins approve from
  the admin panel. Missions rotate weekly.
  *Reuses*: sticker photo upload, admin review flow from badge proposals.

**ATZAR Tournaments** (M)
: A timed event on the physical machine, where for one hour the best roll wins.
  The page shows a live leaderboard during the event, ready for the
  projector.
  *Reuses*: machine sessions, leaderboard.

### 1.4 New daily games (to sit with the current three)

- **Ministry Connections**: sixteen words in four hidden groups (Party
  slogans, CFIS subjects, Newspeak words…), originally built for the lore.
- **Doublethink**: two contradicting statements about the Party. Choose
  which one is "true today", where the answer depends on the day's hidden
  rule.
- **Integral of the Day**: one definite integral, typed as a number, with
  six attempts and hints about which tool to use.
- **Ration Sudoku**: a small 6×6 grid using Party symbols instead of
  digits.
- **Leader Portrait**: a pixelated piece of propaganda art that sharpens with
  each wrong guess about what it shows.

---

## 2. Economy, cosmetics and rewards

**Hat trading** (M) — *built as a market rather than swaps: the hat exchange at `/games/hats` (migration 0031)*
: Citizens offer a duplicate hat for another citizen's hat. Both have to
  accept, and the swap happens in one database function. Duplicates finally
  have a use beyond the refund.
  *Reuses*: citizen_hats copies, gifting functions as a model.

**Hat crafting** (S) — *built, with a chance of the next rarity up rather than a sure one: `/games/hats` (migration 0031)*
: Burn three duplicates of one rarity to get a hat of the next rarity up. It's
  a coin sink and turns duplicates into progress.

**More cosmetic slots** (M)
: Profile frames, name colours, titles ("Hero of Labour", "Suspected
  Revisionist"), and avatar backgrounds, sold in the shop or found in a
  second crate type.

**Seasonal crates** (S)
: Limited crates for Christmas ("Winter Ration"), exam season ("Finals
  Crate") or the Leader's birthday, each with hats that are only available
  for a few weeks.

**Battle pass: "The Five-Year Plan"** (L)
: A 5-week season with a free track and a premium track (bought with coins,
  never real money). Daily and weekly missions give XP, and the levels unlock
  hats, frames and coins.

**Missions** (M)
: Daily and weekly tasks such as "win Newspeak in 3 tries", "gift a crate"
  or "stick a sticker in a new building". These are the backbone of the
  battle pass, and they can be shipped on their own first.

**Coin bank and interest** (S)
: Deposit coins in the "People's Bank" for a week at a "guaranteed" rate that
  the Ministry sometimes revises downwards. It's a joke savings account and a
  coin sink.

**Daily login bonus with a calendar** (S)
: Escalating rewards across a 7-day week, with the 7th day being a free
  crate. This covers the spec's "daily obtaining of coins".

**Referral rewards** (S)
: Your invite link records who invited each new citizen. Both get coins when
  the new citizen finishes their first daily game, as required by the spec
  ("inviting a friend to join DPRA").

**Admin event codes** (S)
: Admins create a short code at an event (for example `ABRIL2026`) worth N
  coins, usable once per citizen until it expires. This covers the spec's
  "special events where admins give coins".

**Collection rewards** (S)
: Finishing a rarity tier of hats, or a whole achievement page, gives a
  unique bonus: a title, a frame, or a gold border on the album.

### 2.1 The coin supply: more coins out than in

**The problem.** Coins left the Republic faster than they came in. Before
migration 0033, a citizen who did everything every day earned about 70¤:

| Source | Per day |
|--------|---------|
| Daily ration | 10¤ |
| The three daily games (15¤ a win, 5¤ a try) | up to 45¤ |
| Streak milestones, spread over the first month | about 14¤ |
| **Total** | **about 70¤** |

Against that, the things worth doing with coins cost a lot more:

| Sink | Cost | Gives back |
|------|------|-----------|
| A supply crate | 100¤ | about 44¤ on average in duplicates, once most hats are found; nothing before |
| An extra ATZAR roll | 20¤ | nothing |
| An achievement from the shop | 60–150¤ | nothing |
| A gifted crate | 100¤ | nothing to the giver |
| The stock market | 1% levy each way | the market itself creates and destroys coins as prices move; zero on average, minus the levy |
| The hat market, crafting | nothing destroyed | coins only change hands |

So a citizen could open one crate every day and a half, and only by doing
everything. Most citizens do less, so balances drained to zero and stayed
there. Once they're at zero, they stop spending, and the economy stops.

**The principle.** Citizens should earn enough from playing to spend most of
it, but not all of it. A good target is that about 70–80% of the coins created
are destroyed again: balances grow slowly, prices stay meaningful, and there's
always something to save for. The sinks should stay attractive, so the fix is
on the income side, plus making sinks give a little back.

**Built in migrations 0033 and 0034:**

| Change | Before | After |
|--------|--------|-------|
| Daily ration | 10¤ | 20¤, plus 2¤ per day of streak after the first, up to 50¤ |
| Daily games | 15¤ solved, 5¤ tried | 30¤ solved, 10¤ tried |
| Practice | nothing | 2¤ per new puzzle solved, up to 10¤ a day |
| ATZAR rolls | nothing | a prize by tier: 0, 5, 10, 20, 40, 80 or 300¤, about 16¤ on average |
| Best ATZAR roll | nothing | 100¤ for the best roll of each day, 500¤ for the best of each week (0034) |

Duplicate hats were raised to 40/80/160/400¤ at first, and put back to
25/50/100/250¤ in 0034: crates should stay a real sink.

A citizen who does everything now earns about 150–200¤ a day: a crate a day,
and some left over. Crates, extra rolls (−4¤ on average after the prize) and
the shop still take more than they give back.

**More ways to create coins**, roughly cheapest first:

**One-off stimulus** (S)
: The Commissariat pays every citizen, say, 200¤ as a "Five-Year Plan
  dividend", with the bulk gifts on the admin page. It refills the balances
  that drained before 0033 without waiting for them to earn it back.

**Achievements pay** (S)
: Every earned achievement pays a one-off sum the first time, say 10–25¤ by
  difficulty. There are about 40 to earn, so it's a few hundred coins over a
  citizen's life, paid exactly when they're most engaged.

**Weekly prizes** (S) — *built for ATZAR: the best roll of each day and week (0034)*
: The best ATZAR roll of the week, the best market trader and the longest
  streak each win coins on Monday, paid by a Supabase Cron job. It's a source
  only the most active can reach, and a reason to check the rankings. The
  trader and streak prizes are still to do.

**Admin event codes, referrals and the login calendar** (S)
: See above. Event codes in particular are the spec's "special events where
  admins give coins", and they put coins where the Party is physically present.

**Sticker conquests pay** (S)
: Posting a sticker spot pays 5¤ per sticker, up to 50¤ a day, and each like a
  post receives pays its author 1¤, up to 20¤ a day. It ties the economy to the
  real-world sticker takeover. It needs moderation, since a fake post would
  be worth coins.

**Market dividends** (M)
: Once a day, each company pays its shareholders a small dividend, say 0.2% of
  the shares' value, more for "safe" sectors. Holding shares becomes a slow
  source of coins, and the market is no longer zero-sum before the levy.

**The People's Bank** (M)
: See above: deposits paid back with interest after a week. It's a source
  for patient citizens and a sink when the Ministry "revises" the rate.

**Missions** (M)
: See above. Daily and weekly missions are the natural place to pay most
  coins, because they can steer citizens towards parts of the site that need
  traffic.

**How to watch it.** The activity page in `/admin` lists every ledger reason.
Compare what the sources (ration, games, prizes, streaks, practice,
duplicates, sales) add up to over a week with what the sinks (crates, rolls,
shop, gifts, purchases) take. If sinks pass about 80% of sources again, raise
a source; if balances only grow and nobody spends, add a sink or raise a
price. All the amounts above are constants in a single migration each, so they
are cheap to tune.

---

## 3. Social features

**Notification centre** (M)
: A bell in the header that collects gifted crates, friend requests, accepted
  badge proposals, likes on your sticker spots and bulletin issues. The badge
  on the Supply crates card is the first small piece of this.

**Citizen profiles** (M)
: A public page per citizen with their equipped hat, achievements, streaks,
  best ATZAR roll, sticker spots and friends. It gives a reason to collect
  things, since others can see them.

**Activity feed** (M)
: "Comrade X found a mythic hat", "Y stuck 5 stickers in the Physics
  faculty", "Z kept a 30-day Newspeak streak". It's shown on the main page
  for logged-in citizens and filtered by friends.

**Denunciations** (S)
: Report a friend for a "crime" from a list of absurd ones ("smiled during an
  exam", "used Python 2"). It does nothing but generate a funny entry in their
  record and in the feed. Rate-limited, and each citizen can opt out.

**Citizen record** (S)
: A dossier page, in the style of a personnel file, that shows every
  denunciation, achievement and roll, with parts of it blacked out "for
  security reasons".

**Comments on sticker spots** (S)
: Short comments under each sticker photo, reported and moderated by admins.

**Groups and regiments** (M)
: Citizens join a regiment by year or degree, and regiments compete in
  weekly totals of stickers, game wins and coins. It sets up Territory War.

**Friend leaderboards everywhere** (S)
: Every game page gets a "today among your friends" box.
  *Reuses*: the avatars in daily results (migration 0025).

**Shareable results** (S)
: A "Share" button on each finished daily game that copies an emoji grid with
  the puzzle number, in the Party's style. It spreads the site on WhatsApp
  groups.

---

## 4. Lore, propaganda and content

**Ministry of Truth newsroom** (M)
: Admins publish articles. Each article has a public version, and the
  edit history is visibly "rewritten" over time, with old versions shown
  crossed out. This puts the lore at the centre of the site.

**Leader's daily quote** (S)
: A rotating quote from the Supreme Leader on the main page, from a list that
  admins edit. Quotes contradict each other on purpose.

**Two-Minute Hate** (S)
: Once a day at a fixed time, a two-minute "hate" against CASA or the
  revolution opens. Citizens click to shout and a big counter goes up.
  Taking part keeps a streak.

**Propaganda poster generator** (M)
: Pick a template, a slogan and a picture to make a downloadable poster in
  the Party style (red, cream and black). Ready-made material for the sticker
  takeover.

**Newspeak dictionary** (S)
: A browsable dictionary of all words the Ministry has "reduced", in the three
  languages, with Newspeak definitions. It reuses Newspeak's lists, and
  citizens can propose words the same way they propose badges.

**Political programme generator** (S)
: Generate a random, contradictory political programme from fragments, as the
  spec asks for propaganda "where if you read the whole thing you end up
  knowing the same as if you had read nothing".

**Lore wiki** (M)
: A wiki of the Republic's history, ministries, enemies (CASA, the revolution)
  and heroes. Editing is limited to ranks, and every change is "approved
  retroactively".

**Crush the opposition** (M)
: An ongoing campaign page for the "Crush opposition" project, with a
  revolution threat meter. Every game played, sticker stuck or coin spent
  lowers the threat, which rises again each week. It gives the community a
  shared goal.

**Merch shop page** (S)
: A page showing real DPRA merchandise (stickers, shirts) with a "contact to
  order" button. It needs no payments.

---

## 5. ATZAR

**Roll history and statistics** (S)
: Charts of every roll: distribution of rarities, luck compared with the
  expected value, and the best day.

**ATZAR seasons** (M)
: The leaderboard resets every term with a seasonal badge for the top 10.
  The all-time board stays.

**Machine status page** (S)
: Shows whether the physical machine is online, where it is, and the last
  roll made on it. It makes people want to go and play.

**Lucky number of the day** (S)
: One property (prime, palindrome, Fibonacci…) pays double today. It's
  announced on the ATZAR page and on the machine.

**Bets between friends** (M)
: Two friends each put in coins and the better roll takes them all. Settled
  automatically in one database function.

---

## 6. Admin and moderation

**Admin activity log** (S)
: Every admin action (gifts, coin grants, deletions, reviews) is recorded with
  who did it and when, and the log is shown in the panel.

**Bulk gifting** (S) — *built, see [09-admin-console.md](./09-admin-console.md)*
: Give coins or crates to every citizen, or to everyone who came to an event,
  in one go.

**Content reports** (M)
: Citizens report photos, comments or usernames, and the reports end up in a
  queue in the admin panel.

**Feature switches** (S) — *built, see [09-admin-console.md](./09-admin-console.md)*
: Turn games, the shop and crates on and off from the panel, like the existing
  online machine switch. Useful during exams or when something breaks.

**Statistics dashboard** (M) — *built, see [09-admin-console.md](./09-admin-console.md)*
: Daily active citizens, games played, coins created and destroyed, and
  crates opened. It shows whether the economy is inflating.

**Scheduled bulletin** (S)
: Write a bulletin issue ahead of time and publish it at a set time.

---

## 7. Quality, platform and technical

**Installable app (PWA)** (S)
: A manifest and service worker so citizens can add the site to their home
  screen, with offline practice for the daily games.

**Push notifications** (M)
: Opt-in reminders ("your streak ends in 2 hours", "you were gifted a crate").
  Builds on the PWA.

**Email digests** (S)
: A weekly email with the bulletin, your streaks and your friends' best
  results. Opt-in only.

**Accessibility pass** (S)
: Keyboard play for every game, screen-reader labels, colour-blind
  alternatives for the rarity colours, and support for reduced motion (the
  badge ping and the ATZAR reels).

**Dark/light "Ministry" theme** (S)
: A cream "printed bulletin" light theme next to the existing dark one.

**End-to-end tests** (M)
: Playwright tests for login, playing a daily game, opening a crate and
  gifting one. They catch what unit tests miss.

**Database usage alerts** (S)
: Warn admins in the panel before Supabase's free-tier limits are reached.
  Builds on migration 0022.

**Public API for the machine** (M)
: A documented, versioned API that other DPRA projects (bots, displays) can use
  to read leaderboards and the bulletin.

**Discord/Telegram bot** (M)
: Posts the daily puzzle number, the bulletin and mythic rolls to the
  association's group chat, and lets citizens check their coins.

---

## 8. Original games with no general solution

The daily games so far are puzzles a program could solve perfectly, and so
could a patient citizen with the right trick. The games in this section are
built so that **no fixed strategy always wins**. They resist a general
solution in one of four ways:

- **Open problems.** The puzzle is an instance of a problem with no known fast
  algorithm (NP-hard, or even undecidable in general). Nobody knows the best
  answer, the Ministry included. The server only *checks* answers, which is
  cheap, and keeps the best one so far as the record to beat.
- **Metagames.** The best move depends on what the other citizens do, so the
  winning strategy changes as the community learns.
- **Hidden information against people.** Puzzles are written by citizens and
  scored so that making them impossible doesn't pay.
- **New abstract games.** Rules invented here, so there is no theory or
  solver to look up.

Using a program is allowed in every one of them, and in the open problems it's
expected: "the Ministry rewards ingenuity". These are games for maths
students.

### 8.1 How they fit the free plans

The current limits, from the Supabase and Vercel docs (December 2026):

| Service | Limit that matters | What it means for these games |
|---------|--------------------|-------------------------------|
| Vercel Hobby, cron jobs | At most once a day, at some point within the scheduled hour | Fine for one nightly job; anything that has to happen at an exact time uses Supabase instead |
| Supabase, `pg_cron` | Available on the free plan | Resolves rounds at exact times (midnight, Sunday 20:00) inside Postgres, at no cost |
| Supabase Realtime | 200 concurrent connections, 100 messages/s, 2 million messages/month | One broadcast to N players counts as N messages, so live rooms stay small (≤ 12) or slow (one update every few seconds) |
| Supabase Realtime, Presence | 20 presence messages/s for the project | Presence for "who's in the room" only, never for game moves |
| Supabase database | 500 MB size quota | Store moves and answers as compact JSON or integers, never images |
| Supabase, free projects | Paused after a week of low activity | Not a risk while the daily games are played; the nightly jobs don't count as user activity |

Rules of thumb that follow from these limits:

1. **Compute in the browser, check on the server.** Search, simulation and
   AI opponents run on the citizen's device. A Postgres function (or a short
   Vercel route) only verifies the result, which for every game here takes
   milliseconds.
2. **Turn-based and asynchronous by default.** A move is a row in a table, and
   the opponent sees it on the next page load or through a single Postgres
   changes subscription. Live Realtime play is kept for the few event games.
3. **Hide answers with RLS until the round closes.** Simultaneous-move games
   (bids, allocations) are stored in tables nobody can read until the
   `pg_cron` job resolves the round.
4. **Commit and reveal.** When the server picks something secret in advance
   (a hidden time, a hidden seed), it publishes its SHA-256 hash first, so
   anyone can check afterwards that it wasn't changed.

### 8.2 Open problems: nobody knows the best answer

**The Planning Bureau** (M, then S per new problem)
: Every week the Bureau publishes one instance of a hard planning problem,
  generated from a seed. Citizens submit plans all week. The best plan so far
  is shown as the record (without the plan itself), and at the end of the week
  the record holder gets the title "Hero of Planning" and coins. Anyone within
  2% of the record gets a smaller reward, so second-best still matters. The
  problems rotate:
  - **Seating the Congress** (graph colouring). Seat 60 delegates at 8 tables
    so that no two rivals share a table, and as few allies as possible are
    split up.
  - **Railway of the Republic** (Steiner tree). Connect every faculty on the
    campus map with the least track, adding junctions anywhere.
  - **Total Surveillance** (dominating set). Put cameras on corridor
    junctions so that every junction is watched, using as few cameras as
    possible.
  - **Exam Timetable** (scheduling). Fit 30 exams into 10 slots without clashes
    for any student, keeping each student's exams as far apart as possible.
  - **Electoral Map** (partitioning, a gerrymander). Split a grid of voters
    into 7 connected districts of equal size so the Party wins as many as
    possible.

  *Why there's no general solution*: all five are NP-hard. The best known
  method for each is "work hard and be clever", which is the game.
  *Free plan*: the instance is regenerated from the seed in the browser and
  on the server. Checking a plan is linear in its size, and one row is
  stored per citizen per week.

**Rewrite the Truth** (M)
: The Ministry of Truth rewrites history with rules. Each puzzle gives an
  alphabet of three Party symbols, four rewriting rules (such as `☭★ → ★`,
  `★▲ → ▲▲☭`) and a start record. Rewrite the start record, one rule at a
  time and at any position, until it reads as the target record. You're scored
  on the number of steps, and the shortest known rewrite is the record.
  *Why there's no general solution*: deciding whether one string can be
  rewritten into another by such rules is undecidable in general (semi-Thue
  systems), and finding the shortest rewrite is at least as hard. Every
  puzzle is generated by a random forward walk, so it has a solution, but
  nobody knows the shortest.
  *Extra*: citizens can submit their own systems with a solution attached,
  and a system scores for each day it stays unbeaten.
  *Free plan*: the server replays the list of steps to check it.

**Loyal Automaton** (M)
: A cellular automaton on a 24×24 torus, with a new rule each week (which
  numbers of neighbours bring a cell to life and which keep it alive). You
  place 12 loyal cells, and the simulation runs 100 generations. Each week has
  a goal, such as the most cells alive at the end, reaching the far edge
  first, or spelling a target shape at generation 50.
  *Why there's no general solution*: the weekly rule is new, and predicting
  such automata generally means simulating them. Search is the only
  approach, and the search space is huge (576 choose 12).
  *Free plan*: the browser simulates while you edit, and the server simulates
  the submission once (about 60,000 cell updates).

### 8.3 Metagames: the best move depends on everyone else

**Campaign of the Day** (S)
: Each day you share 100 agitators among the 7 faculties. Every faculty is
  worth different seats, and the values change each day. At midnight your
  allocation is played against **every other citizen's**: in each match,
  whoever sends more agitators to a faculty takes its seats, and the player
  with more seats wins. Your score is the share of matches you won.
  *Why there's no general solution*: this is a Colonel Blotto game, which has
  no winning pure strategy. Whatever beats yesterday's crowd is what
  tomorrow's crowd will prepare against.
  *Free plan*: `pg_cron` runs one round-robin at midnight. Even 300 entries
  are 45,000 matches of 7 comparisons, done in well under a second.
  Allocations stay hidden by RLS until then.

**Lowest Unique Ration** (S)
: Each day you name a positive whole number. The citizen with the **lowest
  number that nobody else chose** wins the day's pot (everyone pays 5¤ to
  enter). For 20¤ you can bribe an informant before the deadline, who tells
  you how many citizens chose one number you name.
  *Why there's no general solution*: picking 1 only wins if you're the only
  one with that idea. The balance between low and safe depends on how many
  play and how they think, and the informant adds an information market on
  top.
  *Free plan*: one `pg_cron` query with `group by` and `having count(*) = 1`.

**Three Queues** (S)
: Every morning there's bread at three shops, and you choose a queue. The
  shops serve a fixed number of loaves, so the less crowded queue does better
  and the crowded one goes home hungry. Points add up over a "five-year" season
  of 5 weeks.
  *Why there's no general solution*: it's a minority game. If everyone
  reasons the same way, everyone loses, so successful habits stop working
  once they spread.

**The Ration Table** (M)
: A tournament of bots. Citizens design a strategy for a repeated game where
  two citizens meet over and over, and each round both choose **Share**,
  **Hoard** or **Denounce** at the same time. Denouncing a hoarder pays,
  and denouncing a sharer backfires. Strategies are written in a small
  table-based language: for each combination of the last two rounds, pick a
  move (or a probability of each move). There are no programs to run, so
  there's nothing to secure. Every night the strategies play each other, and
  a short evolutionary run shows which ones would take over the Republic.
  *Why there's no general solution*: how good a strategy is depends on the
  population. The best answer to this week's bots is next week's prey.
  *Free plan*: the nightly Vercel cron runs the tournament in TypeScript
  (200 strategies × 200 opponents × 100 rounds is 4 million rounds, well under
  a second) and writes the results in one insert.

**The Black Market** (M)
: A weekly market in ration coupons between citizens, with a real order book
  (bids and asks, matched in a Postgres function). Coupons are paid out on
  Sunday at a value nobody knows in advance. Part of it is set by what the
  Republic did that week (stickers stuck, games played), and part by a hidden
  draw committed with a hash on Monday. Everyone starts each week with the
  same play money, and the best traders earn coins.
  *Why there's no general solution*: prices come from the other traders, who
  are guessing too, and citizens can change part of the payout by playing
  other games.

**The Prediction Bureau** (M)
: Markets on the life of the association, such as "Will the Leader attend
  Thursday's meeting?" or "More than 40 sticker spots this month?", opened
  and resolved by admins. Prices are set by an automated market maker (LMSR),
  which works with few traders. It uses play money that resets each term, and
  the most accurate forecasters get a title.

### 8.4 Hidden information against people

**The Unwritten Law** (M)
: Every week a citizen in turn becomes Minister of Law and writes a secret
  rule about sequences of numbers, in a small expression language
  (`sum(x) % 3 == 0 and x[0] < x[2]`). Everyone else submits sequences and
  is told "lawful" or "unlawful" for each, then tries to state the law. The
  Minister scores **most when between 20% and 60% of the players crack it**,
  so an impossible law scores as little as an obvious one.
  *Why there's no general solution*: the rules are written by people trying
  to sit exactly at the edge of what the others can find.
  *Free plan*: a small parser in TypeScript (no `eval`) runs each law on a
  submitted sequence. Two laws count as the same when they agree on a
  thousand random sequences, which the server checks once.

**Cipher Duel** (M)
: Citizens build a cipher from blocks (substitution, transposition, a short
  Vigenère key, a reversal, an XOR with a number), encrypt a Party slogan with
  it, and publish the ciphertext. Breaking someone's cipher scores, and a
  cipher scores for each day it survives. Making the slogan longer makes it
  easier to break, so the designer has to trade security for a bigger reward.
  *Why there's no general solution*: every cipher is a new design, and
  breaking classical ciphers is a skill, not an algorithm.
  *Free plan*: the key is kept in a column only the cipher's owner and the
  check function can read.

**The Mole** (L)
: A week-long hidden-role game for groups of 6 to 10. Each day the group
  solves a shared Five-Year Plan puzzle, where each member adds one operation
  in turn. One of them, the Mole, wins if the quota fails. Every evening the
  group sees the report (target missed, and which steps "look suspicious",
  which can be ambiguous) and votes to purge one member.
  *Why there's no general solution*: you're reading people, not a puzzle.
  *Free plan*: turns are rows in a table, and `pg_cron` closes the vote each
  evening.

**Doublespeak Chain** (S)
: A chain of translations through the Republic's three languages. The first
  citizen writes a slogan in Catalan, the next translates it into Spanish
  without using a list of banned words, the next into English with another
  list, and so on for 6 steps. At the end, everyone sees how far the slogan
  drifted and votes for the best line.
  *Free plan*: short text rows, one per step.

### 8.5 New abstract games for two

**Purge** (M)
: An original game played on a random graph of 15 to 25 citizens, each red or
  cream. Red plays the red citizens and Cream the cream ones. On your turn,
  you purge one of your own citizens: it's removed, and **all its neighbours
  change colour**. A player who has no citizens left to purge on their turn
  loses. Every game is played on a new graph, against a friend (asynchronous,
  one move whenever you like) or against an AI that runs a tree search in the
  browser.
  *Why there's no general solution*: positions are new every game, purges
  have chain effects, and the game has no published theory. Games of this
  family are often PSPACE-hard.

### 8.6 Live events within the message budget

**The Bread Queue** (S)
: A live event announced in the bulletin, for whoever is online. Everyone
  joins the queue, and the coins in the pot grow every second. Leave the queue
  whenever you like to take your share. If the bread runs out while you're
  still in line, you get nothing. The moment the bread runs out is fixed in
  advance and its hash is published, so everyone can check afterwards that the
  Ministry didn't cheat.
  *Why there's no general solution*: how long to wait depends on how long the
  others wait, since your share of the pot grows as they leave.
  *Free plan*: clients run the clock themselves. Leaving is an RPC call that
  sends one small broadcast ("comrade X left with 34¤"), so 100 players
  cost a few thousand messages per event.

### 8.7 Long games for the whole Republic

**The Great Decryption** (M)
: An alternate reality game spanning several weeks. Admins publish the first
  layer of a puzzle (a cipher, a sound file, a photo of a sticker with a
  pattern on it), and each solved layer unlocks lore and the next layer. The
  answer for each layer is stored as a hash, so the answers aren't in the
  code, and the first three solvers of each layer get a unique hat.
  *Why there's no general solution*: each layer is a new, hand-made puzzle.

**The Supreme Soviet** (M)
: Every week citizens propose and vote on amendments to the rules of one
  weekly game, such as the Black Market tax, the Ration Table payoffs or the
  size of the Bread Queue pot. Amendments are picked from a menu of
  parameters, so the server always knows how to apply them. Winning means
  both playing the game and lobbying for rules that suit your strategy.
  *Why there's no general solution*: the rules themselves move.

**Palimpsest** (S)
: The Republic's manifesto, written by everyone. Each citizen can replace one
  word per day, and words that survive longest earn their author points. The
  Ministry archives a version every night, and the history page shows the
  rewrites.

**Dead Drops** (M)
: Real-world hide-and-seek. A citizen hides a sticker with a code somewhere
  in the university and posts a riddle (with a cropped photo if they want).
  Finders type in the code. The hider scores most if the drop is found after
  between two and seven days, so neither an obvious nor an impossible spot
  pays.
  *Free plan*: codes are stored as hashes, and any photo uses the existing
  sticker photo storage.

---

## TLDR

**Best next steps** (cheap, and build on what already exists):

| # | Proposal | Why | Effort |
|---|----------|-----|--------|
| 1 | Notification centre | Gifts, friend requests and likes all need it, and the crate badge is the first piece | M |
| 2 | Hat trading and crafting | Gives duplicate hats a use and drains coins | S–M |
| 3 | Admin event codes, referrals, login calendar | The coin sources the original spec asks for that aren't built yet | S |
| 4 | Shareable results and friend leaderboards | Cheap, and it's how the daily games spread | S |
| 5 | Missions | The basis for a battle pass, and a reason to come back daily | M |
| 6 | Sticker Hunt with QR codes | Joins the site to the real sticker takeover | M |

**Games**, sorted by fun per hour of work:

- **Quick wins (S):** Thought Police Speed Round, Memory Hole, Minesweeper of
  the Revolution, Snake on the Party Line, and the new daily games
  (Connections, Doublethink, Integral of the Day).
- **Bigger hits (M):** Censor's Desk, Proof by Intimidation, Duel at the
  Quota, Interrogation two-player, Ration Run, Party Congress Quiz Night,
  Faculty Gate, The Tribunal.
- **Projects (L):** Who Is the Traitor? (the best one for meetings), Territory
  War, the Ministry of Plenty idle game.

**Other features:**

- **Economy:** seasonal crates, more cosmetic slots, battle pass, People's
  Bank, collection rewards; and to balance the coin supply (section 2.1): a
  one-off stimulus, achievements that pay, weekly prizes for traders and
  streaks, sticker conquests that pay, market dividends.
- **Social:** public citizen profiles, activity feed, denunciations, citizen
  record, regiments, comments on sticker spots.
- **Lore:** Ministry of Truth newsroom, Leader's daily quote, Two-Minute Hate,
  poster generator, Newspeak dictionary, programme generator, lore wiki,
  revolution threat meter.
- **ATZAR:** roll statistics, seasons, machine status, lucky number of the
  day, bets between friends.
- **Admin:** activity log, bulk gifting, content reports, feature switches,
  statistics dashboard.
- **Platform:** PWA and push notifications, email digests, accessibility,
  light theme, end-to-end tests, a group chat bot.

**Original games with no general solution** (section 8):

| Game | Why no strategy always wins | Effort |
|------|-----------------------------|--------|
| Campaign of the Day | A Blotto game against every other citizen's allocation | S |
| Lowest Unique Ration | The best number depends on what the others pick | S |
| The Planning Bureau | Weekly NP-hard problems; the best answer is unknown to everyone | M |
| Rewrite the Truth | String rewriting, undecidable in general | M |
| The Unwritten Law | Rules written by citizens, scored for being hard but not impossible | M |
| The Ration Table | A bot tournament; the best bot depends on the others | M |
| Purge | A new two-player graph game with no theory | M |

Also: Three Queues, Loyal Automaton, Black Market, Prediction Bureau, Cipher
Duel, The Mole, Doublespeak Chain, Bread Queue, Great Decryption, Supreme
Soviet, Palimpsest, Dead Drops.

**Free plans, in short:** compute in the browser and check on the server;
resolve rounds with Supabase `pg_cron` (Vercel Hobby crons run at most once a
day); keep Realtime for small rooms, since one broadcast to N players counts
N messages; hide simultaneous moves with RLS until the round closes.
