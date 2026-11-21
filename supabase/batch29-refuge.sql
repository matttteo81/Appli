-- =====================================================================
-- Batch 29 : Le refuge 🐾 (remplace la ferme)
-- =====================================================================
-- - Chacun crée son petit personnage.
-- - On choisit ensemble un premier animal, puis de temps en temps un animal
--   errant s'approche du refuge (après 3 jours, puis 7, puis tous les 10
--   jours). Chacun vote : accueillir, refuser, ou attendre l'avis de l'autre.
--   Accueilli si les deux disent oui ; il repart si l'un refuse. Au bout de
--   48 h : accueilli si quelqu'un a dit oui (et personne non), sinon il repart.
-- - Les animaux adultes de l'ancienne ferme rejoignent le refuge.
--
-- À coller dans Supabase → SQL Editor → Run.
-- =====================================================================

-- Personnage de chacun (forme, peau, cheveux, yeux, tenue…).
create table if not exists public.refuge_avatars (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  couple_id  uuid references public.couples(id) on delete cascade,
  look       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Le refuge du couple.
create table if not exists public.refuge (
  couple_id     uuid primary key references public.couples(id) on delete cascade,
  started_at    timestamptz not null default now(),
  next_visit_at timestamptz not null default now() + interval '3 days',
  visits_count  integer not null default 0
);

-- Les animaux accueillis.
create table if not exists public.refuge_animals (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references public.couples(id) on delete cascade,
  species     text not null,
  name        text,
  color       integer not null default 0,
  origin      text not null default 'visit',   -- start | visit | ferme
  adopted_at  timestamptz not null default now()
);
create index if not exists refuge_animals_couple_idx on public.refuge_animals(couple_id, adopted_at);

-- Les visiteurs (animaux errants qui s'approchent).
create table if not exists public.refuge_visits (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references public.couples(id) on delete cascade,
  species     text not null,
  color       integer not null default 0,
  phrase      integer not null default 0,
  votes       jsonb not null default '{}'::jsonb,  -- { user_id: yes | no | wait }
  status      text not null default 'waiting',     -- waiting | adopted | left
  arrived_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '48 hours',
  resolved_at timestamptz,
  animal_id   uuid references public.refuge_animals(id) on delete set null
);
create index if not exists refuge_visits_couple_idx on public.refuge_visits(couple_id, status, arrived_at desc);

alter table public.refuge_avatars enable row level security;
alter table public.refuge         enable row level security;
alter table public.refuge_animals enable row level security;
alter table public.refuge_visits  enable row level security;

-- Lecture : le couple. Écriture : par les fonctions ci-dessous (sauf son
-- propre personnage et le prénom des animaux).
drop policy if exists refuge_avatars_read on public.refuge_avatars;
create policy refuge_avatars_read on public.refuge_avatars for select to authenticated
  using (user_id = auth.uid() or couple_id = public.current_couple_id());
drop policy if exists refuge_avatars_write on public.refuge_avatars;
create policy refuge_avatars_write on public.refuge_avatars for insert to authenticated
  with check (user_id = auth.uid() and (couple_id is null or couple_id = public.current_couple_id()));
drop policy if exists refuge_avatars_update on public.refuge_avatars;
create policy refuge_avatars_update on public.refuge_avatars for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and (couple_id is null or couple_id = public.current_couple_id()));

drop policy if exists refuge_read on public.refuge;
create policy refuge_read on public.refuge for select to authenticated
  using (couple_id = public.current_couple_id());

drop policy if exists refuge_animals_read on public.refuge_animals;
create policy refuge_animals_read on public.refuge_animals for select to authenticated
  using (couple_id = public.current_couple_id());

drop policy if exists refuge_visits_read on public.refuge_visits;
create policy refuge_visits_read on public.refuge_visits for select to authenticated
  using (couple_id = public.current_couple_id());

do $$ declare t text; begin
  foreach t in array array['refuge','refuge_animals','refuge_visits','refuge_avatars'] loop
    begin execute format('alter publication supabase_realtime add table public.%I;', t);
    exception when duplicate_object then null; end;
  end loop;
end $$;

-- Espèces (doit rester aligné avec src/lib/refuge.ts).
create or replace function public._rf_species() returns text[]
language sql immutable set search_path = public as $$
  select array['dog','cat','rabbit','hen','pig','fox','hedgehog','duck','sheep','owl','panda','frog'];
$$;

-- Démarre le refuge avec le premier animal choisi. Les animaux de l'ancienne
-- ferme y emménagent aussi.
create or replace function public.rf_start(p_species text, p_name text)
returns public.refuge language plpgsql security definer set search_path = public as $$
declare c uuid := public.current_couple_id(); r public.refuge;
begin
  if c is null then raise exception 'Pas de couple.'; end if;
  if not (p_species = any(public._rf_species())) then raise exception 'Espèce inconnue.'; end if;
  select * into r from public.refuge where couple_id = c;
  if r.couple_id is not null then return r; end if;

  insert into public.refuge (couple_id) values (c) returning * into r;
  insert into public.refuge_animals (couple_id, species, name, color, origin)
    values (c, p_species, nullif(left(trim(coalesce(p_name, '')), 24), ''), floor(random() * 4)::int, 'start');

  -- Anciens pensionnaires de la ferme.
  begin
    insert into public.refuge_animals (couple_id, species, name, color, origin, adopted_at)
      select couple_id, species, name, least(color, 3), 'ferme', grown_at
      from public.farm_residents
      where couple_id = c and species = any(public._rf_species());
  exception when undefined_table then null; end;
  return r;
end; $$;

-- Passe le temps : résout les visites expirées, fait venir un visiteur si
-- c'est l'heure. Appelée à l'ouverture du refuge. Renvoie la visite en cours.
create or replace function public.rf_tick()
returns public.refuge_visits language plpgsql security definer set search_path = public as $$
declare
  c uuid := public.current_couple_id();
  r public.refuge;
  v public.refuge_visits;
  sp text;
  gap int;
begin
  if c is null then return null; end if;
  select * into r from public.refuge where couple_id = c for update;
  if r.couple_id is null then return null; end if;

  -- Visites expirées.
  for v in select * from public.refuge_visits
           where couple_id = c and status = 'waiting' and expires_at <= now() loop
    perform public._rf_resolve(v.id, true);
  end loop;

  select * into v from public.refuge_visits
    where couple_id = c and status = 'waiting' order by arrived_at desc limit 1;
  if v.id is not null then return v; end if;

  if now() < r.next_visit_at then return null; end if;

  -- Une espèce qu'on n'a pas encore, si possible.
  select s into sp from unnest(public._rf_species()) s
    where s not in (select species from public.refuge_animals where couple_id = c)
    order by random() limit 1;
  if sp is null then
    select s into sp from unnest(public._rf_species()) s order by random() limit 1;
  end if;

  insert into public.refuge_visits (couple_id, species, color, phrase)
    values (c, sp, floor(random() * 4)::int, floor(random() * 1000)::int)
    returning * into v;

  -- Prochain visiteur : 7 jours après le premier, puis tous les 10 jours.
  gap := case when r.visits_count = 0 then 7 else 10 end;
  update public.refuge
    set visits_count = visits_count + 1,
        next_visit_at = now() + make_interval(days => gap)
    where couple_id = c;
  return v;
end; $$;

-- Décide du sort d'un visiteur selon les votes.
create or replace function public._rf_resolve(p_visit uuid, p_expired boolean)
returns public.refuge_visits language plpgsql security definer set search_path = public as $$
declare v public.refuge_visits; members int; n_yes int; n_no int; a uuid;
begin
  select * into v from public.refuge_visits where id = p_visit for update;
  if v.status <> 'waiting' then return v; end if;
  select count(*) into members from public.profiles where couple_id = v.couple_id;
  select count(*) filter (where value = 'yes'), count(*) filter (where value = 'no')
    into n_yes, n_no from jsonb_each_text(v.votes);

  if n_no > 0 or (p_expired and n_yes = 0) then
    update public.refuge_visits set status = 'left', resolved_at = now()
      where id = v.id returning * into v;
  elsif n_yes >= greatest(members, 1) or (p_expired and n_yes > 0) then
    insert into public.refuge_animals (couple_id, species, color, origin)
      values (v.couple_id, v.species, v.color, 'visit') returning id into a;
    update public.refuge_visits set status = 'adopted', resolved_at = now(), animal_id = a
      where id = v.id returning * into v;
  end if;
  return v;
end; $$;

-- Vote : yes (accueillir), no (refuser), wait (attendre l'avis de l'autre).
create or replace function public.rf_vote(p_visit uuid, p_choice text)
returns public.refuge_visits language plpgsql security definer set search_path = public as $$
declare v public.refuge_visits;
begin
  if p_choice not in ('yes', 'no', 'wait') then raise exception 'Choix inconnu.'; end if;
  update public.refuge_visits
    set votes = votes || jsonb_build_object(auth.uid()::text, p_choice)
    where id = p_visit and couple_id = public.current_couple_id() and status = 'waiting'
    returning * into v;
  if v.id is null then raise exception 'Ce visiteur est déjà reparti.'; end if;
  return public._rf_resolve(v.id, false);
end; $$;

-- Donner (ou changer) le prénom d'un animal.
create or replace function public.rf_name(p_animal uuid, p_name text)
returns public.refuge_animals language plpgsql security definer set search_path = public as $$
declare a public.refuge_animals;
begin
  update public.refuge_animals
    set name = nullif(left(trim(coalesce(p_name, '')), 24), '')
    where id = p_animal and couple_id = public.current_couple_id()
    returning * into a;
  if a.id is null then raise exception 'Animal introuvable.'; end if;
  return a;
end; $$;

revoke execute on function public._rf_species()               from anon, public;
revoke execute on function public._rf_resolve(uuid, boolean)  from anon, public, authenticated;
revoke execute on function public.rf_start(text, text)        from anon, public;
revoke execute on function public.rf_tick()                   from anon, public;
revoke execute on function public.rf_vote(uuid, text)         from anon, public;
revoke execute on function public.rf_name(uuid, text)         from anon, public;
grant  execute on function public.rf_start(text, text)        to authenticated;
grant  execute on function public.rf_tick()                   to authenticated;
grant  execute on function public.rf_vote(uuid, text)         to authenticated;
grant  execute on function public.rf_name(uuid, text)         to authenticated;
