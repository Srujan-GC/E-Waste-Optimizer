-- Migration: 20251101000001_gba_bengaluru_ewaste_schema.sql
-- Official Greater Bengaluru Authority (GBA) 369-ward delimitation (2025),
-- KSPCB E-Waste Collection Centres, CPCB Registered Recyclers, and Data Import Audit Logs.
-- Preserves all existing operational user tables and separates legacy BBMP structure.

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- Enable PostGIS if available in the Postgres/Supabase environment
do $$
begin
  create extension if not exists postgis;
exception when others then
  raise notice 'PostGIS extension not available; falling back to lat/lng + JSONB boundary indexing.';
end $$;

-- =========================================================================
-- A. GBA WARDS (369 officially notified wards across 5 city corporations)
-- =========================================================================
create table if not exists public.wards (
  id bigserial primary key,
  ward_number integer not null,
  ward_name text not null,
  corporation text not null,
  zone text,
  division text,
  subdivision text,
  assembly_constituency text,
  population integer,
  boundary_geojson jsonb not null,
  centroid_latitude double precision not null,
  centroid_longitude double precision not null,
  source text not null default 'Greater Bengaluru Authority (GBA) Delimitation 2025 / OpenCity',
  source_url text not null default 'https://data.opencity.in/dataset/gba-wards-delimitation-2025',
  last_updated timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint wards_number_corp_unique unique (ward_number, corporation)
);

create index if not exists idx_wards_corporation on public.wards (corporation);
create index if not exists idx_wards_ward_number on public.wards (ward_number);
create index if not exists idx_wards_name_trgm on public.wards using gin (ward_name gin_trgm_ops);
create index if not exists idx_wards_boundary_geojson on public.wards using gin (boundary_geojson jsonb_path_ops);
create index if not exists idx_wards_centroid on public.wards (centroid_latitude, centroid_longitude);

-- Historical BBMP ward reference table (never mixed with active GBA 2025 delimitation)
create table if not exists public.legacy_bbmp_wards (
  id bigserial primary key,
  bbmp_ward_number integer,
  bbmp_ward_name text not null,
  bbmp_zone text,
  delimitation_year integer not null default 2022,
  boundary_geojson jsonb,
  source text not null default 'BBMP Historical Reference',
  archived_at timestamptz not null default now()
);

-- =========================================================================
-- B. COLLECTION CENTRES (KSPCB / Civic / User-submitted / Unverified)
-- =========================================================================
create table if not exists public.collection_centres (
  id uuid primary key default gen_random_uuid(),
  centre_name text not null,
  address text not null,
  latitude double precision,
  longitude double precision,
  district text,
  corporation text,
  ward_id bigint references public.wards(id) on delete set null,
  contact_number text,
  centre_type text not null default 'E-Waste Collection Centre',
  verification_status text not null default 'pending_verification'
    check (verification_status in (
      'verified_government',
      'verified_cpcb',
      'pending_verification',
      'unverified_listing'
    )),
  coordinate_source text not null default 'dataset_geometry',
  source text not null,
  source_url text,
  last_verified timestamptz,
  dedup_hash text not null,
  created_at timestamptz not null default now(),
  constraint collection_centres_dedup_unique unique (dedup_hash)
);

create index if not exists idx_centres_ward_id on public.collection_centres (ward_id);
create index if not exists idx_centres_corporation on public.collection_centres (corporation);
create index if not exists idx_centres_district on public.collection_centres (district);
create index if not exists idx_centres_verification on public.collection_centres (verification_status);
create index if not exists idx_centres_coords on public.collection_centres (latitude, longitude);

-- =========================================================================
-- C. CPCB REGISTERED RECYCLERS (eprewaste.cpcb.gov.in)
-- =========================================================================
create table if not exists public.recyclers (
  id uuid primary key default gen_random_uuid(),
  recycler_name text not null,
  registered_address text not null,
  district text,
  state text not null default 'KARNATAKA',
  latitude double precision,
  longitude double precision,
  ward_id bigint references public.wards(id) on delete set null,
  authorization_number text,
  installed_capacity_mta numeric(12, 2),
  contact_number text,
  email text,
  registration_status text not null,
  authorization_source text not null default 'CPCB EPR E-Waste Portal',
  coordinate_source text not null default 'unverified_no_coordinates',
  source_url text not null default 'https://www.eprewaste.cpcb.gov.in/',
  last_verified timestamptz,
  dedup_hash text not null,
  created_at timestamptz not null default now(),
  constraint recyclers_dedup_unique unique (dedup_hash)
);

create index if not exists idx_recyclers_ward_id on public.recyclers (ward_id);
create index if not exists idx_recyclers_district on public.recyclers (district);
create index if not exists idx_recyclers_status on public.recyclers (registration_status);
create index if not exists idx_recyclers_coords on public.recyclers (latitude, longitude);

-- =========================================================================
-- D. DATA IMPORT AUDIT LOGS
-- =========================================================================
create table if not exists public.data_import_logs (
  id uuid primary key default gen_random_uuid(),
  dataset_name text not null,
  source_url text,
  import_date timestamptz not null default now(),
  records_imported integer not null default 0,
  records_updated integer not null default 0,
  records_rejected integer not null default 0,
  records_duplicate integer not null default 0,
  import_status text not null check (import_status in ('success', 'partial', 'blocked', 'failed')),
  error_details text
);

create index if not exists idx_import_logs_date on public.data_import_logs (import_date desc);

-- =========================================================================
-- OPTIONAL POSTGIS GEOGRAPHY INDEXES (enabled automatically if PostGIS exists)
-- =========================================================================
do $$
begin
  if exists (select 1 from pg_extension where extname = 'postgis') then
    alter table public.wards
      add column if not exists geom_centroid geography(Point, 4326)
      generated always as (
        st_setsrid(st_makepoint(centroid_longitude, centroid_latitude), 4326)::geography
      ) stored;
    create index if not exists idx_wards_geom_centroid on public.wards using gist (geom_centroid);

    alter table public.collection_centres
      add column if not exists geom_point geography(Point, 4326)
      generated always as (
        case
          when latitude is not null and longitude is not null
          then st_setsrid(st_makepoint(longitude, latitude), 4326)::geography
          else null
        end
      ) stored;
    create index if not exists idx_centres_geom_point on public.collection_centres using gist (geom_point);

    alter table public.recyclers
      add column if not exists geom_point geography(Point, 4326)
      generated always as (
        case
          when latitude is not null and longitude is not null
          then st_setsrid(st_makepoint(longitude, latitude), 4326)::geography
          else null
        end
      ) stored;
    create index if not exists idx_recyclers_geom_point on public.recyclers using gist (geom_point);
  end if;
exception when others then
  raise notice 'Skipping generated PostGIS columns: %', sqlerrm;
end $$;

-- =========================================================================
-- PRESERVED USER / OPERATIONAL TABLES (Initial readings remain at 0)
-- =========================================================================
create table if not exists public.ewaste_bins (
  id uuid primary key default gen_random_uuid(),
  ward_id bigint references public.wards(id) on delete set null,
  name text not null,
  address text,
  latitude double precision,
  longitude double precision,
  capacity_litres integer,
  current_fill_percent integer default 0 check (current_fill_percent between 0 and 100),
  last_reported_at timestamptz,
  created_at timestamptz default now()
);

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

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  ward_name text,
  points integer default 0,
  created_at timestamptz default now()
);

create table if not exists public.rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  points integer not null,
  reason text not null,
  verified boolean default false,
  created_at timestamptz default now()
);

-- =========================================================================
-- ROW-LEVEL SECURITY (Public read for GIS reference datasets; protected writes)
-- =========================================================================
alter table public.wards enable row level security;
alter table public.collection_centres enable row level security;
alter table public.recyclers enable row level security;
alter table public.data_import_logs enable row level security;

drop policy if exists "Public read wards" on public.wards;
create policy "Public read wards" on public.wards for select using (true);

drop policy if exists "Public read collection_centres" on public.collection_centres;
create policy "Public read collection_centres" on public.collection_centres for select using (true);

drop policy if exists "Public read recyclers" on public.recyclers;
create policy "Public read recyclers" on public.recyclers for select using (true);

drop policy if exists "Public read import_logs" on public.data_import_logs;
create policy "Public read import_logs" on public.data_import_logs for select using (true);
