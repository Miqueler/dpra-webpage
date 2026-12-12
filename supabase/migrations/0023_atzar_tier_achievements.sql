-- Achievements (called stickers in the database) for every tier an ATZAR
-- roll can land in, from a trash roll to a mythic one.
--
-- The site's server awards them through award_stickers() as each roll is
-- recorded, online or on the machine: only it knows where a score stands
-- among all possible rolls (src/lib/atzar/badge-stats.json).

insert into public.stickers (id, price) values
  ('atzar-trash', null),
  ('atzar-common', null),
  ('atzar-uncommon', null),
  ('atzar-rare', null),
  ('atzar-epic', null),
  ('atzar-anomaly', null),
  ('atzar-mythic', null)
on conflict (id) do update set price = excluded.price;

-- Rolls already played earn theirs too. The scores where each tier starts
-- are those of badge-stats.json (fingerprint 288283ee) when this was written.
insert into public.citizen_stickers (user_id, sticker, source)
select distinct r.user_id,
  case
    when r.score > 153270 then 'atzar-mythic'
    when r.score > 35038 then 'atzar-anomaly'
    when r.score > 22042 then 'atzar-epic'
    when r.score > 10030 then 'atzar-rare'
    when r.score > 5794 then 'atzar-uncommon'
    when r.score > 2070 then 'atzar-common'
    else 'atzar-trash'
  end,
  'earned'
from public.rng_sessions r
where r.score is not null
on conflict (user_id, sticker) do nothing;
