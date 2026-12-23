-- Catégorie des images de la banque Consignes (rangement dans la ligne du temps).
alter table public.picto_images add column if not exists category text check (char_length(category) <= 60);

-- Lignes du temps enregistrées : chacun ne voit et ne modifie que les siennes.
create table if not exists public.picto_lignes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  data jsonb not null check (pg_column_size(data) <= 200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.picto_lignes enable row level security;

create index if not exists picto_lignes_user on public.picto_lignes (user_id, updated_at desc);

create policy "picto_lignes_les_miennes" on public.picto_lignes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.picto_lignes from anon, authenticated;
grant select, insert, update, delete on public.picto_lignes to authenticated, service_role;
