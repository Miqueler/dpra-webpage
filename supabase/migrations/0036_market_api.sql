-- The market API for bots (guide/11-market-bots.md).
--
-- Citizens make API keys on /games/market/bots and give them to their
-- programs, which call /api/v1/... with the key instead of logging in. A key
-- reads the market and the citizen's portfolio; one made with trading on can
-- also buy and sell, with the citizen's own coins and under the same rules.
--
-- Only a hash of each key is kept: the key itself is shown once, when it is
-- made. The site's server looks keys up with api_key_use(), which also counts
-- each key's requests: at most 60 a minute.
--
-- Safe to run again.

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  -- The start of the key, to tell keys apart: "dpra_1a2b3c".
  prefix text not null,
  -- sha256 of the key, in hex.
  key_hash text not null unique,
  can_trade boolean not null default false,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  -- The minute being counted, and the requests in it.
  window_start timestamptz,
  window_requests integer not null default 0
);
create index if not exists api_keys_user_idx on public.api_keys (user_id, created_at);

alter table public.api_keys enable row level security;

drop policy if exists "citizens see their own api keys" on public.api_keys;
create policy "citizens see their own api keys"
  on public.api_keys for select
  to authenticated
  using (user_id = auth.uid());

-- No write policies: written only by the functions below.

-- Makes a key and returns it: the only time it can be read.
create or replace function public.create_api_key(key_name text, trading boolean default false)
returns table (id uuid, token text)
language plpgsql
security definer
set search_path = public
as $$
declare
  new_token text;
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Only citizens may make keys, comrade.';
  end if;
  if key_name is null or char_length(btrim(key_name)) not between 1 and 40 then
    raise exception 'invalid_name';
  end if;
  if (select count(*) from public.api_keys k where k.user_id = auth.uid()) >= 5 then
    raise exception 'too_many_keys';
  end if;

  -- Two random UUIDs: 244 random bits.
  new_token := 'dpra_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.api_keys (user_id, name, prefix, key_hash, can_trade)
  values (
    auth.uid(),
    btrim(key_name),
    left(new_token, 11),
    encode(sha256(convert_to(new_token, 'UTF8')), 'hex'),
    coalesce(trading, false)
  )
  returning api_keys.id into new_id;
  return query select new_id, new_token;
end;
$$;

revoke execute on function public.create_api_key(text, boolean) from public, anon;
grant execute on function public.create_api_key(text, boolean) to authenticated;

create or replace function public.delete_api_key(key_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.api_keys k where k.id = key_id and k.user_id = auth.uid();
$$;

revoke execute on function public.delete_api_key(uuid) from public, anon;
grant execute on function public.delete_api_key(uuid) to authenticated;

-- For the site's server: whose key this hash is, and whether it may make
-- another request this minute. Nothing for an unknown key.
create or replace function public.api_key_use(hash text)
returns table (key_id uuid, user_id uuid, can_trade boolean, rate_limited boolean)
language sql
security definer
set search_path = public
as $$
  update public.api_keys k
  set window_requests = case when k.window_start = date_trunc('minute', now()) then k.window_requests + 1 else 1 end,
      window_start = date_trunc('minute', now()),
      last_used_at = now()
  where k.key_hash = hash
  returning k.id, k.user_id, k.can_trade, k.window_requests > 60;
$$;

revoke execute on function public.api_key_use(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Trading for a citizen
-- ---------------------------------------------------------------------------
-- market_buy() and market_sell() from 0029, for a given citizen instead of
-- the one logged in, so the server can trade for a key's owner. The old ones
-- now call these, so both ways of trading follow the same rules.

create or replace function public.market_buy_for(target_user uuid, company text, shares integer)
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
  if target_user is null then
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

  select coins into balance from public.profiles where id = target_user for update;
  if balance is null or balance < total then
    raise exception 'insufficient_coins';
  end if;

  insert into public.coin_transactions (user_id, amount, reason, note)
  values (target_user, -total, 'stock_purchase', c.symbol || ' ×' || shares);
  update public.profiles set coins = coins - total where id = target_user;

  update public.market_companies set price = after where symbol = c.symbol;
  insert into public.market_prices (symbol, recorded_at, price)
  values (c.symbol, date_trunc('minute', now()), after)
  on conflict (symbol, recorded_at) do update set price = excluded.price;

  insert into public.market_holdings (user_id, symbol, shares, cost)
  values (target_user, c.symbol, market_buy_for.shares, total)
  on conflict (user_id, symbol) do update
  set shares = market_holdings.shares + excluded.shares, cost = market_holdings.cost + excluded.cost;

  insert into public.market_trades (user_id, symbol, shares, coins, price)
  values (target_user, c.symbol, market_buy_for.shares, total, after);

  return query select market_buy_for.shares, total, after;
end;
$$;

revoke execute on function public.market_buy_for(uuid, text, integer) from public, anon, authenticated;

create or replace function public.market_sell_for(target_user uuid, company text, shares integer)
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
  if target_user is null then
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
  where h.user_id = target_user and h.symbol = c.symbol for update;
  if not found or held.shares < market_sell_for.shares then
    raise exception 'not_enough_shares';
  end if;

  l := c.depth / c.listing_price;
  -- A sale bigger than the market can take is still allowed: it just gets
  -- less and less for each share.
  total := floor(c.price * l * (1 - exp(-shares / l)) * (1 - levy));
  after := greatest(0.01, round((c.price * exp(-shares / l))::numeric, 4));

  insert into public.coin_transactions (user_id, amount, reason, note)
  values (target_user, total, 'stock_sale', c.symbol || ' ×' || shares);
  update public.profiles set coins = coins + total where id = target_user;

  update public.market_companies set price = after where symbol = c.symbol;
  insert into public.market_prices (symbol, recorded_at, price)
  values (c.symbol, date_trunc('minute', now()), after)
  on conflict (symbol, recorded_at) do update set price = excluded.price;

  if held.shares = market_sell_for.shares then
    delete from public.market_holdings where user_id = target_user and symbol = c.symbol;
  else
    -- The coins paid for the shares still held, in proportion.
    update public.market_holdings
    set shares = market_holdings.shares - market_sell_for.shares,
        cost = round(held.cost * (held.shares - market_sell_for.shares) / held.shares, 2)
    where user_id = target_user and symbol = c.symbol;
  end if;

  insert into public.market_trades (user_id, symbol, shares, coins, price)
  values (target_user, c.symbol, -market_sell_for.shares, -total, after);

  return query select market_sell_for.shares, total, after;
end;
$$;

revoke execute on function public.market_sell_for(uuid, text, integer) from public, anon, authenticated;

create or replace function public.market_buy(company text, shares integer)
returns table (bought integer, paid integer, price numeric)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Only citizens may trade, comrade.';
  end if;
  return query select * from public.market_buy_for(auth.uid(), company, shares);
end;
$$;

create or replace function public.market_sell(company text, shares integer)
returns table (sold integer, received integer, price numeric)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Only citizens may trade, comrade.';
  end if;
  return query select * from public.market_sell_for(auth.uid(), company, shares);
end;
$$;
