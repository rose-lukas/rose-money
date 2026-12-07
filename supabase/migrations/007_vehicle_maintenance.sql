-- Migration 007: Rose Vehicle — maintenance log (Sprint 2 / Epic 2)
-- Run this in the Supabase SQL Editor (dev first, then prod).
-- Forward-only; a commented DOWN block is at the bottom (AD-14).
-- Requires: 006_vehicle.sql (vehicles, vehicle_set_updated_at(),
--           vehicle_bump_odometer()), user_account_ids() (003_multi_account.sql).

-- ---------------------------------------------------------------------------
-- vehicle_maintenance
--
-- * service_type is one of six coarse types (DB CHECK); service_key is the
--   finer subtype from src/lib/vehicle/catalog.ts. The key is validated by the
--   server action, NOT by a CHECK, so the catalog can grow without a migration
--   (AD-5). The app derives service_type from service_key; the client never
--   supplies it.
-- * Cost lives on this row only (AD-9). NULL or 0 = "no cost". No expense
--   copies are made.
-- * DIY vs shop (AD-9 "vendor NULL when DIY"): is_diy is explicit so that
--   "shop, vendor not entered" is distinguishable from "DIY". A DIY entry has
--   no vendor (CHECK).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS vehicle_maintenance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    vehicle_id UUID NOT NULL,
    service_type TEXT NOT NULL
        CHECK (service_type IN ('oil_change', 'brakes', 'fluids', 'repair', 'inspection', 'other')),
    service_key TEXT NOT NULL CHECK (char_length(btrim(service_key)) BETWEEN 1 AND 100),
    performed_on DATE NOT NULL,
    odometer_km INT NOT NULL CHECK (odometer_km BETWEEN 0 AND 9999999),
    cost_cad NUMERIC(10, 2) CHECK (cost_cad IS NULL OR cost_cad >= 0),
    vendor TEXT CHECK (vendor IS NULL OR char_length(vendor) <= 200),
    is_diy BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 2000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- A DIY job has no vendor.
    CONSTRAINT vehicle_maintenance_diy_no_vendor CHECK (NOT is_diy OR vendor IS NULL),
    -- Composite FK keeps a row from pointing at another account's vehicle (AD-2).
    CONSTRAINT vehicle_maintenance_vehicle_fk
        FOREIGN KEY (vehicle_id, account_id)
        REFERENCES vehicles (id, account_id) ON DELETE CASCADE,
    -- Target for composite FKs from later tables (parts, issues) (AD-2.4).
    CONSTRAINT vehicle_maintenance_id_vehicle_id_key UNIQUE (id, vehicle_id)
);

ALTER TABLE vehicle_maintenance ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_vehicle_maintenance_account
    ON vehicle_maintenance(account_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_maintenance_vehicle_performed
    ON vehicle_maintenance(vehicle_id, performed_on DESC);

-- Account-scoped access (identical to 004_freezer.sql / 006_vehicle.sql; AD-2)
DROP POLICY IF EXISTS "Users access own account vehicle_maintenance" ON vehicle_maintenance;
CREATE POLICY "Users access own account vehicle_maintenance"
    ON vehicle_maintenance FOR ALL
    USING (account_id IN (SELECT user_account_ids()))
    WITH CHECK (account_id IN (SELECT user_account_ids()));

DROP TRIGGER IF EXISTS trg_vehicle_maintenance_updated_at ON vehicle_maintenance;
CREATE TRIGGER trg_vehicle_maintenance_updated_at
    BEFORE UPDATE ON vehicle_maintenance
    FOR EACH ROW EXECUTE FUNCTION vehicle_set_updated_at();

-- ---------------------------------------------------------------------------
-- Odometer bump (AD-4): raise vehicles.current_odometer_km to this record's
-- reading. TWO triggers, because Postgres forbids OLD in the WHEN clause of an
-- INSERT trigger (see the note on vehicle_bump_odometer() in 006):
--   * AFTER INSERT                    - every new record
--   * AFTER UPDATE OF odometer_km     - only when the reading actually changed,
--                                       so editing notes/cost never re-raises it
-- Deletes never lower the odometer (there is no DELETE trigger).
-- ---------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_vehicle_maintenance_odometer_km_ins ON vehicle_maintenance;
CREATE TRIGGER trg_vehicle_maintenance_odometer_km_ins
    AFTER INSERT ON vehicle_maintenance
    FOR EACH ROW EXECUTE FUNCTION vehicle_bump_odometer('odometer_km');

DROP TRIGGER IF EXISTS trg_vehicle_maintenance_odometer_km_upd ON vehicle_maintenance;
CREATE TRIGGER trg_vehicle_maintenance_odometer_km_upd
    AFTER UPDATE OF odometer_km ON vehicle_maintenance
    FOR EACH ROW
    WHEN (NEW.odometer_km IS DISTINCT FROM OLD.odometer_km)
    EXECUTE FUNCTION vehicle_bump_odometer('odometer_km');

-- ---------------------------------------------------------------------------
-- DOWN (manual; destroys all maintenance data — run only before 008+ reference it)
-- ---------------------------------------------------------------------------
-- DROP TABLE IF EXISTS vehicle_maintenance CASCADE;
