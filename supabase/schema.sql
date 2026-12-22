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
-- Her care team (type, name, phone), shown on family phones' Doctor tab.
alter table public.families add column if not exists doctors jsonb not null default '[]'::jsonb;
alter table public.families add column if not exists meds jsonb not null default '[]'::jsonb;
alter table public.families add column if not exists meals jsonb not null default '{}'::jsonb;
alter table public.families add column if not exists verses jsonb not null default '[]'::jsonb;

-- Recipes family members starred for her ("Suggested by Levi" in her Favorites). At most 60 a family.
create table if not exists public.recipe_picks (
  family_id   uuid not null references public.families(id) on delete cascade,
  recipe_id   text not null check (length(recipe_id) between 1 and 80),
  follower_id text not null check (length(follower_id) between 16 and 64),
  name        text not null default '' check (length(name) <= 40),
  recipe      jsonb not null default '{}'::jsonb check (pg_column_size(recipe) <= 20000),
  at          timestamptz not null default now(),
  primary key (family_id, recipe_id, follower_id)
);
alter table public.recipe_picks enable row level security;
revoke all on public.recipe_picks from anon, authenticated;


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
    'doctors', coalesce(f.doctors, '[]'::jsonb),
    'meds', coalesce(f.meds, '[]'::jsonb),
    'meals', coalesce(f.meals, '{}'::jsonb),
    'verses', coalesce(f.verses, '[]'::jsonb),
    'picks', coalesce((
      select jsonb_agg(jsonb_build_object('recipe_id', p.recipe_id, 'follower_id', p.follower_id, 'name', p.name, 'recipe', p.recipe, 'at', p.at) order by p.at desc)
      from public.recipe_picks p where p.family_id = f.id
    ), '[]'::jsonb),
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
  delete from public.followers where family_id = fid;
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
    'meds', (select coalesce(f.meds, '[]'::jsonb) from public.families f where f.id = fid),   -- Dec 16: take-when-high alert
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
  if (select count(*) from public.follow_notices n where n.family_id = fid and n.kind = 'follow' and n.at > now() - interval '1 hour') >= 10 then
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

-- =========================================== followers and reactions ====
-- Each phone that follows a family has a random follower id and a display name,
-- so the diary owner can see who follows and who reacted to a reading.

alter table public.follow_notices add column if not exists kind text not null default 'follow';

create table if not exists public.followers (
  family_id   uuid not null references public.families(id) on delete cascade,
  follower_id text not null check (length(follower_id) between 16 and 64),
  name        text not null default '' check (length(name) <= 40),
  since       timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  primary key (family_id, follower_id)
);

create table if not exists public.reactions (
  family_id   uuid not null references public.families(id) on delete cascade,
  reading_id  text not null check (length(reading_id) <= 64),
  follower_id text not null check (length(follower_id) between 16 and 64),
  name        text not null default '' check (length(name) <= 40),
  emoji       text not null check (emoji in ('heart', 'worried')),
  at          timestamptz not null default now(),
  primary key (family_id, reading_id, follower_id)
);
create index if not exists reactions_family_at on public.reactions (family_id, at);

alter table public.followers enable row level security;
alter table public.reactions enable row level security;
revoke all on public.followers from anon, authenticated;
revoke all on public.reactions from anon, authenticated;

-- A family member's phone says who it is (called when following and on each refresh).
create or replace function public.register_follower(p_code text, p_follower_id text, p_name text)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := (select f.id from public.families f where f.share_code_hash = public.bp_hash(p_code));
  nm text := left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g')), 40);
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.followers x where x.family_id = fid and x.follower_id = p_follower_id)
     and (select count(*) from public.followers x where x.family_id = fid) >= 50 then
    raise exception 'too many followers' using errcode = '53400';
  end if;
  insert into public.followers (family_id, follower_id, name)
  values (fid, p_follower_id, nm)
  on conflict (family_id, follower_id) do update set name = excluded.name, last_seen = now();
  update public.reactions r set name = nm where r.family_id = fid and r.follower_id = p_follower_id and r.name <> nm;
  return true;
end;
$$;

-- A family member stops following.
create or replace function public.unregister_follower(p_code text, p_follower_id text)
returns boolean
language sql security definer
set search_path = ''
as $$
  delete from public.followers x
  using public.families f
  where x.family_id = f.id and f.share_code_hash = public.bp_hash(p_code) and x.follower_id = p_follower_id
  returning true
$$;

-- A family member stars a recipe for her (p_on true) or takes the star back.
create or replace function public.pick_recipe(p_code text, p_follower_id text, p_recipe_id text, p_recipe jsonb, p_on boolean)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := (select f.id from public.families f where f.share_code_hash = public.bp_hash(p_code));
  nm text;
begin
  select x.name into nm from public.followers x where x.family_id = fid and x.follower_id = p_follower_id;
  if fid is null or nm is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if coalesce(length(p_recipe_id), 0) not between 1 and 80 then
    raise exception 'bad recipe' using errcode = '22023';
  end if;
  if not coalesce(p_on, false) then
    delete from public.recipe_picks p where p.family_id = fid and p.recipe_id = p_recipe_id and p.follower_id = p_follower_id;
    return true;
  end if;
  if jsonb_typeof(p_recipe) <> 'object' or pg_column_size(p_recipe) > 20000 then
    raise exception 'bad recipe' using errcode = '22023';
  end if;
  if not exists (select 1 from public.recipe_picks p where p.family_id = fid and p.recipe_id = p_recipe_id and p.follower_id = p_follower_id)
     and (select count(*) from public.recipe_picks p where p.family_id = fid) >= 60 then
    raise exception 'too many picks' using errcode = '53400';
  end if;
  insert into public.recipe_picks (family_id, recipe_id, follower_id, name, recipe)
  values (fid, p_recipe_id, p_follower_id, nm, p_recipe)
  on conflict (family_id, recipe_id, follower_id) do update set recipe = excluded.recipe, name = excluded.name, at = now();
  return true;
end;
$$;
revoke all on function public.pick_recipe(text, text, text, jsonb, boolean) from public;
grant execute on function public.pick_recipe(text, text, text, jsonb, boolean) to anon, authenticated;

-- She takes a family-suggested recipe out of her Favorites (removes everyone's star on it).
create or replace function public.owner_drop_pick(p_code text, p_owner_key text, p_recipe_id text)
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
  delete from public.recipe_picks p where p.family_id = fid and p.recipe_id = p_recipe_id;
  return true;
end;
$$;
revoke all on function public.owner_drop_pick(text, text, text) from public;
grant execute on function public.owner_drop_pick(text, text, text) to anon, authenticated;

-- A family member reacts to a reading: 'heart', 'better', 'meh', 'worried', or null to take it back.
create or replace function public.react(p_code text, p_follower_id text, p_reading_id text, p_emoji text)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := (select f.id from public.families f where f.share_code_hash = public.bp_hash(p_code));
  nm text;
begin
  select x.name into nm from public.followers x where x.family_id = fid and x.follower_id = p_follower_id;
  if fid is null or nm is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.readings r where r.family_id = fid and r.id = p_reading_id and not r.deleted) then
    raise exception 'no such reading' using errcode = '22023';
  end if;
  if p_emoji is null then
    delete from public.reactions r where r.family_id = fid and r.reading_id = p_reading_id and r.follower_id = p_follower_id;
  else
    insert into public.reactions (family_id, reading_id, follower_id, name, emoji)
    values (fid, p_reading_id, p_follower_id, nm, p_emoji)
    on conflict (family_id, reading_id, follower_id) do update set emoji = excluded.emoji, name = excluded.name, at = now();
  end if;
  return true;
end;
$$;

-- The diary owner: who follows, and recent reactions (needs the owner key).
create or replace function public.owner_feed(p_code text, p_owner_key text)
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
    'followers', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.follower_id, 'name', x.name, 'since', x.since, 'last_seen', x.last_seen) order by x.since)
      from public.followers x where x.family_id = fid), '[]'::jsonb),
    'reactions', coalesce((
      select jsonb_agg(jsonb_build_object('reading_id', r.reading_id, 'follower_id', r.follower_id, 'name', r.name, 'emoji', r.emoji, 'at', r.at) order by r.at)
      from public.reactions r where r.family_id = fid and r.at > now() - interval '400 days'), '[]'::jsonb),
    'picks', coalesce((
      select jsonb_agg(jsonb_build_object('recipe_id', p.recipe_id, 'follower_id', p.follower_id, 'name', p.name, 'recipe', p.recipe, 'at', p.at) order by p.at desc)
      from public.recipe_picks p where p.family_id = fid), '[]'::jsonb)
  );
end;
$$;

-- Server only: a family member just reacted. Returns who, what, and the owner's phones
-- (no phones after 30 reaction notices in an hour).
create or replace function public.bp_react_job(p_code text, p_follower_id text, p_reading_id text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := (select f.id from public.families f where f.share_code_hash = public.bp_hash(p_code));
  rx record;
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select r.name, r.emoji into rx from public.reactions r
  where r.family_id = fid and r.reading_id = p_reading_id and r.follower_id = p_follower_id;
  if rx.emoji is null then
    return jsonb_build_object('subs', '[]'::jsonb);
  end if;
  if (select count(*) from public.follow_notices n where n.family_id = fid and n.kind = 'react' and n.at > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('subs', '[]'::jsonb);
  end if;
  insert into public.follow_notices (family_id, kind) values (fid, 'react');
  return jsonb_build_object(
    'name', rx.name,
    'emoji', rx.emoji,
    'reading', (select jsonb_build_object('session', r.session, 'systolic', r.systolic, 'diastolic', r.diastolic)
                from public.readings r where r.family_id = fid and r.id = p_reading_id),
    'subs', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subs s where s.family_id = fid and s.role = 'owner'), '[]'::jsonb));
end;
$$;

revoke all on function public.bp_react_job(text, text, text) from public, anon, authenticated;
grant execute on function public.bp_react_job(text, text, text) to service_role;
grant execute on function public.register_follower(text, text, text) to anon, authenticated;
grant execute on function public.unregister_follower(text, text) to anon, authenticated;
grant execute on function public.react(text, text, text, text) to anon, authenticated;
grant execute on function public.owner_feed(text, text) to anon, authenticated;

-- Reactions: ❤️ heart (looks good), 🤠 better (looking better!), 🧐 meh (could be better), 😳 worried.
alter table public.reactions drop constraint if exists reactions_emoji_check;
alter table public.reactions add constraint reactions_emoji_check check (emoji in ('heart', 'better', 'meh', 'worried'));

-- ================================================= shared care team ====
-- Mom's phone saves her doctors (needs the owner key); family phones read them
-- through get_family. Cleaned here: known fields only, at most 12 doctors.
create or replace function public.set_family_doctors(p_code text, p_owner_key text, p_doctors jsonb)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := public.bp_owner_family(p_code, p_owner_key);
  clean jsonb;
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_doctors) <> 'array' then
    raise exception 'bad doctors' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'id',    left(coalesce(d->>'id', ''), 40),
           'type',  case when d->>'type' in ('primary','cardiologist','neurologist','nephrologist','endocrinologist','other')
                         then d->>'type' else 'other' end,
           'other', left(regexp_replace(coalesce(d->>'other', ''), '[[:cntrl:]<>]', '', 'g'), 40),
           'name',  left(regexp_replace(coalesce(d->>'name', ''), '[[:cntrl:]<>]', '', 'g'), 60),
           'phone', left(regexp_replace(coalesce(d->>'phone', ''), '[^0-9+()., #*xX-]', '', 'g'), 30)
         ) order by n), '[]'::jsonb)
    into clean
  from jsonb_array_elements(p_doctors) with ordinality as t(d, n)
  where n <= 12 and jsonb_typeof(d) = 'object';
  update public.families set doctors = clean, updated_at = now() where id = fid;
  return true;
end;
$$;
grant execute on function public.set_family_doctors(text, text, jsonb) to anon, authenticated;

-- ================================================ Bluetooth cuff import ====
-- Cuff → Omron Connect → Apple Health → iPhone Shortcut → notify-family (action
-- "import") → here. The Shortcut only holds the owner key (not the family code),
-- so it keeps working after she makes a new family code. Imported readings get
-- ids starting with "hk-" and are never overwritten by a later import, so her
-- edits, tags and deletions on the phone always win.
create index if not exists families_owner_key on public.families (owner_key_hash);

-- Server only (Edge Function): saves cuff readings, skips ones she already typed,
-- and says who to notify. Rows are already paired and checked by the function.
create or replace function public.bp_import(p_owner_key text, p_rows jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid;
  added jsonb;
begin
  if length(coalesce(p_owner_key, '')) < 24 then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select f.id into fid from public.families f
   where f.owner_key_hash = public.bp_hash(p_owner_key) limit 1;
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 60 then
    raise exception 'bad rows' using errcode = '22023';
  end if;

  with incoming as (
    select left(x->>'id', 64) as id,
           (x->>'taken_at')::timestamptz as taken_at,
           (x->>'day')::date as day,
           x->>'session' as session,
           (x->>'systolic')::smallint as systolic,
           (x->>'diastolic')::smallint as diastolic,
           nullif(x->>'pulse', '')::smallint as pulse
      from jsonb_array_elements(p_rows) as x
     where left(x->>'id', 3) = 'hk-'
  ), fresh as (
    -- Skip a cuff reading she already typed in by hand (same numbers within 15 minutes).
    select i.* from incoming i
     where not exists (
       select 1 from public.readings r
        where r.family_id = fid and not r.deleted
          and r.systolic = i.systolic and r.diastolic = i.diastolic
          and abs(extract(epoch from (r.taken_at - i.taken_at))) < 900)
  ), ins as (
    insert into public.readings (family_id, id, taken_at, day, session, systolic, diastolic, pulse, tags, deleted, updated_at)
    select fid, id, taken_at, day, session, systolic, diastolic, pulse, '{}', false, now() from fresh
    on conflict (family_id, id) do nothing
    returning id, session, systolic, diastolic, pulse, taken_at
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'session', session, 'systolic', systolic,
                   'diastolic', diastolic, 'pulse', pulse, 'taken_at', taken_at) order by taken_at), '[]'::jsonb)
    into added from ins;

  if jsonb_array_length(added) > 0 then
    update public.families set updated_at = now() where id = fid;
  end if;

  return jsonb_build_object(
    'name', (select f.display_name from public.families f where f.id = fid),
    'meds', (select coalesce(f.meds, '[]'::jsonb) from public.families f where f.id = fid),   -- Dec 16: take-when-high alert
    'added', added,
    'followers', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subs s where s.family_id = fid and s.role = 'follower'), '[]'::jsonb),
    'owners', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subs s where s.family_id = fid and s.role = 'owner'), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.bp_import(text, jsonb) from public, anon, authenticated;
grant execute on function public.bp_import(text, jsonb) to service_role;

-- Her phone picks up cuff readings it doesn't have yet (needs the owner key).
create or replace function public.owner_imports(p_code text, p_owner_key text)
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
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', r.id, 'taken_at', r.taken_at, 'day', r.day, 'session', r.session,
             'systolic', r.systolic, 'diastolic', r.diastolic, 'pulse', r.pulse, 'tags', r.tags)
           order by r.taken_at)
      from public.readings r
     where r.family_id = fid and not r.deleted and left(r.id, 3) = 'hk-'
       and r.taken_at > now() - interval '30 days'), '[]'::jsonb);
end;
$$;
grant execute on function public.owner_imports(text, text) to anon, authenticated;

-- ======================================================= medications ====
-- Mom's phone saves her medications (needs the owner key); family phones read
-- them through get_family. Cleaned here: known fields only, at most 40.
create or replace function public.set_family_meds(p_code text, p_owner_key text, p_meds jsonb)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := public.bp_owner_family(p_code, p_owner_key);
  clean jsonb;
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_meds) <> 'array' then
    raise exception 'bad meds' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'id',            left(coalesce(m->>'id', ''), 40),
           'name',          left(regexp_replace(coalesce(m->>'name', ''), '[[:cntrl:]<>]', '', 'g'), 80),
           'strength',      left(regexp_replace(coalesce(m->>'strength', ''), '[[:cntrl:]<>]', '', 'g'), 40),
           'directions',    left(regexp_replace(coalesce(m->>'directions', ''), '[[:cntrl:]<>]', '', 'g'), 200),
           'prescriber',    left(regexp_replace(coalesce(m->>'prescriber', ''), '[[:cntrl:]<>]', '', 'g'), 60),
           'pharmacy',      left(regexp_replace(coalesce(m->>'pharmacy', ''), '[[:cntrl:]<>]', '', 'g'), 60),
           'pharmacyPhone', left(regexp_replace(coalesce(m->>'pharmacyPhone', ''), '[^0-9+()., #*xX-]', '', 'g'), 30),
           'rx',            left(regexp_replace(coalesce(m->>'rx', ''), '[[:cntrl:]<>]', '', 'g'), 30),
           'refills',       left(regexp_replace(coalesce(m->>'refills', ''), '[[:cntrl:]<>]', '', 'g'), 60),
           -- the "take when high" level and recheck minutes (Dec 16: they were dropped here, so family never saw them)
           'takeIfSys',     case when (m->>'takeIfSys') ~ '^[0-9]{3}$' and (m->>'takeIfSys')::int between 100 and 250 then (m->>'takeIfSys')::int end,
           'recheckMin',    case when (m->>'recheckMin') ~ '^[0-9]{1,3}$' and (m->>'recheckMin')::int between 5 and 240 then (m->>'recheckMin')::int end
         ) order by n), '[]'::jsonb)
    into clean
  from jsonb_array_elements(p_meds) with ordinality as t(m, n)
  where n <= 40 and jsonb_typeof(m) = 'object';
  update public.families set meds = clean, updated_at = now() where id = fid;
  return true;
end;
$$;
grant execute on function public.set_family_meds(text, text, jsonb) to anon, authenticated;

-- ============================================================= meals ====
-- Mom's phone shares her Meals choices (eating plan, health needs, allergies,
-- recipes, this week's list, store name) so family see the same recipes.
-- Display data only; the app cleans it again when it reads it. At most ~200 KB.
create or replace function public.set_family_meals(p_code text, p_owner_key text, p_meals jsonb)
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
  if jsonb_typeof(p_meals) <> 'object' or octet_length(p_meals::text) > 200000 then
    raise exception 'bad meals' using errcode = '22023';
  end if;
  update public.families set meals = p_meals, updated_at = now() where id = fid;
  return true;
end;
$$;
revoke all on function public.set_family_meals(text, text, jsonb) from public;
grant execute on function public.set_family_meals(text, text, jsonb) to anon, authenticated;

-- ============================================================ verses ====
-- Bible passages she shares with family (reference, verse text, when). At most 30.
create or replace function public.set_family_verses(p_code text, p_owner_key text, p_verses jsonb)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := public.bp_owner_family(p_code, p_owner_key);
  clean jsonb;
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_verses) <> 'array' then
    raise exception 'bad verses' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'ref',  left(btrim(regexp_replace(coalesce(v->>'ref', ''), '[[:cntrl:]<>]+', ' ', 'g')), 40),
           'text', left(btrim(regexp_replace(coalesce(v->>'text', ''), '[[:cntrl:]<>]+', ' ', 'g')), 400),
           'at',   left(regexp_replace(coalesce(v->>'at', ''), '[^0-9TZ:.+-]', '', 'g'), 30)
         ) order by n), '[]'::jsonb)
    into clean
  from jsonb_array_elements(p_verses) with ordinality as t(v, n)
  where n <= 30 and jsonb_typeof(v) = 'object' and coalesce(v->>'ref', '') <> '';
  update public.families set verses = clean, updated_at = now() where id = fid;
  return true;
end;
$$;
revoke all on function public.set_family_verses(text, text, jsonb) from public;
grant execute on function public.set_family_verses(text, text, jsonb) to anon, authenticated;

-- Pill bottle scanner: the notify-family function checks the owner key here and
-- keeps a count, so one family can't run up the label-reading bill (40 a day).
create table if not exists public.scan_log (
  family_id uuid not null references public.families(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists scan_log_family_at on public.scan_log (family_id, at);
alter table public.scan_log enable row level security;
revoke all on public.scan_log from anon, authenticated;

create or replace function public.bp_scan_job(p_code text, p_owner_key text)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := public.bp_owner_family(p_code, p_owner_key);
begin
  if fid is null then
    return 'not_allowed';
  end if;
  delete from public.scan_log where at < now() - interval '7 days';
  if (select count(*) from public.scan_log l where l.family_id = fid and l.at > now() - interval '1 day') >= 40 then
    return 'limit';
  end if;
  insert into public.scan_log (family_id) values (fid);
  return 'ok';
end;
$$;
revoke all on function public.bp_scan_job(text, text) from public, anon, authenticated;
grant execute on function public.bp_scan_job(text, text) to service_role;

-- Scanning without family sharing (Lee, Dec 7): each phone gets its own random scan key.
-- Limits keep the label-reading bill small: 20 scans a day per phone, and 300 a day
-- across all phones without sharing.
alter table public.scan_log alter column family_id drop not null;
alter table public.scan_log add column if not exists device text;
create index if not exists scan_log_device_at on public.scan_log (device, at);

create or replace function public.bp_scan_device(p_device_key text)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  dev text;
begin
  if p_device_key is null or length(p_device_key) < 20 or length(p_device_key) > 80 then
    return 'not_allowed';
  end if;
  dev := public.bp_hash(p_device_key);
  delete from public.scan_log where at < now() - interval '7 days';
  if (select count(*) from public.scan_log l where l.device = dev and l.at > now() - interval '1 day') >= 20 then
    return 'limit';
  end if;
  if (select count(*) from public.scan_log l where l.device is not null and l.at > now() - interval '1 day') >= 300 then
    return 'busy';
  end if;
  insert into public.scan_log (device) values (dev);
  return 'ok';
end;
$$;
revoke all on function public.bp_scan_device(text) from public, anon, authenticated;
grant execute on function public.bp_scan_device(text) to service_role;

-- ================================================ family alert hold ====
-- Mom takes two readings a minute apart (AHA). Instead of two alerts in a row, the first reading's
-- family alert waits here for up to 5 minutes. It goes out sooner, as one alert with the average,
-- when the second reading arrives, or right away if she taps Skip. Very high readings never wait.
create table if not exists public.alert_queue (
  family_id uuid not null references public.families(id) on delete cascade,
  reading_id text not null,
  due_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (family_id, reading_id)
);
create index if not exists alert_queue_due on public.alert_queue (due_at);
alter table public.alert_queue enable row level security;
revoke all on public.alert_queue from public, anon, authenticated;

-- The family for an owner key (the cuff link has the owner key but not the family code).
create or replace function public.bp_family_by_key(p_owner_key text)
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select f.id from public.families f
   where length(coalesce(p_owner_key, '')) >= 24 and f.owner_key_hash = public.bp_hash(p_owner_key)
   limit 1
$$;

-- Readings + follower phones for a family, shaped like bp_push_job.
create or replace function public.bp_alert_bundle(p_family uuid, p_ids text[])
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', (select f.display_name from public.families f where f.id = p_family),
    'readings', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'session', r.session, 'systolic', r.systolic,
                                          'diastolic', r.diastolic, 'pulse', r.pulse, 'taken_at', r.taken_at)
                       order by r.taken_at)
      from public.readings r
      where r.family_id = p_family and r.id = any (p_ids) and not r.deleted), '[]'::jsonb),
    'subs', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subs s where s.family_id = p_family and s.role = 'follower'), '[]'::jsonb)
  )
$$;

-- Hold the family alert for these readings (up to 10 minutes). Returns how many were held.
create or replace function public.bp_alert_hold(p_owner_key text, p_ids text[], p_minutes int)
returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := public.bp_family_by_key(p_owner_key);
  n int;
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.alert_queue (family_id, reading_id, due_at)
  select fid, left(x, 64), now() + make_interval(mins => least(greatest(coalesce(p_minutes, 5), 1), 10))
    from unnest(p_ids[1:5]) as x
  on conflict (family_id, reading_id) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Take these readings out of the hold and return what's needed to send their alerts now.
-- (Used when she taps Skip, and to drop the first reading's alert when the second one arrives.)
create or replace function public.bp_alert_release(p_owner_key text, p_ids text[])
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  fid uuid := public.bp_family_by_key(p_owner_key);
  gone text[];
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  with d as (
    delete from public.alert_queue q
     where q.family_id = fid and q.reading_id = any (p_ids[1:5])
    returning q.reading_id
  )
  select coalesce(array_agg(reading_id), '{}') into gone from d;
  return public.bp_alert_bundle(fid, gone);
end;
$$;

-- Every alert whose wait is over, grouped by family. Called every minute.
create or replace function public.bp_alert_due()
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  out jsonb;
begin
  with d as (
    delete from public.alert_queue q where q.due_at <= now()
    returning q.family_id, q.reading_id
  ), fams as (
    select family_id, array_agg(reading_id) as ids from d group by family_id
  )
  select coalesce(jsonb_agg(public.bp_alert_bundle(family_id, ids)), '[]'::jsonb) into out from fams;
  delete from public.alert_queue where created_at < now() - interval '1 day'; -- tidy anything stuck
  return out;
end;
$$;

-- Name + follower phones, for the one-time "two readings" note to family.
create or replace function public.bp_family_subs(p_owner_key text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  fid uuid := public.bp_family_by_key(p_owner_key);
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return public.bp_alert_bundle(fid, '{}');
end;
$$;

revoke all on function public.bp_family_by_key(text) from public, anon, authenticated;
revoke all on function public.bp_alert_bundle(uuid, text[]) from public, anon, authenticated;
revoke all on function public.bp_alert_hold(text, text[], int) from public, anon, authenticated;
revoke all on function public.bp_alert_release(text, text[]) from public, anon, authenticated;
revoke all on function public.bp_alert_due() from public, anon, authenticated;
revoke all on function public.bp_family_subs(text) from public, anon, authenticated;
grant execute on function public.bp_alert_hold(text, text[], int) to service_role;
grant execute on function public.bp_alert_release(text, text[]) to service_role;
grant execute on function public.bp_alert_due() to service_role;
grant execute on function public.bp_family_subs(text) to service_role;

-- ------------------------------------------------------------------ weekly report (Dec 13, 2026) ----
-- Sunday 9 AM (Central): last week's report as one notification to every phone that follows her, and to her own
-- phones. Each phone can turn it off (push_subs.weekly). weekly_sent makes sure a family gets it once a week.
alter table public.push_subs add column if not exists weekly boolean not null default true;

create table if not exists public.weekly_sent (
  family_id uuid not null references public.families(id) on delete cascade,
  week      date not null,                -- the Sunday the reported week starts
  sent_at   timestamptz not null default now(),
  primary key (family_id, week)
);
alter table public.weekly_sent enable row level security;

-- This phone: weekly report on or off (anyone with the family code and this phone's own push address).
create or replace function public.set_weekly(p_code text, p_endpoint text, p_on boolean)
returns boolean
language sql security definer
set search_path = ''
as $$
  update public.push_subs s set weekly = coalesce(p_on, true)
  from public.families f
  where f.share_code_hash = public.bp_hash(p_code) and s.family_id = f.id and s.endpoint = p_endpoint
  returning s.weekly
$$;

create or replace function public.get_weekly(p_code text, p_endpoint text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select s.weekly from public.push_subs s join public.families f on f.id = s.family_id
  where f.share_code_hash = public.bp_hash(p_code) and s.endpoint = p_endpoint
$$;

-- Server only: every family with at least one phone that wants the report and hasn't had this week's yet.
-- Claims the week (so a second run sends nothing), then returns name, the readings from p_from on, and phones.
create or replace function public.bp_weekly_due(p_week date, p_from date)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  out jsonb;
begin
  with fams as (
    insert into public.weekly_sent (family_id, week)
    select distinct s.family_id, p_week from public.push_subs s where s.weekly
    on conflict do nothing
    returning family_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'name', (select f.display_name from public.families f where f.id = fams.family_id),
    'readings', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'session', r.session, 'day', r.day, 'taken_at', r.taken_at,
                                          'systolic', r.systolic, 'diastolic', r.diastolic, 'tags', r.tags) order by r.taken_at)
      from public.readings r where r.family_id = fams.family_id and r.day >= p_from and not r.deleted), '[]'::jsonb),
    'subs', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'role', s.role))
      from public.push_subs s where s.family_id = fams.family_id and s.weekly), '[]'::jsonb)
  )), '[]'::jsonb) into out from fams;
  delete from public.weekly_sent where week < p_week - 70; -- keep ten weeks
  return out;
end;
$$;

-- Server only: her own phones and readings, for "Send a test to my phone" (any day).
create or replace function public.bp_weekly_owner(p_owner_key text, p_from date)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  fid uuid := public.bp_family_by_key(p_owner_key);
begin
  if fid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'name', (select f.display_name from public.families f where f.id = fid),
    'readings', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'session', r.session, 'day', r.day, 'taken_at', r.taken_at,
                                          'systolic', r.systolic, 'diastolic', r.diastolic, 'tags', r.tags) order by r.taken_at)
      from public.readings r where r.family_id = fid and r.day >= p_from and not r.deleted), '[]'::jsonb),
    'subs', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'role', s.role))
      from public.push_subs s where s.family_id = fid and s.role = 'owner'), '[]'::jsonb));
end;
$$;

revoke all on function public.set_weekly(text, text, boolean) from public;
revoke all on function public.get_weekly(text, text) from public;
grant execute on function public.set_weekly(text, text, boolean) to anon, authenticated;
grant execute on function public.get_weekly(text, text) to anon, authenticated;
revoke all on function public.bp_weekly_due(date, date) from public, anon, authenticated;
revoke all on function public.bp_weekly_owner(text, date) from public, anon, authenticated;
grant execute on function public.bp_weekly_due(date, date) to service_role;
grant execute on function public.bp_weekly_owner(text, date) to service_role;

-- Server only: "Send a test to this phone" (Dec 13). The phone's own address, if it is registered for this family.
-- Max 5 tests an hour per phone (ping_log), so it can't be used to flood anyone.
create table if not exists public.ping_log (
  endpoint text not null,
  at       timestamptz not null default now()
);
alter table public.ping_log enable row level security;
create index if not exists ping_log_endpoint on public.ping_log (endpoint, at);

create or replace function public.bp_ping_job(p_code text, p_endpoint text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  out jsonb;
begin
  select jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'name', f.display_name) into out
  from public.push_subs s join public.families f on f.id = s.family_id
  where f.share_code_hash = public.bp_hash(p_code) and s.endpoint = p_endpoint;
  if out is null then return null; end if;
  if (select count(*) from public.ping_log l where l.endpoint = p_endpoint and l.at > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('limited', true);
  end if;
  insert into public.ping_log (endpoint) values (p_endpoint);
  delete from public.ping_log where at < now() - interval '1 day';
  return out;
end;
$$;
revoke all on function public.bp_ping_job(text, text) from public, anon, authenticated;
grant execute on function public.bp_ping_job(text, text) to service_role;

-- ------------------------------------------------------------------ AI credits (Lee, Dec 14) ----
-- The pill-bottle scan and the recipe helpers use prepaid Anthropic API credits. Anthropic has no
-- way for an app to read the balance, so the function writes down what each AI call cost (ai_usage),
-- Lee types the balance from his Billing page (and any purchase), and every morning his device gets
-- "about $X left". Only a device with the private credits key (never in this repo) can see or change it.
create table if not exists public.ai_usage (
  id            bigserial primary key,
  at            timestamptz not null default now(),
  kind          text not null check (length(kind) <= 20),
  model         text not null default '' check (length(model) <= 80),
  input_tokens  integer not null default 0,
  output_tokens integer not null default 0,
  cache_read    integer not null default 0,
  cache_write   integer not null default 0,
  cost          numeric(12, 6) not null default 0
);
create index if not exists ai_usage_at on public.ai_usage (at);
alter table public.ai_usage enable row level security;

create table if not exists public.ai_credits (
  id         integer primary key default 1 check (id = 1),
  key_hash   text not null,
  balance    numeric(12, 4),           -- what the Billing page said (or after a purchase) ...
  set_at     timestamptz,              -- ... at this moment; AI use after it is subtracted
  low_at     numeric(10, 2) not null default 5,
  daily_sent date
);
alter table public.ai_credits enable row level security;
-- OpenAI too (Lee, Dec 15: "I don't want to figure out a balance on both", and he approves every purchase himself,
-- no automatic refills). Neither company lets an app read the balance, so each one is: the balance he typed (or
-- after "I added $X"), minus what BP Diary's AI used there since. Claude = everything but pictures; OpenAI = pictures.
alter table public.ai_credits add column if not exists openai_balance numeric(12, 4);
alter table public.ai_credits add column if not exists openai_set_at timestamptz;
alter table public.ai_credits add column if not exists openai_low_at numeric(10, 2) not null default 3;
-- How much he approves adding when one runs low (his card is saved at each site; he confirms each purchase there).
alter table public.ai_credits add column if not exists topup_amount numeric(10, 2) not null default 20;
alter table public.ai_credits add column if not exists openai_topup_amount numeric(10, 2) not null default 10;
-- An auto top-up idea from earlier on Dec 15, dropped the same morning (Lee wants to approve each purchase).
drop function if exists public.bp_credits_mode(text, boolean, numeric, date);
alter table public.ai_credits drop column if exists auto_reload;
alter table public.ai_credits drop column if exists month_watch;

create table if not exists public.ai_credit_subs (
  endpoint   text primary key check (
               length(endpoint) <= 1000 and
               endpoint ~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/'),
  p256dh     text not null check (length(p256dh) between 40 and 200),
  auth       text not null check (length(auth) between 10 and 100),
  created_at timestamptz not null default now()
);
alter table public.ai_credit_subs enable row level security;

-- Server only: one AI call's cost.
create or replace function public.bp_ai_log(p_kind text, p_model text, p_in integer, p_out integer,
  p_cache_read integer, p_cache_write integer, p_cost numeric)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.ai_usage (kind, model, input_tokens, output_tokens, cache_read, cache_write, cost)
  values (left(coalesce(p_kind, ''), 20), left(coalesce(p_model, ''), 80), greatest(coalesce(p_in, 0), 0),
          greatest(coalesce(p_out, 0), 0), greatest(coalesce(p_cache_read, 0), 0), greatest(coalesce(p_cache_write, 0), 0),
          greatest(coalesce(p_cost, 0), 0));
$$;

-- The numbers the card and the morning notification show. p_day = today in Chicago.
create or replace function public.bp_credits_numbers(p_day date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  c public.ai_credits;
  spent numeric; yday numeric; today numeric; recent numeric; first_at timestamptz; days numeric; per_day numeric;
  kinds jsonb; photos_month numeric; photos_n integer;
  claude_month numeric; o_spent numeric; o_yday numeric; o_today numeric; o_recent numeric; o_first timestamptz; o_days numeric; o_per_day numeric;
begin
  select * into c from public.ai_credits where id = 1;
  if not found then return null; end if;
  select coalesce(sum(cost), 0) into spent from public.ai_usage where c.set_at is not null and at > c.set_at and kind <> 'photo';
  select coalesce(sum(cost), 0) into yday from public.ai_usage where (at at time zone 'America/Chicago')::date = p_day - 1 and kind <> 'photo';
  select coalesce(sum(cost), 0) into today from public.ai_usage where (at at time zone 'America/Chicago')::date = p_day and kind <> 'photo';
  select coalesce(sum(cost), 0) into claude_month from public.ai_usage
    where kind <> 'photo' and date_trunc('month', at at time zone 'America/Chicago') = date_trunc('month', p_day::timestamp);
  select coalesce(sum(cost), 0), count(*) into photos_month, photos_n from public.ai_usage
    where kind = 'photo' and date_trunc('month', at at time zone 'America/Chicago') = date_trunc('month', p_day::timestamp);
  select coalesce(jsonb_object_agg(kind, n), '{}'::jsonb) into kinds
    from (select kind, count(*) n from public.ai_usage where (at at time zone 'America/Chicago')::date = p_day - 1 group by kind) k;
  -- Average per day over the last 14 days (or since the first AI call, if that's sooner).
  select min(at) into first_at from public.ai_usage where at > now() - interval '14 days' and kind <> 'photo';
  select coalesce(sum(cost), 0) into recent from public.ai_usage where at > now() - interval '14 days' and kind <> 'photo';
  days := case when first_at is null then 0 else greatest(1, least(14, ceil(extract(epoch from now() - first_at) / 86400))) end;
  per_day := case when days > 0 then recent / days else 0 end;
  -- OpenAI (recipe pictures), the same way (Lee, Dec 15).
  select coalesce(sum(cost), 0) into o_spent from public.ai_usage where c.openai_set_at is not null and at > c.openai_set_at and kind = 'photo';
  select coalesce(sum(cost), 0) into o_yday from public.ai_usage where (at at time zone 'America/Chicago')::date = p_day - 1 and kind = 'photo';
  select coalesce(sum(cost), 0) into o_today from public.ai_usage where (at at time zone 'America/Chicago')::date = p_day and kind = 'photo';
  select min(at) into o_first from public.ai_usage where at > now() - interval '14 days' and kind = 'photo';
  select coalesce(sum(cost), 0) into o_recent from public.ai_usage where at > now() - interval '14 days' and kind = 'photo';
  o_days := case when o_first is null then 0 else greatest(1, least(14, ceil(extract(epoch from now() - o_first) / 86400))) end;
  o_per_day := case when o_days > 0 then o_recent / o_days else 0 end;
  return jsonb_build_object(
    'balance', case when c.balance is null then null else round(c.balance - spent, 2) end,
    'set_at', c.set_at, 'low_at', c.low_at,
    'yesterday', round(yday, 2), 'today', round(today, 2), 'per_day', round(per_day, 3),
    'kinds', kinds, 'photos_month', round(photos_month, 2), 'photos_count', photos_n,
    'days_left', case when c.balance is null or per_day <= 0 then null else floor(greatest(c.balance - spent, 0) / per_day) end,
    'claude_month', round(claude_month, 2),
    'openai_balance', case when c.openai_balance is null then null else round(c.openai_balance - o_spent, 2) end,
    'openai_set_at', c.openai_set_at, 'openai_low_at', c.openai_low_at,
    'topup', c.topup_amount, 'openai_topup', c.openai_topup_amount,
    'openai_yesterday', round(o_yday, 2), 'openai_today', round(o_today, 2), 'openai_per_day', round(o_per_day, 3),
    'openai_days_left', case when c.openai_balance is null or o_per_day <= 0 then null else floor(greatest(c.openai_balance - o_spent, 0) / o_per_day) end);
end;
$$;

create or replace function public.bp_credits_ok(p_key text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.ai_credits where id = 1 and key_hash = public.bp_hash(p_key) and length(coalesce(p_key, '')) between 20 and 80);
$$;

-- From the credits card: the numbers, and whether this device gets the morning notification.
create or replace function public.bp_credits_status(p_key text, p_day date, p_endpoint text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.bp_credits_ok(p_key) then return null; end if;
  return public.bp_credits_numbers(p_day) ||
    jsonb_build_object('notify', exists (select 1 from public.ai_credit_subs where endpoint = coalesce(p_endpoint, '')));
end;
$$;

-- "My balance on the Billing page is $X" (p_add false) or "I bought $X" (p_add true).
create or replace function public.bp_credits_set(p_key text, p_amount numeric, p_add boolean, p_day date)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare cur numeric;
begin
  if not public.bp_credits_ok(p_key) or p_amount is null or p_amount < 0 or p_amount > 100000 then return null; end if;
  if p_add then
    cur := greatest(coalesce((public.bp_credits_numbers(p_day)->>'balance')::numeric, 0), 0);
    update public.ai_credits set balance = cur + p_amount, set_at = now() where id = 1;
  else
    update public.ai_credits set balance = p_amount, set_at = now() where id = 1;
  end if;
  return public.bp_credits_numbers(p_day);
end;
$$;

create or replace function public.bp_credits_low(p_key text, p_low numeric)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.bp_credits_ok(p_key) or p_low is null or p_low < 0 or p_low > 10000 then return false; end if;
  update public.ai_credits set low_at = p_low where id = 1;
  return true;
end;
$$;

-- Either company's balance (Lee, Dec 15): "the Billing page says $X" (add = false) or "I added $X" (add = true),
-- and the amount to warn below. p_company: 'claude' or 'openai'.
create or replace function public.bp_credits_set_for(p_key text, p_company text, p_amount numeric, p_add boolean, p_day date)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare cur numeric;
begin
  if not public.bp_credits_ok(p_key) or p_company not in ('claude', 'openai')
    or p_amount is null or p_amount < 0 or p_amount > 100000 then return null; end if;
  if p_company = 'claude' then
    cur := case when p_add then greatest(coalesce((public.bp_credits_numbers(p_day)->>'balance')::numeric, 0), 0) else 0 end; -- an estimate below $0 counts as $0
    update public.ai_credits set balance = cur + p_amount, set_at = now() where id = 1;
  else
    cur := case when p_add then greatest(coalesce((public.bp_credits_numbers(p_day)->>'openai_balance')::numeric, 0), 0) else 0 end;
    update public.ai_credits set openai_balance = cur + p_amount, openai_set_at = now() where id = 1;
  end if;
  return public.bp_credits_numbers(p_day);
end;
$$;

create or replace function public.bp_credits_low_for(p_key text, p_company text, p_low numeric, p_topup numeric)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.bp_credits_ok(p_key) or p_company not in ('claude', 'openai')
    or (p_low is not null and (p_low < 0 or p_low > 10000)) or (p_topup is not null and (p_topup < 5 or p_topup > 10000)) then return false; end if;
  if p_company = 'claude' then
    update public.ai_credits set low_at = coalesce(p_low, low_at), topup_amount = coalesce(p_topup, topup_amount) where id = 1;
  else
    update public.ai_credits set openai_low_at = coalesce(p_low, openai_low_at), openai_topup_amount = coalesce(p_topup, openai_topup_amount) where id = 1;
  end if;
  return true;
end;
$$;

create or replace function public.bp_credits_sub(p_key text, p_endpoint text, p_p256dh text, p_auth text, p_on boolean)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.bp_credits_ok(p_key) then return false; end if;
  if p_on then
    if (select count(*) from public.ai_credit_subs) >= 5 and not exists (select 1 from public.ai_credit_subs where endpoint = p_endpoint) then
      raise exception 'too many devices' using errcode = '53400';
    end if;
    insert into public.ai_credit_subs (endpoint, p256dh, auth) values (p_endpoint, p_p256dh, p_auth)
    on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth;
  else
    delete from public.ai_credit_subs where endpoint = p_endpoint;
  end if;
  return true;
end;
$$;

-- Server only: the morning job. Returns null if already sent today (or not set up); marks today as sent.
create or replace function public.bp_credits_daily(p_day date)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare subs jsonb;
begin
  update public.ai_credits set daily_sent = p_day where id = 1 and (daily_sent is null or daily_sent < p_day);
  if not found then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)), '[]'::jsonb)
    into subs from public.ai_credit_subs;
  return public.bp_credits_numbers(p_day) || jsonb_build_object('subs', subs);
end;
$$;

-- Server only: "Send a test" from the card (needs the key; any day; doesn't mark today as sent).
create or replace function public.bp_credits_test(p_key text, p_day date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.bp_credits_ok(p_key) then return null; end if;
  return public.bp_credits_numbers(p_day) || jsonb_build_object('subs',
    (select coalesce(jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)), '[]'::jsonb) from public.ai_credit_subs));
end;
$$;

-- Server only: forget devices whose notification address is gone.
create or replace function public.bp_credits_drop(p_endpoints text[])
returns void
language sql security definer set search_path = ''
as $$ delete from public.ai_credit_subs where endpoint = any (p_endpoints); $$;

revoke all on function public.bp_ai_log(text, text, integer, integer, integer, integer, numeric) from public, anon, authenticated;
revoke all on function public.bp_credits_numbers(date) from public, anon, authenticated;
revoke all on function public.bp_credits_ok(text) from public, anon, authenticated;
revoke all on function public.bp_credits_daily(date) from public, anon, authenticated;
revoke all on function public.bp_credits_test(text, date) from public, anon, authenticated;
revoke all on function public.bp_credits_drop(text[]) from public, anon, authenticated;
revoke all on function public.bp_credits_status(text, date, text) from public;
revoke all on function public.bp_credits_set(text, numeric, boolean, date) from public;
revoke all on function public.bp_credits_low(text, numeric) from public;
revoke all on function public.bp_credits_set_for(text, text, numeric, boolean, date) from public;
revoke all on function public.bp_credits_low_for(text, text, numeric, numeric) from public;
revoke all on function public.bp_credits_sub(text, text, text, text, boolean) from public;
grant execute on function public.bp_ai_log(text, text, integer, integer, integer, integer, numeric) to service_role;
grant execute on function public.bp_credits_daily(date) to service_role;
grant execute on function public.bp_credits_test(text, date) to service_role;
grant execute on function public.bp_credits_drop(text[]) to service_role;
grant execute on function public.bp_credits_status(text, date, text) to anon, authenticated;
grant execute on function public.bp_credits_set(text, numeric, boolean, date) to anon, authenticated;
grant execute on function public.bp_credits_low(text, numeric) to anon, authenticated;
grant execute on function public.bp_credits_set_for(text, text, numeric, boolean, date) to anon, authenticated;
grant execute on function public.bp_credits_low_for(text, text, numeric, numeric) to anon, authenticated;
grant execute on function public.bp_credits_sub(text, text, text, text, boolean) to anon, authenticated;
-- The private key's hash is put into ai_credits by hand (SUPABASE-STEPS), never in this file.

-- ------------------------------------------------------------- AI recipe photos (Lee, Dec 14) ----
-- One OpenAI picture per dish, saved once in this public bucket (named by a hash of the dish), shared by her
-- devices and family. Limits keep the picture bill small: 40 new pictures a day per diary or device, 120 in all.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', true, 2097152, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update set public = true;

create table if not exists public.photo_log (
  at  timestamptz not null default now(),
  who text not null
);
create index if not exists photo_log_at on public.photo_log (at);
alter table public.photo_log enable row level security;

create or replace function public.bp_photo_gate(p_code text, p_owner_key text, p_device_key text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  fid uuid;
  me text;
begin
  if p_code is not null and p_owner_key is not null then
    fid := public.bp_owner_family(p_code, p_owner_key);
    if fid is null then return 'not_allowed'; end if;
    me := fid::text;
  elsif p_code is not null then
    -- A family member's device viewing her Meals (Lee, Dec 14); counts toward the same family's daily limit.
    fid := (select f.id from public.families f where f.share_code_hash = public.bp_hash(p_code));
    if fid is null then return 'not_allowed'; end if;
    me := fid::text;
  elsif p_device_key is not null and length(p_device_key) between 20 and 80 then
    me := public.bp_hash(p_device_key);
  else
    return 'not_allowed';
  end if;
  delete from public.photo_log where at < now() - interval '7 days';
  if (select count(*) from public.photo_log l where l.who = me and l.at > now() - interval '1 day') >= 40 then return 'limit'; end if;
  if (select count(*) from public.photo_log l where l.at > now() - interval '1 day') >= 120 then return 'busy'; end if;
  insert into public.photo_log (who) values (me);
  return 'ok';
end;
$$;
revoke all on function public.bp_photo_gate(text, text, text) from public, anon, authenticated;
grant execute on function public.bp_photo_gate(text, text, text) to service_role;

-- ------------------------------------------------------------- shared recipe links (Lee, Dec 14) ----
-- "Share" on a recipe makes a short link (…/bp-diary/?recipe=<id>) that opens that recipe on the site, so the
-- person can look around BP Diary. Only the dish itself is stored: title, summary, numbers, ingredients, steps,
-- nutrition and the picture link. Never a name, a diary, medicines or notes. The same recipe gets the same id.
create table if not exists public.shared_recipes (
  id         text primary key check (id ~ '^[0-9a-f]{12}$'),
  data       jsonb not null check (octet_length(data::text) <= 20000),
  created_at timestamptz not null default now(),
  opened     integer not null default 0
);
create index if not exists shared_recipes_created on public.shared_recipes (created_at);
alter table public.shared_recipes enable row level security;

create or replace function public.bp_share_recipe(p_data jsonb)
returns text
language plpgsql security definer set search_path = ''
as $$
declare rid text;
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 20000
     or coalesce(length(p_data->>'title'), 0) < 3 or jsonb_typeof(p_data->'ingredients') <> 'array' then
    raise exception 'bad recipe' using errcode = '22023';
  end if;
  rid := left(md5(p_data::text), 12);
  if exists (select 1 from public.shared_recipes where id = rid) then return rid; end if;
  if (select count(*) from public.shared_recipes where created_at > now() - interval '1 day') >= 500 then
    raise exception 'too many shared recipes today' using errcode = '53400';
  end if;
  insert into public.shared_recipes (id, data) values (rid, p_data) on conflict (id) do nothing;
  return rid;
end;
$$;

create or replace function public.bp_get_recipe(p_id text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare d jsonb;
begin
  if p_id is null or p_id !~ '^[0-9a-f]{12}$' then return null; end if;
  update public.shared_recipes set opened = opened + 1 where id = p_id returning data into d;
  return d;
end;
$$;
revoke all on function public.bp_share_recipe(jsonb) from public;
revoke all on function public.bp_get_recipe(text) from public;
grant execute on function public.bp_share_recipe(jsonb) to anon, authenticated;
grant execute on function public.bp_get_recipe(text) to anon, authenticated;

-- ------------------------------------------------------------------ missed reading (Dec 19, 2026) ----
-- If she hasn't taken the morning reading by 10 AM, or the evening reading by 9 PM (Central), every device that
-- follows her is told. missed_sent makes sure a family is told once per day and reading.
create table if not exists public.missed_sent (
  family_id uuid not null references public.families(id) on delete cascade,
  day       date not null,
  session   text not null check (session in ('morning', 'evening')),
  sent_at   timestamptz not null default now(),
  primary key (family_id, day, session)
);
alter table public.missed_sent enable row level security;
revoke all on public.missed_sent from anon, authenticated;

-- Server only: every family with a follower device and no reading for that day and time of day, not yet told.
-- Claims it (so a second run sends nothing), then returns her name and the follower devices.
create or replace function public.bp_missed_due(p_day date, p_session text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  out jsonb;
begin
  if p_day is null or p_session is null or p_session not in ('morning', 'evening') then
    return '[]'::jsonb;
  end if;
  with fams as (
    insert into public.missed_sent (family_id, day, session)
    select distinct s.family_id, p_day, p_session from public.push_subs s
    where s.role = 'follower'
      and not exists (select 1 from public.readings r
                      where r.family_id = s.family_id and r.day = p_day and r.session = p_session and not r.deleted)
    on conflict do nothing
    returning family_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'name', (select f.display_name from public.families f where f.id = fams.family_id),
    'subs', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subs s where s.family_id = fams.family_id and s.role = 'follower'), '[]'::jsonb)
  )), '[]'::jsonb) into out from fams;
  delete from public.missed_sent where day < p_day - 30;
  return out;
end;
$$;
revoke all on function public.bp_missed_due(date, text) from public, anon, authenticated;
grant execute on function public.bp_missed_due(date, text) to service_role;

-- A marked test of the missed-reading notice. A pass is a row put here by hand in the SQL editor (the hash of a
-- random word, the family, and optionally one device); it works once and for 15 minutes.
create table if not exists public.missed_test (
  pass_hash text primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  endpoint  text,                          -- null = every device that follows her
  made_at   timestamptz not null default now()
);
alter table public.missed_test enable row level security;
revoke all on public.missed_test from anon, authenticated;

create or replace function public.bp_missed_test(p_pass text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  t public.missed_test;
begin
  delete from public.missed_test where made_at < now() - interval '15 minutes';
  delete from public.missed_test m where m.pass_hash = public.bp_hash(p_pass) returning m.* into t;
  if t.family_id is null then return null; end if;
  return jsonb_build_object(
    'name', (select f.display_name from public.families f where f.id = t.family_id),
    'subs', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subs s
      where s.family_id = t.family_id and s.role = 'follower' and (t.endpoint is null or s.endpoint = t.endpoint)), '[]'::jsonb));
end;
$$;
revoke all on function public.bp_missed_test(text) from public, anon, authenticated;
grant execute on function public.bp_missed_test(text) to service_role;

-- A one-time news notice about an update (Dec 22, 2026). A pass is a row put here by hand in the SQL editor: the hash
-- of a random word, the family, who gets it (follower = devices that follow her, owner = her own devices) and the
-- words. It works once and for 15 minutes. The function action is 'news'.
create table if not exists public.news_pass (
  pass_hash text primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  role      text not null check (role in ('follower', 'owner')),
  title     text not null check (char_length(title) between 1 and 80),
  body      text not null check (char_length(body) between 1 and 240),
  made_at   timestamptz not null default now()
);
alter table public.news_pass enable row level security;
revoke all on public.news_pass from anon, authenticated;

create or replace function public.bp_news(p_pass text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  t public.news_pass;
begin
  delete from public.news_pass where made_at < now() - interval '15 minutes';
  delete from public.news_pass m where m.pass_hash = public.bp_hash(p_pass) returning m.* into t;
  if t.family_id is null then return null; end if;
  return jsonb_build_object(
    'title', t.title, 'body', t.body,
    'subs', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subs s
      where s.family_id = t.family_id and s.role = t.role), '[]'::jsonb));
end;
$$;
revoke all on function public.bp_news(text) from public, anon, authenticated;
grant execute on function public.bp_news(text) to service_role;

-- Every minute, send the alerts whose wait is over (Supabase Cron = pg_cron + pg_net).
-- Keep this block last: if it fails, everything above is already in place, and the function
-- also sends due alerts whenever it runs for any other reason.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule(
  'bp-alert-flush',
  '* * * * *',
  $cron$ select net.http_post(
    url := 'https://hfovdlyuriixnzentfnr.supabase.co/functions/v1/notify-family',
    body := '{"action":"flush"}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb
  ) $cron$
);

-- Sundays at 14:00 and 15:00 UTC: one of them is 9 AM in Chicago (daylight time or standard time). The function
-- sends on Sunday from 9 AM Chicago time, and weekly_sent stops a second send that week.
select cron.schedule(
  'bp-weekly-report',
  '0 14,15 * * 0',
  $cron$ select net.http_post(
    url := 'https://hfovdlyuriixnzentfnr.supabase.co/functions/v1/notify-family',
    body := '{"action":"weekly"}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb
  ) $cron$
);

-- Every morning at 13:00 and 14:00 UTC: one of them is 7 AM in Chicago (standard or daylight time). The function
-- sends from 7 AM Chicago time, and daily_sent stops a second send that day.
select cron.schedule(
  'bp-credits-daily',
  '0 13,14 * * *',
  $cron$ select net.http_post(
    url := 'https://hfovdlyuriixnzentfnr.supabase.co/functions/v1/notify-family',
    body := '{"action":"credits_daily"}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb
  ) $cron$
);

-- Missed reading: 15:00 and 16:00 UTC (one of them is 10 AM in Chicago) and 02:00 and 03:00 UTC (one of them is
-- 9 PM). The function only sends from 10 AM and from 9 PM Chicago time, and missed_sent stops a second send.
select cron.schedule(
  'bp-missed-reading',
  '0 2,3,15,16 * * *',
  $cron$ select net.http_post(
    url := 'https://hfovdlyuriixnzentfnr.supabase.co/functions/v1/notify-family',
    body := '{"action":"missed"}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb
  ) $cron$
);
