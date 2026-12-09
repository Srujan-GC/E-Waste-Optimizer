-- Migration: 20251209000001_pickup_geolocation_upgrade.sql
-- Safely extends public.pickup_requests for verified Google Maps pickup coordinates,
-- GBA 2025 ward linking, preferred collection time slots, and per-user RLS protection.

alter table public.pickup_requests
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists user_email text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists ward_id bigint references public.wards(id) on delete set null,
  add column if not exists corporation text,
  add column if not exists preferred_time_slot text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'pickup_requests_valid_coords_chk'
  ) then
    alter table public.pickup_requests
      add constraint pickup_requests_valid_coords_chk check (
        (latitude is null and longitude is null)
        or (
          latitude is not null
          and longitude is not null
          and latitude between -90 and 90
          and longitude between -180 and 180
          and not (latitude = 0 and longitude = 0)
        )
      );
  end if;
end $$;

create index if not exists idx_pickup_requests_user_id on public.pickup_requests (user_id);
create index if not exists idx_pickup_requests_ward_id on public.pickup_requests (ward_id);
create index if not exists idx_pickup_requests_status on public.pickup_requests (status);
create index if not exists idx_pickup_requests_coords on public.pickup_requests (latitude, longitude);

do $$
begin
  if exists (select 1 from pg_extension where extname = 'postgis') then
    alter table public.pickup_requests
      add column if not exists geom_point geography(Point, 4326)
      generated always as (
        case
          when latitude is not null and longitude is not null
          then st_setsrid(st_makepoint(longitude, latitude), 4326)::geography
          else null
        end
      ) stored;
    create index if not exists idx_pickup_requests_geom_point
      on public.pickup_requests using gist (geom_point);
  end if;
exception when others then
  raise notice 'Skipping generated PostGIS column on pickup_requests: %', sqlerrm;
end $$;

-- Protect private resident pickup addresses & coordinates with Row-Level Security
alter table public.pickup_requests enable row level security;

drop policy if exists "Users read own pickup requests" on public.pickup_requests;
create policy "Users read own pickup requests"
  on public.pickup_requests
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users insert own pickup requests" on public.pickup_requests;
create policy "Users insert own pickup requests"
  on public.pickup_requests
  for insert
  to authenticated
  with check (user_id is null or auth.uid() = user_id);

drop policy if exists "Users cancel own pending pickup requests" on public.pickup_requests;
create policy "Users cancel own pending pickup requests"
  on public.pickup_requests
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
