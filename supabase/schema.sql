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
-- ============ Cinephile Datenbank v2 (Phase 2–4) ============

-- 📖 Tagebuch & Statistik
alter table public.gesehen
  add column if not exists gesehen_am date,
  add column if not exists spoiler boolean not null default false,
  add column if not exists laufzeit integer check (laufzeit between 0 and 100000),
  add column if not exists genres text[] check (cardinality(genres) <= 20);

-- 👤 Öffentliches Nutzerprofil
create table if not exists public.nutzer (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  name        text not null unique check (name ~ '^[a-z0-9_]{3,20}$'),
  anzeigename text check (char_length(anzeigename) <= 40),
  privat      boolean not null default false,
  erstellt    timestamptz not null default now()
);
alter table public.nutzer enable row level security;
drop policy if exists "alle lesen" on public.nutzer;
drop policy if exists "eigenes schreiben" on public.nutzer;
create policy "alle lesen" on public.nutzer for select to authenticated using (true);
create policy "eigenes schreiben" on public.nutzer for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Hilfsfunktion: ist dieses Profil öffentlich?
create or replace function public.ist_oeffentlich(u uuid) returns boolean
  language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.nutzer n where n.user_id = u and not n.privat) $$;

-- Gesehenes von öffentlichen Profilen dürfen andere angemeldete Nutzer lesen
drop policy if exists "oeffentlich lesen" on public.gesehen;
create policy "oeffentlich lesen" on public.gesehen for select to authenticated
  using (public.ist_oeffentlich(user_id));

-- 👥 Folgen
create table if not exists public.folgt (
  follower uuid not null default auth.uid() references auth.users(id) on delete cascade,
  gefolgt  uuid not null references auth.users(id) on delete cascade,
  seit     timestamptz not null default now(),
  primary key (follower, gefolgt),
  check (follower <> gefolgt)
);
alter table public.folgt enable row level security;
drop policy if exists "alle lesen" on public.folgt;
drop policy if exists "selbst folgen" on public.folgt;
drop policy if exists "selbst entfolgen" on public.folgt;
create policy "alle lesen" on public.folgt for select to authenticated using (true);
create policy "selbst folgen" on public.folgt for insert to authenticated with check ((select auth.uid()) = follower);
create policy "selbst entfolgen" on public.folgt for delete to authenticated using ((select auth.uid()) = follower);

-- 📚 Eigene Listen
create table if not exists public.listen (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  beschreibung text check (char_length(beschreibung) <= 500),
  oeffentlich  boolean not null default true,
  erstellt     timestamptz not null default now()
);
create table if not exists public.listen_eintraege (
  liste_id     uuid not null references public.listen(id) on delete cascade,
  tmdb_id      integer not null,
  typ          text not null check (typ in ('film','serie')),
  titel        text not null check (char_length(titel) <= 300),
  jahr         text check (char_length(jahr) <= 10),
  poster       text check (char_length(poster) <= 200),
  hinzugefuegt timestamptz not null default now(),
  primary key (liste_id, typ, tmdb_id)
);
alter table public.listen enable row level security;
alter table public.listen_eintraege enable row level security;
create or replace function public.liste_sichtbar(l uuid) returns boolean
  language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.listen x where x.id = l and
     (x.user_id = auth.uid() or (x.oeffentlich and public.ist_oeffentlich(x.user_id)))) $$;
create or replace function public.liste_eigene(l uuid) returns boolean
  language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.listen x where x.id = l and x.user_id = auth.uid()) $$;
drop policy if exists "lesen" on public.listen;
drop policy if exists "eigene schreiben" on public.listen;
create policy "lesen" on public.listen for select to authenticated using (public.liste_sichtbar(id));
create policy "eigene schreiben" on public.listen for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "lesen" on public.listen_eintraege;
drop policy if exists "eigene schreiben" on public.listen_eintraege;
create policy "lesen" on public.listen_eintraege for select to authenticated using (public.liste_sichtbar(liste_id));
create policy "eigene schreiben" on public.listen_eintraege for all to authenticated
  using (public.liste_eigene(liste_id)) with check (public.liste_eigene(liste_id));

-- 📺 Serien-Fortschritt
create table if not exists public.fortschritt (
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tmdb_id          integer not null,
  titel            text not null check (char_length(titel) <= 300),
  poster           text check (char_length(poster) <= 200),
  staffeln_gesehen integer not null default 0 check (staffeln_gesehen between 0 and 500),
  aktualisiert     timestamptz not null default now(),
  primary key (user_id, tmdb_id)
);
alter table public.fortschritt enable row level security;
drop policy if exists "nur eigene" on public.fortschritt;
create policy "nur eigene" on public.fortschritt for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 🎉 Gemeinsam wischen
create table if not exists public.runden (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  erstellt_von uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kategorie   text not null default 'beliebt' check (char_length(kategorie) <= 20),
  land        text not null default 'CH' check (land ~ '^[A-Z]{2}$'),
  dienste     integer[] not null default '{}' check (cardinality(dienste) <= 50),
  erstellt    timestamptz not null default now()
);
create table if not exists public.runden_mitglieder (
  runde_id    uuid not null references public.runden(id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  beigetreten timestamptz not null default now(),
  primary key (runde_id, user_id)
);
create table if not exists public.runden_stimmen (
  runde_id uuid not null references public.runden(id) on delete cascade,
  user_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tmdb_id  integer not null,
  typ      text not null check (typ in ('film','serie')),
  titel    text not null check (char_length(titel) <= 300),
  jahr     text check (char_length(jahr) <= 10),
  poster   text check (char_length(poster) <= 200),
  ja       boolean not null,
  primary key (runde_id, user_id, typ, tmdb_id)
);
alter table public.runden enable row level security;
alter table public.runden_mitglieder enable row level security;
alter table public.runden_stimmen enable row level security;
create or replace function public.ist_mitglied(r uuid) returns boolean
  language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.runden_mitglieder m where m.runde_id = r and m.user_id = auth.uid()) $$;
drop policy if exists "mitglieder lesen" on public.runden;
create policy "mitglieder lesen" on public.runden for select to authenticated using (public.ist_mitglied(id));
drop policy if exists "mitglieder lesen" on public.runden_mitglieder;
drop policy if exists "selbst verlassen" on public.runden_mitglieder;
create policy "mitglieder lesen" on public.runden_mitglieder for select to authenticated using (public.ist_mitglied(runde_id));
create policy "selbst verlassen" on public.runden_mitglieder for delete to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "mitglieder lesen" on public.runden_stimmen;
drop policy if exists "selbst abstimmen" on public.runden_stimmen;
drop policy if exists "selbst aendern" on public.runden_stimmen;
create policy "mitglieder lesen" on public.runden_stimmen for select to authenticated using (public.ist_mitglied(runde_id));
create policy "selbst abstimmen" on public.runden_stimmen for insert to authenticated
  with check ((select auth.uid()) = user_id and public.ist_mitglied(runde_id));
create policy "selbst aendern" on public.runden_stimmen for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id and public.ist_mitglied(runde_id));

-- Runde erstellen (mit zufälligem 6-stelligem Code) und beitreten
create or replace function public.runde_erstellen(p_kategorie text, p_land text, p_dienste integer[])
  returns public.runden language plpgsql security definer set search_path = '' as
$$
declare r public.runden; versuch int := 0;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  loop
    begin
      insert into public.runden (code, erstellt_von, kategorie, land, dienste)
      values (upper(substr(translate(encode(extensions.gen_random_bytes(8), 'base64'), '+/=0O1I', ''), 1, 6)),
              auth.uid(), coalesce(p_kategorie, 'beliebt'), coalesce(p_land, 'CH'), coalesce(p_dienste, '{}'))
      returning * into r;
      exit;
    exception when unique_violation or check_violation then
      versuch := versuch + 1;
      if versuch > 10 then raise; end if;
    end;
  end loop;
  insert into public.runden_mitglieder (runde_id, user_id) values (r.id, auth.uid());
  return r;
end $$;

create or replace function public.runde_beitreten(p_code text)
  returns public.runden language plpgsql security definer set search_path = '' as
$$
declare r public.runden;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  select * into r from public.runden where code = upper(trim(p_code)) and erstellt > now() - interval '7 days';
  if r.id is null then raise exception 'Code nicht gefunden'; end if;
  if (select count(*) from public.runden_mitglieder where runde_id = r.id) >= 12 then raise exception 'Runde ist voll'; end if;
  insert into public.runden_mitglieder (runde_id, user_id) values (r.id, auth.uid()) on conflict do nothing;
  return r;
end $$;

-- 🗑️ Konto löschen (Datenschutz): löscht das Konto und alle Daten
create or replace function public.konto_loeschen() returns void
  language plpgsql security definer set search_path = '' as
$$ begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- Rechte: nur angemeldete Nutzer
revoke all on public.nutzer, public.folgt, public.listen, public.listen_eintraege, public.fortschritt,
  public.runden, public.runden_mitglieder, public.runden_stimmen from anon;
grant select, insert, update, delete on public.nutzer, public.folgt, public.listen, public.listen_eintraege,
  public.fortschritt, public.runden_mitglieder, public.runden_stimmen to authenticated;
grant select on public.runden to authenticated;
revoke execute on function public.ist_oeffentlich(uuid), public.liste_sichtbar(uuid), public.liste_eigene(uuid),
  public.ist_mitglied(uuid), public.runde_erstellen(text, text, integer[]), public.runde_beitreten(text),
  public.konto_loeschen() from public, anon;
grant execute on function public.ist_oeffentlich(uuid), public.liste_sichtbar(uuid), public.liste_eigene(uuid),
  public.ist_mitglied(uuid), public.runde_erstellen(text, text, integer[]), public.runde_beitreten(text),
  public.konto_loeschen() to authenticated;
-- Hilfsfunktionen in ein nicht-öffentliches Schema verschieben (nicht über die API aufrufbar)
create schema if not exists privat;
revoke all on schema privat from public, anon;
grant usage on schema privat to authenticated;
alter function public.ist_oeffentlich(uuid) set schema privat;
alter function public.liste_sichtbar(uuid) set schema privat;
alter function public.liste_eigene(uuid) set schema privat;
alter function public.ist_mitglied(uuid) set schema privat;
create or replace function privat.liste_sichtbar(l uuid) returns boolean
  language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.listen x where x.id = l and
     (x.user_id = auth.uid() or (x.oeffentlich and privat.ist_oeffentlich(x.user_id)))) $$;
revoke execute on all functions in schema privat from public, anon;
grant execute on all functions in schema privat to authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
-- ============ Cinephile Datenbank v3: halbe Sterne & "Nicht für mich" ============
alter table public.gesehen drop constraint if exists gesehen_sterne_check;
alter table public.gesehen alter column sterne type numeric(2,1);
alter table public.gesehen add constraint gesehen_sterne_check
  check (sterne between 0.5 and 5 and sterne * 2 = floor(sterne * 2));

create table if not exists public.ausgeblendet (
  user_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tmdb_id  integer not null,
  typ      text not null check (typ in ('film','serie')),
  datum    timestamptz not null default now(),
  primary key (user_id, typ, tmdb_id)
);
alter table public.ausgeblendet enable row level security;
drop policy if exists "nur eigene" on public.ausgeblendet;
create policy "nur eigene" on public.ausgeblendet for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.ausgeblendet from anon;
grant select, insert, update, delete on public.ausgeblendet to authenticated;


-- 🔒 Schritt 1 «Stabil & sicher»: privat als Standard, privat = nur Leute, denen ich folge, sehen mich
alter table public.nutzer alter column privat set default true;
create or replace function privat.ist_oeffentlich(u uuid) returns boolean
  language sql stable security definer set search_path = '' as
$$ select u = auth.uid()
     or exists (select 1 from public.nutzer n where n.user_id = u and not n.privat)
     or exists (select 1 from public.folgt f where f.follower = u and f.gefolgt = auth.uid()) $$;
revoke execute on function privat.ist_oeffentlich(uuid) from public, anon;
grant execute on function privat.ist_oeffentlich(uuid) to authenticated;
-- Indizes für Fremdschlüssel (schneller bei vielen Nutzern)
create index if not exists folgt_gefolgt_idx on public.folgt (gefolgt);
create index if not exists listen_user_idx on public.listen (user_id);
create index if not exists runden_erstellt_von_idx on public.runden (erstellt_von);
create index if not exists runden_mitglieder_user_idx on public.runden_mitglieder (user_id);
create index if not exists runden_stimmen_user_idx on public.runden_stimmen (user_id);

-- ❤️ Likes & 💬 Kommentare zu Bewertungen/Reviews (Zeilen in «gesehen»)
create or replace function privat.hat_namen() returns boolean
  language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.nutzer n where n.user_id = auth.uid()) $$;
revoke execute on function privat.hat_namen() from public, anon;
grant execute on function privat.hat_namen() to authenticated;

create table if not exists public.likes (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ziel_user uuid not null,
  typ text not null,
  tmdb_id integer not null,
  erstellt timestamptz not null default now(),
  primary key (user_id, ziel_user, typ, tmdb_id),
  foreign key (ziel_user, typ, tmdb_id) references public.gesehen (user_id, typ, tmdb_id) on delete cascade
);
create index if not exists likes_ziel_idx on public.likes (ziel_user, typ, tmdb_id);
alter table public.likes enable row level security;
create policy "sichtbar lesen" on public.likes for select to authenticated using (privat.ist_oeffentlich(ziel_user));
create policy "selbst liken" on public.likes for insert to authenticated
  with check ((select auth.uid()) = user_id and privat.hat_namen() and privat.ist_oeffentlich(ziel_user));
create policy "selbst entliken" on public.likes for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.kommentare (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ziel_user uuid not null,
  typ text not null,
  tmdb_id integer not null,
  text text not null check (char_length(trim(text)) between 1 and 1000),
  erstellt timestamptz not null default now(),
  foreign key (ziel_user, typ, tmdb_id) references public.gesehen (user_id, typ, tmdb_id) on delete cascade
);
create index if not exists kommentare_ziel_idx on public.kommentare (ziel_user, typ, tmdb_id);
create index if not exists kommentare_user_idx on public.kommentare (user_id);
alter table public.kommentare enable row level security;
create policy "sichtbar lesen" on public.kommentare for select to authenticated using (privat.ist_oeffentlich(ziel_user));
create policy "selbst kommentieren" on public.kommentare for insert to authenticated
  with check ((select auth.uid()) = user_id and privat.hat_namen() and privat.ist_oeffentlich(ziel_user));
-- Löschen: eigener Kommentar, oder Kommentar unter meiner eigenen Bewertung
create policy "loeschen" on public.kommentare for delete to authenticated
  using ((select auth.uid()) = user_id or (select auth.uid()) = ziel_user);
grant select, insert, delete on public.likes, public.kommentare to authenticated;
revoke all on public.likes, public.kommentare from anon;

-- 🔔 Benachrichtigungen: bis wann habe ich gelesen? (nur für mich sichtbar, Tabelle «profil»)
alter table public.profil add column if not exists gelesen_bis timestamptz not null default now();
create index if not exists likes_ziel_zeit_idx on public.likes (ziel_user, erstellt desc);
create index if not exists kommentare_ziel_zeit_idx on public.kommentare (ziel_user, erstellt desc);

-- 🚫 Blockieren & ⚑ Melden
create table if not exists public.blockiert (
  blocker uuid not null default auth.uid() references auth.users(id) on delete cascade,
  blockiert uuid not null references auth.users(id) on delete cascade,
  seit timestamptz not null default now(),
  primary key (blocker, blockiert),
  check (blocker <> blockiert)
);
create index if not exists blockiert_blockiert_idx on public.blockiert (blockiert);
alter table public.blockiert enable row level security;
-- Nur ich sehe, wen ich blockiert habe (die blockierte Person erfährt es nicht)
create policy "eigene lesen" on public.blockiert for select to authenticated using ((select auth.uid()) = blocker);
create policy "selbst aufheben" on public.blockiert for delete to authenticated using ((select auth.uid()) = blocker);
grant select, delete on public.blockiert to authenticated;
revoke all on public.blockiert from anon;

create or replace function privat.blockiert_zwischen(a uuid, b uuid) returns boolean
  language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.blockiert x where (x.blocker = a and x.blockiert = b) or (x.blocker = b and x.blockiert = a)) $$;
revoke execute on function privat.blockiert_zwischen(uuid, uuid) from public, anon;
grant execute on function privat.blockiert_zwischen(uuid, uuid) to authenticated;

-- Sichtbarkeit: Blockierte sehen sich gegenseitig nicht mehr
create or replace function privat.ist_oeffentlich(u uuid) returns boolean
  language sql stable security definer set search_path = '' as
$$ select u = auth.uid()
     or (not privat.blockiert_zwischen(u, auth.uid()) and (
          exists (select 1 from public.nutzer n where n.user_id = u and not n.privat)
       or exists (select 1 from public.folgt f where f.follower = u and f.gefolgt = auth.uid()))) $$;

drop policy if exists "alle lesen" on public.nutzer;
create policy "alle lesen" on public.nutzer for select to authenticated
  using (not privat.blockiert_zwischen(user_id, (select auth.uid())));
drop policy if exists "selbst folgen" on public.folgt;
create policy "selbst folgen" on public.folgt for insert to authenticated
  with check ((select auth.uid()) = follower and not privat.blockiert_zwischen(gefolgt, (select auth.uid())));
drop policy if exists "sichtbar lesen" on public.likes;
create policy "sichtbar lesen" on public.likes for select to authenticated
  using (privat.ist_oeffentlich(ziel_user) and not privat.blockiert_zwischen(user_id, (select auth.uid())));
drop policy if exists "sichtbar lesen" on public.kommentare;
create policy "sichtbar lesen" on public.kommentare for select to authenticated
  using (privat.ist_oeffentlich(ziel_user) and not privat.blockiert_zwischen(user_id, (select auth.uid())));

-- Blockieren: Sperre setzen + Folgen in beide Richtungen und Reaktionen auf meine Einträge entfernen
create or replace function public.blockieren(p_user uuid) returns void
  language plpgsql security definer set search_path = '' as
$$ begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  if p_user = auth.uid() then raise exception 'Du kannst dich nicht selbst blockieren'; end if;
  insert into public.blockiert (blocker, blockiert) values (auth.uid(), p_user) on conflict do nothing;
  delete from public.folgt where (follower = auth.uid() and gefolgt = p_user) or (follower = p_user and gefolgt = auth.uid());
  delete from public.likes where user_id = p_user and ziel_user = auth.uid();
  delete from public.kommentare where user_id = p_user and ziel_user = auth.uid();
end $$;
revoke execute on function public.blockieren(uuid) from public, anon;
grant execute on function public.blockieren(uuid) to authenticated;

-- Meldungen: nur einreichen, lesen nur im Supabase-Dashboard (Table Editor → meldungen)
create table if not exists public.meldungen (
  id uuid primary key default gen_random_uuid(),
  melder uuid not null default auth.uid() references auth.users(id) on delete cascade,
  gemeldet uuid not null references auth.users(id) on delete cascade,
  kommentar_id uuid references public.kommentare(id) on delete set null,
  kommentar_text text check (char_length(kommentar_text) <= 1000),
  grund text not null check (char_length(trim(grund)) between 1 and 500),
  erstellt timestamptz not null default now(),
  erledigt boolean not null default false
);
create index if not exists meldungen_offen_idx on public.meldungen (erledigt, erstellt desc);
create index if not exists meldungen_melder_idx on public.meldungen (melder);
create index if not exists meldungen_gemeldet_idx on public.meldungen (gemeldet);
create index if not exists meldungen_kommentar_idx on public.meldungen (kommentar_id);
alter table public.meldungen enable row level security;
grant insert on public.meldungen to authenticated;
revoke all on public.meldungen from anon;

-- Meldungen: höchstens 20 pro Tag und Person (Zählung ohne Leserecht auf die Tabelle)
create or replace function privat.meldungen_heute() returns bigint
  language sql stable security definer set search_path = '' as
$$ select count(*) from public.meldungen m where m.melder = auth.uid() and m.erstellt > now() - interval '1 day' $$;
revoke execute on function privat.meldungen_heute() from public, anon;
grant execute on function privat.meldungen_heute() to authenticated;
drop policy if exists "selbst melden" on public.meldungen;
create policy "selbst melden" on public.meldungen for insert to authenticated
  with check ((select auth.uid()) = melder and gemeldet <> (select auth.uid()) and erledigt = false and privat.meldungen_heute() < 20);

-- Namen von Leuten, die ICH blockiert habe, darf ich weiter sehen (für «Blockierung aufheben»)
drop policy if exists "alle lesen" on public.nutzer;
create policy "alle lesen" on public.nutzer for select to authenticated
  using (not privat.blockiert_zwischen(user_id, (select auth.uid()))
         or exists (select 1 from public.blockiert b where b.blocker = (select auth.uid()) and b.blockiert = user_id));

-- 📲 Push-Nachrichten: Geräte-Abos + Auslöser bei Like, Kommentar, neuem Follower
create extension if not exists pg_net;

create table if not exists public.push_abos (
  endpoint text primary key check (char_length(endpoint) <= 1000 and endpoint like 'https://%'),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  vorlagen jsonb not null default '{}' check (pg_column_size(vorlagen) <= 4000),
  erstellt timestamptz not null default now()
);
create index if not exists push_abos_user_idx on public.push_abos (user_id);
alter table public.push_abos enable row level security;
create policy "nur eigene" on public.push_abos for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.push_abos to authenticated;
revoke all on public.push_abos from anon;

-- Ruft die Server-Funktion «push» auf (im Hintergrund, blockiert das Speichern nicht)
create or replace function privat.push_ausloesen() returns trigger
  language plpgsql security definer set search_path = '' as
$$ declare geheim text;
begin
  select decrypted_secret into geheim from vault.decrypted_secrets where name = 'push_geheimnis' limit 1;
  if geheim is null then return new; end if;
  perform net.http_post(
    url := 'https://duhljpuvpaocqpwwtwyf.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-geheimnis', geheim),
    body := jsonb_build_object('tabelle', tg_table_name, 'zeile', to_jsonb(new)),
    timeout_milliseconds := 5000);
  return new;
exception when others then return new;   -- Push darf nie das Speichern verhindern
end $$;
revoke execute on function privat.push_ausloesen() from public, anon, authenticated;

drop trigger if exists push_like on public.likes;
create trigger push_like after insert on public.likes for each row execute function privat.push_ausloesen();
drop trigger if exists push_kommentar on public.kommentare;
create trigger push_kommentar after insert on public.kommentare for each row execute function privat.push_ausloesen();
drop trigger if exists push_folgt on public.folgt;
create trigger push_folgt after insert on public.folgt for each row execute function privat.push_ausloesen();

-- Server-Funktion «push» liest Abos und räumt ungültige auf
grant select, delete on public.push_abos to service_role;
grant select on public.nutzer, public.gesehen to service_role;

-- ============ 🍿 Dienst-Alarm: Merkliste-Titel neu in meinem Abo ============
-- Täglich prüft die Server-Funktion «dienstalarm», welche Merkliste-Titel neu bei meinen Diensten laufen.
alter table public.merkliste add column if not exists alarm_geprueft timestamptz;
alter table public.profil
  add column if not exists alarm_dienste integer[],
  add column if not exists alarm_land text;

create table if not exists public.dienst_alarm (
  user_id uuid not null,
  typ text not null,
  tmdb_id integer not null,
  anbieter_id integer not null,
  anbieter_name text not null check (char_length(anbieter_name) <= 100),
  logo text check (char_length(logo) <= 200),
  still boolean not null default false,    -- true = war schon verfügbar, als der Titel dazukam → keine Nachricht
  seit timestamptz not null default now(),
  primary key (user_id, typ, tmdb_id, anbieter_id),
  foreign key (user_id, typ, tmdb_id) references public.merkliste (user_id, typ, tmdb_id) on delete cascade
);
create index if not exists dienst_alarm_user_idx on public.dienst_alarm (user_id, seit desc);
alter table public.dienst_alarm enable row level security;
drop policy if exists "nur eigene lesen" on public.dienst_alarm;
create policy "nur eigene lesen" on public.dienst_alarm for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.dienst_alarm from anon, authenticated;
grant select on public.dienst_alarm to authenticated;
grant select, insert, delete on public.dienst_alarm to service_role;
grant select, update on public.merkliste, public.profil to service_role;

-- Push nur für echte Neuigkeiten
drop trigger if exists push_dienst on public.dienst_alarm;
create trigger push_dienst after insert on public.dienst_alarm for each row when (not new.still)
  execute function privat.push_ausloesen();

-- Täglicher Lauf (pg_cron → pg_net → Server-Funktion)
create extension if not exists pg_cron;
create or replace function privat.dienstalarm_starten() returns void
  language plpgsql security definer set search_path = '' as
$$ declare geheim text;
begin
  select decrypted_secret into geheim from vault.decrypted_secrets where name = 'push_geheimnis' limit 1;
  if geheim is null then return; end if;
  perform net.http_post(
    url := 'https://duhljpuvpaocqpwwtwyf.supabase.co/functions/v1/dienstalarm',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-geheimnis', geheim),
    body := '{}'::jsonb, timeout_milliseconds := 10000);
end $$;
revoke execute on function privat.dienstalarm_starten() from public, anon, authenticated;
select cron.schedule('dienstalarm', '17 16 * * *', 'select privat.dienstalarm_starten()');

-- Test/Handbetrieb: mit warten = true liefert die Funktion ihr Ergebnis zurück (in net._http_response)
drop function if exists privat.dienstalarm_starten();
create or replace function privat.dienstalarm_starten(warten boolean default false) returns bigint
  language plpgsql security definer set search_path = '' as
$$ declare geheim text;
begin
  select decrypted_secret into geheim from vault.decrypted_secrets where name = 'push_geheimnis' limit 1;
  if geheim is null then return null; end if;
  return net.http_post(
    url := 'https://duhljpuvpaocqpwwtwyf.supabase.co/functions/v1/dienstalarm',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-geheimnis', geheim),
    body := jsonb_build_object('warten', warten), timeout_milliseconds := case when warten then 120000 else 10000 end);
end $$;
revoke execute on function privat.dienstalarm_starten(boolean) from public, anon, authenticated;
select cron.schedule('dienstalarm', '17 16 * * *', 'select privat.dienstalarm_starten()');

-- ============ ⭐ Top 4 & 🔁 Nochmal geschaut ============
create table if not exists public.favoriten (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  platz smallint not null check (platz between 1 and 4),
  typ text not null check (typ in ('film','serie')),
  tmdb_id integer not null,
  titel text not null check (char_length(titel) <= 300),
  jahr text check (char_length(jahr) <= 10),
  poster text check (char_length(poster) <= 200),
  primary key (user_id, platz),
  unique (user_id, typ, tmdb_id)
);
alter table public.favoriten enable row level security;
drop policy if exists "lesen wie Bewertungen" on public.favoriten;
create policy "lesen wie Bewertungen" on public.favoriten for select to authenticated using (privat.ist_oeffentlich(user_id));
drop policy if exists "nur eigene ändern" on public.favoriten;
create policy "nur eigene ändern" on public.favoriten for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.favoriten from anon;
grant select, insert, update, delete on public.favoriten to authenticated;

-- Daten, an denen ein Titel nochmal geschaut wurde (das erste Mal steht in gesehen_am)
alter table public.gesehen add column if not exists nochmal date[] not null default '{}' check (cardinality(nochmal) <= 500);

-- ============ ⭐ Sofaclub-Schnitt (anonym, ab 3 Bewertungen) ============
create or replace function public.titel_schnitt(p_typ text, p_id integer)
  returns table (schnitt numeric, anzahl integer)
  language sql stable security definer set search_path = '' as
$$ select round(avg(g.sterne)::numeric, 1), count(*)::int
   from public.gesehen g where g.typ = p_typ and g.tmdb_id = p_id and g.sterne is not null
   having count(*) >= 3 $$;
revoke execute on function public.titel_schnitt(text, integer) from public, anon;
grant execute on function public.titel_schnitt(text, integer) to authenticated;

-- ============ 🎬 Clubs ============
create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 40),
  emoji text not null default '🍿' check (char_length(emoji) <= 8),
  code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  erstellt_von uuid not null default auth.uid() references auth.users(id) on delete cascade,
  erstellt timestamptz not null default now()
);
create table if not exists public.club_mitglieder (
  club_id uuid not null references public.clubs(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  beigetreten timestamptz not null default now(),
  primary key (club_id, user_id)
);
create index if not exists club_mitglieder_user_idx on public.club_mitglieder (user_id);
create table if not exists public.club_titel (
  club_id uuid not null references public.clubs(id) on delete cascade,
  typ text not null check (typ in ('film','serie')),
  tmdb_id integer not null,
  titel text not null check (char_length(titel) <= 300),
  jahr text check (char_length(jahr) <= 10),
  poster text check (char_length(poster) <= 200),
  von uuid not null default auth.uid() references auth.users(id) on delete cascade,
  hinzugefuegt timestamptz not null default now(),
  geschaut timestamptz,
  primary key (club_id, typ, tmdb_id)
);
create table if not exists public.club_stimmen (
  club_id uuid not null,
  typ text not null,
  tmdb_id integer not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  primary key (club_id, typ, tmdb_id, user_id),
  foreign key (club_id, typ, tmdb_id) references public.club_titel (club_id, typ, tmdb_id) on delete cascade
);

create or replace function privat.ist_club_mitglied(c uuid) returns boolean
  language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.club_mitglieder m where m.club_id = c and m.user_id = auth.uid()) $$;
revoke execute on function privat.ist_club_mitglied(uuid) from public, anon;
grant execute on function privat.ist_club_mitglied(uuid) to authenticated;

alter table public.clubs enable row level security;
alter table public.club_mitglieder enable row level security;
alter table public.club_titel enable row level security;
alter table public.club_stimmen enable row level security;

drop policy if exists "mitglieder lesen" on public.clubs;
create policy "mitglieder lesen" on public.clubs for select to authenticated using (privat.ist_club_mitglied(id) or erstellt_von = (select auth.uid()));
drop policy if exists "gruenden" on public.clubs;
create policy "gruenden" on public.clubs for insert to authenticated with check (erstellt_von = (select auth.uid())
  and (select count(*) from public.clubs c where c.erstellt_von = (select auth.uid())) < 20);
drop policy if exists "gruender aendert" on public.clubs;
create policy "gruender aendert" on public.clubs for update to authenticated using (erstellt_von = (select auth.uid())) with check (erstellt_von = (select auth.uid()));
drop policy if exists "gruender loescht" on public.clubs;
create policy "gruender loescht" on public.clubs for delete to authenticated using (erstellt_von = (select auth.uid()));

drop policy if exists "mitglieder sehen sich" on public.club_mitglieder;
create policy "mitglieder sehen sich" on public.club_mitglieder for select to authenticated using (privat.ist_club_mitglied(club_id));
drop policy if exists "austreten oder rauswerfen" on public.club_mitglieder;
create policy "austreten oder rauswerfen" on public.club_mitglieder for delete to authenticated using (user_id = (select auth.uid())
  or exists (select 1 from public.clubs c where c.id = club_id and c.erstellt_von = (select auth.uid())));

drop policy if exists "mitglieder lesen" on public.club_titel;
create policy "mitglieder lesen" on public.club_titel for select to authenticated using (privat.ist_club_mitglied(club_id));
drop policy if exists "mitglieder fuegen hinzu" on public.club_titel;
create policy "mitglieder fuegen hinzu" on public.club_titel for insert to authenticated with check (privat.ist_club_mitglied(club_id) and von = (select auth.uid())
  and (select count(*) from public.club_titel t where t.club_id = club_titel.club_id) < 300);
drop policy if exists "mitglieder markieren" on public.club_titel;
create policy "mitglieder markieren" on public.club_titel for update to authenticated using (privat.ist_club_mitglied(club_id)) with check (privat.ist_club_mitglied(club_id));
drop policy if exists "eigene oder gruender loeschen" on public.club_titel;
create policy "eigene oder gruender loeschen" on public.club_titel for delete to authenticated using (privat.ist_club_mitglied(club_id) and (von = (select auth.uid())
  or exists (select 1 from public.clubs c where c.id = club_id and c.erstellt_von = (select auth.uid()))));

drop policy if exists "mitglieder lesen" on public.club_stimmen;
create policy "mitglieder lesen" on public.club_stimmen for select to authenticated using (privat.ist_club_mitglied(club_id));
drop policy if exists "eigene stimme" on public.club_stimmen;
create policy "eigene stimme" on public.club_stimmen for insert to authenticated with check (user_id = (select auth.uid()) and privat.ist_club_mitglied(club_id));
drop policy if exists "eigene stimme weg" on public.club_stimmen;
create policy "eigene stimme weg" on public.club_stimmen for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.clubs, public.club_mitglieder, public.club_titel, public.club_stimmen from anon;
grant select, insert, update, delete on public.clubs to authenticated;
grant select, delete on public.club_mitglieder to authenticated;
grant select, insert, delete on public.club_titel to authenticated;
grant update (geschaut) on public.club_titel to authenticated;
grant select, insert, delete on public.club_stimmen to authenticated;

-- Gründer wird automatisch Mitglied
create or replace function privat.club_gruender_eintragen() returns trigger
  language plpgsql security definer set search_path = '' as
$$ begin insert into public.club_mitglieder (club_id, user_id) values (new.id, new.erstellt_von) on conflict do nothing; return new; end $$;
revoke execute on function privat.club_gruender_eintragen() from public, anon, authenticated;
drop trigger if exists club_gruender on public.clubs;
create trigger club_gruender after insert on public.clubs for each row execute function privat.club_gruender_eintragen();

-- Beitreten per Code (der Club ist vorher unsichtbar)
create or replace function public.club_beitreten(p_code text) returns uuid
  language plpgsql security definer set search_path = '' as
$$ declare c uuid;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  select id into c from public.clubs where code = upper(trim(p_code));
  if c is null then raise exception 'Club nicht gefunden'; end if;
  if (select count(*) from public.club_mitglieder where club_id = c) >= 50 then raise exception 'Club ist voll (50)'; end if;
  if (select count(*) from public.club_mitglieder where user_id = auth.uid()) >= 30 then raise exception 'Zu viele Clubs'; end if;
  insert into public.club_mitglieder (club_id, user_id) values (c, auth.uid()) on conflict do nothing;
  return c;
end $$;
revoke execute on function public.club_beitreten(text) from public, anon;
grant execute on function public.club_beitreten(text) to authenticated;

-- Bewertungen der Mitglieder zu den Club-Titeln (nur für Mitglieder, ohne Blockierte)
create or replace function public.club_bewertungen(p_club uuid)
  returns table (user_id uuid, typ text, tmdb_id integer, sterne numeric, notiz text, spoiler boolean, datum timestamptz)
  language sql stable security definer set search_path = '' as
$$ select g.user_id, g.typ, g.tmdb_id, g.sterne, g.notiz, g.spoiler, g.datum
   from public.gesehen g
   join public.club_mitglieder m on m.user_id = g.user_id and m.club_id = p_club
   join public.club_titel t on t.club_id = p_club and t.typ = g.typ and t.tmdb_id = g.tmdb_id
   where privat.ist_club_mitglied(p_club) and not privat.blockiert_zwischen(g.user_id, auth.uid())
   order by g.datum desc limit 300 $$;
revoke execute on function public.club_bewertungen(uuid) from public, anon;
grant execute on function public.club_bewertungen(uuid) to authenticated;

-- ============ 📈 Geld-Vorbereitung ============
-- Aktive Nutzer zählen: pro Person nur ein Eintrag pro Tag (kein Tracking von Klicks)
create table if not exists public.aktivitaet (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tag date not null default current_date,
  primary key (user_id, tag)
);
alter table public.aktivitaet enable row level security;
drop policy if exists "eigenen tag eintragen" on public.aktivitaet;
create policy "eigenen tag eintragen" on public.aktivitaet for insert to authenticated with check (user_id = (select auth.uid()) and tag = current_date);
revoke all on public.aktivitaet from anon, authenticated;
grant insert on public.aktivitaet to authenticated;

-- Feedback an den Betreiber (Supabase → Table Editor → feedback)
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  art text not null default 'idee' check (art in ('idee','fehler','lob','sonstiges')),
  text text not null check (char_length(trim(text)) between 3 and 2000),
  erstellt timestamptz not null default now()
);
create or replace function privat.feedback_heute() returns integer
  language sql stable security definer set search_path = '' as
$$ select count(*)::int from public.feedback where user_id = auth.uid() and erstellt > now() - interval '1 day' $$;
revoke execute on function privat.feedback_heute() from public, anon;
grant execute on function privat.feedback_heute() to authenticated;
alter table public.feedback enable row level security;
drop policy if exists "feedback senden" on public.feedback;
create policy "feedback senden" on public.feedback for insert to authenticated with check (user_id = (select auth.uid()) and privat.feedback_heute() < 10);
revoke all on public.feedback from anon, authenticated;
grant insert on public.feedback to authenticated;

-- Interesse an Sofaclub Pro (vor dem Start messen, was Leute zahlen würden)
create table if not exists public.pro_interesse (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  preis text check (preis in ('2','3','5','jahr25','nein')),
  wunsch text check (char_length(wunsch) <= 500),
  erstellt timestamptz not null default now()
);
alter table public.pro_interesse enable row level security;
drop policy if exists "nur eigene" on public.pro_interesse;
create policy "nur eigene" on public.pro_interesse for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.pro_interesse from anon;
grant select, insert, update, delete on public.pro_interesse to authenticated;

-- Übersicht für den Betreiber (nur im Supabase-Dashboard sichtbar)
create or replace view privat.kennzahlen as
select
  (select count(*) from auth.users) as konten,
  (select count(distinct user_id) from public.aktivitaet where tag = current_date) as aktiv_heute,
  (select count(distinct user_id) from public.aktivitaet where tag > current_date - 7) as aktiv_7_tage,
  (select count(distinct user_id) from public.aktivitaet where tag > current_date - 30) as aktiv_30_tage,
  (select count(*) from public.gesehen) as bewertungen,
  (select count(*) from public.clubs) as clubs,
  (select count(*) from public.pro_interesse where preis is not null and preis <> 'nein') as pro_interessiert,
  (select count(*) from public.feedback where erstellt > now() - interval '7 days') as feedback_7_tage;
revoke all on privat.kennzahlen from public, anon, authenticated;

-- Zähl-Grenzen ohne Rekursion in den Regeln
create or replace function privat.clubs_gegruendet() returns integer
  language sql stable security definer set search_path = '' as
$$ select count(*)::int from public.clubs where erstellt_von = auth.uid() $$;
create or replace function privat.club_titel_anzahl(c uuid) returns integer
  language sql stable security definer set search_path = '' as
$$ select count(*)::int from public.club_titel where club_id = c $$;
revoke execute on function privat.clubs_gegruendet(), privat.club_titel_anzahl(uuid) from public, anon;
grant execute on function privat.clubs_gegruendet(), privat.club_titel_anzahl(uuid) to authenticated;
drop policy if exists "gruenden" on public.clubs;
create policy "gruenden" on public.clubs for insert to authenticated with check (erstellt_von = (select auth.uid()) and privat.clubs_gegruendet() < 20);
drop policy if exists "mitglieder fuegen hinzu" on public.club_titel;
create policy "mitglieder fuegen hinzu" on public.club_titel for insert to authenticated with check (privat.ist_club_mitglied(club_id) and von = (select auth.uid())
  and privat.club_titel_anzahl(club_id) < 300);

-- ============ 🎉 Gemeinsam wischen 2.0: Wartezimmer, fester Stapel (max. 30), Heute-Abend-Wahl ============
alter table public.runden add column if not exists stapel jsonb;
alter table public.runden add column if not exists gestartet timestamptz;
alter table public.runden add column if not exists gewaehlt jsonb;
alter table public.runden drop constraint if exists runden_stapel_check;
alter table public.runden add constraint runden_stapel_check
  check (stapel is null or (jsonb_typeof(stapel) = 'array' and jsonb_array_length(stapel) <= 30 and pg_column_size(stapel) < 60000));
alter table public.runden drop constraint if exists runden_gewaehlt_check;
alter table public.runden add constraint runden_gewaehlt_check
  check (gewaehlt is null or (jsonb_typeof(gewaehlt) = 'object' and pg_column_size(gewaehlt) < 2000));

-- Für den Stapel: Merklisten aller Mitglieder (ohne Namen), was schon jemand gesehen hat, Dienste aller Mitglieder
create or replace function public.runde_vorbereiten(p_runde uuid)
  returns jsonb language plpgsql stable security definer set search_path = '' as
$$
declare r public.runden;
begin
  select * into r from public.runden where id = p_runde;
  if r.id is null or r.erstellt_von <> auth.uid() then raise exception 'Nur wer die Runde startet'; end if;
  return jsonb_build_object(
    'merkliste', coalesce((select jsonb_agg(x order by x.anzahl desc, x.tmdb_id) from (
        select m.tmdb_id, m.typ, max(m.titel) as titel, max(m.jahr) as jahr, max(m.poster) as poster, count(distinct m.user_id) as anzahl
        from public.merkliste m join public.runden_mitglieder rm on rm.user_id = m.user_id and rm.runde_id = p_runde
        group by m.tmdb_id, m.typ limit 200) x), '[]'::jsonb),
    'gesehen', coalesce((select jsonb_agg(distinct g.typ || ':' || g.tmdb_id) from public.gesehen g
        join public.runden_mitglieder rm on rm.user_id = g.user_id and rm.runde_id = p_runde), '[]'::jsonb),
    'dienste', coalesce((select jsonb_agg(distinct d) from public.profil p
        join public.runden_mitglieder rm on rm.user_id = p.user_id and rm.runde_id = p_runde, unnest(p.dienste) d), '[]'::jsonb),
    'mitglieder', (select count(*) from public.runden_mitglieder where runde_id = p_runde));
end $$;

create or replace function public.runde_starten(p_runde uuid, p_stapel jsonb)
  returns public.runden language plpgsql security definer set search_path = '' as
$$
declare r public.runden;
begin
  update public.runden set stapel = p_stapel, gestartet = now()
    where id = p_runde and erstellt_von = auth.uid() and stapel is null returning * into r;
  if r.id is null then raise exception 'Runde läuft schon'; end if;
  return r;
end $$;

create or replace function public.runde_waehlen(p_runde uuid, p_film jsonb)
  returns public.runden language plpgsql security definer set search_path = '' as
$$
declare r public.runden;
begin
  if not privat.ist_mitglied(p_runde) then raise exception 'Nicht in der Runde'; end if;
  update public.runden set gewaehlt = p_film where id = p_runde returning * into r;
  return r;
end $$;

revoke all on function public.runde_vorbereiten(uuid), public.runde_starten(uuid, jsonb), public.runde_waehlen(uuid, jsonb) from public, anon;
grant execute on function public.runde_vorbereiten(uuid), public.runde_starten(uuid, jsonb), public.runde_waehlen(uuid, jsonb) to authenticated;

-- ============ 🎉 Gemeinsam wischen 2.1: jedes Mitglied kann starten, Stimmen erst nach dem Start ============
-- Für den Stapel: Merklisten aller Mitglieder (ohne Namen), was schon jemand gesehen hat, Dienste aller Mitglieder
create or replace function public.runde_vorbereiten(p_runde uuid)
  returns jsonb language plpgsql stable security definer set search_path = '' as
$$
declare r public.runden;
begin
  select * into r from public.runden where id = p_runde;
  if r.id is null or not privat.ist_mitglied(p_runde) then raise exception 'Nicht in der Runde'; end if;
  return jsonb_build_object(
    'merkliste', coalesce((select jsonb_agg(x order by x.anzahl desc, x.tmdb_id) from (
        select m.tmdb_id, m.typ, max(m.titel) as titel, max(m.jahr) as jahr, max(m.poster) as poster, count(distinct m.user_id) as anzahl
        from public.merkliste m join public.runden_mitglieder rm on rm.user_id = m.user_id and rm.runde_id = p_runde
        group by m.tmdb_id, m.typ limit 200) x), '[]'::jsonb),
    'gesehen', coalesce((select jsonb_agg(distinct g.typ || ':' || g.tmdb_id) from public.gesehen g
        join public.runden_mitglieder rm on rm.user_id = g.user_id and rm.runde_id = p_runde), '[]'::jsonb),
    'dienste', coalesce((select jsonb_agg(distinct d) from public.profil p
        join public.runden_mitglieder rm on rm.user_id = p.user_id and rm.runde_id = p_runde, unnest(p.dienste) d), '[]'::jsonb),
    'mitglieder', (select count(*) from public.runden_mitglieder where runde_id = p_runde));
end $$;

create or replace function public.runde_starten(p_runde uuid, p_stapel jsonb)
  returns public.runden language plpgsql security definer set search_path = '' as
$$
declare r public.runden;
begin
  update public.runden set stapel = p_stapel, gestartet = now()
    where id = p_runde and privat.ist_mitglied(p_runde) and stapel is null returning * into r;
  if r.id is null then select * into r from public.runden where id = p_runde and privat.ist_mitglied(p_runde); end if;
  if r.id is null then raise exception 'Nicht in der Runde'; end if;
  return r;
end $$;

create or replace function privat.runde_gestartet(p_runde uuid) returns boolean
  language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.runden where id = p_runde and stapel is not null) $$;
grant execute on function privat.runde_gestartet(uuid) to authenticated;
drop policy if exists "selbst abstimmen" on public.runden_stimmen;
create policy "selbst abstimmen" on public.runden_stimmen for insert to authenticated
  with check ((select auth.uid()) = user_id and privat.ist_mitglied(runde_id) and privat.runde_gestartet(runde_id));
