-- The stock market (guide/10-stock-market.md).
--
-- Citizens buy and sell shares of the Republic's companies with their coins.
-- Every company has a price and a fair value. Every minute the price wanders
-- at random and drifts back towards the fair value, and now and then news
-- breaks about a company: a scandal, a recall, a bubble. News moves the price
-- at once and the fair value for good. Buying pushes the price up and selling
-- pushes it down, so a crowd piling into one company inflates it above its
-- fair value, and it falls back over the following hours.
--
-- market_advance() moves the market up to the current minute. Supabase Cron
-- calls it every minute; the pages call it too, so the market catches up after
-- the project has been paused, even without Cron.
--
-- Safe to run again.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.market_companies (
  symbol text primary key check (symbol ~ '^[A-Z0-9]{3,5}$'),
  sector text not null check (
    sector in ('tech', 'consumer', 'food', 'transport', 'defence', 'media', 'finance', 'energy')
  ),
  price numeric(14, 4) not null check (price > 0),
  fair_value numeric(14, 4) not null check (fair_value > 0),
  -- The price the company was listed at. Over weeks the fair value is pulled
  -- back towards it, so no company is ruined, or made, for ever.
  listing_price numeric(14, 4) not null check (listing_price > 0),
  -- Standard deviation of the price's log change in one minute.
  volatility numeric(8, 6) not null check (volatility > 0 and volatility < 0.05),
  -- How much buying the company takes: at its listing price, buying
  -- `depth` / 100 coins of its shares raises the price by about 1%.
  -- depth / listing_price is its liquidity L, in shares (see Trading).
  depth integer not null check (depth > 0),
  position smallint not null default 0
);

-- One row: the minute the market last moved to.
create table if not exists public.market_state (
  id boolean primary key default true check (id),
  last_tick timestamptz not null
);

-- The price at the end of each minute. Kept by the minute for two days, by
-- the hour for thirty, and by the day after that.
create table if not exists public.market_prices (
  symbol text not null references public.market_companies (symbol) on delete cascade,
  recorded_at timestamptz not null,
  price numeric(14, 4) not null,
  primary key (symbol, recorded_at)
);
create index if not exists market_prices_at_idx on public.market_prices (recorded_at);

-- What can happen. The headlines are in src/messages/*/market.json, under
-- events.<id>; reference is the real case the event is based on.
create table if not exists public.market_event_kinds (
  id text primary key,
  scope text not null check (scope in ('company', 'market')),
  -- Null: any company. Otherwise only companies of these sectors.
  sectors text[],
  weight integer not null check (weight > 0),
  -- In percent: the immediate move of the price, and the lasting move of the
  -- fair value, each drawn evenly between its bounds.
  shock_min numeric not null,
  shock_max numeric not null,
  fair_min numeric not null,
  fair_max numeric not null,
  reference text not null,
  check (shock_min <= shock_max and fair_min <= fair_max),
  check (shock_min > -95 and fair_min > -95)
);

-- What did happen. symbol is null for news about the whole market.
create table if not exists public.market_news (
  id bigint generated always as identity primary key,
  kind text not null references public.market_event_kinds (id),
  symbol text references public.market_companies (symbol) on delete cascade,
  -- The moves drawn, in percent.
  shock numeric(8, 2) not null,
  fair numeric(8, 2) not null,
  published_at timestamptz not null default now()
);
create index if not exists market_news_at_idx on public.market_news (published_at desc);
create index if not exists market_news_symbol_idx on public.market_news (symbol, published_at desc);

create table if not exists public.market_holdings (
  user_id uuid not null references public.profiles (id) on delete cascade,
  symbol text not null references public.market_companies (symbol) on delete cascade,
  shares integer not null check (shares > 0),
  -- Coins paid for the shares still held, levy included.
  cost numeric(14, 2) not null check (cost >= 0),
  primary key (user_id, symbol)
);

create table if not exists public.market_trades (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  symbol text not null references public.market_companies (symbol) on delete cascade,
  -- Positive for a purchase, negative for a sale.
  shares integer not null check (shares <> 0),
  -- Coins paid (positive) or received (negative), levy included.
  coins integer not null,
  -- The price after the trade.
  price numeric(14, 4) not null,
  traded_at timestamptz not null default now()
);
create index if not exists market_trades_user_idx on public.market_trades (user_id, traded_at desc);

-- ---------------------------------------------------------------------------
-- Who reads what
-- ---------------------------------------------------------------------------
alter table public.market_companies enable row level security;
alter table public.market_state enable row level security;
alter table public.market_prices enable row level security;
alter table public.market_event_kinds enable row level security;
alter table public.market_news enable row level security;
alter table public.market_holdings enable row level security;
alter table public.market_trades enable row level security;

drop policy if exists "anyone reads the companies" on public.market_companies;
create policy "anyone reads the companies"
  on public.market_companies for select to anon, authenticated using (true);

drop policy if exists "anyone reads the market clock" on public.market_state;
create policy "anyone reads the market clock"
  on public.market_state for select to anon, authenticated using (true);

drop policy if exists "anyone reads the prices" on public.market_prices;
create policy "anyone reads the prices"
  on public.market_prices for select to anon, authenticated using (true);

drop policy if exists "anyone reads what can happen" on public.market_event_kinds;
create policy "anyone reads what can happen"
  on public.market_event_kinds for select to anon, authenticated using (true);

drop policy if exists "anyone reads the market news" on public.market_news;
create policy "anyone reads the market news"
  on public.market_news for select to anon, authenticated using (true);

drop policy if exists "citizens read their own shares" on public.market_holdings;
create policy "citizens read their own shares"
  on public.market_holdings for select to authenticated using (user_id = auth.uid());

drop policy if exists "admins read every citizen's shares" on public.market_holdings;
create policy "admins read every citizen's shares"
  on public.market_holdings for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));

drop policy if exists "citizens read their own trades" on public.market_trades;
create policy "citizens read their own trades"
  on public.market_trades for select to authenticated using (user_id = auth.uid());

drop policy if exists "admins read every trade" on public.market_trades;
create policy "admins read every trade"
  on public.market_trades for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));

-- No insert/update/delete policies: the market changes only through the
-- functions below.

-- ---------------------------------------------------------------------------
-- The ledger and the feature switch
-- ---------------------------------------------------------------------------
alter table public.coin_transactions drop constraint if exists coin_transactions_reason_check;
alter table public.coin_transactions add constraint coin_transactions_reason_check check (
  reason in (
    'signup_bonus',
    'daily_bonus',
    'invite_bonus',
    'admin_grant',
    'event_grant',
    'roll_purchase',
    'game_reward',
    'streak_bonus',
    'sticker_purchase',
    'lootbox_purchase',
    'hat_duplicate',
    'lootbox_gift',
    'stock_purchase',
    'stock_sale'
  )
);

alter table public.feature_switches drop constraint if exists feature_switches_feature_check;
-- 'hat_exchange' is from 0031 and 'api' is from 0041, listed here too so
-- this file can still run again once those switches exist.
alter table public.feature_switches add constraint feature_switches_feature_check check (
  feature in ('newspeak', 'interrogation', 'quota', 'shop', 'lootboxes', 'gifting', 'daily_bonus', 'market', 'hat_exchange', 'api')
);
insert into public.feature_switches (feature) values ('market') on conflict (feature) do nothing;

-- As in 0027, with trading added. A closed market still moves; citizens just
-- cannot buy or sell until it reopens.
create or replace function public.refuse_closed_features()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  closed_feature text;
begin
  closed_feature := case new.reason
    when 'sticker_purchase' then 'shop'
    when 'lootbox_purchase' then 'lootboxes'
    when 'lootbox_gift' then 'gifting'
    when 'daily_bonus' then 'daily_bonus'
    when 'stock_purchase' then 'market'
    when 'stock_sale' then 'market'
  end;
  if closed_feature is not null and not public.feature_enabled(closed_feature) then
    raise exception 'feature_disabled';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- The companies
-- ---------------------------------------------------------------------------
-- Their names and descriptions are in src/messages/*/market.json.
insert into public.market_companies (symbol, sector, price, fair_value, listing_price, volatility, depth, position) values
  ('TLSC', 'tech', 120, 120, 120, 0.0018, 60000, 1),
  ('SPKW', 'tech', 80, 80, 80, 0.0030, 30000, 2),
  ('ATZR', 'tech', 42, 42, 42, 0.0026, 25000, 3),
  ('VGIN', 'consumer', 25, 25, 25, 0.0012, 40000, 4),
  ('VCIG', 'consumer', 18, 18, 18, 0.0014, 35000, 5),
  ('RAZR', 'consumer', 9, 9, 9, 0.0024, 15000, 6),
  ('PLTY', 'food', 30, 30, 30, 0.0010, 50000, 7),
  ('CHOC', 'food', 14, 14, 14, 0.0016, 20000, 8),
  ('PIGS', 'food', 55, 55, 55, 0.0020, 30000, 9),
  ('AIR1', 'transport', 35, 35, 35, 0.0015, 40000, 10),
  ('FORT', 'defence', 150, 150, 150, 0.0013, 80000, 11),
  ('HATE', 'media', 60, 60, 60, 0.0028, 25000, 12),
  ('NWSP', 'media', 22, 22, 22, 0.0017, 20000, 13),
  ('TWO2', 'finance', 45, 45, 45, 0.0022, 35000, 14),
  ('LOTT', 'finance', 12, 12, 12, 0.0035, 12000, 15),
  ('MHOL', 'energy', 28, 28, 28, 0.0012, 45000, 16)
on conflict (symbol) do nothing;

-- ---------------------------------------------------------------------------
-- What can happen
-- ---------------------------------------------------------------------------
insert into public.market_event_kinds
  (id, scope, sectors, weight, shock_min, shock_max, fair_min, fair_max, reference)
values
  ('ceo_affair', 'company', null, 3, -8, -3, -4, 0,
   'https://fortune.com/2018/06/21/intel-ceo-resigns-krzanich-swan/'),
  ('ceo_funding_secured', 'company', null, 2, 5, 12, -4, 0,
   'https://www.sec.gov/news/press-release/2018-226'),
  ('ceo_podcast', 'company', null, 2, -9, -4, -3, 0,
   'https://kutv.com/news/nation-world/elon-musk-smokes-marijuana-an-interview-tesla-stocks-fall'),
  ('ceo_flees', 'company', null, 1, -20, -8, -12, -4,
   'https://en.wikipedia.org/wiki/Carlos_Ghosn'),
  ('cfo_detained', 'company', array['tech', 'defence'], 1, -10, -4, -5, 0,
   'https://en.wikipedia.org/wiki/Meng_Wanzhou'),
  ('ceo_takes_passwords', 'company', array['finance', 'tech'], 1, -60, -35, -70, -40,
   'https://en.wikipedia.org/wiki/Quadriga_Fintech_Solutions'),
  ('ceo_insults_product', 'company', array['consumer', 'food'], 2, -25, -10, -20, -8,
   'https://en.wikipedia.org/wiki/Gerald_Ratner'),
  ('ceo_fired_relationship', 'company', array['food', 'consumer'], 1, -6, -2, -2, 0,
   'https://en.wikipedia.org/wiki/Steve_Easterbrook'),
  ('fake_account', 'company', null, 2, -6, -2, 0, 0,
   'https://fortune.com/2022/11/11/no-free-insulin-eli-lilly-casualty-of-elon-musk-twitter-blue-verification-mess/'),
  ('star_snub', 'company', array['consumer', 'food'], 2, -3, -1, -1, 0,
   'https://www.espn.com/soccer/portugal-por/story/4410619/cristiano-ronaldo-snub-sees-coca-cola-share-price-fall-by-%244bn'),
  ('tv_death', 'company', array['consumer', 'transport', 'tech'], 2, -12, -5, -3, 0,
   'https://www.cnbc.com/2021/12/10/peloton-selloff-continues-as-sex-and-the-city-reboot-adds-to-image-issues.html'),
  ('boycott', 'company', array['consumer', 'food', 'media'], 2, -12, -4, -20, -8,
   'https://en.wikipedia.org/wiki/Bud_Light_boycott'),
  ('viral_hit', 'company', array['tech', 'media', 'consumer'], 2, 15, 40, 10, 25,
   'https://en.wikipedia.org/wiki/Pok%C3%A9mon_Go'),
  ('iconic_ad', 'company', null, 2, 4, 12, 3, 8,
   'https://en.wikipedia.org/wiki/1984_(advertisement)'),
  ('demo_fail', 'company', array['tech', 'transport', 'defence'], 2, -7, -3, -2, 0,
   'https://www.boston.com/cars/car-news/2019/11/22/tesla-pickups-unbreakable-glass-demonstration-goes-very-wrong/'),
  ('ai_wrong_answer', 'company', array['tech', 'media'], 2, -9, -5, -4, -1,
   'https://www.npr.org/2023/02/09/1155650909/google-chatbot--error-bard-shares'),
  ('faulty_update', 'company', array['tech'], 2, -15, -8, -8, -2,
   'https://fortune.com/2024/07/19/crowdstrike-worldwide-it-outage-microsoft/'),
  ('exploding_product', 'company', array['tech', 'consumer'], 2, -10, -5, -8, -3,
   'https://en.wikipedia.org/wiki/Samsung_Galaxy_Note_7'),
  ('grounded', 'company', array['transport', 'defence'], 2, -15, -8, -15, -5,
   'https://en.wikipedia.org/wiki/Boeing_737_MAX_groundings'),
  ('airbag_recall', 'company', array['transport'], 1, -15, -6, -12, -4,
   'https://en.wikipedia.org/wiki/Takata_Corporation'),
  ('tampering', 'company', array['food', 'consumer'], 1, -20, -8, -10, -2,
   'https://en.wikipedia.org/wiki/Chicago_Tylenol_murders'),
  ('horsemeat', 'company', array['food'], 2, -12, -5, -8, -2,
   'https://en.wikipedia.org/wiki/2013_horse_meat_scandal'),
  ('new_formula', 'company', array['food', 'consumer'], 2, -6, -2, -4, 2,
   'https://en.wikipedia.org/wiki/New_Coke'),
  ('appetite_drug', 'company', array['food'], 1, -8, -3, -6, -2,
   'https://en.wikipedia.org/wiki/Semaglutide'),
  ('missing_billions', 'company', null, 1, -70, -40, -85, -50,
   'https://en.wikipedia.org/wiki/Wirecard_scandal'),
  ('enron', 'company', array['finance', 'energy'], 1, -50, -25, -60, -30,
   'https://en.wikipedia.org/wiki/Enron_scandal'),
  ('short_report', 'company', null, 2, -30, -10, -15, 5,
   'https://fortune.com/2020/09/10/nikola-motor-stock-hindenburg-research-allegations/'),
  ('blood_test', 'company', array['tech'], 1, -40, -20, -60, -30,
   'https://en.wikipedia.org/wiki/Theranos'),
  ('emissions', 'company', array['transport', 'energy'], 1, -25, -15, -20, -10,
   'https://en.wikipedia.org/wiki/Volkswagen_emissions_scandal'),
  ('coffee_fraud', 'company', array['food'], 1, -60, -35, -60, -30,
   'https://en.wikipedia.org/wiki/Luckin_Coffee'),
  ('fake_accounts', 'company', array['finance'], 1, -10, -4, -8, -3,
   'https://en.wikipedia.org/wiki/Wells_Fargo_cross-selling_scandal'),
  ('data_breach', 'company', array['finance', 'tech'], 2, -18, -8, -10, -3,
   'https://en.wikipedia.org/wiki/2017_Equifax_data_breach'),
  ('privacy_scandal', 'company', array['tech', 'media'], 2, -10, -5, -8, -2,
   'https://en.wikipedia.org/wiki/Facebook%E2%80%93Cambridge_Analytica_data_scandal'),
  ('spill', 'company', array['energy', 'transport'], 1, -30, -15, -25, -10,
   'https://en.wikipedia.org/wiki/Deepwater_Horizon_oil_spill'),
  ('ship_stuck', 'company', array['transport', 'food'], 2, -8, -3, -2, 0,
   'https://en.wikipedia.org/wiki/2021_Suez_Canal_obstruction'),
  ('strike', 'company', array['transport', 'food', 'defence'], 2, -6, -2, -4, 0,
   'https://en.wikipedia.org/wiki/2023_United_Auto_Workers_strike'),
  ('bank_run', 'company', array['finance'], 1, -60, -30, -70, -30,
   'https://en.wikipedia.org/wiki/Collapse_of_Silicon_Valley_Bank'),
  ('exchange_collapse', 'company', array['finance'], 1, -80, -50, -85, -55,
   'https://en.wikipedia.org/wiki/Bankruptcy_of_FTX'),
  ('ipo_flop', 'company', array['finance'], 1, -20, -8, -15, -5,
   'https://en.wikipedia.org/wiki/WeWork'),
  ('blockchain_rename', 'company', null, 1, 80, 200, -5, 0,
   'https://www.cnbc.com/2017/12/21/long-island-iced-tea-micro-cap-adds-blockchain-to-name-and-stock-soars.html'),
  ('ticker_confusion', 'company', null, 1, 40, 150, 0, 0,
   'https://www.cnbc.com/2019/04/18/investors-appear-to-trade-wrong-zoom-company-shares-before-ipo.html'),
  ('wrong_signal', 'company', null, 1, 60, 200, 0, 0,
   'https://www.cnbc.com/2021/01/11/signal-advance-jumps-another-438percent-after-elon-musk-fueled-buying-frenzy.html'),
  ('meme_squeeze', 'company', null, 1, 50, 150, 0, 5,
   'https://en.wikipedia.org/wiki/GameStop_short_squeeze'),
  ('guidance_miss', 'company', null, 3, -26, -10, -15, -5,
   'https://www.cbsnews.com/news/stock-market-down-meta-facebook-earnings'),
  ('guidance_blowout', 'company', null, 3, 10, 28, 8, 20,
   'https://fortune.com/2023/05/25/nvidia-guidance-4-billion-jaw-dropping-ai-artificial-intelligence-gold-rush/'),
  ('cheap_rival', 'company', array['tech'], 2, -18, -8, -8, -2,
   'https://techcrunch.com/2025/01/27/nvidia-drops-600bn-off-its-market-cap-amid-the-rise-of-deepseek'),
  ('acquired', 'company', null, 2, 15, 35, 15, 30,
   'https://en.wikipedia.org/wiki/Acquisition_of_Activision_Blizzard_by_Microsoft'),
  ('bailout', 'company', array['finance', 'transport'], 1, 10, 25, 8, 15,
   'https://en.wikipedia.org/wiki/Troubled_Asset_Relief_Program'),
  ('antitrust', 'company', array['tech', 'media'], 2, -12, -5, -10, -2,
   'https://en.wikipedia.org/wiki/United_States_v._Microsoft_Corp.'),
  ('missed_revolution', 'company', array['tech', 'media'], 1, -10, -4, -15, -5,
   'https://en.wikipedia.org/wiki/Kodak'),
  ('turned_down', 'company', array['media'], 1, -5, -2, -8, -3,
   'https://en.wikipedia.org/wiki/Blockbuster_LLC'),
  ('price_gouging', 'company', array['food', 'consumer'], 1, -5, 3, -6, 0,
   'https://en.wikipedia.org/wiki/Martin_Shkreli'),
  ('division_bug', 'company', array['tech'], 2, -6, -2, -4, -1,
   'https://en.wikipedia.org/wiki/Pentium_FDIV_bug'),
  ('truncated_index', 'company', array['finance'], 1, 5, 15, 5, 15,
   'https://en.wikipedia.org/wiki/Vancouver_Stock_Exchange'),
  ('nobel_model', 'company', array['finance'], 1, -50, -25, -45, -20,
   'https://en.wikipedia.org/wiki/Long-Term_Capital_Management'),
  ('spreadsheet_error', 'company', array['finance'], 2, -10, -4, -6, -2,
   'https://en.wikipedia.org/wiki/2012_JPMorgan_Chase_trading_loss'),
  ('algorithm_glitch', 'company', array['finance', 'tech'], 1, -40, -20, -40, -15,
   'https://en.wikipedia.org/wiki/Knight_Capital_Group'),
  ('unit_mixup', 'company', array['defence', 'transport', 'tech'], 1, -10, -4, -6, -2,
   'https://en.wikipedia.org/wiki/Mars_Climate_Orbiter'),
  ('integer_overflow', 'company', array['defence', 'transport'], 1, -15, -6, -8, -3,
   'https://en.wikipedia.org/wiki/Ariane_flight_V88'),
  ('excel_economics', 'company', array['finance', 'media'], 1, -5, -2, -3, 0,
   'https://en.wikipedia.org/wiki/Growth_in_a_Time_of_Debt'),
  ('gaussian_copula', 'company', array['finance'], 1, -30, -12, -25, -10,
   'https://en.wikipedia.org/wiki/David_X._Li'),
  ('key_factored', 'company', array['tech', 'finance'], 1, -12, -4, -6, -1,
   'https://en.wikipedia.org/wiki/RSA_Factoring_Challenge'),
  ('quants_hired', 'company', array['finance'], 1, 5, 15, 4, 12,
   'https://en.wikipedia.org/wiki/Renaissance_Technologies'),
  ('two_digit_year', 'company', array['tech', 'finance'], 1, -6, 4, -3, 3,
   'https://en.wikipedia.org/wiki/Year_2000_problem'),
  ('flash_crash', 'market', null, 2, -9, -4, 0, 0,
   'https://en.wikipedia.org/wiki/2010_flash_crash'),
  ('bank_failure', 'market', null, 1, -15, -6, -10, -3,
   'https://en.wikipedia.org/wiki/Bankruptcy_of_Lehman_Brothers'),
  ('chocolate_ration', 'market', null, 2, 3, 8, 2, 5,
   'https://en.wikipedia.org/wiki/Nineteen_Eighty-Four')
on conflict (id) do update set
  scope = excluded.scope,
  sectors = excluded.sectors,
  weight = excluded.weight,
  shock_min = excluded.shock_min,
  shock_max = excluded.shock_max,
  fair_min = excluded.fair_min,
  fair_max = excluded.fair_max,
  reference = excluded.reference;

-- ---------------------------------------------------------------------------
-- market_step — the market over `minutes` minutes, ending at `at` (internal)
-- ---------------------------------------------------------------------------
create or replace function public.market_gaussian()
returns double precision
language sql
volatile
as $$
  -- Box–Muller: a standard normal from two uniforms.
  select sqrt(-2 * ln(1 - random())) * cos(2 * pi() * random());
$$;

create or replace function public.market_step(step_at timestamptz, minutes integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  -- How fast the price returns to the fair value: about 6 hours half-life.
  reversion constant double precision := 0.002;
  -- How fast the fair value returns to the listing price: about 10 days
  -- half-life.
  recovery constant double precision := ln(2) / (10 * 1440);
  -- Expected news per company per minute (about one every two days each),
  -- and for the whole market (about one every four days).
  company_rate constant double precision := 1.0 / 2880;
  market_rate constant double precision := 1.0 / 5760;
  c record;
  kind record;
  shock double precision;
  fair double precision;
  new_price double precision;
  new_fair double precision;
  pull double precision;
  expected double precision;
begin
  -- News for the whole market comes first and moves every company.
  if random() < 1 - power(1 - market_rate, minutes) then
    select * into kind from public.market_event_kinds k
    where k.scope = 'market'
    order by -ln(1 - random()) / k.weight
    limit 1;
    if found then
      shock := kind.shock_min + random() * (kind.shock_max - kind.shock_min);
      fair := kind.fair_min + random() * (kind.fair_max - kind.fair_min);
      update public.market_companies
      set price = greatest(0.01, price * (1 + shock / 100)),
          fair_value = greatest(1, fair_value * (1 + fair / 100))
      where true;
      insert into public.market_news (kind, symbol, shock, fair, published_at)
      values (kind.id, null, round(shock::numeric, 2), round(fair::numeric, 2), market_step.step_at);
    end if;
  end if;

  for c in select * from public.market_companies order by symbol for update loop
    new_price := c.price;
    new_fair := c.fair_value;

    -- News about this company. Weighted draw: the smallest -ln(u)/weight wins.
    if random() < 1 - power(1 - company_rate, minutes) then
      select * into kind from public.market_event_kinds k
      where k.scope = 'company' and (k.sectors is null or c.sector = any (k.sectors))
      order by -ln(1 - random()) / k.weight
      limit 1;
      if found then
        shock := kind.shock_min + random() * (kind.shock_max - kind.shock_min);
        fair := kind.fair_min + random() * (kind.fair_max - kind.fair_min);
        new_price := new_price * (1 + shock / 100);
        new_fair := new_fair * (1 + fair / 100);
        insert into public.market_news (kind, symbol, shock, fair, published_at)
        values (kind.id, c.symbol, round(shock::numeric, 2), round(fair::numeric, 2), market_step.step_at);
      end if;
    end if;

    -- Bad news is commoner than good, so on its own the news would sink every
    -- company. The fair value grows by what the news takes away on average
    -- for its sector, and is pulled slowly back to the listing price.
    select coalesce(sum(k.weight * ln(1 + (k.fair_min + k.fair_max) / 200)) / nullif(sum(k.weight), 0), 0)
    into expected
    from public.market_event_kinds k
    where k.scope = 'company' and (k.sectors is null or c.sector = any (k.sectors));

    -- The fair value wanders slowly; the price wanders faster and is pulled
    -- back towards it. Over n minutes the noise grows with the square root of n.
    new_fair := exp(
      ln(new_fair)
      - company_rate * minutes * expected
      + (1 - exp(-recovery * minutes)) * (ln(c.listing_price) - ln(new_fair))
      + c.volatility / 4 * sqrt(minutes) * public.market_gaussian()
    );
    pull := 1 - exp(-reversion * minutes);
    new_price := exp(
      ln(new_price) + pull * (ln(new_fair) - ln(new_price))
      + c.volatility * sqrt(minutes) * public.market_gaussian()
    );

    -- A company is never worth less than one coin, nor a share less than a cent.
    new_fair := least(1000000, greatest(1, new_fair));
    new_price := least(1000000, greatest(0.01, new_price));

    update public.market_companies
    set price = round(new_price::numeric, 4), fair_value = round(new_fair::numeric, 4)
    where symbol = c.symbol;

    insert into public.market_prices (symbol, recorded_at, price)
    values (c.symbol, market_step.step_at, round(new_price::numeric, 4))
    on conflict (symbol, recorded_at) do update set price = excluded.price;
  end loop;
end;
$$;

revoke execute on function public.market_step(timestamptz, integer) from public, anon, authenticated;
revoke execute on function public.market_gaussian() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- market_advance — move the market up to the current minute
-- ---------------------------------------------------------------------------
-- Safe to call any number of times: it only ever moves to the current minute,
-- so calling it more often does not make the market move faster. Returns the
-- number of steps taken.
create or replace function public.market_advance()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  now_minute timestamptz := date_trunc('minute', now());
  last_at timestamptz;
  next_at timestamptz;
  steps integer := 0;
begin
  -- Locked, so two callers at once do not both move the market.
  select last_tick into last_at from public.market_state where id for update;
  if last_at is null or last_at >= now_minute then
    return 0;
  end if;

  -- Never more than a week back: a market paused for longer resumes as if
  -- it had been paused for a week.
  if last_at < now_minute - interval '7 days' then
    last_at := now_minute - interval '7 days';
  end if;

  while last_at < now_minute loop
    if now_minute - last_at > interval '60 minutes' then
      -- A long gap is filled an hour at a time, on the hour.
      next_at := date_trunc('hour', last_at) + interval '1 hour';
    else
      next_at := last_at + interval '1 minute';
    end if;
    perform public.market_step(next_at, (extract(epoch from next_at - last_at) / 60)::integer);
    last_at := next_at;
    steps := steps + 1;
  end loop;

  update public.market_state set last_tick = now_minute where id;

  -- Thin out the history: hourly after two days, daily after thirty.
  delete from public.market_prices
  where recorded_at < now_minute - interval '2 days' and recorded_at <> date_trunc('hour', recorded_at);
  delete from public.market_prices
  where recorded_at < now_minute - interval '30 days' and recorded_at <> date_trunc('day', recorded_at);

  return steps;
end;
$$;

revoke execute on function public.market_advance() from public;
grant execute on function public.market_advance() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Trading
-- ---------------------------------------------------------------------------
-- A company's liquidity L = depth / listing_price is fixed, in shares. A
-- purchase of n shares at price p costs p * L * (e^(n/L) - 1) and leaves the
-- price at p * e^(n/L); a sale gets p * L * (1 - e^(-n/L)) and leaves it at
-- p * e^(-n/L). So a sale undoes a purchase exactly, and buying then selling
-- straight back costs only the levy: the Ministry of Plenty takes 1% of every
-- trade. src/lib/market/quote.ts does the same sums
-- to show the price before the citizen confirms.

create or replace function public.market_buy(company text, shares integer)
returns table (bought integer, paid integer, price numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  levy constant numeric := 0.01;
  c record;
  balance integer;
  l double precision;
  total integer;
  after numeric;
begin
  if auth.uid() is null then
    raise exception 'Only citizens may trade, comrade.';
  end if;
  if shares is null or shares < 1 then
    raise exception 'invalid_shares';
  end if;

  perform public.market_advance();

  select * into c from public.market_companies where symbol = upper(trim(company)) for update;
  if not found then
    raise exception 'unknown_company';
  end if;

  l := c.depth / c.listing_price;
  -- One trade can move a price by at most a factor of e.
  if shares > l then
    raise exception 'too_large';
  end if;
  total := ceil(c.price * l * (exp(shares / l) - 1) * (1 + levy));
  after := round((c.price * exp(shares / l))::numeric, 4);

  select coins into balance from public.profiles where id = auth.uid() for update;
  if balance < total then
    raise exception 'insufficient_coins';
  end if;

  insert into public.coin_transactions (user_id, amount, reason, note)
  values (auth.uid(), -total, 'stock_purchase', c.symbol || ' ×' || shares);
  update public.profiles set coins = coins - total where id = auth.uid();

  update public.market_companies set price = after where symbol = c.symbol;
  insert into public.market_prices (symbol, recorded_at, price)
  values (c.symbol, date_trunc('minute', now()), after)
  on conflict (symbol, recorded_at) do update set price = excluded.price;

  insert into public.market_holdings (user_id, symbol, shares, cost)
  values (auth.uid(), c.symbol, market_buy.shares, total)
  on conflict (user_id, symbol) do update
  set shares = market_holdings.shares + excluded.shares, cost = market_holdings.cost + excluded.cost;

  insert into public.market_trades (user_id, symbol, shares, coins, price)
  values (auth.uid(), c.symbol, market_buy.shares, total, after);

  return query select market_buy.shares, total, after;
end;
$$;

revoke execute on function public.market_buy(text, integer) from public, anon;
grant execute on function public.market_buy(text, integer) to authenticated;

create or replace function public.market_sell(company text, shares integer)
returns table (sold integer, received integer, price numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  levy constant numeric := 0.01;
  c record;
  held record;
  l double precision;
  total integer;
  after numeric;
begin
  if auth.uid() is null then
    raise exception 'Only citizens may trade, comrade.';
  end if;
  if shares is null or shares < 1 then
    raise exception 'invalid_shares';
  end if;

  perform public.market_advance();

  select * into c from public.market_companies where symbol = upper(trim(company)) for update;
  if not found then
    raise exception 'unknown_company';
  end if;

  select * into held from public.market_holdings h
  where h.user_id = auth.uid() and h.symbol = c.symbol for update;
  if not found or held.shares < market_sell.shares then
    raise exception 'not_enough_shares';
  end if;

  l := c.depth / c.listing_price;
  -- A sale bigger than the market can take is still allowed: it just gets
  -- less and less for each share.
  total := floor(c.price * l * (1 - exp(-shares / l)) * (1 - levy));
  after := greatest(0.01, round((c.price * exp(-shares / l))::numeric, 4));

  insert into public.coin_transactions (user_id, amount, reason, note)
  values (auth.uid(), total, 'stock_sale', c.symbol || ' ×' || shares);
  update public.profiles set coins = coins + total where id = auth.uid();

  update public.market_companies set price = after where symbol = c.symbol;
  insert into public.market_prices (symbol, recorded_at, price)
  values (c.symbol, date_trunc('minute', now()), after)
  on conflict (symbol, recorded_at) do update set price = excluded.price;

  if held.shares = market_sell.shares then
    delete from public.market_holdings where user_id = auth.uid() and symbol = c.symbol;
  else
    -- The coins paid for the shares still held, in proportion.
    update public.market_holdings
    set shares = market_holdings.shares - market_sell.shares,
        cost = round(held.cost * (held.shares - market_sell.shares) / held.shares, 2)
    where user_id = auth.uid() and symbol = c.symbol;
  end if;

  insert into public.market_trades (user_id, symbol, shares, coins, price)
  values (auth.uid(), c.symbol, -market_sell.shares, -total, after);

  return query select market_sell.shares, total, after;
end;
$$;

revoke execute on function public.market_sell(text, integer) from public, anon;
grant execute on function public.market_sell(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- market_leaderboard — the citizens who have made the most from the market
-- ---------------------------------------------------------------------------
-- Profit: coins from sales, minus coins spent on purchases, plus what selling
-- the shares still held would bring in now. Valuing them at the price instead
-- would let a citizen look rich by pushing up a price with their own purchase.
-- Balances stay private. The id is there to find the hat each trader wears.
-- Dropped first: an earlier draft of this file returned other columns.
drop function if exists public.market_leaderboard(integer);
create or replace function public.market_leaderboard(how_many integer default 10)
returns table (user_id uuid, username text, avatar_url text, profit integer, holdings integer, trades integer)
language sql
stable
security definer
set search_path = public
as $$
  with traded as (
    select t.user_id, -sum(t.coins) as flow, count(*) as trades
    from public.market_trades t
    group by t.user_id
  ),
  held as (
    select h.user_id,
           sum(floor(c.price * (c.depth / c.listing_price) * (1 - exp(-h.shares / (c.depth / c.listing_price))) * 0.99)) as worth
    from public.market_holdings h
    join public.market_companies c on c.symbol = h.symbol
    group by h.user_id
  )
  select p.id, p.username, p.avatar_url,
         round(traded.flow + coalesce(held.worth, 0))::integer as profit,
         round(coalesce(held.worth, 0))::integer as holdings,
         traded.trades::integer
  from traded
  join public.profiles p on p.id = traded.user_id
  left join held on held.user_id = traded.user_id
  order by profit desc, p.username
  limit least(greatest(coalesce(how_many, 10), 1), 50);
$$;

revoke execute on function public.market_leaderboard(integer) from public;
grant execute on function public.market_leaderboard(integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- What the pages read
-- ---------------------------------------------------------------------------
-- Every company with its price a day and a week ago, and its last day hour by
-- hour for the small chart: one call instead of thousands of price rows.
create or replace function public.market_overview()
returns table (
  symbol text,
  sector text,
  price numeric,
  liquidity numeric,
  day_ago numeric,
  week_ago numeric,
  spark numeric[]
)
language sql
stable
security definer
set search_path = public
as $$
  select c.symbol, c.sector, c.price, c.depth::numeric / c.listing_price,
    coalesce(
      (select p.price from public.market_prices p
       where p.symbol = c.symbol and p.recorded_at <= now() - interval '1 day'
       order by p.recorded_at desc limit 1),
      (select p.price from public.market_prices p
       where p.symbol = c.symbol order by p.recorded_at limit 1)
    ),
    coalesce(
      (select p.price from public.market_prices p
       where p.symbol = c.symbol and p.recorded_at <= now() - interval '7 days'
       order by p.recorded_at desc limit 1),
      (select p.price from public.market_prices p
       where p.symbol = c.symbol order by p.recorded_at limit 1)
    ),
    array(
      select p.price from public.market_prices p
      where p.symbol = c.symbol
        and p.recorded_at > now() - interval '1 day'
        and p.recorded_at = date_trunc('hour', p.recorded_at)
      order by p.recorded_at
    ) || c.price
  from public.market_companies c
  order by c.position;
$$;

revoke execute on function public.market_overview() from public;
grant execute on function public.market_overview() to anon, authenticated;

-- One company's prices over the last `hours` hours, at most about 480 points:
-- the last price of each slice of time.
create or replace function public.market_history(company text, hours integer default 24)
returns table (recorded_at timestamptz, price numeric)
language sql
stable
security definer
set search_path = public
as $$
  with span as (
    select least(greatest(coalesce(hours, 24), 1), 24 * 366) as hours
  ),
  slices as (
    select distinct on (floor(extract(epoch from p.recorded_at) / 60 / greatest(1, span.hours * 60 / 480)))
      p.recorded_at, p.price
    from public.market_prices p, span
    where p.symbol = upper(trim(company))
      and p.recorded_at > now() - make_interval(hours => span.hours)
    order by floor(extract(epoch from p.recorded_at) / 60 / greatest(1, span.hours * 60 / 480)), p.recorded_at desc
  )
  select slices.recorded_at, slices.price from slices order by slices.recorded_at;
$$;

revoke execute on function public.market_history(text, integer) from public;
grant execute on function public.market_history(text, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Opening the market
-- ---------------------------------------------------------------------------
-- The first time, the market starts three days ago, so it opens with a price
-- history and some news. Run again, this changes nothing.
insert into public.market_state (id, last_tick)
values (true, date_trunc('hour', now()) - interval '3 days')
on conflict (id) do nothing;

insert into public.market_prices (symbol, recorded_at, price)
select symbol, (select last_tick from public.market_state), price from public.market_companies
on conflict (symbol, recorded_at) do nothing;

select public.market_advance();

-- ---------------------------------------------------------------------------
-- Supabase Cron: one step every minute
-- ---------------------------------------------------------------------------
-- Where pg_cron is not available (or not allowed), the market still moves
-- whenever someone opens it; it is only less smooth.
do $cron$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- Scheduling a job under an existing name replaces it.
    perform cron.schedule('market-tick', '* * * * *', 'select public.market_advance()');
  end if;
exception when others then
  raise notice 'The market could not be scheduled with pg_cron (%). It will move when the pages are opened.', sqlerrm;
end
$cron$;
