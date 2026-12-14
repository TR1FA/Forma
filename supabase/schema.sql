-- Forma — šema baze (Supabase / PostgreSQL). Pokreće je tools/server.py; može se pokretati više puta.
-- Svaki korisnik vidi samo svoje podatke. Dan i dokumenti su mape zapisa {ključ: {u: ms, ...}};
-- pri spajanju pobeđuje zapis sa novijim „u" (ključ po ključ), pa telefon, laptop i prečica ne gaze jedno drugo.

create extension if not exists pg_net;

create table if not exists public.members (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  step_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  last_seen timestamptz,
  created_at timestamptz not null default now()
);

-- Jedan red po danu: koraci, voda, masa, hrana (f:…), lekovi (m:…), pritisak (bp:…)
create table if not exists public.days (
  user_id uuid not null references public.members(id) on delete cascade,
  date date not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);
create index if not exists days_upd on public.days (user_id, updated_at);

-- Dokumenti: cfg (profil, ciljevi, podešavanja), meds (plan lekova), foods (moja jela, nedavno)
create table if not exists public.docs (
  user_id uuid not null references public.members(id) on delete cascade,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null references public.members(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  ua text,
  created_at timestamptz not null default now(),
  last_ok timestamptz,
  fails int not null default 0
);

create table if not exists public.sent_log (key text primary key, at timestamptz not null default now());
create table if not exists public.app_secrets (name text primary key, value text not null);

-- Spajanje dve mape zapisa: noviji „u" pobeđuje
create or replace function public.forma_merge(a jsonb, b jsonb) returns jsonb
language sql immutable as $$
  select coalesce(a, '{}'::jsonb) || coalesce((
    select jsonb_object_agg(e.key, e.value)
    from jsonb_each(coalesce(b, '{}'::jsonb)) e
    where a is null or not (a ? e.key)
       or coalesce((e.value->>'u')::numeric, 0) >= coalesce((a->e.key->>'u')::numeric, 0)
  ), '{}'::jsonb)
$$;

-- Upis iz aplikacije (prijavljeni korisnik)
create or replace function public.put_day(d date, patch jsonb) returns jsonb
language sql security invoker set search_path = public as $$
  insert into public.days as t (user_id, date, data) values (auth.uid(), d, coalesce(patch, '{}'::jsonb))
  on conflict (user_id, date) do update set data = public.forma_merge(t.data, excluded.data), updated_at = now()
  returning t.data
$$;
create or replace function public.put_doc(i text, patch jsonb) returns jsonb
language sql security invoker set search_path = public as $$
  insert into public.docs as t (user_id, id, data) values (auth.uid(), i, coalesce(patch, '{}'::jsonb))
  on conflict (user_id, id) do update set data = public.forma_merge(t.data, excluded.data), updated_at = now()
  returning t.data
$$;
-- Upis sa servera (prečica za korake) — samo za service ključ
create or replace function public.put_day_as(uid uuid, d date, patch jsonb) returns jsonb
language sql security definer set search_path = public as $$
  insert into public.days as t (user_id, date, data) values (uid, d, coalesce(patch, '{}'::jsonb))
  on conflict (user_id, date) do update set data = public.forma_merge(t.data, excluded.data), updated_at = now()
  returning t.data
$$;
revoke execute on function public.put_day_as(uuid, date, jsonb) from public, anon, authenticated;

-- Novi ključ za prečicu (stari link prestaje da radi)
create or replace function public.new_step_token() returns text
language sql security definer set search_path = public as $$
  update public.members set step_token = replace(gen_random_uuid()::text, '-', '') where id = auth.uid() returning step_token
$$;
revoke execute on function public.new_step_token() from public, anon;
grant execute on function public.new_step_token() to authenticated;

-- Pravila pristupa (RLS)
alter table public.members enable row level security;
alter table public.days enable row level security;
alter table public.docs enable row level security;
alter table public.push_subs enable row level security;
alter table public.sent_log enable row level security;
alter table public.app_secrets enable row level security;

drop policy if exists members_self on public.members;
create policy members_self on public.members for select to authenticated using (id = auth.uid());
drop policy if exists members_upd on public.members;
create policy members_upd on public.members for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.members from authenticated, anon;
grant update (last_seen) on public.members to authenticated;

drop policy if exists days_own on public.days;
create policy days_own on public.days for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists docs_own on public.docs;
create policy docs_own on public.docs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists subs_own on public.push_subs;
create policy subs_own on public.push_subs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.sent_log, public.app_secrets from anon, authenticated;
revoke all on public.members, public.days, public.docs, public.push_subs from anon;
