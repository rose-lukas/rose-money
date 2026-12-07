-- Migration 009: Rose Vehicle — service intervals (Sprint 4 / Epic 4)
-- Run this in the Supabase SQL Editor (dev first, then prod).
-- Forward-only and re-runnable; a commented DOWN block is at the bottom (AD-14).
-- Requires: 006_vehicle.sql (vehicles, vehicle_set_updated_at()),
--           user_account_ids() (003_multi_account.sql).

-- ---------------------------------------------------------------------------
-- vehicle_service_intervals (FR-13, FR-14)
--
-- * One row per (vehicle, service_key). service_key comes from
--   src/lib/vehicle/catalog.ts and is validated by the server action, NOT by a
--   CHECK, so the catalog can grow without a migration (AD-5).
-- * This migration seeds NOTHING. The defaults live in the TS constant
--   DEFAULT_SERVICE_INTERVALS and are inserted by the app with
--   ON CONFLICT (vehicle_id, service_key) DO NOTHING when a vehicle is created
--   and whenever the dashboard / intervals page finds default rows missing.
-- * An interval is km only, months only or both; neither is rejected (CHECK).
-- * Disabled intervals (enabled = false) are skipped by status; the row stays
--   so its values are kept.
-- * Status is computed at read time (AD-6); nothing here is scheduled or sent.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS vehicle_service_intervals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    vehicle_id UUID NOT NULL,
    service_key TEXT NOT NULL CHECK (char_length(btrim(service_key)) BETWEEN 1 AND 100),
    interval_km INT CHECK (interval_km IS NULL OR (interval_km > 0 AND interval_km <= 9999999)),
    interval_months INT CHECK (interval_months IS NULL OR (interval_months > 0 AND interval_months <= 1200)),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- At least one dimension is required.
    CONSTRAINT vehicle_service_intervals_has_dimension
        CHECK (interval_km IS NOT NULL OR interval_months IS NOT NULL),
    -- One interval per service per vehicle; the conflict target for seeding.
    CONSTRAINT vehicle_service_intervals_vehicle_key_key UNIQUE (vehicle_id, service_key),
    -- Composite FK keeps a row from pointing at another account's vehicle (AD-2).
    CONSTRAINT vehicle_service_intervals_vehicle_fk
        FOREIGN KEY (vehicle_id, account_id)
        REFERENCES vehicles (id, account_id) ON DELETE CASCADE
);

ALTER TABLE vehicle_service_intervals ENABLE ROW LEVEL SECURITY;

-- (vehicle_id, service_key) is already indexed by the UNIQUE constraint.
CREATE INDEX IF NOT EXISTS idx_vehicle_service_intervals_account
    ON vehicle_service_intervals(account_id);

-- Account-scoped access (identical to 004_freezer.sql / 006_vehicle.sql; AD-2)
DROP POLICY IF EXISTS "Users access own account vehicle_service_intervals" ON vehicle_service_intervals;
CREATE POLICY "Users access own account vehicle_service_intervals"
    ON vehicle_service_intervals FOR ALL
    USING (account_id IN (SELECT user_account_ids()))
    WITH CHECK (account_id IN (SELECT user_account_ids()));

DROP TRIGGER IF EXISTS trg_vehicle_service_intervals_updated_at ON vehicle_service_intervals;
CREATE TRIGGER trg_vehicle_service_intervals_updated_at
    BEFORE UPDATE ON vehicle_service_intervals
    FOR EACH ROW EXECUTE FUNCTION vehicle_set_updated_at();

-- ---------------------------------------------------------------------------
-- DOWN (manual; destroys all interval settings — run only before anything
-- depends on it; the app re-seeds defaults from the TS constant if re-applied)
-- ---------------------------------------------------------------------------
-- DROP TABLE IF EXISTS vehicle_service_intervals CASCADE;
