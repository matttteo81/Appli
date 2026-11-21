-- =====================================================================
-- Batch 28 : « Envoyer à Fil » 🎧
-- =====================================================================
-- Depuis Spotify, Apple Music, Deezer, YouTube Music… on touche
-- « Partager » → « Fil » : le morceau arrive chez ta moitié (carte
-- « Ce que j'écoute » de la Playlist + widget musique + notification).
--
-- À coller dans Supabase → SQL Editor → Run.
-- =====================================================================

create table if not exists public.shared_songs (
  id         uuid primary key default gen_random_uuid(),
  couple_id  uuid not null references public.couples(id) on delete cascade,
  author_id  uuid not null references public.profiles(id) on delete cascade,
  url        text not null,
  title      text,
  artist     text,
  art_url    text,
  service    text,           -- spotify, apple, deezer, youtube, autre
  note       text,           -- petit mot facultatif
  created_at timestamptz not null default now()
);
create index if not exists shared_songs_couple_idx
  on public.shared_songs(couple_id, created_at desc);

alter table public.shared_songs enable row level security;

drop policy if exists shared_songs_read on public.shared_songs;
create policy shared_songs_read on public.shared_songs
  for select to authenticated
  using (couple_id = public.current_couple_id());

drop policy if exists shared_songs_delete on public.shared_songs;
create policy shared_songs_delete on public.shared_songs
  for delete to authenticated
  using (author_id = auth.uid());
-- (l'ajout passe par la fonction serveur widget-feed, qui lit le lien)

do $$
begin
  begin
    execute 'alter publication supabase_realtime add table public.shared_songs';
  exception when duplicate_object then null; end;
end $$;
