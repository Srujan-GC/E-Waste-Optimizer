-- Run in Supabase SQL Editor. This is a starter schema; review RLS before production.
create table if not exists public.wards (
 id bigserial primary key, official_ward_code text unique, name text not null,
 corporation text not null, boundary_geojson jsonb, created_at timestamptz default now()
);
create table if not exists public.collection_centres (
 id uuid primary key default gen_random_uuid(), name text not null, address text not null,
 latitude double precision, longitude double precision, authorization_number text,
 authorization_valid_until date, source_url text, verified boolean default false,
 created_at timestamptz default now()
);
create table if not exists public.ewaste_bins (
 id uuid primary key default gen_random_uuid(), ward_id bigint references public.wards(id),
 name text not null, address text, latitude double precision, longitude double precision,
 capacity_litres integer, current_fill_percent integer check(current_fill_percent between 0 and 100),
 last_reported_at timestamptz, created_at timestamptz default now()
);
create table if not exists public.bin_reports (
 id uuid primary key default gen_random_uuid(), ward_name text not null, bin_location text not null,
 reported_fill integer check(reported_fill between 0 and 100), waste_type text, photo_url text,
 notes text, review_status text default 'pending', created_at timestamptz default now()
);
create table if not exists public.pickup_requests (
 id uuid primary key default gen_random_uuid(), resident_name text not null, phone text not null,
 address text not null, ward_name text not null, waste_category text, preferred_date date,
 notes text, status text default 'pending', created_at timestamptz default now()
);
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade, full_name text, ward_name text,
 points integer default 0, created_at timestamptz default now()
);
create table if not exists public.rewards (
 id uuid primary key default gen_random_uuid(), user_id uuid references public.profiles(id),
 points integer not null, reason text not null, verified boolean default false,
 created_at timestamptz default now()
);
-- Storage bucket: create a private bucket named bin-reports in Supabase Storage.
-- Do not expose resident phone/address or allow anonymous public reads of reports.
-- Configure RLS policies for authenticated submissions and admin-only review before production.
