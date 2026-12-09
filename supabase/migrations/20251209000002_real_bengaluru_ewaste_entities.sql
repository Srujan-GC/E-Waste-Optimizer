-- Migration: 20251209000002_real_bengaluru_ewaste_entities.sql
-- Non-destructive upgrade for real-world Bengaluru E-Waste infrastructure:
--   wards (counters), ewaste_bins (nullable telemetry + verification states),
--   collection_centres, authorized_recyclers, dwcc_centres, bin_fill_readings,
--   location_sources, proposed_collection_points, and strict RLS.

create extension if not exists pgcrypto;

-- 0. Ensure profiles carries role metadata for Admin RBAC policies
alter table public.profiles
  add column if not exists role text not null default 'RESIDENT'
  check (role in ('RESIDENT', 'ADMIN'));

-- =========================================================================
-- 1. WARDS (Extend GBA 2025 wards with verified facility breakdown counts)
-- =========================================================================
alter table public.wards
  add column if not exists confirmed_public_bins integer not null default 0,
  add column if not exists historical_bins_count integer not null default 0,
  add column if not exists verified_centres_count integer not null default 0,
  add column if not exists recyclers_count integer not null default 0,
  add column if not exists dwcc_count integer not null default 0,
  add column if not exists proposed_count integer not null default 0,
  add column if not exists has_verified_public_bin boolean not null default false;

-- =========================================================================
-- 2. EWASTE_BINS (Nullable telemetry — never coerce missing fill to 0%)
-- =========================================================================
alter table public.ewaste_bins
  alter column current_fill_percent drop default;

alter table public.ewaste_bins
  add column if not exists bin_code text,
  add column if not exists locality text,
  add column if not exists pincode text,
  add column if not exists ward_number integer,
  add column if not exists ward_name text,
  add column if not exists corporation text,
  add column if not exists bin_category text not null default 'Public E-Waste Drop Box',
  add column if not exists waste_types text not null default 'Phones, chargers, cables, batteries, small electronics',
  add column if not exists operational_status text not null default 'awaiting_verification',
  add column if not exists verification_status text not null default 'PENDING_VERIFICATION',
  add column if not exists installation_date date,
  add column if not exists measurement_type text,
  add column if not exists sensor_id text,
  add column if not exists last_verified timestamptz,
  add column if not exists data_source text not null default 'Public Environmental Record',
  add column if not exists source_url text,
  add column if not exists confidence text not null default 'medium',
  add column if not exists updated_by text,
  add column if not exists notes text,
  add column if not exists dedup_hash text;

-- Remove overly restrictive default status constraints if any and enforce valid enums
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ewaste_bins_operational_status_chk') then
    alter table public.ewaste_bins
      add constraint ewaste_bins_operational_status_chk
      check (operational_status in ('operational', 'awaiting_verification', 'inactive', 'maintenance'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'ewaste_bins_verification_status_chk') then
    alter table public.ewaste_bins
      add constraint ewaste_bins_verification_status_chk
      check (verification_status in ('VERIFIED', 'ADDRESS_IDENTIFIED', 'PENDING_VERIFICATION', 'HISTORICAL', 'INACTIVE'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'ewaste_bins_valid_coords_chk') then
    alter table public.ewaste_bins
      add constraint ewaste_bins_valid_coords_chk check (
        (latitude is null and longitude is null)
        or (
          latitude is not null and longitude is not null
          and latitude between -90 and 90
          and longitude between -180 and 180
          and not (latitude = 0 and longitude = 0)
        )
      );
  end if;
end $$;

create unique index if not exists idx_ewaste_bins_code_uniq
  on public.ewaste_bins (bin_code) where bin_code is not null;
create unique index if not exists idx_ewaste_bins_dedup_uniq
  on public.ewaste_bins (dedup_hash) where dedup_hash is not null;
create index if not exists idx_ewaste_bins_ward_id on public.ewaste_bins (ward_id);
create index if not exists idx_ewaste_bins_verification on public.ewaste_bins (verification_status);
create index if not exists idx_ewaste_bins_operational on public.ewaste_bins (operational_status);
create index if not exists idx_ewaste_bins_coords on public.ewaste_bins (latitude, longitude);

-- =========================================================================
-- 3. COLLECTION_CENTRES (KSPCB / PRO / Authorized Drop-off Hubs)
-- =========================================================================
alter table public.collection_centres
  drop constraint if exists collection_centres_verification_status_check;

alter table public.collection_centres
  add column if not exists locality text,
  add column if not exists pincode text,
  add column if not exists ward_number integer,
  add column if not exists ward_name text,
  add column if not exists email text,
  add column if not exists operational_status text not null default 'operational',
  add column if not exists confidence text not null default 'high',
  add column if not exists notes text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'collection_centres_verification_status_chk') then
    alter table public.collection_centres
      add constraint collection_centres_verification_status_chk
      check (verification_status in (
        'verified_government',
        'verified_cpcb',
        'VERIFIED',
        'ADDRESS_IDENTIFIED',
        'PENDING_VERIFICATION',
        'HISTORICAL',
        'INACTIVE',
        'pending_verification',
        'unverified_listing'
      ));
  end if;
end $$;

-- =========================================================================
-- 4. AUTHORIZED_RECYCLERS (Unified CPCB / KSPCB Recycler Table + ward links)
-- =========================================================================
alter table public.recyclers
  add column if not exists ward_number integer,
  add column if not exists ward_name text,
  add column if not exists corporation text,
  add column if not exists pincode text;

create table if not exists public.authorized_recyclers (
  id uuid primary key default gen_random_uuid(),
  recycler_code text,
  recycler_name text not null,
  registered_address text not null,
  locality text,
  pincode text,
  district text,
  state text not null default 'KARNATAKA',
  latitude double precision,
  longitude double precision,
  ward_id bigint references public.wards(id) on delete set null,
  ward_number integer,
  ward_name text,
  corporation text,
  authorization_number text,
  installed_capacity_mta numeric(12, 2),
  contact_number text,
  email text,
  registration_status text not null,
  verification_status text not null default 'VERIFIED',
  authorization_source text not null default 'CPCB EPR E-Waste Portal',
  coordinate_source text not null default 'unverified_no_coordinates',
  source_url text not null default 'https://www.eprewaste.cpcb.gov.in/',
  last_verified timestamptz,
  confidence text not null default 'high',
  dedup_hash text not null,
  created_at timestamptz not null default now(),
  constraint authorized_recyclers_dedup_unique unique (dedup_hash)
);

create index if not exists idx_auth_recyclers_ward_id on public.authorized_recyclers (ward_id);
create index if not exists idx_auth_recyclers_district on public.authorized_recyclers (district);
create index if not exists idx_auth_recyclers_coords on public.authorized_recyclers (latitude, longitude);

-- =========================================================================
-- 5. DWCC_CENTRES (BBMP / BSWML Dry Waste Collection Centres)
-- =========================================================================
create table if not exists public.dwcc_centres (
  id uuid primary key default gen_random_uuid(),
  dwcc_code text,
  centre_name text not null,
  address text not null,
  locality text,
  pincode text,
  latitude double precision,
  longitude double precision,
  ward_id bigint references public.wards(id) on delete set null,
  ward_number integer,
  ward_name text,
  corporation text,
  constituency text,
  accepts_ewaste boolean not null default false,
  ewaste_routing_note text,
  operational_status text not null default 'operational'
    check (operational_status in ('operational', 'awaiting_verification', 'inactive', 'maintenance')),
  verification_status text not null default 'ADDRESS_IDENTIFIED'
    check (verification_status in ('VERIFIED', 'ADDRESS_IDENTIFIED', 'PENDING_VERIFICATION', 'HISTORICAL', 'INACTIVE')),
  operator_name text,
  contact_number text,
  data_source text not null,
  source_url text,
  last_verified timestamptz,
  confidence text not null default 'medium',
  notes text,
  dedup_hash text not null,
  created_at timestamptz not null default now(),
  constraint dwcc_centres_dedup_unique unique (dedup_hash)
);

create unique index if not exists idx_dwcc_code_uniq
  on public.dwcc_centres (dwcc_code) where dwcc_code is not null;
create index if not exists idx_dwcc_ward_id on public.dwcc_centres (ward_id);
create index if not exists idx_dwcc_accepts_ewaste on public.dwcc_centres (accepts_ewaste);
create index if not exists idx_dwcc_coords on public.dwcc_centres (latitude, longitude);

-- =========================================================================
-- 6. BIN_FILL_READINGS (Genuine telemetry & physical audit logs ONLY)
-- =========================================================================
create table if not exists public.bin_fill_readings (
  id uuid primary key default gen_random_uuid(),
  bin_id uuid references public.ewaste_bins(id) on delete cascade,
  bin_code text,
  fill_percentage integer not null check (fill_percentage between 0 and 100),
  measurement_type text not null
    check (measurement_type in ('sensor', 'admin_inspection', 'historical', 'resident_report')),
  sensor_id text,
  measured_at timestamptz not null default now(),
  data_source text not null,
  verified_by text,
  verified_at timestamptz,
  confidence text not null default 'high',
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_fill_readings_bin_id on public.bin_fill_readings (bin_id, measured_at desc);
create index if not exists idx_fill_readings_type on public.bin_fill_readings (measurement_type);

-- =========================================================================
-- 7. LOCATION_SOURCES (Provenance & verification audit metadata)
-- =========================================================================
create table if not exists public.location_sources (
  id uuid primary key default gen_random_uuid(),
  source_key text not null unique,
  source_name text not null,
  publisher text not null,
  source_type text not null,
  source_url text,
  access_status text not null default 'accessible',
  records_count integer not null default 0,
  verification_notes text,
  last_checked_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- =========================================================================
-- 8. PROPOSED_COLLECTION_POINTS (Separate planning layer — off operational map)
-- =========================================================================
create table if not exists public.proposed_collection_points (
  id uuid primary key default gen_random_uuid(),
  proposal_code text,
  point_name text not null,
  proposed_address text,
  locality text,
  pincode text,
  latitude double precision,
  longitude double precision,
  ward_id bigint references public.wards(id) on delete set null,
  ward_number integer,
  ward_name text,
  corporation text,
  category text not null default 'Proposed Public E-Waste Drop Box',
  rationale text,
  status text not null default 'proposed'
    check (status in ('proposed', 'under_review', 'approved', 'rejected')),
  data_source text not null default 'Ward Coverage Gap Analysis',
  source_url text,
  proposed_by text,
  created_at timestamptz not null default now()
);

create index if not exists idx_proposed_ward_id on public.proposed_collection_points (ward_id);
create index if not exists idx_proposed_status on public.proposed_collection_points (status);

-- =========================================================================
-- ROW-LEVEL SECURITY (Public read-only; strict admin-only writes)
-- =========================================================================
alter table public.ewaste_bins enable row level security;
alter table public.authorized_recyclers enable row level security;
alter table public.dwcc_centres enable row level security;
alter table public.bin_fill_readings enable row level security;
alter table public.location_sources enable row level security;
alter table public.proposed_collection_points enable row level security;

-- Public read policies
drop policy if exists "Public read ewaste_bins" on public.ewaste_bins;
create policy "Public read ewaste_bins" on public.ewaste_bins for select using (true);

drop policy if exists "Public read authorized_recyclers" on public.authorized_recyclers;
create policy "Public read authorized_recyclers" on public.authorized_recyclers for select using (true);

drop policy if exists "Public read dwcc_centres" on public.dwcc_centres;
create policy "Public read dwcc_centres" on public.dwcc_centres for select using (true);

drop policy if exists "Public read bin_fill_readings" on public.bin_fill_readings;
create policy "Public read bin_fill_readings" on public.bin_fill_readings for select using (true);

drop policy if exists "Public read location_sources" on public.location_sources;
create policy "Public read location_sources" on public.location_sources for select using (true);

drop policy if exists "Public read proposed_collection_points" on public.proposed_collection_points;
create policy "Public read proposed_collection_points" on public.proposed_collection_points for select using (true);

-- Admin write policies for operational & verification tables
drop policy if exists "Admin manage ewaste_bins" on public.ewaste_bins;
create policy "Admin manage ewaste_bins"
  on public.ewaste_bins
  for all
  to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN'));

drop policy if exists "Admin manage collection_centres" on public.collection_centres;
create policy "Admin manage collection_centres"
  on public.collection_centres
  for all
  to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN'));

drop policy if exists "Admin manage dwcc_centres" on public.dwcc_centres;
create policy "Admin manage dwcc_centres"
  on public.dwcc_centres
  for all
  to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN'));

drop policy if exists "Admin manage bin_fill_readings" on public.bin_fill_readings;
create policy "Admin manage bin_fill_readings"
  on public.bin_fill_readings
  for all
  to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN'));

drop policy if exists "Admin manage proposed_collection_points" on public.proposed_collection_points;
create policy "Admin manage proposed_collection_points"
  on public.proposed_collection_points
  for all
  to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN'));
