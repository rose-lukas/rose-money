-- Migration 008: Rose Vehicle — tires & rotation (Sprint 3 / Epic 3)
-- Run this in the Supabase SQL Editor (dev first, then prod).
-- Forward-only and re-runnable; a commented DOWN block is at the bottom (AD-14).
-- Requires: 006_vehicle.sql (vehicles, vehicle_set_updated_at(),
--           vehicle_bump_odometer()), user_account_ids() (003_multi_account.sql),
--           PostgreSQL >= 15 (ON DELETE SET NULL (column list)).

-- ---------------------------------------------------------------------------
-- vehicle_tire_sets (FR-7)
--
-- A set has no separate name: brand + model is its label in the UI. Sets are
-- archived (archived_at), never hard-deleted by the app, so history survives.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS vehicle_tire_sets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    vehicle_id UUID NOT NULL,
    season TEXT NOT NULL CHECK (season IN ('summer', 'winter', 'all_season')),
    brand TEXT NOT NULL CHECK (char_length(btrim(brand)) BETWEEN 1 AND 200),
    model TEXT CHECK (model IS NULL OR char_length(model) <= 200),
    size TEXT NOT NULL CHECK (char_length(btrim(size)) BETWEEN 1 AND 200),
    purchased_on DATE,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT vehicle_tire_sets_vehicle_fk
        FOREIGN KEY (vehicle_id, account_id)
        REFERENCES vehicles (id, account_id) ON DELETE CASCADE,
    -- Target for the composite FKs below (AD-2.4).
    CONSTRAINT vehicle_tire_sets_id_vehicle_id_key UNIQUE (id, vehicle_id)
);

ALTER TABLE vehicle_tire_sets ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_vehicle_tire_sets_account
    ON vehicle_tire_sets(account_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_tire_sets_vehicle_created
    ON vehicle_tire_sets(vehicle_id, created_at DESC);

-- Account-scoped access (identical to 004_freezer.sql / 006_vehicle.sql; AD-2)
DROP POLICY IF EXISTS "Users access own account vehicle_tire_sets" ON vehicle_tire_sets;
CREATE POLICY "Users access own account vehicle_tire_sets"
    ON vehicle_tire_sets FOR ALL
    USING (account_id IN (SELECT user_account_ids()))
    WITH CHECK (account_id IN (SELECT user_account_ids()));

DROP TRIGGER IF EXISTS trg_vehicle_tire_sets_updated_at ON vehicle_tire_sets;
CREATE TRIGGER trg_vehicle_tire_sets_updated_at
    BEFORE UPDATE ON vehicle_tire_sets
    FOR EACH ROW EXECUTE FUNCTION vehicle_set_updated_at();

-- ---------------------------------------------------------------------------
-- vehicle_tire_installations (FR-8, FR-9)
--
-- The only record of "on the car". An installation is open while removed_on is
-- NULL; the partial unique index allows at most one open installation per
-- vehicle. Accumulated km is derived (tires.ts), never stored.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS vehicle_tire_installations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    vehicle_id UUID NOT NULL,
    tire_set_id UUID NOT NULL,
    installed_on DATE NOT NULL,
    installed_odometer_km INT NOT NULL CHECK (installed_odometer_km BETWEEN 0 AND 9999999),
    removed_on DATE,
    removed_odometer_km INT CHECK (removed_odometer_km IS NULL OR removed_odometer_km BETWEEN 0 AND 9999999),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Removal date and odometer are recorded together or not at all.
    CONSTRAINT vehicle_tire_installations_removed_both_or_neither
        CHECK ((removed_on IS NULL) = (removed_odometer_km IS NULL)),
    CONSTRAINT vehicle_tire_installations_removed_km_ge_installed
        CHECK (removed_odometer_km IS NULL OR removed_odometer_km >= installed_odometer_km),
    CONSTRAINT vehicle_tire_installations_removed_on_ge_installed
        CHECK (removed_on IS NULL OR removed_on >= installed_on),
    CONSTRAINT vehicle_tire_installations_vehicle_fk
        FOREIGN KEY (vehicle_id, account_id)
        REFERENCES vehicles (id, account_id) ON DELETE CASCADE,
    -- The set must belong to the same vehicle (AD-2.2).
    CONSTRAINT vehicle_tire_installations_set_fk
        FOREIGN KEY (tire_set_id, vehicle_id)
        REFERENCES vehicle_tire_sets (id, vehicle_id) ON DELETE CASCADE
);

ALTER TABLE vehicle_tire_installations ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_vehicle_tire_installations_account
    ON vehicle_tire_installations(account_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_tire_installations_vehicle_installed
    ON vehicle_tire_installations(vehicle_id, installed_on DESC);
CREATE INDEX IF NOT EXISTS idx_vehicle_tire_installations_set
    ON vehicle_tire_installations(tire_set_id);

-- At most one set installed per vehicle (DB-enforced "one set on the car").
CREATE UNIQUE INDEX IF NOT EXISTS uq_vehicle_tire_installations_one_open
    ON vehicle_tire_installations(vehicle_id)
    WHERE removed_on IS NULL;

DROP POLICY IF EXISTS "Users access own account vehicle_tire_installations" ON vehicle_tire_installations;
CREATE POLICY "Users access own account vehicle_tire_installations"
    ON vehicle_tire_installations FOR ALL
    USING (account_id IN (SELECT user_account_ids()))
    WITH CHECK (account_id IN (SELECT user_account_ids()));

DROP TRIGGER IF EXISTS trg_vehicle_tire_installations_updated_at ON vehicle_tire_installations;
CREATE TRIGGER trg_vehicle_tire_installations_updated_at
    BEFORE UPDATE ON vehicle_tire_installations
    FOR EACH ROW EXECUTE FUNCTION vehicle_set_updated_at();

-- ---------------------------------------------------------------------------
-- vehicle_tire_readings (FR-10): tread depth in mm, 0.1 resolution.
-- NUMERIC(3,1) holds up to 99.9; the CHECK caps it at 30 (matches validation.ts).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS vehicle_tire_readings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    vehicle_id UUID NOT NULL,
    tire_set_id UUID NOT NULL,
    measured_on DATE NOT NULL,
    depth_mm NUMERIC(3, 1) NOT NULL CHECK (depth_mm >= 0 AND depth_mm <= 30),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT vehicle_tire_readings_vehicle_fk
        FOREIGN KEY (vehicle_id, account_id)
        REFERENCES vehicles (id, account_id) ON DELETE CASCADE,
    CONSTRAINT vehicle_tire_readings_set_fk
        FOREIGN KEY (tire_set_id, vehicle_id)
        REFERENCES vehicle_tire_sets (id, vehicle_id) ON DELETE CASCADE
);

ALTER TABLE vehicle_tire_readings ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_vehicle_tire_readings_account
    ON vehicle_tire_readings(account_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_tire_readings_vehicle_measured
    ON vehicle_tire_readings(vehicle_id, measured_on DESC);
CREATE INDEX IF NOT EXISTS idx_vehicle_tire_readings_set_measured
    ON vehicle_tire_readings(tire_set_id, measured_on DESC);

DROP POLICY IF EXISTS "Users access own account vehicle_tire_readings" ON vehicle_tire_readings;
CREATE POLICY "Users access own account vehicle_tire_readings"
    ON vehicle_tire_readings FOR ALL
    USING (account_id IN (SELECT user_account_ids()))
    WITH CHECK (account_id IN (SELECT user_account_ids()));

DROP TRIGGER IF EXISTS trg_vehicle_tire_readings_updated_at ON vehicle_tire_readings;
CREATE TRIGGER trg_vehicle_tire_readings_updated_at
    BEFORE UPDATE ON vehicle_tire_readings
    FOR EACH ROW EXECUTE FUNCTION vehicle_set_updated_at();

-- ---------------------------------------------------------------------------
-- vehicle_tire_rotations (FR-11, FR-12)
--
-- tire_set_id is nullable (defaults to the active set at save time, in the
-- app). The column-list form of ON DELETE SET NULL keeps vehicle_id intact.
-- No per-tire position map (PRD non-goal). The pattern list is an [ASSUMPTION]
-- from AD-7; widening it later is a one-line CHECK change.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS vehicle_tire_rotations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    vehicle_id UUID NOT NULL,
    tire_set_id UUID,
    rotated_on DATE NOT NULL,
    odometer_km INT NOT NULL CHECK (odometer_km BETWEEN 0 AND 9999999),
    pattern TEXT NOT NULL
        CHECK (pattern IN ('front_to_back', 'cross', 'side_to_side', 'other')),
    location TEXT CHECK (location IS NULL OR char_length(location) <= 200),
    notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 2000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT vehicle_tire_rotations_vehicle_fk
        FOREIGN KEY (vehicle_id, account_id)
        REFERENCES vehicles (id, account_id) ON DELETE CASCADE,
    -- When set, the tire set must belong to the same vehicle (AD-2.4).
    CONSTRAINT vehicle_tire_rotations_set_fk
        FOREIGN KEY (tire_set_id, vehicle_id)
        REFERENCES vehicle_tire_sets (id, vehicle_id) ON DELETE SET NULL (tire_set_id)
);

ALTER TABLE vehicle_tire_rotations ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_vehicle_tire_rotations_account
    ON vehicle_tire_rotations(account_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_tire_rotations_vehicle_rotated
    ON vehicle_tire_rotations(vehicle_id, rotated_on DESC);

DROP POLICY IF EXISTS "Users access own account vehicle_tire_rotations" ON vehicle_tire_rotations;
CREATE POLICY "Users access own account vehicle_tire_rotations"
    ON vehicle_tire_rotations FOR ALL
    USING (account_id IN (SELECT user_account_ids()))
    WITH CHECK (account_id IN (SELECT user_account_ids()));

DROP TRIGGER IF EXISTS trg_vehicle_tire_rotations_updated_at ON vehicle_tire_rotations;
CREATE TRIGGER trg_vehicle_tire_rotations_updated_at
    BEFORE UPDATE ON vehicle_tire_rotations
    FOR EACH ROW EXECUTE FUNCTION vehicle_set_updated_at();

-- ---------------------------------------------------------------------------
-- Odometer bump (AD-4). Same TWO-trigger pattern as 007 for every reading
-- column (Postgres forbids OLD in the WHEN clause of an INSERT trigger):
--   * AFTER INSERT                  - every new record (NULL readings ignored)
--   * AFTER UPDATE OF <col>         - only when the reading actually changed
-- Deletes never lower the odometer (there is no DELETE trigger).
-- ---------------------------------------------------------------------------

-- installations.installed_odometer_km
DROP TRIGGER IF EXISTS trg_vehicle_tire_installations_installed_odometer_km_ins ON vehicle_tire_installations;
CREATE TRIGGER trg_vehicle_tire_installations_installed_odometer_km_ins
    AFTER INSERT ON vehicle_tire_installations
    FOR EACH ROW EXECUTE FUNCTION vehicle_bump_odometer('installed_odometer_km');

DROP TRIGGER IF EXISTS trg_vehicle_tire_installations_installed_odometer_km_upd ON vehicle_tire_installations;
CREATE TRIGGER trg_vehicle_tire_installations_installed_odometer_km_upd
    AFTER UPDATE OF installed_odometer_km ON vehicle_tire_installations
    FOR EACH ROW
    WHEN (NEW.installed_odometer_km IS DISTINCT FROM OLD.installed_odometer_km)
    EXECUTE FUNCTION vehicle_bump_odometer('installed_odometer_km');

-- installations.removed_odometer_km (NULL on a new open installation; set on removal)
DROP TRIGGER IF EXISTS trg_vehicle_tire_installations_removed_odometer_km_ins ON vehicle_tire_installations;
CREATE TRIGGER trg_vehicle_tire_installations_removed_odometer_km_ins
    AFTER INSERT ON vehicle_tire_installations
    FOR EACH ROW EXECUTE FUNCTION vehicle_bump_odometer('removed_odometer_km');

DROP TRIGGER IF EXISTS trg_vehicle_tire_installations_removed_odometer_km_upd ON vehicle_tire_installations;
CREATE TRIGGER trg_vehicle_tire_installations_removed_odometer_km_upd
    AFTER UPDATE OF removed_odometer_km ON vehicle_tire_installations
    FOR EACH ROW
    WHEN (NEW.removed_odometer_km IS DISTINCT FROM OLD.removed_odometer_km)
    EXECUTE FUNCTION vehicle_bump_odometer('removed_odometer_km');

-- rotations.odometer_km
DROP TRIGGER IF EXISTS trg_vehicle_tire_rotations_odometer_km_ins ON vehicle_tire_rotations;
CREATE TRIGGER trg_vehicle_tire_rotations_odometer_km_ins
    AFTER INSERT ON vehicle_tire_rotations
    FOR EACH ROW EXECUTE FUNCTION vehicle_bump_odometer('odometer_km');

DROP TRIGGER IF EXISTS trg_vehicle_tire_rotations_odometer_km_upd ON vehicle_tire_rotations;
CREATE TRIGGER trg_vehicle_tire_rotations_odometer_km_upd
    AFTER UPDATE OF odometer_km ON vehicle_tire_rotations
    FOR EACH ROW
    WHEN (NEW.odometer_km IS DISTINCT FROM OLD.odometer_km)
    EXECUTE FUNCTION vehicle_bump_odometer('odometer_km');

-- ---------------------------------------------------------------------------
-- vehicle_install_tire_set (AD-7): install or swap in one atomic step.
--
--   1. Reads the set (RLS applies: another account's set is "not found").
--   2. Locks the vehicle row (FOR UPDATE) so two swaps can't interleave.
--   3. If another set is installed and p_remove_current, closes it at the same
--      date and odometer; if p_remove_current is false, refuses.
--   4. Inserts the new open installation.
--
-- account_id / vehicle_id come from the set row, never from parameters.
-- SECURITY INVOKER + RLS: the caller must own the set's account. The odometer
-- regression *confirmation* is the action's job (AD-4); this function only
-- enforces that a swap can't close an installation "before" it started.
--
-- Named exceptions (the message IS the code; the action maps them to friendly
-- text):
--   TIRE_SET_NOT_FOUND  - no such set (or not visible to the caller)
--   TIRE_SET_ARCHIVED   - the set is archived
--   TIRE_ALREADY_ON     - that set is the one already installed
--   TIRE_OTHER_ON       - another set is installed and p_remove_current is false
--   TIRE_ODO_LOWER      - p_odometer_km below the installed set's install odometer
--   TIRE_DATE_EARLIER   - p_on before the installed set's install date
-- Returns the new installation id.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION vehicle_install_tire_set(
    p_tire_set_id UUID,
    p_on DATE,
    p_odometer_km INT,
    p_remove_current BOOLEAN DEFAULT FALSE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_set vehicle_tire_sets%ROWTYPE;
    v_open vehicle_tire_installations%ROWTYPE;
    v_new_id UUID;
BEGIN
    SELECT * INTO v_set FROM vehicle_tire_sets WHERE id = p_tire_set_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'TIRE_SET_NOT_FOUND';
    END IF;

    -- Serialise concurrent installs for this vehicle.
    PERFORM 1
       FROM vehicles
      WHERE id = v_set.vehicle_id AND account_id = v_set.account_id
        FOR UPDATE;

    IF v_set.archived_at IS NOT NULL THEN
        RAISE EXCEPTION 'TIRE_SET_ARCHIVED';
    END IF;

    SELECT * INTO v_open
      FROM vehicle_tire_installations
     WHERE vehicle_id = v_set.vehicle_id AND removed_on IS NULL
       FOR UPDATE;

    IF FOUND THEN
        IF v_open.tire_set_id = p_tire_set_id THEN
            RAISE EXCEPTION 'TIRE_ALREADY_ON';
        END IF;
        IF NOT COALESCE(p_remove_current, FALSE) THEN
            RAISE EXCEPTION 'TIRE_OTHER_ON';
        END IF;
        IF p_odometer_km < v_open.installed_odometer_km THEN
            RAISE EXCEPTION 'TIRE_ODO_LOWER';
        END IF;
        IF p_on < v_open.installed_on THEN
            RAISE EXCEPTION 'TIRE_DATE_EARLIER';
        END IF;

        UPDATE vehicle_tire_installations
           SET removed_on = p_on,
               removed_odometer_km = p_odometer_km
         WHERE id = v_open.id;
    END IF;

    INSERT INTO vehicle_tire_installations
        (account_id, vehicle_id, tire_set_id, installed_on, installed_odometer_km)
    VALUES
        (v_set.account_id, v_set.vehicle_id, v_set.id, p_on, p_odometer_km)
    RETURNING id INTO v_new_id;

    RETURN v_new_id;
END;
$$;

-- Not callable by anonymous users (it would be a no-op under RLS anyway).
REVOKE EXECUTE ON FUNCTION vehicle_install_tire_set(UUID, DATE, INT, BOOLEAN) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION vehicle_install_tire_set(UUID, DATE, INT, BOOLEAN) FROM anon;
GRANT EXECUTE ON FUNCTION vehicle_install_tire_set(UUID, DATE, INT, BOOLEAN) TO authenticated;

-- ---------------------------------------------------------------------------
-- DOWN (manual; destroys all tire data — run only before anything references it)
-- ---------------------------------------------------------------------------
-- DROP FUNCTION IF EXISTS vehicle_install_tire_set(UUID, DATE, INT, BOOLEAN);
-- DROP TABLE IF EXISTS vehicle_tire_rotations CASCADE;
-- DROP TABLE IF EXISTS vehicle_tire_readings CASCADE;
-- DROP TABLE IF EXISTS vehicle_tire_installations CASCADE;
-- DROP TABLE IF EXISTS vehicle_tire_sets CASCADE;
