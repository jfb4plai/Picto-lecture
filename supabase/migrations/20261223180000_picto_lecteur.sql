-- Lecteur pas à pas : copies publiées des lignes du temps, et leurs sons.
create table if not exists public.picto_publications (
  code text primary key check (code ~ '^[a-z2-9]{16}$'),
  ligne_id uuid not null unique references public.picto_lignes(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null check (pg_column_size(data) <= 100000),
  source text not null check (char_length(source) <= 100000),
  files text[] not null,
  published_at timestamptz not null default now()
);
alter table public.picto_publications enable row level security;

create policy "picto_publications_les_miennes" on public.picto_publications
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.picto_lignes l where l.id = ligne_id and l.user_id = (select auth.uid())));

revoke all on public.picto_publications from anon, authenticated;
grant select, insert, update, delete on public.picto_publications to authenticated, service_role;

-- Seule lecture sans compte : la copie d'un code connu. Impossible de lister.
create or replace function public.picto_lire(p_code text) returns jsonb
  language sql stable security definer set search_path = ''
  as $$ select data from public.picto_publications where code = p_code $$;
revoke all on function public.picto_lire(text) from public;
grant execute on function public.picto_lire(text) to anon, authenticated;

-- Sons : lisibles par leur adresse, écrits et retirés par leur seul propriétaire (dossier à son identifiant).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('picto-sons', 'picto-sons', true, 1048576, array['audio/wav', 'audio/mpeg'])
on conflict (id) do nothing;

create policy "picto_sons_les_miens" on storage.objects
  for all to authenticated
  using (bucket_id = 'picto-sons' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'picto-sons' and (storage.foldername(name))[1] = (select auth.uid())::text);
