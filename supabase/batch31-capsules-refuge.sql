-- =====================================================================
-- Batch 31 : « Petits mots » et « Capsules » ne font plus qu'un 🔒
-- =====================================================================
-- Tout passe par la table love_notes, affichée sous le nom « Capsules » :
-- - un mot (et/ou une photo), ouvrable tout de suite ou scellé jusqu'à une date ;
-- - les anciennes capsules y sont recopiées (une seule fois, même si on
--   relance ce script). La table capsules est gardée telle quelle, par sécurité.
--
-- À coller dans Supabase → SQL Editor → Run.
-- =====================================================================

alter table public.love_notes add column if not exists image_path text;
alter table public.love_notes add column if not exists capsule_id uuid;
create unique index if not exists love_notes_capsule_id_key on public.love_notes(capsule_id);

-- Un mot peut maintenant n'être qu'une photo.
alter table public.love_notes alter column body set default '';

insert into public.love_notes (couple_id, author_id, to_id, body, image_path, reveal_at, opened, created_at, capsule_id)
select
  c.couple_id,
  c.author_id,
  (select p.id from public.profiles p
     where p.couple_id = c.couple_id and p.id is distinct from c.author_id
     limit 1),
  coalesce(c.message, ''),
  c.image_path,
  -- Les capsules s'ouvraient le matin du jour choisi.
  (c.open_date::timestamp + interval '9 hours') at time zone 'Europe/Paris',
  false,
  c.created_at,
  c.id
from public.capsules c
on conflict (capsule_id) do nothing;


-- =====================================================================
-- Refuge : le bonheur des animaux 🥕🤲
-- =====================================================================
-- Chaque animal a un bonheur (0 à 100) qui baisse doucement avec le temps
-- (1 point toutes les 90 min). On le remonte en le nourrissant (+30, une
-- fois toutes les 6 h par personne) ou en le câlinant (+12, une fois par
-- heure par personne). Si l'autre s'en est aussi occupé·e dans les
-- dernières 24 h : +10 de bonus « à deux ».

alter table public.refuge_animals add column if not exists happiness    integer     not null default 80;
alter table public.refuge_animals add column if not exists happiness_at timestamptz not null default now();
alter table public.refuge_animals add column if not exists care         jsonb       not null default '{}'::jsonb;

create or replace function public.rf_care(p_animal uuid, p_kind text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a public.refuge_animals;
  me text := auth.uid()::text;
  cur int;
  v_last timestamptz;
  cooldown interval;
  gain int;
  together boolean := false;
  other_key text;
  other_last timestamptz;
begin
  if p_kind not in ('feed', 'pet') then raise exception 'Soin inconnu.'; end if;
  select * into a from public.refuge_animals
    where id = p_animal and couple_id = public.current_couple_id() for update;
  if a.id is null then raise exception 'Animal introuvable.'; end if;

  cur := greatest(0, a.happiness - floor(extract(epoch from now() - a.happiness_at) / 5400)::int);
  v_last := (a.care -> me ->> p_kind)::timestamptz;
  cooldown := case when p_kind = 'feed' then interval '6 hours' else interval '1 hour' end;
  if v_last is not null and now() < v_last + cooldown then
    return jsonb_build_object('ok', false, 'reason', 'cooldown', 'next_at', v_last + cooldown,
                              'animal', to_jsonb(a) || jsonb_build_object('happiness', cur, 'happiness_at', now()));
  end if;

  gain := case when p_kind = 'feed' then 30 else 12 end;
  for other_key in select key from jsonb_each(a.care) where key <> me loop
    other_last := greatest((a.care -> other_key ->> 'feed')::timestamptz, (a.care -> other_key ->> 'pet')::timestamptz);
    if other_last is not null and other_last > now() - interval '24 hours' then together := true; end if;
  end loop;
  if together then gain := gain + 10; end if;

  update public.refuge_animals
    set happiness = least(100, cur + gain),
        happiness_at = now(),
        care = jsonb_set(care, array[me], coalesce(care -> me, '{}'::jsonb) || jsonb_build_object(p_kind, now()))
    where id = a.id
    returning * into a;

  return jsonb_build_object('ok', true, 'gain', gain, 'together', together, 'animal', to_jsonb(a));
end; $$;

revoke execute on function public.rf_care(uuid, text) from anon, public;
grant  execute on function public.rf_care(uuid, text) to authenticated;
