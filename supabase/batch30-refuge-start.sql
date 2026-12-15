-- =====================================================================
-- Batch 30 : le premier compagnon du refuge se choisit à deux 🎁
-- =====================================================================
-- - 4 animaux tirés au hasard (et leurs couleurs), les mêmes pour les deux.
-- - Chacun choisit. Si les deux choisissent le même, il arrive au refuge.
-- - Si l'autre n'a pas choisi (ou pas le même) 4 h après le premier choix,
--   c'est le choix de la première personne qui l'emporte.
--
-- À coller dans Supabase → SQL Editor → Run (après le batch 29).
-- =====================================================================

create table if not exists public.refuge_start (
  couple_id  uuid primary key references public.couples(id) on delete cascade,
  options    jsonb not null,                    -- [{ species, color }] × 4
  picks      jsonb not null default '{}'::jsonb, -- { user_id: { species, name } }
  first_by   uuid,
  first_at   timestamptz,
  created_at timestamptz not null default now()
);

alter table public.refuge_start enable row level security;
drop policy if exists refuge_start_read on public.refuge_start;
create policy refuge_start_read on public.refuge_start for select to authenticated
  using (couple_id = public.current_couple_id());

do $$ begin
  alter publication supabase_realtime add table public.refuge_start;
exception when duplicate_object then null; end $$;

-- Ouvre le refuge avec son premier animal (+ anciens animaux de la ferme).
create or replace function public._rf_begin(c uuid, p_species text, p_name text, p_color int)
returns public.refuge language plpgsql security definer set search_path = public as $$
declare r public.refuge;
begin
  select * into r from public.refuge where couple_id = c;
  if r.couple_id is not null then return r; end if;

  insert into public.refuge (couple_id) values (c) returning * into r;
  insert into public.refuge_animals (couple_id, species, name, color, origin)
    values (c, p_species, nullif(left(trim(coalesce(p_name, '')), 24), ''), greatest(0, least(coalesce(p_color, 0), 3)), 'start');

  begin
    insert into public.refuge_animals (couple_id, species, name, color, origin, adopted_at)
      select couple_id, species, name, least(color, 3), 'ferme', grown_at
      from public.farm_residents
      where couple_id = c and species = any(public._rf_species());
  exception when undefined_table then null; end;
  return r;
end; $$;

-- L'ancien démarrage direct passe par la même fonction.
create or replace function public.rf_start(p_species text, p_name text)
returns public.refuge language plpgsql security definer set search_path = public as $$
declare c uuid := public.current_couple_id();
begin
  if c is null then raise exception 'Pas de couple.'; end if;
  if not (p_species = any(public._rf_species())) then raise exception 'Espèce inconnue.'; end if;
  return public._rf_begin(c, p_species, p_name, floor(random() * 4)::int);
end; $$;

-- Couleur proposée pour une espèce dans le tirage.
create or replace function public._rf_option_color(s public.refuge_start, p_species text)
returns int language sql stable set search_path = public as $$
  select coalesce((select (o->>'color')::int from jsonb_array_elements(s.options) o
                   where o->>'species' = p_species limit 1), 0);
$$;

-- Décide si on peut ouvrir le refuge (accord, ou délai de 4 h dépassé).
create or replace function public._rf_start_resolve(c uuid)
returns public.refuge_start language plpgsql security definer set search_path = public as $$
declare s public.refuge_start; members int; n_picks int; n_species int; sp text; nm text;
begin
  select * into s from public.refuge_start where couple_id = c for update;
  if s.couple_id is null or s.first_by is null then return s; end if;
  if exists (select 1 from public.refuge where couple_id = c) then return s; end if;

  select count(*) into members from public.profiles where couple_id = c;
  select count(*), count(distinct value->>'species') into n_picks, n_species
    from jsonb_each(s.picks);

  if n_picks >= greatest(members, 1) and n_species = 1 then
    -- D'accord : le prénom de la première personne, sinon celui de l'autre.
    sp := s.picks -> s.first_by::text ->> 'species';
    select coalesce(nullif(s.picks -> s.first_by::text ->> 'name', ''),
                    (select nullif(value->>'name', '') from jsonb_each(s.picks) where value->>'name' <> '' limit 1))
      into nm;
    perform public._rf_begin(c, sp, nm, public._rf_option_color(s, sp));
  elsif now() >= s.first_at + interval '4 hours' then
    sp := s.picks -> s.first_by::text ->> 'species';
    nm := s.picks -> s.first_by::text ->> 'name';
    if sp is not null then
      perform public._rf_begin(c, sp, nm, public._rf_option_color(s, sp));
    end if;
  end if;
  return s;
end; $$;

-- État du choix (crée le tirage la première fois). Appelée à l'ouverture.
create or replace function public.rf_start_state()
returns public.refuge_start language plpgsql security definer set search_path = public as $$
declare c uuid := public.current_couple_id(); s public.refuge_start; opts jsonb;
begin
  if c is null then raise exception 'Pas de couple.'; end if;
  select * into s from public.refuge_start where couple_id = c;
  if s.couple_id is null then
    select jsonb_agg(jsonb_build_object('species', sp, 'color', floor(random() * 4)::int))
      into opts
      from (select sp from unnest(public._rf_species()) sp order by random() limit 4) t;
    insert into public.refuge_start (couple_id, options) values (c, opts)
      on conflict (couple_id) do nothing;
  end if;
  return public._rf_start_resolve(c);
end; $$;

-- Mon choix (je peux en changer tant que le refuge n'est pas ouvert).
create or replace function public.rf_pick(p_species text, p_name text)
returns public.refuge_start language plpgsql security definer set search_path = public as $$
declare c uuid := public.current_couple_id(); s public.refuge_start;
begin
  if c is null then raise exception 'Pas de couple.'; end if;
  perform public.rf_start_state();
  select * into s from public.refuge_start where couple_id = c for update;
  if not exists (select 1 from jsonb_array_elements(s.options) o where o->>'species' = p_species) then
    raise exception 'Cet animal ne fait pas partie du tirage.';
  end if;
  update public.refuge_start
    set picks = picks || jsonb_build_object(auth.uid()::text,
                  jsonb_build_object('species', p_species, 'name', left(trim(coalesce(p_name, '')), 24))),
        first_by = coalesce(first_by, auth.uid()),
        first_at = coalesce(first_at, now())
    where couple_id = c;
  return public._rf_start_resolve(c);
end; $$;

revoke execute on function public._rf_begin(uuid, text, text, int)           from anon, public, authenticated;
revoke execute on function public._rf_option_color(public.refuge_start, text) from anon, public, authenticated;
revoke execute on function public._rf_start_resolve(uuid)                    from anon, public, authenticated;
revoke execute on function public.rf_start_state()                           from anon, public;
revoke execute on function public.rf_pick(text, text)                        from anon, public;
grant  execute on function public.rf_start_state()                           to authenticated;
grant  execute on function public.rf_pick(text, text)                        to authenticated;
