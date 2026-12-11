-- Migration: 20251211000001_init_postgresql
-- Standalone PostgreSQL 16 Schema for E-Waste Drop-off Optimizer for City Wards – Bengaluru

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Enums matching Prisma Schema
DO $$ BEGIN
  CREATE TYPE "UserRole" AS ENUM ('RESIDENT', 'ADMIN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "BinOperationalStatus" AS ENUM ('operational', 'awaiting_verification', 'inactive', 'maintenance');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "EntityVerificationStatus" AS ENUM ('VERIFIED', 'ADDRESS_IDENTIFIED', 'PENDING_VERIFICATION', 'HISTORICAL', 'INACTIVE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PickupStatus" AS ENUM ('pending', 'scheduled', 'completed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ReportReviewStatus" AS ENUM ('pending', 'verified', 'resolved');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. Auth & RBAC Tables
CREATE TABLE IF NOT EXISTS "users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" TEXT NOT NULL DEFAULT '',
  "email" TEXT NOT NULL,
  "email_verified" TIMESTAMPTZ(6),
  "image" TEXT,
  "password_hash" TEXT,
  "phone_number" TEXT,
  "role" "UserRole" NOT NULL DEFAULT 'RESIDENT',
  "corporation" TEXT,
  "ward_number" INTEGER,
  "ward_name" TEXT NOT NULL DEFAULT 'Bengaluru',
  "eco_points" INTEGER NOT NULL DEFAULT 0,
  "provider" TEXT NOT NULL DEFAULT 'google',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "users_email_key" ON "users" ("email");
CREATE UNIQUE INDEX IF NOT EXISTS "users_email_lower_uniq" ON "users" (LOWER("email"));
CREATE INDEX IF NOT EXISTS "users_role_idx" ON "users" ("role");
CREATE INDEX IF NOT EXISTS "users_ward_name_idx" ON "users" ("ward_name");

CREATE TABLE IF NOT EXISTS "accounts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "type" TEXT NOT NULL DEFAULT 'oauth',
  "provider" TEXT NOT NULL,
  "provider_account_id" TEXT NOT NULL,
  "refresh_token" TEXT,
  "access_token" TEXT,
  "expires_at" INTEGER,
  "token_type" TEXT,
  "scope" TEXT,
  "id_token" TEXT,
  "session_state" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "accounts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "accounts_provider_provider_account_id_key" ON "accounts" ("provider", "provider_account_id");
CREATE INDEX IF NOT EXISTS "accounts_user_id_idx" ON "accounts" ("user_id");

CREATE TABLE IF NOT EXISTS "sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "session_token_hash" TEXT NOT NULL,
  "user_id" UUID NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "user_agent" TEXT,
  "ip_address" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "sessions_session_token_hash_key" ON "sessions" ("session_token_hash");
CREATE INDEX IF NOT EXISTS "sessions_user_id_idx" ON "sessions" ("user_id");
CREATE INDEX IF NOT EXISTS "sessions_expires_at_idx" ON "sessions" ("expires_at");

CREATE TABLE IF NOT EXISTS "verification_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "identifier" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "purpose" TEXT NOT NULL DEFAULT 'email_verification',
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "verification_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "verification_tokens_token_hash_key" ON "verification_tokens" ("token_hash");
CREATE UNIQUE INDEX IF NOT EXISTS "verification_tokens_identifier_token_hash_key" ON "verification_tokens" ("identifier", "token_hash");
CREATE INDEX IF NOT EXISTS "verification_tokens_expires_at_idx" ON "verification_tokens" ("expires_at");

-- 2. GBA Corporations & Wards
CREATE TABLE IF NOT EXISTS "corporations" (
  "id" SERIAL NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'Greater Bengaluru Authority (GBA) Delimitation 2025',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "corporations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "corporations_code_key" ON "corporations" ("code");
CREATE UNIQUE INDEX IF NOT EXISTS "corporations_name_key" ON "corporations" ("name");

CREATE TABLE IF NOT EXISTS "wards" (
  "id" SERIAL NOT NULL,
  "ward_number" INTEGER NOT NULL,
  "ward_name" TEXT NOT NULL,
  "corporation_id" INTEGER,
  "corporation" TEXT NOT NULL,
  "zone" TEXT,
  "division" TEXT,
  "subdivision" TEXT,
  "assembly_constituency" TEXT,
  "population" INTEGER,
  "area" TEXT,
  "boundary_geojson" JSONB NOT NULL,
  "centroid_latitude" DOUBLE PRECISION NOT NULL,
  "centroid_longitude" DOUBLE PRECISION NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'Greater Bengaluru Authority (GBA) Delimitation 2025 / OpenCity',
  "source_url" TEXT NOT NULL DEFAULT 'https://data.opencity.in/dataset/gba-wards-delimitation-2025',
  "last_updated" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "confirmed_public_bins" INTEGER NOT NULL DEFAULT 0,
  "historical_bins_count" INTEGER NOT NULL DEFAULT 0,
  "verified_centres_count" INTEGER NOT NULL DEFAULT 0,
  "recyclers_count" INTEGER NOT NULL DEFAULT 0,
  "dwcc_count" INTEGER NOT NULL DEFAULT 0,
  "proposed_count" INTEGER NOT NULL DEFAULT 0,
  "has_verified_public_bin" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "wards_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "wards_corporation_id_fkey" FOREIGN KEY ("corporation_id") REFERENCES "corporations"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "wards_ward_number_corporation_key" ON "wards" ("ward_number", "corporation");
CREATE INDEX IF NOT EXISTS "wards_corporation_id_idx" ON "wards" ("corporation_id");
CREATE INDEX IF NOT EXISTS "wards_corporation_idx" ON "wards" ("corporation");
CREATE INDEX IF NOT EXISTS "wards_ward_number_idx" ON "wards" ("ward_number");
CREATE INDEX IF NOT EXISTS "wards_centroid_latitude_centroid_longitude_idx" ON "wards" ("centroid_latitude", "centroid_longitude");

-- 3. E-Waste Infrastructure & GIS Tables
CREATE TABLE IF NOT EXISTS "ewaste_bins" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "bin_code" TEXT,
  "bin_name" TEXT NOT NULL,
  "ward_id" INTEGER,
  "ward_number" INTEGER,
  "ward_name" TEXT NOT NULL,
  "corporation" TEXT,
  "address" TEXT NOT NULL,
  "locality" TEXT,
  "pincode" TEXT,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "fill_level" INTEGER,
  "status" TEXT NOT NULL DEFAULT 'active',
  "operational_status" "BinOperationalStatus" NOT NULL DEFAULT 'awaiting_verification',
  "verification_status" "EntityVerificationStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
  "category" TEXT NOT NULL DEFAULT 'Public E-Waste Drop Box',
  "waste_types" TEXT NOT NULL DEFAULT 'Phones, chargers, cables, batteries, small electronics',
  "installation_date" DATE,
  "measurement_type" TEXT,
  "sensor_id" TEXT,
  "measured_at" TIMESTAMPTZ(6),
  "data_source" TEXT NOT NULL DEFAULT 'Public Environmental Record',
  "source_url" TEXT,
  "last_verified" TIMESTAMPTZ(6),
  "confidence" TEXT NOT NULL DEFAULT 'medium',
  "notes" TEXT,
  "dedup_hash" TEXT,
  "last_updated" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_by" TEXT NOT NULL DEFAULT 'Verified Real-Data Pipeline',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ewaste_bins_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ewaste_bins_ward_id_fkey" FOREIGN KEY ("ward_id") REFERENCES "wards"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "ewaste_bins_fill_level_chk" CHECK ("fill_level" IS NULL OR ("fill_level" BETWEEN 0 AND 100))
);

CREATE UNIQUE INDEX IF NOT EXISTS "ewaste_bins_bin_code_key" ON "ewaste_bins" ("bin_code");
CREATE UNIQUE INDEX IF NOT EXISTS "ewaste_bins_dedup_hash_key" ON "ewaste_bins" ("dedup_hash");
CREATE INDEX IF NOT EXISTS "ewaste_bins_ward_id_idx" ON "ewaste_bins" ("ward_id");
CREATE INDEX IF NOT EXISTS "ewaste_bins_verification_status_idx" ON "ewaste_bins" ("verification_status");
CREATE INDEX IF NOT EXISTS "ewaste_bins_operational_status_idx" ON "ewaste_bins" ("operational_status");
CREATE INDEX IF NOT EXISTS "ewaste_bins_latitude_longitude_idx" ON "ewaste_bins" ("latitude", "longitude");

CREATE TABLE IF NOT EXISTS "bin_fill_readings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "bin_id" UUID NOT NULL,
  "bin_code" TEXT,
  "fill_percentage" INTEGER NOT NULL,
  "measurement_type" TEXT NOT NULL,
  "sensor_id" TEXT,
  "measured_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "data_source" TEXT NOT NULL,
  "verified_by" TEXT,
  "verified_at" TIMESTAMPTZ(6),
  "confidence" TEXT NOT NULL DEFAULT 'high',
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "bin_fill_readings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "bin_fill_readings_bin_id_fkey" FOREIGN KEY ("bin_id") REFERENCES "ewaste_bins"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "bin_fill_readings_pct_chk" CHECK ("fill_percentage" BETWEEN 0 AND 100)
);

CREATE INDEX IF NOT EXISTS "bin_fill_readings_bin_id_measured_at_idx" ON "bin_fill_readings" ("bin_id", "measured_at" DESC);
CREATE INDEX IF NOT EXISTS "bin_fill_readings_measurement_type_idx" ON "bin_fill_readings" ("measurement_type");

CREATE TABLE IF NOT EXISTS "collection_centres" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "centre_name" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "locality" TEXT,
  "pincode" TEXT,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "district" TEXT,
  "corporation" TEXT,
  "ward_id" INTEGER,
  "ward_number" INTEGER,
  "ward_name" TEXT,
  "contact_number" TEXT,
  "email" TEXT,
  "centre_type" TEXT NOT NULL DEFAULT 'E-Waste Collection Centre',
  "verification_status" TEXT NOT NULL DEFAULT 'pending_verification',
  "operational_status" TEXT NOT NULL DEFAULT 'operational',
  "coordinate_source" TEXT NOT NULL DEFAULT 'dataset_geometry',
  "source" TEXT NOT NULL,
  "source_url" TEXT,
  "last_verified" TIMESTAMPTZ(6),
  "confidence" TEXT NOT NULL DEFAULT 'high',
  "notes" TEXT,
  "dedup_hash" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "collection_centres_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "collection_centres_ward_id_fkey" FOREIGN KEY ("ward_id") REFERENCES "wards"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "collection_centres_dedup_hash_key" ON "collection_centres" ("dedup_hash");
CREATE INDEX IF NOT EXISTS "collection_centres_ward_id_idx" ON "collection_centres" ("ward_id");
CREATE INDEX IF NOT EXISTS "collection_centres_corporation_idx" ON "collection_centres" ("corporation");
CREATE INDEX IF NOT EXISTS "collection_centres_district_idx" ON "collection_centres" ("district");
CREATE INDEX IF NOT EXISTS "collection_centres_verification_status_idx" ON "collection_centres" ("verification_status");
CREATE INDEX IF NOT EXISTS "collection_centres_latitude_longitude_idx" ON "collection_centres" ("latitude", "longitude");

CREATE TABLE IF NOT EXISTS "authorized_recyclers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "recycler_code" TEXT,
  "recycler_name" TEXT NOT NULL,
  "registered_address" TEXT NOT NULL,
  "locality" TEXT,
  "pincode" TEXT,
  "district" TEXT,
  "state" TEXT NOT NULL DEFAULT 'KARNATAKA',
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "ward_id" INTEGER,
  "ward_number" INTEGER,
  "ward_name" TEXT,
  "corporation" TEXT,
  "authorization_number" TEXT,
  "installed_capacity_mta" DOUBLE PRECISION,
  "contact_number" TEXT,
  "email" TEXT,
  "registration_status" TEXT NOT NULL,
  "verification_status" TEXT NOT NULL DEFAULT 'VERIFIED',
  "authorization_source" TEXT NOT NULL DEFAULT 'CPCB EPR E-Waste Portal',
  "coordinate_source" TEXT NOT NULL DEFAULT 'unverified_no_coordinates',
  "source_url" TEXT NOT NULL DEFAULT 'https://www.eprewaste.cpcb.gov.in/',
  "last_verified" TIMESTAMPTZ(6),
  "confidence" TEXT NOT NULL DEFAULT 'high',
  "dedup_hash" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "authorized_recyclers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "authorized_recyclers_ward_id_fkey" FOREIGN KEY ("ward_id") REFERENCES "wards"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "authorized_recyclers_dedup_hash_key" ON "authorized_recyclers" ("dedup_hash");
CREATE INDEX IF NOT EXISTS "authorized_recyclers_ward_id_idx" ON "authorized_recyclers" ("ward_id");
CREATE INDEX IF NOT EXISTS "authorized_recyclers_district_idx" ON "authorized_recyclers" ("district");
CREATE INDEX IF NOT EXISTS "authorized_recyclers_registration_status_idx" ON "authorized_recyclers" ("registration_status");
CREATE INDEX IF NOT EXISTS "authorized_recyclers_latitude_longitude_idx" ON "authorized_recyclers" ("latitude", "longitude");

CREATE TABLE IF NOT EXISTS "dwcc_centres" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "dwcc_code" TEXT,
  "centre_name" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "locality" TEXT,
  "pincode" TEXT,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "ward_id" INTEGER,
  "ward_number" INTEGER,
  "ward_name" TEXT,
  "corporation" TEXT,
  "constituency" TEXT,
  "accepts_ewaste" BOOLEAN NOT NULL DEFAULT false,
  "ewaste_routing_note" TEXT,
  "operational_status" "BinOperationalStatus" NOT NULL DEFAULT 'operational',
  "verification_status" "EntityVerificationStatus" NOT NULL DEFAULT 'ADDRESS_IDENTIFIED',
  "operator_name" TEXT,
  "contact_number" TEXT,
  "data_source" TEXT NOT NULL,
  "source_url" TEXT,
  "last_verified" TIMESTAMPTZ(6),
  "confidence" TEXT NOT NULL DEFAULT 'medium',
  "notes" TEXT,
  "dedup_hash" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "dwcc_centres_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "dwcc_centres_ward_id_fkey" FOREIGN KEY ("ward_id") REFERENCES "wards"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "dwcc_centres_dwcc_code_key" ON "dwcc_centres" ("dwcc_code");
CREATE UNIQUE INDEX IF NOT EXISTS "dwcc_centres_dedup_hash_key" ON "dwcc_centres" ("dedup_hash");
CREATE INDEX IF NOT EXISTS "dwcc_centres_ward_id_idx" ON "dwcc_centres" ("ward_id");
CREATE INDEX IF NOT EXISTS "dwcc_centres_accepts_ewaste_idx" ON "dwcc_centres" ("accepts_ewaste");
CREATE INDEX IF NOT EXISTS "dwcc_centres_latitude_longitude_idx" ON "dwcc_centres" ("latitude", "longitude");

CREATE TABLE IF NOT EXISTS "proposed_collection_points" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "proposal_code" TEXT,
  "point_name" TEXT NOT NULL,
  "proposed_address" TEXT,
  "locality" TEXT,
  "pincode" TEXT,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "ward_id" INTEGER,
  "ward_number" INTEGER,
  "ward_name" TEXT,
  "corporation" TEXT,
  "category" TEXT NOT NULL DEFAULT 'Proposed Public E-Waste Drop Box',
  "rationale" TEXT,
  "status" TEXT NOT NULL DEFAULT 'proposed',
  "data_source" TEXT NOT NULL DEFAULT 'Ward Coverage Gap Analysis',
  "source_url" TEXT,
  "proposed_by" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "proposed_collection_points_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "proposed_collection_points_ward_id_fkey" FOREIGN KEY ("ward_id") REFERENCES "wards"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "proposed_collection_points_proposal_code_key" ON "proposed_collection_points" ("proposal_code");
CREATE INDEX IF NOT EXISTS "proposed_collection_points_ward_id_idx" ON "proposed_collection_points" ("ward_id");
CREATE INDEX IF NOT EXISTS "proposed_collection_points_status_idx" ON "proposed_collection_points" ("status");

-- 4. Resident Pickups, Reports, Rewards & Audit Logs
CREATE TABLE IF NOT EXISTS "pickup_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "user_email" TEXT,
  "resident_name" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "ward_id" INTEGER,
  "ward_name" TEXT NOT NULL,
  "corporation" TEXT,
  "waste_category" TEXT NOT NULL DEFAULT 'Small electronics',
  "preferred_date" TEXT,
  "preferred_time_slot" TEXT,
  "notes" TEXT NOT NULL DEFAULT '',
  "status" "PickupStatus" NOT NULL DEFAULT 'pending',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pickup_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "pickup_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "pickup_requests_ward_id_fkey" FOREIGN KEY ("ward_id") REFERENCES "wards"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "pickup_requests_user_id_idx" ON "pickup_requests" ("user_id");
CREATE INDEX IF NOT EXISTS "pickup_requests_ward_id_idx" ON "pickup_requests" ("ward_id");
CREATE INDEX IF NOT EXISTS "pickup_requests_status_idx" ON "pickup_requests" ("status");
CREATE INDEX IF NOT EXISTS "pickup_requests_created_at_idx" ON "pickup_requests" ("created_at" DESC);

CREATE TABLE IF NOT EXISTS "bin_reports" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "reporter_email" TEXT,
  "bin_id" UUID,
  "ward_name" TEXT NOT NULL,
  "bin_location" TEXT NOT NULL,
  "reported_fill" INTEGER NOT NULL,
  "waste_type" TEXT NOT NULL DEFAULT 'Mixed e-waste',
  "photo_url" TEXT,
  "notes" TEXT NOT NULL DEFAULT '',
  "review_status" "ReportReviewStatus" NOT NULL DEFAULT 'pending',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "bin_reports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "bin_reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "bin_reports_bin_id_fkey" FOREIGN KEY ("bin_id") REFERENCES "ewaste_bins"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "bin_reports_fill_chk" CHECK ("reported_fill" BETWEEN 0 AND 100)
);

CREATE INDEX IF NOT EXISTS "bin_reports_user_id_idx" ON "bin_reports" ("user_id");
CREATE INDEX IF NOT EXISTS "bin_reports_bin_id_idx" ON "bin_reports" ("bin_id");
CREATE INDEX IF NOT EXISTS "bin_reports_review_status_idx" ON "bin_reports" ("review_status");
CREATE INDEX IF NOT EXISTS "bin_reports_created_at_idx" ON "bin_reports" ("created_at" DESC);

CREATE TABLE IF NOT EXISTS "rewards" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "points_cost" INTEGER NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'Civic Milestone',
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "rewards_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "rewards_code_key" ON "rewards" ("code");

CREATE TABLE IF NOT EXISTS "user_rewards" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "reward_id" UUID NOT NULL,
  "points_spent" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'claimed',
  "redeemed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_rewards_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_rewards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "user_rewards_reward_id_fkey" FOREIGN KEY ("reward_id") REFERENCES "rewards"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "user_rewards_user_id_idx" ON "user_rewards" ("user_id");
CREATE INDEX IF NOT EXISTS "user_rewards_reward_id_idx" ON "user_rewards" ("reward_id");

CREATE TABLE IF NOT EXISTS "reward_transactions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "points" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "reference_type" TEXT,
  "reference_id" TEXT,
  "verified" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reward_transactions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reward_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "reward_transactions_user_id_created_at_idx" ON "reward_transactions" ("user_id", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "location_sources" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "source_key" TEXT NOT NULL,
  "source_name" TEXT NOT NULL,
  "publisher" TEXT NOT NULL,
  "source_type" TEXT NOT NULL,
  "source_url" TEXT,
  "access_status" TEXT NOT NULL DEFAULT 'accessible',
  "records_count" INTEGER NOT NULL DEFAULT 0,
  "verification_notes" TEXT,
  "last_checked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "location_sources_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "location_sources_source_key_key" ON "location_sources" ("source_key");

CREATE TABLE IF NOT EXISTS "data_import_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "dataset_name" TEXT NOT NULL,
  "source_url" TEXT,
  "import_date" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "records_imported" INTEGER NOT NULL DEFAULT 0,
  "records_updated" INTEGER NOT NULL DEFAULT 0,
  "records_rejected" INTEGER NOT NULL DEFAULT 0,
  "records_duplicate" INTEGER NOT NULL DEFAULT 0,
  "import_status" TEXT NOT NULL,
  "error_details" TEXT,
  CONSTRAINT "data_import_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "data_import_logs_import_date_idx" ON "data_import_logs" ("import_date" DESC);

CREATE TABLE IF NOT EXISTS "admin_audit_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "admin_user_id" UUID,
  "action" TEXT NOT NULL,
  "target_type" TEXT NOT NULL,
  "target_id" TEXT,
  "details" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "admin_audit_logs_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "admin_audit_logs_admin_user_id_idx" ON "admin_audit_logs" ("admin_user_id");
CREATE INDEX IF NOT EXISTS "admin_audit_logs_created_at_idx" ON "admin_audit_logs" ("created_at" DESC);

-- Safe public community leaderboard view (exposes only display name, ward, and eco_points — no emails/phones/PII)
CREATE OR REPLACE VIEW "community_leaderboard" AS
SELECT
  COALESCE(NULLIF(TRIM("name"), ''), 'Bengaluru Resident') AS "resident",
  COALESCE(NULLIF(TRIM("ward_name"), ''), 'Bengaluru') AS "ward",
  COALESCE("eco_points", 0) AS "points"
FROM "users"
WHERE "role" = 'RESIDENT'
ORDER BY "eco_points" DESC, "created_at" ASC
LIMIT 20;
