-- Wasserquellen: Sterne, Trinkbarkeit, Erfahrungsberichte und Fotos von Mitgliedern
-- Sofort sichtbar; Verfasser und Admin können löschen. Quellen selbst bleiben unangetastet.

create table if not exists public.water_reviews (
  id uuid primary key default gen_random_uuid(),
  osm_id text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  autor text not null default 'Mitglied',
  sterne smallint not null check (sterne between 1 and 5),
  trinkbar text not null check (trinkbar in ('gut','nicht','ungetestet')),
  schild_kein_trinkwasser boolean not null default false,
  bericht text check (bericht is null or char_length(bericht) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (osm_id, user_id)
);
comment on table public.water_reviews is 'Bewertungen von Wasserquellen, eine pro Person und Quelle. Bewusst ohne Fremdschlüssel auf water_sources, damit ein Neuimport keine Bewertungen mitreißt.';

create table if not exists public.water_photos (
  id uuid primary key default gen_random_uuid(),
  osm_id text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  autor text not null default 'Mitglied',
  pfad text not null unique check (split_part(pfad, '/', 1) = user_id::text),
  created_at timestamptz not null default now()
);
create index if not exists water_photos_osm_idx on public.water_photos (osm_id);

-- Verfasser, Vorname und Zeit setzt die Datenbank, nicht der Browser.
-- Nur der Vorname, weil Personenprofile für andere nicht lesbar sind.
create or replace function public.water_beitrag_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.created_at := now();
    if not exists (select 1 from public.water_sources w where w.osm_id = new.osm_id) then
      raise exception 'Wasserquelle nicht gefunden';
    end if;
    if tg_table_name = 'water_photos'
       and (select count(*) from public.water_photos p where p.osm_id = new.osm_id and p.user_id = new.user_id) >= 6 then
      raise exception 'Höchstens 6 Fotos pro Person und Quelle';
    end if;
  else
    new.id := old.id; new.osm_id := old.osm_id; new.user_id := old.user_id; new.created_at := old.created_at;
  end if;
  new.autor := coalesce((select nullif(split_part(btrim(p.name), ' ', 1), '') from public.profiles p where p.id = new.user_id), 'Mitglied');
  if tg_table_name = 'water_reviews' then new.updated_at := now(); end if;
  return new;
end $$;
revoke all on function public.water_beitrag_guard() from public, anon, authenticated;

create or replace trigger water_reviews_guard before insert or update on public.water_reviews
  for each row execute function public.water_beitrag_guard();
create or replace trigger water_photos_guard before insert on public.water_photos
  for each row execute function public.water_beitrag_guard();

alter table public.water_reviews enable row level security;
alter table public.water_photos enable row level security;
revoke all on public.water_reviews, public.water_photos from anon, authenticated;
grant select, insert, update, delete on public.water_reviews to authenticated;
grant select, insert, delete on public.water_photos to authenticated;

create policy water_reviews_select on public.water_reviews for select to authenticated using (true);
create policy water_reviews_insert on public.water_reviews for insert to authenticated
  with check (user_id = (select auth.uid()) and ((select public.is_early_access()) or (select public.is_admin())));
create policy water_reviews_update on public.water_reviews for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy water_reviews_delete on public.water_reviews for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy water_photos_select on public.water_photos for select to authenticated using (true);
create policy water_photos_insert on public.water_photos for insert to authenticated
  with check (user_id = (select auth.uid()) and ((select public.is_early_access()) or (select public.is_admin())));
create policy water_photos_delete on public.water_photos for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- Fotos liegen nicht öffentlich: Abruf nur angemeldet über zeitlich begrenzte Adressen
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wasser-fotos', 'wasser-fotos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy wasser_fotos_select on storage.objects for select to authenticated
  using (bucket_id = 'wasser-fotos');
create policy wasser_fotos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'wasser-fotos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and ((select public.is_early_access()) or (select public.is_admin())));
create policy wasser_fotos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'wasser-fotos' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));
