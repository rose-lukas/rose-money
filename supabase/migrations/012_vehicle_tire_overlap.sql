-- Migration 012: Rose Vehicle — reject overlapping tire installations
-- Run this in the Supabase SQL Editor (dev first, then prod).
-- Forward-only and re-runnable (CREATE OR REPLACE); a commented DOWN block is
-- at the bottom (AD-14).
-- Requires: 008_vehicle_tires.sql (vehicle_tire_installations,
--           vehicle_install_tire_set).
--
-- Replaces vehicle_install_tire_set (AD-7). The body is migration 008's, plus
-- one new rule: a new installation may not start before an earlier one ended.
-- It is rejected with TIRE_OVERLAP when any installation of the vehicle has
-- removed_on > p_on or removed_odometer_km > p_odometer_km. The installation
-- being closed by p_remove_current in this same call is excluded (its removal
-- is set to p_on / p_odometer_km below).
--
-- Named exceptions (the message IS the code; the action maps them to friendly
-- text):
--   TIRE_SET_NOT_FOUND  - no such set (or not visible to the caller)
--   TIRE_SET_ARCHIVED   - the set is archived
--   TIRE_ALREADY_ON     - that set is the one already installed
--   TIRE_OTHER_ON       - another set is installed and p_remove_current is false
--   TIRE_ODO_LOWER      - p_odometer_km below the installed set's install odometer
--   TIRE_DATE_EARLIER   - p_on before the installed set's install date
--   TIRE_OVERLAP        - p_on / p_odometer_km earlier than a past removal (new)
-- Returns the new installation id.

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
    END IF;

    -- New in 012: no installation may start before an earlier one ended.
    -- v_open.id is NULL when nothing is installed, so nothing is excluded then.
    IF EXISTS (
        SELECT 1
          FROM vehicle_tire_installations
         WHERE vehicle_id = v_set.vehicle_id
           AND id IS DISTINCT FROM v_open.id
           AND (removed_on > p_on OR removed_odometer_km > p_odometer_km)
    ) THEN
        RAISE EXCEPTION 'TIRE_OVERLAP';
    END IF;

    IF v_open.id IS NOT NULL THEN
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
-- DOWN (manual): restore migration 008's vehicle_install_tire_set by re-running
-- its CREATE OR REPLACE FUNCTION block (008_vehicle_tires.sql, "vehicle_install_tire_set"
-- section). There is nothing else to undo: this migration changes no tables.
-- ---------------------------------------------------------------------------
