-- ════════════════════════════════════════════════════════════════════
-- Batch 32 — Refuge : graines, boutique du marché et garde-manger.
--
-- • Le couple gagne des graines en utilisant l'app :
--     message envoyé  +1  (10 max par jour et par personne)
--     photo ajoutée    +3  (9 max par jour et par personne)
--     question du jour +5  (une fois par jour et par personne)
-- • Au marché, on achète de la nourriture avec ces graines.
-- • Nourrir un animal consomme un aliment du garde-manger ; s'il fait
--   partie de ses plats préférés, il est encore plus content.
-- • Le marchand ne passe qu'un jour sur deux (heure de Paris) : les autres
--   jours, le marché est fermé.
-- • Certains animaux donnent des produits quand ils sont heureux (œufs,
--   laine, lard) : on les vend à « notre marché » contre des graines.
--
-- À coller dans Supabase → SQL Editor → Run. Peut être relancé sans risque.
-- ════════════════════════════════════════════════════════════════════

alter table public.refuge add column if not exists seeds int not null default 20;
alter table public.refuge add column if not exists pantry jsonb not null default '{}'::jsonb;
alter table public.refuge add column if not exists goods jsonb not null default '{}'::jsonb;
alter table public.refuge_animals add column if not exists harvested_at timestamptz;

-- Le marchand passe un jour sur deux. Doit rester aligné avec marketOpen() (src/lib/refuge.ts).
create or replace function public._rf_market_open()
returns boolean language sql stable as $$
  select (((now() at time zone 'Europe/Paris')::date - date '2026-01-01') % 2) = 0;
$$;

-- Journal des graines gagnées (sert aux plafonds quotidiens).
create table if not exists public.refuge_seed_log (
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id   uuid not null,
  day       date not null,
  kind      text not null,
  n         int  not null default 0,
  primary key (couple_id, user_id, day, kind)
);
alter table public.refuge_seed_log enable row level security;
drop policy if exists "seed log du couple" on public.refuge_seed_log;
create policy "seed log du couple" on public.refuge_seed_log
  for select using (couple_id = public.current_couple_id());

-- ── Gagner des graines ─────────────────────────────────────────────
create or replace function public._rf_earn(p_couple uuid, p_user uuid, p_kind text)
returns void language plpgsql security definer set search_path = public as $$
declare
  per int := case p_kind when 'message' then 1 when 'photo' then 3 when 'answer' then 5 else 0 end;
  cap int := case p_kind when 'message' then 10 when 'photo' then 9 when 'answer' then 5 else 0 end;
  today date := (now() at time zone 'Europe/Paris')::date;
  got int;
begin
  if per = 0 or p_couple is null or p_user is null then return; end if;
  if not exists (select 1 from public.refuge where couple_id = p_couple) then return; end if;
  insert into public.refuge_seed_log (couple_id, user_id, day, kind, n)
    values (p_couple, p_user, today, p_kind, 0)
    on conflict do nothing;
  update public.refuge_seed_log set n = n + per
    where couple_id = p_couple and user_id = p_user and day = today and kind = p_kind and n + per <= cap
    returning n into got;
  if got is null then return; end if;
  update public.refuge set seeds = seeds + per where couple_id = p_couple;
end; $$;
revoke execute on function public._rf_earn(uuid, uuid, text) from anon, authenticated, public;

-- Un déclencheur ne doit jamais faire échouer l'envoi d'un message ou d'une photo.
create or replace function public._rf_earn_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public._rf_earn(new.couple_id, new.author_id, tg_argv[0]);
  exception when others then
    null;
  end;
  return new;
end; $$;

drop trigger if exists rf_earn_message on public.messages;
create trigger rf_earn_message after insert on public.messages
  for each row execute function public._rf_earn_trigger('message');

drop trigger if exists rf_earn_photo on public.photos;
create trigger rf_earn_photo after insert on public.photos
  for each row execute function public._rf_earn_trigger('photo');

drop trigger if exists rf_earn_answer on public.daily_answers;
create trigger rf_earn_answer after insert on public.daily_answers
  for each row execute function public._rf_earn_trigger('answer');

-- ── La boutique ────────────────────────────────────────────────────
-- Doit rester aligné avec FOODS dans src/lib/refuge.ts.
create or replace function public._rf_food_price(p_food text)
returns int language sql immutable as $$
  select case p_food
    when 'carrot' then 2 when 'wheat' then 2
    when 'corn' then 3 when 'cabbage' then 3 when 'tomato' then 3
    when 'turnip' then 4 when 'milk' then 4
    else null end;
$$;

create or replace function public._rf_food_loved(p_species text, p_food text)
returns boolean language sql immutable as $$
  select p_food = any (case p_species
    when 'dog' then array['milk', 'carrot']
    when 'cat' then array['milk']
    when 'rabbit' then array['carrot', 'cabbage']
    when 'hen' then array['wheat', 'corn']
    when 'pig' then array['turnip', 'tomato']
    when 'fox' then array['corn', 'milk']
    when 'hedgehog' then array['tomato']
    when 'duck' then array['wheat']
    when 'sheep' then array['cabbage', 'wheat']
    when 'owl' then array['corn']
    when 'panda' then array['cabbage']
    when 'frog' then array['tomato']
    else array[]::text[] end);
$$;

create or replace function public.rf_buy(p_food text, p_qty int default 1)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.refuge;
  price int := public._rf_food_price(p_food);
  cost int;
begin
  if price is null then raise exception 'Aliment inconnu.'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 20 then raise exception 'Quantité invalide.'; end if;
  cost := price * p_qty;
  select * into r from public.refuge where couple_id = public.current_couple_id() for update;
  if r.couple_id is null then raise exception 'Refuge introuvable.'; end if;
  if not public._rf_market_open() then
    return jsonb_build_object('ok', false, 'reason', 'closed', 'seeds', r.seeds, 'pantry', r.pantry);
  end if;
  if r.seeds < cost then
    return jsonb_build_object('ok', false, 'reason', 'seeds', 'seeds', r.seeds, 'pantry', r.pantry);
  end if;
  update public.refuge
    set seeds = seeds - cost,
        pantry = jsonb_set(pantry, array[p_food], to_jsonb(coalesce((pantry ->> p_food)::int, 0) + p_qty))
    where couple_id = r.couple_id
    returning * into r;
  return jsonb_build_object('ok', true, 'seeds', r.seeds, 'pantry', r.pantry);
end; $$;
revoke execute on function public.rf_buy(text, int) from anon, public;
grant  execute on function public.rf_buy(text, int) to authenticated;

-- ── Nourrir avec un aliment du garde-manger ────────────────────────
create or replace function public.rf_feed(p_animal uuid, p_food text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a public.refuge_animals;
  r public.refuge;
  me text := auth.uid()::text;
  cur int;
  v_last timestamptz;
  gain int := 30;
  loved boolean;
  together boolean := false;
  other_key text;
  other_last timestamptz;
begin
  if public._rf_food_price(p_food) is null then raise exception 'Aliment inconnu.'; end if;
  select * into a from public.refuge_animals
    where id = p_animal and couple_id = public.current_couple_id() for update;
  if a.id is null then raise exception 'Animal introuvable.'; end if;
  select * into r from public.refuge where couple_id = a.couple_id for update;

  cur := greatest(0, a.happiness - floor(extract(epoch from now() - a.happiness_at) / 5400)::int);
  v_last := (a.care -> me ->> 'feed')::timestamptz;
  if v_last is not null and now() < v_last + interval '6 hours' then
    return jsonb_build_object('ok', false, 'reason', 'cooldown', 'next_at', v_last + interval '6 hours',
                              'animal', to_jsonb(a) || jsonb_build_object('happiness', cur, 'happiness_at', now()),
                              'seeds', r.seeds, 'pantry', r.pantry);
  end if;
  if coalesce((r.pantry ->> p_food)::int, 0) < 1 then
    return jsonb_build_object('ok', false, 'reason', 'pantry', 'seeds', r.seeds, 'pantry', r.pantry,
                              'animal', to_jsonb(a) || jsonb_build_object('happiness', cur, 'happiness_at', now()));
  end if;

  loved := public._rf_food_loved(a.species, p_food);
  if loved then gain := gain + 10; end if;
  for other_key in select key from jsonb_each(a.care) where key <> me loop
    other_last := greatest((a.care -> other_key ->> 'feed')::timestamptz, (a.care -> other_key ->> 'pet')::timestamptz);
    if other_last is not null and other_last > now() - interval '24 hours' then together := true; end if;
  end loop;
  if together then gain := gain + 10; end if;

  update public.refuge
    set pantry = case when (pantry ->> p_food)::int <= 1 then pantry - p_food
                      else jsonb_set(pantry, array[p_food], to_jsonb((pantry ->> p_food)::int - 1)) end
    where couple_id = r.couple_id
    returning * into r;
  update public.refuge_animals
    set happiness = least(100, cur + gain),
        happiness_at = now(),
        care = jsonb_set(care, array[me], coalesce(care -> me, '{}'::jsonb) || jsonb_build_object('feed', now()))
    where id = a.id
    returning * into a;

  return jsonb_build_object('ok', true, 'gain', gain, 'loved', loved, 'together', together,
                            'animal', to_jsonb(a), 'seeds', r.seeds, 'pantry', r.pantry);
end; $$;
revoke execute on function public.rf_feed(uuid, text) from anon, public;
grant  execute on function public.rf_feed(uuid, text) to authenticated;

-- ── Les produits des animaux et notre marché ───────────────────────
-- Doit rester aligné avec GOODS dans src/lib/refuge.ts.
create or replace function public._rf_product(p_species text)
returns text language sql immutable as $$
  select case p_species when 'hen' then 'egg' when 'duck' then 'egg'
                        when 'sheep' then 'wool' when 'pig' then 'lard' else null end;
$$;
create or replace function public._rf_product_every(p_good text)
returns interval language sql immutable as $$
  select case p_good when 'egg' then interval '1 day' else interval '3 days' end;
$$;
create or replace function public._rf_good_price(p_good text)
returns int language sql immutable as $$
  select case p_good when 'egg' then 4 when 'wool' then 10 when 'lard' then 12 else null end;
$$;

create or replace function public.rf_harvest(p_animal uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a public.refuge_animals;
  r public.refuge;
  good text;
  cur int;
begin
  select * into a from public.refuge_animals
    where id = p_animal and couple_id = public.current_couple_id() for update;
  if a.id is null then raise exception 'Animal introuvable.'; end if;
  good := public._rf_product(a.species);
  select * into r from public.refuge where couple_id = a.couple_id for update;
  if good is null then
    return jsonb_build_object('ok', false, 'reason', 'none', 'goods', r.goods, 'animal', to_jsonb(a));
  end if;
  if a.harvested_at is not null and now() < a.harvested_at + public._rf_product_every(good) then
    return jsonb_build_object('ok', false, 'reason', 'cooldown', 'next_at', a.harvested_at + public._rf_product_every(good),
                              'goods', r.goods, 'animal', to_jsonb(a));
  end if;
  cur := greatest(0, a.happiness - floor(extract(epoch from now() - a.happiness_at) / 5400)::int);
  if cur < 50 then
    return jsonb_build_object('ok', false, 'reason', 'sad', 'goods', r.goods, 'animal', to_jsonb(a));
  end if;
  update public.refuge_animals set harvested_at = now() where id = a.id returning * into a;
  update public.refuge
    set goods = jsonb_set(goods, array[good], to_jsonb(coalesce((goods ->> good)::int, 0) + 1))
    where couple_id = r.couple_id
    returning * into r;
  return jsonb_build_object('ok', true, 'good', good, 'goods', r.goods, 'animal', to_jsonb(a));
end; $$;
revoke execute on function public.rf_harvest(uuid) from anon, public;
grant  execute on function public.rf_harvest(uuid) to authenticated;

create or replace function public.rf_sell(p_good text, p_qty int default 1)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.refuge;
  price int := public._rf_good_price(p_good);
  have int;
begin
  if price is null then raise exception 'Produit inconnu.'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 50 then raise exception 'Quantité invalide.'; end if;
  select * into r from public.refuge where couple_id = public.current_couple_id() for update;
  if r.couple_id is null then raise exception 'Refuge introuvable.'; end if;
  have := coalesce((r.goods ->> p_good)::int, 0);
  if have < p_qty then
    return jsonb_build_object('ok', false, 'reason', 'stock', 'seeds', r.seeds, 'goods', r.goods);
  end if;
  update public.refuge
    set seeds = seeds + price * p_qty,
        goods = case when have - p_qty <= 0 then goods - p_good
                     else jsonb_set(goods, array[p_good], to_jsonb(have - p_qty)) end
    where couple_id = r.couple_id
    returning * into r;
  return jsonb_build_object('ok', true, 'seeds', r.seeds, 'goods', r.goods, 'earned', price * p_qty);
end; $$;
revoke execute on function public.rf_sell(text, int) from anon, public;
grant  execute on function public.rf_sell(text, int) to authenticated;
