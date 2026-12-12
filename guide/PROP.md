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

**Hat trading** (M)
: Citizens offer a duplicate hat for another citizen's hat. Both have to
  accept, and the swap happens in one database function. Duplicates finally
  have a use beyond the refund.
  *Reuses*: citizen_hats copies, gifting functions as a model.

**Hat crafting** (S)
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

**Bulk gifting** (S)
: Give coins or crates to every citizen, or to everyone who came to an event,
  in one go.

**Content reports** (M)
: Citizens report photos, comments or usernames, and the reports end up in a
  queue in the admin panel.

**Feature switches** (S)
: Turn games, the shop and crates on and off from the panel, like the existing
  online machine switch. Useful during exams or when something breaks.

**Statistics dashboard** (M)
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
  Bank, collection rewards.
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
