-- A switch for the bot API (/api/v1/..., guide/11-market-bots.md), so the
-- Commissariat can stop every bot's requests at once without touching the
-- website itself.
--
-- Safe to run again.

alter table public.feature_switches drop constraint if exists feature_switches_feature_check;
alter table public.feature_switches add constraint feature_switches_feature_check check (
  feature in (
    'newspeak', 'interrogation', 'quota', 'shop', 'lootboxes', 'gifting', 'daily_bonus', 'market',
    'hat_exchange', 'api'
  )
);
insert into public.feature_switches (feature) values ('api') on conflict (feature) do nothing;
