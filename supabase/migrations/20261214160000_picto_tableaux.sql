-- Tableaux de langage assisté enregistrés : chacun ne voit et ne modifie que les siens.
create table if not exists public.picto_tableaux (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  data jsonb not null check (pg_column_size(data) <= 200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.picto_tableaux enable row level security;

create index if not exists picto_tableaux_user on public.picto_tableaux (user_id, updated_at desc);

create policy "picto_tableaux_les_miens" on public.picto_tableaux
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.picto_tableaux from anon, authenticated;
grant select, insert, update, delete on public.picto_tableaux to authenticated, service_role;
