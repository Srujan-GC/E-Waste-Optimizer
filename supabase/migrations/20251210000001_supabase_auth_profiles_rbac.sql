-- Migration: 20251210000001_supabase_auth_profiles_rbac.sql
-- Complete Supabase Auth, User Profiles, Auto-Provisioning Trigger,
-- Resident/Admin RBAC, Google SSO metadata sync, Bin Reports / Pickups / Rewards RLS,
-- and safe server-verified points & verification RPCs.

create extension if not exists pgcrypto;

-- =========================================================================
-- 1. PROFILES TABLE UPGRADE (Linked strictly to auth.users)
-- =========================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  avatar_url text,
  phone_number text,
  role text not null default 'RESIDENT',
  corporation text,
  ward_number integer,
  ward_name text not null default 'Bengaluru',
  points integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists email text,
  add column if not exists avatar_url text,
  add column if not exists phone_number text,
  add column if not exists corporation text,
  add column if not exists ward_number integer,
  add column if not exists updated_at timestamptz not null default now();

-- Ensure role column has strict check constraint and defaults to RESIDENT
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'role'
  ) then
    alter table public.profiles add column role text not null default 'RESIDENT';
  end if;
end $$;

update public.profiles
set role = upper(trim(role))
where role is not null and role <> upper(trim(role));

alter table public.profiles
  drop constraint if exists profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check check (upper(role) in ('RESIDENT', 'ADMIN'));

create unique index if not exists idx_profiles_email_uniq
  on public.profiles (lower(email)) where email is not null;

-- =========================================================================
-- 2. UPDATED_AT & PRIVILEGE ESCALATION PROTECTION TRIGGERS
-- =========================================================================
create or replace function public.set_profiles_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row
  execute function public.set_profiles_updated_at();

-- Prevent client-side privilege escalation (role or eco points mutation)
create or replace function public.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  pg_role text := current_user;
begin
  -- Allow trusted server service_role / postgres admin sessions
  if jwt_role = 'service_role' or pg_role in ('postgres', 'supabase_admin') then
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'Unauthorized: user role cannot be modified by client requests.';
  end if;

  if new.points is distinct from old.points then
    raise exception 'Unauthorized: eco points can only be updated by verified admin actions.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_profile_privilege_escalation on public.profiles;
create trigger trg_prevent_profile_privilege_escalation
  before update on public.profiles
  for each row
  execute function public.prevent_profile_privilege_escalation();

-- =========================================================================
-- 3. AUTO-PROVISION PROFILE ON AUTH.USERS INSERT / OAUTH METADATA UPDATE
-- =========================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  derived_name text;
  derived_avatar text;
  derived_ward text;
  derived_corp text;
  derived_phone text;
begin
  derived_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(new.raw_user_meta_data->>'name'), ''),
    split_part(coalesce(new.email, 'resident'), '@', 1)
  );
  derived_avatar := coalesce(
    nullif(trim(new.raw_user_meta_data->>'avatar_url'), ''),
    nullif(trim(new.raw_user_meta_data->>'picture'), '')
  );
  derived_ward := nullif(trim(coalesce(new.raw_user_meta_data->>'ward_name', '')), '');
  derived_corp := nullif(trim(coalesce(new.raw_user_meta_data->>'corporation', '')), '');
  derived_phone := nullif(trim(coalesce(new.raw_user_meta_data->>'phone_number', '')), '');

  insert into public.profiles (
    id,
    email,
    full_name,
    avatar_url,
    phone_number,
    ward_name,
    corporation,
    role,
    points,
    created_at,
    updated_at
  )
  values (
    new.id,
    lower(new.email),
    derived_name,
    derived_avatar,
    derived_phone,
    coalesce(derived_ward, 'Bengaluru'),
    derived_corp,
    'RESIDENT',
    0,
    coalesce(new.created_at, now()),
    now()
  )
  on conflict (id) do update
  set
    email = coalesce(lower(excluded.email), public.profiles.email),
    full_name = case
      when public.profiles.full_name is null or trim(public.profiles.full_name) = ''
      then excluded.full_name
      else public.profiles.full_name
    end,
    avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
    updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

drop trigger if exists on_auth_user_oauth_updated on auth.users;
create trigger on_auth_user_oauth_updated
  after update of email, raw_user_meta_data on auth.users
  for each row
  execute function public.handle_new_user();

-- =========================================================================
-- 4. TRUSTED ROLE CHECK HELPER
-- =========================================================================
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and upper(p.role) = 'ADMIN'
  );
$$;

-- =========================================================================
-- 5. EXTEND BIN_REPORTS, PICKUP_REQUESTS & REWARDS FOR USER OWNERSHIP
-- =========================================================================
create table if not exists public.bin_reports (
  id uuid primary key default gen_random_uuid(),
  ward_name text not null,
  bin_location text not null,
  reported_fill integer check (reported_fill between 0 and 100),
  waste_type text,
  photo_url text,
  notes text,
  review_status text default 'pending',
  created_at timestamptz default now()
);

alter table public.bin_reports
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists reporter_email text,
  add column if not exists bin_id text;

create index if not exists idx_bin_reports_user_id on public.bin_reports (user_id);
create index if not exists idx_bin_reports_status on public.bin_reports (review_status);

create table if not exists public.pickup_requests (
  id uuid primary key default gen_random_uuid(),
  resident_name text not null,
  phone text not null,
  address text not null,
  ward_name text not null,
  waste_category text,
  preferred_date date,
  notes text,
  status text default 'pending',
  created_at timestamptz default now()
);

alter table public.pickup_requests
  add column if not exists user_id uuid references auth.users(id) on delete set null;

create table if not exists public.rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  points integer not null,
  reason text not null,
  verified boolean default false,
  created_at timestamptz default now()
);

create index if not exists idx_rewards_user_id on public.rewards (user_id);

-- Safe public leaderboard view (exposes only display name, ward, points — never PII)
create or replace view public.community_leaderboard as
  select
    coalesce(nullif(trim(full_name), ''), 'Bengaluru Resident') as resident,
    coalesce(nullif(trim(ward_name), ''), 'Bengaluru') as ward,
    coalesce(points, 0) as points
  from public.profiles
  where upper(role) = 'RESIDENT'
  order by points desc, created_at asc
  limit 20;

grant select on public.community_leaderboard to anon, authenticated;

-- =========================================================================
-- 6. STRICT ROW LEVEL SECURITY POLICIES
-- =========================================================================

-- A. profiles
alter table public.profiles enable row level security;

drop policy if exists "Users read own profile or admin reads all" on public.profiles;
create policy "Users read own profile or admin reads all"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id or public.is_admin());

drop policy if exists "Users insert own resident profile" on public.profiles;
create policy "Users insert own resident profile"
  on public.profiles
  for insert
  to authenticated
  with check (
    auth.uid() = id
    and upper(role) = 'RESIDENT'
    and coalesce(points, 0) = 0
  );

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and upper(role) = (
      select upper(p.role) from public.profiles p where p.id = auth.uid()
    )
  );

-- B. pickup_requests (add Admin read & update policies alongside existing resident policies)
alter table public.pickup_requests enable row level security;

drop policy if exists "Admins manage all pickup requests" on public.pickup_requests;
create policy "Admins manage all pickup requests"
  on public.pickup_requests
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- C. bin_reports
alter table public.bin_reports enable row level security;

drop policy if exists "Users read own reports or admin reads all" on public.bin_reports;
create policy "Users read own reports or admin reads all"
  on public.bin_reports
  for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Authenticated users submit reports" on public.bin_reports;
create policy "Authenticated users submit reports"
  on public.bin_reports
  for insert
  to authenticated
  with check (user_id is null or auth.uid() = user_id);

drop policy if exists "Admins update bin reports" on public.bin_reports;
create policy "Admins update bin reports"
  on public.bin_reports
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- D. rewards
alter table public.rewards enable row level security;

drop policy if exists "Users read own rewards or admin reads all" on public.rewards;
create policy "Users read own rewards or admin reads all"
  on public.rewards
  for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Admins manage rewards" on public.rewards;
create policy "Admins manage rewards"
  on public.rewards
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- E. Admin write policies on GIS tables (applied safely when GIS migration has created them)
do $$
begin
  if to_regclass('public.wards') is not null then
    execute 'drop policy if exists "Admins manage wards" on public.wards';
    execute 'create policy "Admins manage wards" on public.wards for all to authenticated using (public.is_admin()) with check (public.is_admin())';
  end if;

  if to_regclass('public.recyclers') is not null then
    execute 'drop policy if exists "Admins manage recyclers" on public.recyclers';
    execute 'create policy "Admins manage recyclers" on public.recyclers for all to authenticated using (public.is_admin()) with check (public.is_admin())';
  end if;

  if to_regclass('public.data_import_logs') is not null then
    execute 'drop policy if exists "Admins insert import logs" on public.data_import_logs';
    execute 'create policy "Admins insert import logs" on public.data_import_logs for insert to authenticated with check (public.is_admin())';
  end if;
end $$;

-- =========================================================================
-- 7. SERVER-VERIFIED ADMIN RPCs FOR POINTS AWARDS
-- =========================================================================
create or replace function public.admin_verify_report_and_award(
  p_report_id uuid,
  p_review_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_prev_status text;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin role required.';
  end if;

  if p_review_status not in ('pending', 'verified', 'resolved') then
    raise exception 'Invalid review status.';
  end if;

  select user_id, review_status
  into v_user_id, v_prev_status
  from public.bin_reports
  where id = p_report_id
  for update;

  if not found then
    raise exception 'Report not found.';
  end if;

  update public.bin_reports
  set review_status = p_review_status
  where id = p_report_id;

  if p_review_status = 'verified' and coalesce(v_prev_status, '') <> 'verified' and v_user_id is not null then
    update public.profiles
    set points = coalesce(points, 0) + 50
    where id = v_user_id;

    insert into public.rewards (user_id, points, reason, verified)
    values (v_user_id, 50, 'Verified bin fill report', true);
  end if;
end;
$$;

create or replace function public.admin_update_pickup_and_award(
  p_pickup_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_prev_status text;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin role required.';
  end if;

  if p_status not in ('pending', 'scheduled', 'completed', 'cancelled') then
    raise exception 'Invalid pickup status.';
  end if;

  select user_id, status
  into v_user_id, v_prev_status
  from public.pickup_requests
  where id = p_pickup_id
  for update;

  if not found then
    raise exception 'Pickup request not found.';
  end if;

  update public.pickup_requests
  set status = p_status
  where id = p_pickup_id;

  if p_status = 'completed' and coalesce(v_prev_status, '') <> 'completed' and v_user_id is not null then
    update public.profiles
    set points = coalesce(points, 0) + 100
    where id = v_user_id;

    insert into public.rewards (user_id, points, reason, verified)
    values (v_user_id, 100, 'Completed doorstep e-waste pickup', true);
  end if;
end;
$$;

-- Note: To promote an existing verified user to ADMIN safely in SQL Editor (trusted server-side only):
-- update public.profiles set role = 'ADMIN' where lower(email) = 'admin@yourdomain.org';
