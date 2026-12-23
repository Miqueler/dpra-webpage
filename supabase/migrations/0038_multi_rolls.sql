-- Several ATZAR rolls at once: buying more than one in a single purchase, and
-- rolling several numbers together on the online machine (the 3x roll).
--
-- Safe to run again.

-- ---------------------------------------------------------------------------
-- buy_rolls — spend coins on several extra rolls for today, all or nothing
-- ---------------------------------------------------------------------------
create or replace function public.buy_rolls(quantity integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  roll_cost constant integer := 20;
  balance integer;
begin
  if auth.uid() is null then
    raise exception 'Only citizens may buy rolls, comrade.';
  end if;
  if quantity is null or quantity not between 1 and 100 then
    raise exception 'You may buy between 1 and 100 rolls at a time, citizen.';
  end if;

  -- Locked, so two purchases sent at once cannot spend the same coins.
  select coins into balance from public.profiles where id = auth.uid() for update;
  if balance is null or balance < roll_cost * quantity then
    raise exception 'Insufficient coins, citizen.';
  end if;

  insert into public.daily_rolls (user_id, roll_date, extra_rolls)
  values (auth.uid(), current_date, quantity)
  on conflict (user_id, roll_date)
  do update set extra_rolls = public.daily_rolls.extra_rolls + excluded.extra_rolls;

  insert into public.coin_transactions (user_id, amount, reason)
  values (auth.uid(), -roll_cost * quantity, 'roll_purchase');

  update public.profiles set coins = coins - roll_cost * quantity where id = auth.uid();
end;
$$;

revoke execute on function public.buy_rolls(integer) from public, anon;
grant execute on function public.buy_rolls(integer) to authenticated;

-- Buying one is buying several, once. Kept for pages opened before this update.
create or replace function public.buy_roll()
returns void
language sql
security definer
set search_path = public
as $$
  select public.buy_rolls(1);
$$;

-- ---------------------------------------------------------------------------
-- record_online_plays — spend several rolls and record them, all or nothing
-- ---------------------------------------------------------------------------
-- `plays` is a list of {"score": …, "payload": …}. Answers with the roll each
-- one spent, in order ('free' / 'paid'), or with a single 'disabled' or
-- 'no_rolls' when there are not enough rolls for all of them; then nothing is
-- spent or recorded.
create or replace function public.record_online_plays(target_user uuid, plays jsonb)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  available integer;
  play jsonb;
  outcome text;
  outcomes text[] := '{}';
begin
  if jsonb_typeof(plays) is distinct from 'array' or jsonb_array_length(plays) = 0 then
    raise exception 'invalid_plays';
  end if;
  if not (select online_enabled from public.atzar_settings) then
    return array['disabled'];
  end if;

  insert into public.daily_rolls (user_id, roll_date)
  values (target_user, current_date)
  on conflict (user_id, roll_date) do nothing;

  -- Locked until all are recorded, so no other roll can spend these.
  select extra_rolls + case when free_roll_used then 0 else 1 end into available
  from public.daily_rolls
  where user_id = target_user and roll_date = current_date
  for update;
  if available < jsonb_array_length(plays) then
    return array['no_rolls'];
  end if;

  for play in select value from jsonb_array_elements(plays) with ordinality order by ordinality
  loop
    outcome := public.record_online_play(target_user, (play ->> 'score')::integer, play -> 'payload');
    -- Undoes the ones already recorded (the machine was switched off midway).
    if outcome not in ('free', 'paid') then
      raise exception 'play_refused: %', outcome;
    end if;
    outcomes := outcomes || outcome;
  end loop;

  return outcomes;
end;
$$;

revoke execute on function public.record_online_plays(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.record_online_plays(uuid, jsonb) to service_role;
