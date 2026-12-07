-- Migration 010: Rose Vehicle — parts, standalone expenses, ledger (Sprint 5 / Epic 5)
-- Run this in the Supabase SQL Editor (dev first, then prod).
-- Forward-only and re-runnable; a commented DOWN block is at the bottom (AD-14).
-- Requires: 006_vehicle.sql (vehicles, vehicle_set_updated_at(),
--           vehicle_bump_odometer()), 007_vehicle_maintenance.sql
--           (vehicle_maintenance, incl. UNIQUE (id, vehicle_id)),
--           user_account_ids() (003_multi_account.sql),
--           PostgreSQL >= 15 (ON DELETE SET NULL (column list); security_invoker views).

-- ---------------------------------------------------------------------------
-- vehicle_parts (FR-16, FR-17; AD-8)
--
-- * category is free text with a length CHECK; the key list lives in
--   src/lib/vehicle/parts.ts and is validated by the action (like service_key,
--   so the list can grow without a migration).
-- * Cost lives on this row only (AD-9); the ledger view reads it from here.
-- * replaces_part_id is a composite self-FK (keeps the chain inside one vehicle)
--   with UNIQUE(replaces_part_id): each part is replaced at most once, so a
--   chain is a straight line (no forks).
-- * status 'replaced' <=> replaced_on is set. replaced_odometer_km may be NULL
--   (parts' odometers are optional, AD-4).
-- * maintenance_entry_id: optional link to the entry the part was fitted
--   during. Column-list ON DELETE SET NULL keeps vehicle_id intact (AD-2.4).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS vehicle_parts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    vehicle_id UUID NOT NULL,
    category TEXT NOT NULL CHECK (char_length(btrim(category)) BETWEEN 1 AND 100),
    brand TEXT NOT NULL CHECK (char_length(btrim(brand)) BETWEEN 1 AND 200),
    model TEXT CHECK (model IS NULL OR char_length(model) <= 200),
    part_number TEXT CHECK (part_number IS NULL OR char_length(part_number) <= 200),
    installed_on DATE NOT NULL,
    installed_odometer_km INT
        CHECK (installed_odometer_km IS NULL OR installed_odometer_km BETWEEN 0 AND 9999999),
    status TEXT NOT NULL DEFAULT 'installed' CHECK (status IN ('installed', 'replaced')),
    replaced_on DATE,
    replaced_odometer_km INT
        CHECK (replaced_odometer_km IS NULL OR replaced_odometer_km BETWEEN 0 AND 9999999),
    replaces_part_id UUID,
    maintenance_entry_id UUID,
    cost_cad NUMERIC(10, 2) CHECK (cost_cad IS NULL OR cost_cad >= 0),
    vendor TEXT CHECK (vendor IS NULL OR char_length(vendor) <= 200),
    notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 2000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- replaced_on is set if and only if the part is replaced.
    CONSTRAINT vehicle_parts_replaced_on_iff_replaced
        CHECK ((status = 'replaced') = (replaced_on IS NOT NULL)),
    -- A replacement odometer only makes sense on a replaced part.
    CONSTRAINT vehicle_parts_replaced_km_only_when_replaced
        CHECK (replaced_odometer_km IS NULL OR status = 'replaced'),
    CONSTRAINT vehicle_parts_replaced_on_ge_installed
        CHECK (replaced_on IS NULL OR replaced_on >= installed_on),
    CONSTRAINT vehicle_parts_replaced_km_ge_installed
        CHECK (
            replaced_odometer_km IS NULL
            OR installed_odometer_km IS NULL
            OR replaced_odometer_km >= installed_odometer_km
        ),
    CONSTRAINT vehicle_parts_not_self_replacement
        CHECK (replaces_part_id IS NULL OR replaces_part_id <> id),
    CONSTRAINT vehicle_parts_vehicle_fk
        FOREIGN KEY (vehicle_id, account_id)
        REFERENCES vehicles (id, account_id) ON DELETE CASCADE,
    -- Target for the self-FK below and for later tables (issues) (AD-2.4).
    CONSTRAINT vehicle_parts_id_vehicle_id_key UNIQUE (id, vehicle_id),
    -- Each part is replaced at most once (no forks). NULLs are allowed many times.
    CONSTRAINT vehicle_parts_replaces_part_id_key UNIQUE (replaces_part_id),
    CONSTRAINT vehicle_parts_replaces_fk
        FOREIGN KEY (replaces_part_id, vehicle_id)
        REFERENCES vehicle_parts (id, vehicle_id) ON DELETE SET NULL (replaces_part_id),
    CONSTRAINT vehicle_parts_maintenance_fk
        FOREIGN KEY (maintenance_entry_id, vehicle_id)
        REFERENCES vehicle_maintenance (id, vehicle_id) ON DELETE SET NULL (maintenance_entry_id)
);

ALTER TABLE vehicle_parts ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_vehicle_parts_account
    ON vehicle_parts(account_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_parts_vehicle_status_installed
    ON vehicle_parts(vehicle_id, status, installed_on DESC);
CREATE INDEX IF NOT EXISTS idx_vehicle_parts_maintenance_entry
    ON vehicle_parts(maintenance_entry_id)
    WHERE maintenance_entry_id IS NOT NULL;

-- Account-scoped access (identical to 004_freezer.sql / 006_vehicle.sql; AD-2)
DROP POLICY IF EXISTS "Users access own account vehicle_parts" ON vehicle_parts;
CREATE POLICY "Users access own account vehicle_parts"
    ON vehicle_parts FOR ALL
    USING (account_id IN (SELECT user_account_ids()))
    WITH CHECK (account_id IN (SELECT user_account_ids()));

DROP TRIGGER IF EXISTS trg_vehicle_parts_updated_at ON vehicle_parts;
CREATE TRIGGER trg_vehicle_parts_updated_at
    BEFORE UPDATE ON vehicle_parts
    FOR EACH ROW EXECUTE FUNCTION vehicle_set_updated_at();

-- ---------------------------------------------------------------------------
-- Odometer bump (AD-4). Same TWO-trigger pattern as 007/008 for each reading
-- column (Postgres forbids OLD in the WHEN clause of an INSERT trigger):
--   * AFTER INSERT                  - every new record (NULL readings ignored)
--   * AFTER UPDATE OF <col>         - only when the reading actually changed
-- Deletes never lower the odometer (there is no DELETE trigger).
-- ---------------------------------------------------------------------------

-- parts.installed_odometer_km
DROP TRIGGER IF EXISTS trg_vehicle_parts_installed_odometer_km_ins ON vehicle_parts;
CREATE TRIGGER trg_vehicle_parts_installed_odometer_km_ins
    AFTER INSERT ON vehicle_parts
    FOR EACH ROW EXECUTE FUNCTION vehicle_bump_odometer('installed_odometer_km');

DROP TRIGGER IF EXISTS trg_vehicle_parts_installed_odometer_km_upd ON vehicle_parts;
CREATE TRIGGER trg_vehicle_parts_installed_odometer_km_upd
    AFTER UPDATE OF installed_odometer_km ON vehicle_parts
    FOR EACH ROW
    WHEN (NEW.installed_odometer_km IS DISTINCT FROM OLD.installed_odometer_km)
    EXECUTE FUNCTION vehicle_bump_odometer('installed_odometer_km');

-- parts.replaced_odometer_km (NULL on a new part; set when it is replaced)
DROP TRIGGER IF EXISTS trg_vehicle_parts_replaced_odometer_km_ins ON vehicle_parts;
CREATE TRIGGER trg_vehicle_parts_replaced_odometer_km_ins
    AFTER INSERT ON vehicle_parts
    FOR EACH ROW EXECUTE FUNCTION vehicle_bump_odometer('replaced_odometer_km');

DROP TRIGGER IF EXISTS trg_vehicle_parts_replaced_odometer_km_upd ON vehicle_parts;
CREATE TRIGGER trg_vehicle_parts_replaced_odometer_km_upd
    AFTER UPDATE OF replaced_odometer_km ON vehicle_parts
    FOR EACH ROW
    WHEN (NEW.replaced_odometer_km IS DISTINCT FROM OLD.replaced_odometer_km)
    EXECUTE FUNCTION vehicle_bump_odometer('replaced_odometer_km');

-- ---------------------------------------------------------------------------
-- Keep the chain consistent when a replacement part is edited.
--
-- When the part that REPLACED another gets a new install date/odometer, the
-- replaced part's replaced_on / replaced_odometer_km follow (they are by
-- definition the replacement's install date/odometer, AD-8). Without this an
-- edit would leave the old part's "lasted N km" stale. Runs in the same
-- transaction as the edit; SECURITY INVOKER, so RLS applies.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION vehicle_parts_sync_predecessor()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    UPDATE vehicle_parts
       SET replaced_on = NEW.installed_on,
           replaced_odometer_km = NEW.installed_odometer_km
     WHERE id = NEW.replaces_part_id
       AND vehicle_id = NEW.vehicle_id
       AND status = 'replaced';
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vehicle_parts_sync_predecessor ON vehicle_parts;
CREATE TRIGGER trg_vehicle_parts_sync_predecessor
    AFTER UPDATE OF installed_on, installed_odometer_km ON vehicle_parts
    FOR EACH ROW
    WHEN (
        NEW.replaces_part_id IS NOT NULL
        AND (
            NEW.installed_on IS DISTINCT FROM OLD.installed_on
            OR NEW.installed_odometer_km IS DISTINCT FROM OLD.installed_odometer_km
        )
    )
    EXECUTE FUNCTION vehicle_parts_sync_predecessor();

-- ---------------------------------------------------------------------------
-- vehicle_replace_part (AD-8): replace a part in one atomic step.
--
--   1. Locks the old part (SELECT ... FOR UPDATE; RLS applies: another
--      account's part is "not found"). A concurrent second replace waits here
--      and then sees status = 'replaced'.
--   2. Refuses a part that is already replaced, a date earlier than the old
--      part's install date, and an odometer lower than the old part's (the
--      latter only when both readings exist).
--   3. Inserts the new part (status installed, replaces_part_id = old).
--   4. Marks the old part replaced with the NEW part's install date/odometer.
--
-- account_id / vehicle_id come from the old part row, never from parameters.
-- SECURITY INVOKER + RLS. The odometer regression *confirmation* is the
-- action's job (AD-4); the vehicle's current odometer is raised by the
-- triggers above.
--
-- Named exceptions (the message IS the code; the action maps them to text):
--   PART_NOT_FOUND         - no such part (or not visible to the caller)
--   PART_ALREADY_REPLACED  - the part is already replaced
--   PART_DATE_EARLIER      - p_installed_on before the old part's install date
--   PART_ODO_LOWER         - p_installed_odometer_km below the old part's
--   PART_ENTRY_NOT_FOUND   - p_maintenance_entry_id is not an entry of this vehicle
-- Returns the new part's id.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION vehicle_replace_part(
    p_old_id UUID,
    p_category TEXT,
    p_brand TEXT,
    p_model TEXT,
    p_part_number TEXT,
    p_installed_on DATE,
    p_installed_odometer_km INT,
    p_cost_cad NUMERIC,
    p_vendor TEXT,
    p_notes TEXT,
    p_maintenance_entry_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_old vehicle_parts%ROWTYPE;
    v_new_id UUID;
BEGIN
    SELECT * INTO v_old FROM vehicle_parts WHERE id = p_old_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'PART_NOT_FOUND';
    END IF;

    IF v_old.status = 'replaced' THEN
        RAISE EXCEPTION 'PART_ALREADY_REPLACED';
    END IF;
    IF p_installed_on < v_old.installed_on THEN
        RAISE EXCEPTION 'PART_DATE_EARLIER';
    END IF;
    IF p_installed_odometer_km IS NOT NULL
       AND v_old.installed_odometer_km IS NOT NULL
       AND p_installed_odometer_km < v_old.installed_odometer_km THEN
        RAISE EXCEPTION 'PART_ODO_LOWER';
    END IF;
    IF p_maintenance_entry_id IS NOT NULL
       AND NOT EXISTS (
           SELECT 1 FROM vehicle_maintenance
            WHERE id = p_maintenance_entry_id AND vehicle_id = v_old.vehicle_id
       ) THEN
        RAISE EXCEPTION 'PART_ENTRY_NOT_FOUND';
    END IF;

    INSERT INTO vehicle_parts (
        account_id, vehicle_id, category, brand, model, part_number,
        installed_on, installed_odometer_km, status, replaces_part_id,
        maintenance_entry_id, cost_cad, vendor, notes
    ) VALUES (
        v_old.account_id, v_old.vehicle_id, p_category, p_brand, p_model, p_part_number,
        p_installed_on, p_installed_odometer_km, 'installed', v_old.id,
        p_maintenance_entry_id, p_cost_cad, p_vendor, p_notes
    )
    RETURNING id INTO v_new_id;

    UPDATE vehicle_parts
       SET status = 'replaced',
           replaced_on = p_installed_on,
           replaced_odometer_km = p_installed_odometer_km
     WHERE id = v_old.id;

    RETURN v_new_id;
END;
$$;

-- Not callable by anonymous users (it would be a no-op under RLS anyway).
REVOKE EXECUTE ON FUNCTION vehicle_replace_part(UUID, TEXT, TEXT, TEXT, TEXT, DATE, INT, NUMERIC, TEXT, TEXT, UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION vehicle_replace_part(UUID, TEXT, TEXT, TEXT, TEXT, DATE, INT, NUMERIC, TEXT, TEXT, UUID) FROM anon;
GRANT EXECUTE ON FUNCTION vehicle_replace_part(UUID, TEXT, TEXT, TEXT, TEXT, DATE, INT, NUMERIC, TEXT, TEXT, UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- vehicle_expenses (FR-19; AD-9): STANDALONE expenses only (tools, other
-- purchases, ...). The app never creates expense rows for maintenance or parts;
-- their cost lives on the source row and reaches the ledger through the view.
-- amount_cad > 0 because the ledger only lists costs above zero.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS vehicle_expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    vehicle_id UUID NOT NULL,
    category TEXT NOT NULL
        CHECK (category IN ('maintenance', 'parts', 'repair', 'tools', 'other')),
    amount_cad NUMERIC(10, 2) NOT NULL CHECK (amount_cad > 0),
    spent_on DATE NOT NULL,
    vendor TEXT CHECK (vendor IS NULL OR char_length(vendor) <= 200),
    notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 2000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT vehicle_expenses_vehicle_fk
        FOREIGN KEY (vehicle_id, account_id)
        REFERENCES vehicles (id, account_id) ON DELETE CASCADE
);

ALTER TABLE vehicle_expenses ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_vehicle_expenses_account
    ON vehicle_expenses(account_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_expenses_vehicle_spent
    ON vehicle_expenses(vehicle_id, spent_on DESC);

-- Account-scoped access (identical to 004_freezer.sql / 006_vehicle.sql; AD-2)
DROP POLICY IF EXISTS "Users access own account vehicle_expenses" ON vehicle_expenses;
CREATE POLICY "Users access own account vehicle_expenses"
    ON vehicle_expenses FOR ALL
    USING (account_id IN (SELECT user_account_ids()))
    WITH CHECK (account_id IN (SELECT user_account_ids()));

DROP TRIGGER IF EXISTS trg_vehicle_expenses_updated_at ON vehicle_expenses;
CREATE TRIGGER trg_vehicle_expenses_updated_at
    BEFORE UPDATE ON vehicle_expenses
    FOR EACH ROW EXECUTE FUNCTION vehicle_set_updated_at();

-- ---------------------------------------------------------------------------
-- vehicle_expense_ledger (AD-9): the only expense read model. UNION ALL of the
-- three cost sources where cost > 0; no copies, so editing or deleting a source
-- changes the ledger automatically and nothing is counted twice.
--
-- security_invoker = true: the view runs with the CALLER's RLS on the three
-- source tables (PG >= 15). Every UNION column is explicitly cast (required for
-- CREATE OR REPLACE VIEW to stay stable).
--
-- Fixed column mapping:
--   category   maintenance -> 'repair' when service_type = 'repair', else 'maintenance'
--              part        -> 'parts'
--              standalone  -> its own CHECKed category
--   spent_on   maintenance performed_on | part installed_on | standalone spent_on
--   vendor     maintenance vendor (NULL when DIY) | part vendor | standalone vendor
--   description maintenance notes | part brand [+ ' ' + model] | standalone notes
--              (concat_ws instead of brand || ' ' || model so a part without a
--              model doesn't become NULL)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW vehicle_expense_ledger
WITH (security_invoker = true) AS
SELECT
    m.account_id::uuid AS account_id,
    m.vehicle_id::uuid AS vehicle_id,
    'maintenance'::text AS source_type,
    m.id::uuid AS source_id,
    (CASE WHEN m.service_type = 'repair' THEN 'repair' ELSE 'maintenance' END)::text AS category,
    m.cost_cad::numeric(10, 2) AS amount_cad,
    m.performed_on::date AS spent_on,
    (CASE WHEN m.is_diy THEN NULL ELSE m.vendor END)::text AS vendor,
    m.notes::text AS description
FROM vehicle_maintenance m
WHERE m.cost_cad > 0
UNION ALL
SELECT
    p.account_id::uuid,
    p.vehicle_id::uuid,
    'part'::text,
    p.id::uuid,
    'parts'::text,
    p.cost_cad::numeric(10, 2),
    p.installed_on::date,
    p.vendor::text,
    concat_ws(' ', p.brand, p.model)::text
FROM vehicle_parts p
WHERE p.cost_cad > 0
UNION ALL
SELECT
    e.account_id::uuid,
    e.vehicle_id::uuid,
    'standalone'::text,
    e.id::uuid,
    e.category::text,
    e.amount_cad::numeric(10, 2),
    e.spent_on::date,
    e.vendor::text,
    e.notes::text
FROM vehicle_expenses e
WHERE e.amount_cad > 0;

-- ---------------------------------------------------------------------------
-- vehicle_spend_totals (AD-9, FR-20): the ONLY source of spend totals
-- (per vehicle, per year or all time, per category). Aggregated in SQL;
-- supabase-js cannot aggregate and the app never sums money in TS.
--
--   p_year NULL  -> all time
--   p_year 2026  -> spent_on within calendar year 2026
--
-- One row per category that has spend. grand_total_cad (the sum of all
-- categories, computed with a window over the grouped rows) is repeated on every
-- row so the page can show the total without adding in TS; no rows = no spend.
-- Dashboard "year to date" and the Expenses page for the current year call this
-- same function, so they cannot disagree.
-- SECURITY INVOKER over a security_invoker view: RLS decides what is visible.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION vehicle_spend_totals(
    p_vehicle_id UUID,
    p_year INT DEFAULT NULL
)
RETURNS TABLE (
    category TEXT,
    total_cad NUMERIC,
    entry_count INT,
    grand_total_cad NUMERIC
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
    SELECT
        l.category::text,
        SUM(l.amount_cad)::numeric AS total_cad,
        COUNT(*)::int AS entry_count,
        (SUM(SUM(l.amount_cad)) OVER ())::numeric AS grand_total_cad
    FROM vehicle_expense_ledger l
    WHERE l.vehicle_id = p_vehicle_id
      AND (
          p_year IS NULL
          OR (l.spent_on >= make_date(p_year, 1, 1) AND l.spent_on < make_date(p_year + 1, 1, 1))
      )
    GROUP BY l.category
$$;

REVOKE EXECUTE ON FUNCTION vehicle_spend_totals(UUID, INT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION vehicle_spend_totals(UUID, INT) FROM anon;
GRANT EXECUTE ON FUNCTION vehicle_spend_totals(UUID, INT) TO authenticated;

-- ---------------------------------------------------------------------------
-- DOWN (manual; destroys all parts and standalone expense data — run only
-- before anything (e.g. 011 issues) references vehicle_parts)
-- ---------------------------------------------------------------------------
-- DROP FUNCTION IF EXISTS vehicle_spend_totals(UUID, INT);
-- DROP VIEW IF EXISTS vehicle_expense_ledger;
-- DROP FUNCTION IF EXISTS vehicle_replace_part(UUID, TEXT, TEXT, TEXT, TEXT, DATE, INT, NUMERIC, TEXT, TEXT, UUID);
-- DROP TABLE IF EXISTS vehicle_expenses CASCADE;
-- DROP TABLE IF EXISTS vehicle_parts CASCADE;
-- DROP FUNCTION IF EXISTS vehicle_parts_sync_predecessor();
