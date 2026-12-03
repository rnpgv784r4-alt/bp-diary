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
