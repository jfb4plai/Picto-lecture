/*
  Banque « Consignes » partagée.
  - Tout utilisateur connecté la consulte.
  - Seuls les comptes inscrits dans picto_admins ajoutent ou retirent des images.
  - Les admins se désignent uniquement depuis l'éditeur SQL (voir supabase/admin/).
*/

create table if not exists public.picto_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.picto_admins enable row level security;

-- Chacun ne voit que sa propre ligne. Aucune règle d'écriture : l'app ne peut pas nommer d'admin.
create policy "picto_admins_lecture_de_soi" on public.picto_admins
  for select to authenticated using (user_id = (select auth.uid()));

create table if not exists public.picto_images (
  id uuid primary key default gen_random_uuid(),
  word text not null check (char_length(word) between 1 and 80),
  key text not null unique,
  path text not null,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.picto_images enable row level security;

create policy "picto_images_lecture" on public.picto_images
  for select to authenticated using (true);
create policy "picto_images_ajout_admin" on public.picto_images
  for insert to authenticated
  with check (exists (select 1 from public.picto_admins a where a.user_id = (select auth.uid())));
create policy "picto_images_modification_admin" on public.picto_images
  for update to authenticated
  using (exists (select 1 from public.picto_admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.picto_admins a where a.user_id = (select auth.uid())));
create policy "picto_images_retrait_admin" on public.picto_images
  for delete to authenticated
  using (exists (select 1 from public.picto_admins a where a.user_id = (select auth.uid())));

revoke all on public.picto_admins, public.picto_images from anon, authenticated;
grant select on public.picto_admins to authenticated;
grant select, insert, update, delete on public.picto_images to authenticated;
grant select, insert, update, delete on public.picto_admins, public.picto_images to service_role;

-- Fichiers : lisibles par leur adresse (nécessaire à l'impression), PNG de 2 Mo au plus.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('picto-consignes', 'picto-consignes', true, 2097152, array['image/png'])
on conflict (id) do nothing;

create policy "picto_fichiers_admin" on storage.objects
  for all to authenticated
  using (bucket_id = 'picto-consignes'
    and exists (select 1 from public.picto_admins a where a.user_id = (select auth.uid())))
  with check (bucket_id = 'picto-consignes'
    and exists (select 1 from public.picto_admins a where a.user_id = (select auth.uid())));
