-- Migration 006: Rose Vehicle — shared helpers + vehicles (Sprint 1 / Epic 1)
-- Run this in the Supabase SQL Editor (dev first, then prod).
-- Forward-only; a commented DOWN block is at the bottom (AD-14).
-- Requires: accounts, user_account_ids() (003_multi_account.sql).

-- ---------------------------------------------------------------------------
-- Shared trigger functions (reused by every vehicle_* table in 007..011)
-- ---------------------------------------------------------------------------

-- Keeps updated_at current on UPDATE.
CREATE OR REPLACE FUNCTION vehicle_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- Raises vehicles.current_odometer_km to the record's reading (AD-4).
-- Attach to a record table once per reading column (two triggers, because
-- Postgres forbids OLD in the WHEN clause of an INSERT trigger):
--   CREATE TRIGGER trg_<table>_<col>_ins AFTER INSERT ON <table>
--       FOR EACH ROW EXECUTE FUNCTION vehicle_bump_odometer('<col>');
--   CREATE TRIGGER trg_<table>_<col>_upd AFTER UPDATE OF <col> ON <table>
--       FOR EACH ROW WHEN (NEW.<col> IS DISTINCT FROM OLD.<col>)
--       EXECUTE FUNCTION vehicle_bump_odometer('<col>');
-- The column name is passed in TG_ARGV[0]. NULL readings are ignored; the
-- odometer never goes down here (GREATEST), and deletes never touch it.
-- SECURITY INVOKER: the UPDATE below is subject to the caller's RLS.
CREATE OR REPLACE FUNCTION vehicle_bump_odometer()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    reading INT;
BEGIN
    reading := NULLIF(to_jsonb(NEW) ->> TG_ARGV[0], '')::INT;
    IF reading IS NOT NULL THEN
        UPDATE vehicles
           SET current_odometer_km = GREATEST(current_odometer_km, reading)
         WHERE id = NEW.vehicle_id;
    END IF;
    RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- vehicles
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    make TEXT NOT NULL CHECK (char_length(btrim(make)) BETWEEN 1 AND 200),
    model TEXT NOT NULL CHECK (char_length(btrim(model)) BETWEEN 1 AND 200),
    year INT NOT NULL CHECK (year BETWEEN 1900 AND 2100),
    plate TEXT CHECK (plate IS NULL OR char_length(plate) <= 20),
    vin TEXT CHECK (vin IS NULL OR char_length(vin) <= 17),
    initial_odometer_km INT NOT NULL CHECK (initial_odometer_km BETWEEN 0 AND 9999999),
    current_odometer_km INT NOT NULL CHECK (current_odometer_km BETWEEN 0 AND 9999999),
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Target for composite FKs from child tables (AD-2): (vehicle_id, account_id)
    CONSTRAINT vehicles_id_account_id_key UNIQUE (id, account_id)
);

ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_vehicles_account ON vehicles(account_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_account_created ON vehicles(account_id, created_at);

-- Account-scoped access (identical to 004_freezer.sql; AD-2)
DROP POLICY IF EXISTS "Users access own account vehicles" ON vehicles;
CREATE POLICY "Users access own account vehicles"
    ON vehicles FOR ALL
    USING (account_id IN (SELECT user_account_ids()))
    WITH CHECK (account_id IN (SELECT user_account_ids()));

DROP TRIGGER IF EXISTS trg_vehicles_updated_at ON vehicles;
CREATE TRIGGER trg_vehicles_updated_at
    BEFORE UPDATE ON vehicles
    FOR EACH ROW EXECUTE FUNCTION vehicle_set_updated_at();

-- ---------------------------------------------------------------------------
-- DOWN (manual; destroys all vehicle data — run only before 007+ exist)
-- ---------------------------------------------------------------------------
-- DROP TABLE IF EXISTS vehicles CASCADE;
-- DROP FUNCTION IF EXISTS vehicle_bump_odometer();
-- DROP FUNCTION IF EXISTS vehicle_set_updated_at();
