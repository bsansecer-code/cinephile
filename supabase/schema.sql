-- Cinephile Datenbank v1
create table if not exists public.gesehen (
  user_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tmdb_id  integer not null,
  typ      text not null check (typ in ('film','serie')),
  titel    text not null check (char_length(titel) <= 300),
  jahr     text check (char_length(jahr) <= 10),
  poster   text check (char_length(poster) <= 200),
  sterne   smallint check (sterne between 1 and 5),
  notiz    text check (char_length(notiz) <= 5000),
  datum    timestamptz not null default now(),
  primary key (user_id, typ, tmdb_id)
);
create table if not exists public.merkliste (
  user_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tmdb_id  integer not null,
  typ      text not null check (typ in ('film','serie')),
  titel    text not null check (char_length(titel) <= 300),
  jahr     text check (char_length(jahr) <= 10),
  poster   text check (char_length(poster) <= 200),
  datum    timestamptz not null default now(),
  primary key (user_id, typ, tmdb_id)
);
alter table public.gesehen enable row level security;
alter table public.merkliste enable row level security;
drop policy if exists "nur eigene" on public.gesehen;
drop policy if exists "nur eigene" on public.merkliste;
create policy "nur eigene" on public.gesehen for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "nur eigene" on public.merkliste for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.gesehen, public.merkliste from anon;
grant select, insert, update, delete on public.gesehen, public.merkliste to authenticated;
-- Profil: Land und eigene Streaming-Abos
create table if not exists public.profil (
  user_id  uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  land     text not null default 'CH' check (land ~ '^[A-Z]{2}$'),
  dienste  integer[] not null default '{}' check (cardinality(dienste) <= 50),
  geaendert timestamptz not null default now()
);
alter table public.profil enable row level security;
drop policy if exists "nur eigene" on public.profil;
create policy "nur eigene" on public.profil for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.profil from anon;
grant select, insert, update, delete on public.profil to authenticated;
