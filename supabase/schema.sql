-- ============================================================================
-- My BP Diary: family sync schema for Supabase
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run again: it replaces the functions and keeps your data.
--
-- How the security works
--   • The app's public (anon) key cannot read or write these tables directly:
--     Row Level Security is on and there are no policies for it.
--   • Everything goes through the functions below, which check codes:
--       family code  → lets family members READ (view only)
--       owner key    → hidden on Mom's phone; required to ADD / DELETE
--   • Codes are stored only as SHA-256 fingerprints, never in plain text.
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- tables ----

create table if not exists public.families (
  id              uuid primary key default gen_random_uuid(),
  share_code_hash text not null unique,      -- SHA-256 of the family code
  owner_key_hash  text not null,             -- SHA-256 of the owner's hidden key
  display_name    text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.readings (
  family_id   uuid not null references public.families(id) on delete cascade,
  id          text not null,                 -- same id the reading has on her phone
  taken_at    timestamptz not null,
  day         date not null,
  session     text not null check (session in ('morning', 'evening')),
  systolic    smallint not null check (systolic between 40 and 300),
  diastolic   smallint not null check (diastolic between 20 and 200),
  pulse       smallint check (pulse between 25 and 250),
  tags        text[] not null default '{}',
  deleted     boolean not null default false, -- deletions sync to family too
  updated_at  timestamptz not null default now(),
  primary key (family_id, id)
);

create index if not exists readings_family_time on public.readings (family_id, taken_at);
create index if not exists families_created on public.families (created_at);

alter table public.families enable row level security;
alter table public.readings enable row level security;
revoke all on public.families from anon, authenticated;
revoke all on public.readings from anon, authenticated;

-- -------------------------------------------------------------- helpers ----

-- Fingerprint of a code. Ignores dashes, spaces and letter case,
-- so "k7qm 2xpa 9fwd" and "K7QM-2XPA-9FWD" match.
create or replace function public.bp_hash(t text)
returns text
language sql immutable
set search_path = ''
as $$
  select encode(extensions.digest(upper(regexp_replace(coalesce(t, ''), '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex')
$$;

-- Returns the family id only when both the code and the owner key match.
create or replace function public.bp_owner_family(p_code text, p_owner_key text)
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select f.id from public.families f
  where f.share_code_hash = public.bp_hash(p_code)
    and f.owner_key_hash = public.bp_hash(p_owner_key)
$$;

-- ------------------------------------------------------------ functions ----

-- Mom turns on family sharing.
create or replace function public.create_family(p_code text, p_owner_key text, p_name text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid;
begin
  if length(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) < 12
     or length(coalesce(p_owner_key, '')) < 24 then
    raise exception 'code too short' using errcode = '22023';
  end if;
  -- Abuse guard: the public key can call this, so cap how fast new families can be created
  -- (plenty for a family; stops a script from filling the free database).
  if (select count(*) from public.families where created_at > now() - interval '10 minutes') >= 20
     or (select count(*) from public.families) >= 2000 then
    raise exception 'too many new families right now, try again later' using errcode = '53400';
  end if;
  insert into public.families (share_code_hash, owner_key_hash, display_name)
  values (public.bp_hash(p_code), public.bp_hash(p_owner_key), left(p_name, 40))
  returning id into fid;
  return fid;
end;
$$;

-- Mom's phone uploads new readings and deletions (and her current name).
create or replace function public.push_readings(p_code text, p_owner_key text, p_rows jsonb, p_name text default null)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := public.bp_owner_family(p_code, p_owner_key);
  n integer;
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception 'bad rows' using errcode = '22023';
  end if;

  if p_name is not null then
    update public.families set display_name = left(p_name, 40), updated_at = now() where id = fid;
  end if;

  insert into public.readings as r
    (family_id, id, taken_at, day, session, systolic, diastolic, pulse, tags, deleted, updated_at)
  select fid,
         left(x->>'id', 64),
         (x->>'taken_at')::timestamptz,
         (x->>'day')::date,
         x->>'session',
         (x->>'systolic')::smallint,
         (x->>'diastolic')::smallint,
         nullif(x->>'pulse', '')::smallint,
         coalesce(array(select left(t, 24) from jsonb_array_elements_text(coalesce(x->'tags', '[]'::jsonb)) as t limit 10), '{}'),
         coalesce((x->>'deleted')::boolean, false),
         now()
  from jsonb_array_elements(p_rows) as x
  on conflict (family_id, id) do update
    set taken_at = excluded.taken_at,
        day = excluded.day,
        session = excluded.session,
        systolic = excluded.systolic,
        diastolic = excluded.diastolic,
        pulse = excluded.pulse,
        tags = excluded.tags,
        deleted = excluded.deleted,
        updated_at = now();

  get diagnostics n = row_count;
  return n;
end;
$$;

-- Family members (view only): everything needed to show her diary.
create or replace function public.get_family(p_code text)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', f.display_name,
    'updated_at', f.updated_at,
    'readings', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'taken_at', r.taken_at, 'day', r.day, 'session', r.session,
               'systolic', r.systolic, 'diastolic', r.diastolic, 'pulse', r.pulse, 'tags', r.tags)
             order by r.taken_at)
      from public.readings r
      where r.family_id = f.id and not r.deleted
    ), '[]'::jsonb)
  )
  from public.families f
  where f.share_code_hash = public.bp_hash(p_code)
$$;

-- Mom makes a new family code (the old one stops working immediately).
create or replace function public.rotate_code(p_code text, p_owner_key text, p_new_code text)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := public.bp_owner_family(p_code, p_owner_key);
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if length(regexp_replace(coalesce(p_new_code, ''), '[^A-Za-z0-9]', '', 'g')) < 12 then
    raise exception 'code too short' using errcode = '22023';
  end if;
  update public.families set share_code_hash = public.bp_hash(p_new_code), updated_at = now() where id = fid;
  -- Phones that followed with the old code stop getting notifications too.
  delete from public.push_subs where family_id = fid and role = 'follower';
  return true;
end;
$$;

-- Mom stops sharing: removes her family and every synced reading from the server.
create or replace function public.delete_family(p_code text, p_owner_key text)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := public.bp_owner_family(p_code, p_owner_key);
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.families where id = fid; -- readings are removed by cascade
  return true;
end;
$$;

-- ----------------------------------------------------------- permissions ----

revoke all on function public.bp_owner_family(text, text) from public, anon, authenticated;
revoke all on function public.bp_hash(text) from public, anon, authenticated;
grant execute on function public.create_family(text, text, text) to anon, authenticated;
grant execute on function public.push_readings(text, text, jsonb, text) to anon, authenticated;
grant execute on function public.get_family(text) to anon, authenticated;
grant execute on function public.rotate_code(text, text, text) to anon, authenticated;
grant execute on function public.delete_family(text, text) to anon, authenticated;

-- ================================================== family notifications ====
-- Phones that follow a family code can ask to be notified when the owner saves
-- or edits a reading. The "notify-family" Edge Function sends the notifications.

create table if not exists public.push_subs (
  family_id  uuid not null references public.families(id) on delete cascade,
  endpoint   text not null check (
               length(endpoint) <= 1000 and
               endpoint ~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/'),
  p256dh     text not null check (length(p256dh) between 40 and 200),
  auth       text not null check (length(auth) between 10 and 100),
  created_at timestamptz not null default now(),
  primary key (family_id, endpoint)
);
-- 'follower' = family member's phone; 'owner' = the diary owner's phone (told when someone follows).
alter table public.push_subs add column if not exists role text not null default 'follower';
do $$ begin
  alter table public.push_subs add constraint push_subs_role check (role in ('follower', 'owner'));
exception when duplicate_object then null; end $$;

-- When someone followed (used to limit "new follower" notices to 10 an hour per family).
create table if not exists public.follow_notices (
  family_id uuid not null references public.families(id) on delete cascade,
  at        timestamptz not null default now()
);
create index if not exists follow_notices_family_at on public.follow_notices (family_id, at);
alter table public.follow_notices enable row level security;
revoke all on public.follow_notices from anon, authenticated;

-- The server's own notification keys (made automatically the first time they're needed).
create table if not exists public.push_config (
  id          integer primary key default 1 check (id = 1),
  public_key  text not null,
  private_jwk jsonb not null
);

alter table public.push_subs enable row level security;
alter table public.push_config enable row level security;
revoke all on public.push_subs from anon, authenticated;
revoke all on public.push_config from anon, authenticated;

-- A family member's phone signs up for notifications (needs the family code).
create or replace function public.follow_push(p_code text, p_endpoint text, p_p256dh text, p_auth text)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := (select f.id from public.families f where f.share_code_hash = public.bp_hash(p_code));
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if (select count(*) from public.push_subs s where s.family_id = fid and s.endpoint <> p_endpoint) >= 25 then
    raise exception 'too many phones for this family' using errcode = '53400';
  end if;
  insert into public.push_subs (family_id, endpoint, p256dh, auth)
  values (fid, p_endpoint, p_p256dh, p_auth)
  on conflict (family_id, endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth;
  return true;
end;
$$;

-- A family member's phone turns its notifications off.
create or replace function public.unfollow_push(p_code text, p_endpoint text)
returns boolean
language sql security definer
set search_path = ''
as $$
  delete from public.push_subs s
  using public.families f
  where s.family_id = f.id and f.share_code_hash = public.bp_hash(p_code) and s.endpoint = p_endpoint
  returning true
$$;

-- Server only (Edge Function): what to send, and to whom. Needs the owner key.
create or replace function public.bp_push_job(p_code text, p_owner_key text, p_ids text[])
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  fid uuid := public.bp_owner_family(p_code, p_owner_key);
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'name', (select f.display_name from public.families f where f.id = fid),
    'readings', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'session', r.session, 'systolic', r.systolic,
                                          'diastolic', r.diastolic, 'pulse', r.pulse, 'taken_at', r.taken_at))
      from public.readings r
      where r.family_id = fid and r.id = any (p_ids[1:5]) and not r.deleted), '[]'::jsonb),
    'subs', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subs s where s.family_id = fid and s.role = 'follower'), '[]'::jsonb)
  );
end;
$$;

-- The owner's phone signs up to hear when someone follows (needs the owner key).
create or replace function public.owner_push(p_code text, p_owner_key text, p_endpoint text, p_p256dh text, p_auth text)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := public.bp_owner_family(p_code, p_owner_key);
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if (select count(*) from public.push_subs s where s.family_id = fid and s.role = 'owner' and s.endpoint <> p_endpoint) >= 5 then
    raise exception 'too many phones' using errcode = '53400';
  end if;
  insert into public.push_subs (family_id, endpoint, p256dh, auth, role)
  values (fid, p_endpoint, p_p256dh, p_auth, 'owner')
  on conflict (family_id, endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, role = 'owner';
  return true;
end;
$$;

create or replace function public.owner_unpush(p_code text, p_owner_key text, p_endpoint text)
returns boolean
language sql security definer
set search_path = ''
as $$
  delete from public.push_subs s
  where s.family_id = public.bp_owner_family(p_code, p_owner_key) and s.endpoint = p_endpoint and s.role = 'owner'
  returning true
$$;

-- Server only: someone just followed with this code. Returns the owner's phones
-- (none if the code is wrong, or after 10 notices in the last hour).
create or replace function public.bp_follow_job(p_code text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := (select f.id from public.families f where f.share_code_hash = public.bp_hash(p_code));
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.follow_notices n where n.at < now() - interval '1 day';
  if (select count(*) from public.follow_notices n where n.family_id = fid and n.at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('subs', '[]'::jsonb);
  end if;
  insert into public.follow_notices (family_id) values (fid);
  return jsonb_build_object('subs', coalesce((
    select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
    from public.push_subs s where s.family_id = fid and s.role = 'owner'), '[]'::jsonb));
end;
$$;

-- Server only: forget phones whose notifications are gone (uninstalled or turned off).
create or replace function public.bp_push_drop(p_endpoints text[])
returns integer
language sql security definer
set search_path = ''
as $$
  with d as (delete from public.push_subs where endpoint = any (p_endpoints) returning 1)
  select count(*)::integer from d
$$;

-- Server only: read the notification keys, saving new ones the first time.
create or replace function public.bp_push_config(p_public_key text default null, p_private_jwk jsonb default null)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_public_key is not null and p_private_jwk is not null then
    insert into public.push_config (id, public_key, private_jwk) values (1, p_public_key, p_private_jwk)
    on conflict (id) do nothing;
  end if;
  return (select jsonb_build_object('public_key', c.public_key, 'private_jwk', c.private_jwk)
          from public.push_config c where c.id = 1);
end;
$$;

revoke all on function public.bp_push_job(text, text, text[]) from public, anon, authenticated;
revoke all on function public.bp_push_drop(text[]) from public, anon, authenticated;
revoke all on function public.bp_push_config(text, jsonb) from public, anon, authenticated;
grant execute on function public.bp_push_job(text, text, text[]) to service_role;
grant execute on function public.bp_push_drop(text[]) to service_role;
grant execute on function public.bp_push_config(text, jsonb) to service_role;
grant execute on function public.follow_push(text, text, text, text) to anon, authenticated;
grant execute on function public.unfollow_push(text, text) to anon, authenticated;
revoke all on function public.bp_follow_job(text) from public, anon, authenticated;
grant execute on function public.bp_follow_job(text) to service_role;
grant execute on function public.owner_push(text, text, text, text, text) to anon, authenticated;
grant execute on function public.owner_unpush(text, text, text) to anon, authenticated;
