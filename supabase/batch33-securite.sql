-- =====================================================================
-- Batch 33 : sécurité avant l'App Store 🔒
-- =====================================================================
-- À coller dans Supabase → SQL Editor → Run. Peut être relancé sans risque.
--
-- 1. Plus personne ne peut se rattacher lui-même au couple d'un autre.
-- 2. Les vocaux et GIF ne peuvent plus être listés par un inconnu.
-- 3. Codes d'invitation : essais limités, tirage plus sûr.
-- 4. « Quitter le couple » et suppression de compte complète.
-- 5. Position automatique désactivée par défaut pour les NOUVEAUX comptes.
-- Aucune donnée existante n'est modifiée.
-- =====================================================================

begin;

-- 1) couple_id et invite_code : seulement via les fonctions du serveur ------
-- (dans une fonction « security definer », current_user n'est plus
--  « authenticated » : create_couple, join_couple_by_code… passent.)
create or replace function public._fil_guard_profile()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if new.couple_id is not null then
        raise exception 'couple_id ne peut pas être modifié directement.' using errcode = '42501';
      end if;
    elsif new.couple_id is distinct from old.couple_id then
      raise exception 'couple_id ne peut pas être modifié directement.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists fil_guard_profile on public.profiles;
create trigger fil_guard_profile before insert or update on public.profiles
  for each row execute function public._fil_guard_profile();

create or replace function public._fil_guard_couple()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated')
     and (new.id is distinct from old.id or new.invite_code is distinct from old.invite_code) then
    raise exception 'Le code du couple ne peut pas être modifié directement.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists fil_guard_couple on public.couples;
create trigger fil_guard_couple before update on public.couples
  for each row execute function public._fil_guard_couple();

-- 2) Vocaux et GIF : lecture et liste réservées au couple -------------------
drop policy if exists voice_storage_select on storage.objects;
create policy voice_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'voice' and (storage.foldername(name))[1] = (public.current_couple_id())::text);

drop policy if exists gifs_storage_select on storage.objects;
create policy gifs_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'gifs' and (storage.foldername(name))[1] = (public.current_couple_id())::text);

-- 3) Codes d'invitation -----------------------------------------------------
create table if not exists public.join_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists join_attempts_user_at on public.join_attempts (user_id, at);
alter table public.join_attempts enable row level security;
revoke all on public.join_attempts from anon, authenticated;

create or replace function public._fil_new_code()
returns text language plpgsql volatile set search_path = public as $$
declare b bytea; code text;
begin
  loop
    b := uuid_send(gen_random_uuid());
    code := '';
    for i in 0..5 loop
      code := code || substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + get_byte(b, i) % 31, 1);
    end loop;
    exit when not exists (select 1 from public.couples where invite_code = code);
  end loop;
  return code;
end $$;

create or replace function public.create_couple()
returns public.couples language plpgsql security definer set search_path = public as $$
declare new_couple public.couples;
begin
  if auth.uid() is null then raise exception 'Non authentifié.'; end if;
  if (select couple_id from public.profiles where id = auth.uid() for update) is not null then
    raise exception 'Tu fais déjà partie d''un couple.';
  end if;
  insert into public.couples (invite_code) values (public._fil_new_code()) returning * into new_couple;
  update public.profiles set couple_id = new_couple.id, updated_at = now() where id = auth.uid();
  insert into public.pets (couple_id) values (new_couple.id) on conflict (couple_id) do nothing;
  return new_couple;
end $$;

-- Code inconnu → renvoie NULL (une erreur annulerait le comptage des essais).
create or replace function public.join_couple_by_code(p_code text)
returns public.couples language plpgsql security definer set search_path = public as $$
declare target public.couples; n int;
begin
  if auth.uid() is null then raise exception 'Non authentifié.'; end if;
  if (select couple_id from public.profiles where id = auth.uid() for update) is not null then
    raise exception 'Tu fais déjà partie d''un couple.';
  end if;
  delete from public.join_attempts where at < now() - interval '1 day';
  select count(*) into n from public.join_attempts
    where user_id = auth.uid() and at > now() - interval '1 hour';
  if n >= 10 then
    raise exception 'Trop d''essais. Réessaie dans une heure.';
  end if;
  select * into target from public.couples where invite_code = upper(trim(p_code)) for update;
  if not found then
    insert into public.join_attempts (user_id) values (auth.uid());
    return null;
  end if;
  select count(*) into n from public.profiles where couple_id = target.id;
  if n >= 2 then raise exception 'Ce couple est déjà complet.'; end if;
  update public.profiles set couple_id = target.id, updated_at = now() where id = auth.uid();
  return target;
end $$;

-- Série 🔥 : seulement pour SON couple.
create or replace function public.touch_streak(p_couple uuid)
returns public.couples language plpgsql security definer set search_path = public as $$
declare c public.couples; members int; present_today int;
begin
  if p_couple is null or p_couple is distinct from public.current_couple_id() then
    return null;
  end if;
  insert into public.couple_presence (couple_id, profile_id, day)
  values (p_couple, auth.uid(), current_date) on conflict do nothing;
  select * into c from public.couples where id = p_couple;
  select count(*) into members from public.profiles where couple_id = p_couple;
  select count(*) into present_today from public.couple_presence
    where couple_id = p_couple and day = current_date;
  if members >= 2 and present_today >= 2
     and (c.streak_last is null or c.streak_last < current_date) then
    update public.couples
      set streak_count = case when c.streak_last = current_date - 1 then c.streak_count + 1 else 1 end,
          streak_last  = current_date
    where id = p_couple returning * into c;
  end if;
  return c;
end $$;

-- 4) Quitter le couple / effacer ses données --------------------------------
-- Appelée par la fonction serveur « account » (qui retire ensuite les fichiers)
-- et par delete_my_account. Renvoie les fichiers à supprimer.
--   p_erase = false : on quitte ; ce qu'on a partagé reste chez l'autre.
--   p_erase = true  : on efface aussi tout ce qu'on a ajouté.
-- S'il ne reste plus personne, l'espace du couple est effacé.
-- Sinon le code d'invitation change : l'ancien ne permet plus d'entrer.
create or replace function public._fil_leave(p_user uuid, p_erase boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c uuid; others int; files text[] := '{}'; media text[] := '{}';
begin
  select couple_id into c from public.profiles where id = p_user;
  -- Verrou sur le couple : deux départs simultanés ne se croisent pas.
  perform 1 from public.couples where id = c for update;

  if p_erase then
    select coalesce(array_agg(distinct p), '{}') into files from (
      select storage_path p from public.photos where author_id = p_user
      union select image_path from public.love_notes where author_id = p_user
      union select image_path from public.capsules where author_id = p_user
      union select photo_path from public.memories where author_id = p_user
      union select avatar_path from public.profiles where id = p_user
      union select widget_photo_path from public.profiles where id = p_user
    ) s where p is not null;
    select coalesce(array_agg(distinct u), '{}') into media from (
      select audio_url u from public.nudges where from_id = p_user
      union select url from public.saved_gifs where author_id = p_user
      union select image_url from public.messages where author_id = p_user and image_url like 'http%'
    ) s where u is not null;

    delete from public.love_notes where author_id = p_user;
    delete from public.capsules where author_id = p_user;
    delete from public.memories where author_id = p_user;
    delete from public.events where author_id = p_user;
    delete from public.wishes where author_id = p_user;
    delete from public.reunion_tasks where author_id = p_user;
    delete from public.drawing_strokes where author_id = p_user;
    delete from public.saved_gifs where author_id = p_user;
    delete from public.feedback where author_id = p_user;
  end if;

  update public.profiles
    set couple_id = null, widget_photo_path = null, avatar_path = null, updated_at = now()
    where id = p_user;
  delete from public.refuge_avatars where user_id = p_user;

  if c is null then
    return jsonb_build_object('couple_id', null, 'last', false, 'files', files, 'media', media);
  end if;

  select count(*) into others from public.profiles where couple_id = c;
  if others = 0 then
    delete from public.couples where id = c;
  else
    update public.couples set invite_code = public._fil_new_code() where id = c;
  end if;
  return jsonb_build_object('couple_id', c, 'last', others = 0, 'files', files, 'media', media);
end $$;

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Non authentifié.'; end if;
  perform public._fil_leave(uid, true);
  delete from auth.users where id = uid;
end $$;

-- 5) Position automatique : il faut l'activer soi-même (nouveaux comptes) ----
alter table public.profiles alter column auto_location set default false;

-- 6) Droits ----------------------------------------------------------------
revoke execute on function public._fil_leave(uuid, boolean) from public, anon, authenticated;
grant  execute on function public._fil_leave(uuid, boolean) to service_role;
revoke execute on function public._fil_new_code() from public, anon, authenticated;
revoke execute on function public._fil_guard_profile() from public, anon, authenticated;
revoke execute on function public._fil_guard_couple() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public._rf_earn_trigger() from public, anon, authenticated;
revoke execute on function public.create_couple() from public, anon;
grant  execute on function public.create_couple() to authenticated;
revoke execute on function public.join_couple_by_code(text) from public, anon;
grant  execute on function public.join_couple_by_code(text) to authenticated;
revoke execute on function public.touch_streak(uuid) from public, anon;
grant  execute on function public.touch_streak(uuid) to authenticated;
revoke execute on function public.delete_my_account() from public, anon;
grant  execute on function public.delete_my_account() to authenticated;

create index if not exists profiles_couple_id_idx on public.profiles (couple_id);

commit;
