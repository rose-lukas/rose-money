-- Migration 011: Rose Vehicle — issues, DTCs and the unified History view (Sprint 6 / Epic 6)
-- Run this in the Supabase SQL Editor (dev first, then prod).
-- Forward-only and re-runnable; a commented DOWN block is at the bottom (AD-14).
-- Requires: 006_vehicle.sql (vehicles, vehicle_set_updated_at(),
--           vehicle_bump_odometer()), 007_vehicle_maintenance.sql,
--           008_vehicle_tires.sql, 010_vehicle_parts_expenses.sql
--           (every parent has UNIQUE (id, vehicle_id)),
--           user_account_ids() (003_multi_account.sql),
--           PostgreSQL >= 15 (ON DELETE SET NULL (column list); security_invoker views).

-- ---------------------------------------------------------------------------
-- vehicle_issues (FR-21, FR-23; AD-11)
--
-- * status is open / diagnosing / resolved. resolution + resolved_on are
--   required exactly when status = 'resolved' and must be empty otherwise
--   (two CHECKs); a resolved issue's links are cleared when it is re-opened.
-- * resolved_by_maintenance_id / resolved_by_part_id: optional link to the
--   repair or part that fixed it; at most one of the two. Column-list
--   ON DELETE SET NULL (AD-2.4) so deleting the linked record never fails and
--   never nulls vehicle_id; the issue stays resolved with its resolution text.
-- * troubleshooting_notes is a single editable text; the app's "Add note"
--   appends dated lines to it.
-- * odometer_km is optional (AD-4); NULL readings never raise the vehicle.
-- * resolved_on >= noticed_on (a fix can't predate the problem).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS vehicle_issues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    vehicle_id UUID NOT NULL,
    title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
    symptoms TEXT CHECK (symptoms IS NULL OR char_length(symptoms) <= 2000),
    noticed_on DATE NOT NULL,
    odometer_km INT CHECK (odometer_km IS NULL OR odometer_km BETWEEN 0 AND 9999999),
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'diagnosing', 'resolved')),
    troubleshooting_notes TEXT
        CHECK (troubleshooting_notes IS NULL OR char_length(troubleshooting_notes) <= 2000),
    resolution TEXT CHECK (resolution IS NULL OR char_length(resolution) <= 2000),
    resolved_on DATE,
    resolved_by_maintenance_id UUID,
    resolved_by_part_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Resolved => resolution text and date are present.
    CONSTRAINT vehicle_issues_resolved_needs_resolution
        CHECK (
            status <> 'resolved'
            OR (resolution IS NOT NULL AND char_length(btrim(resolution)) > 0 AND resolved_on IS NOT NULL)
        ),
    -- Not resolved => no resolution, date or fix link.
    CONSTRAINT vehicle_issues_unresolved_has_no_resolution
        CHECK (
            status = 'resolved'
            OR (
                resolution IS NULL
                AND resolved_on IS NULL
                AND resolved_by_maintenance_id IS NULL
                AND resolved_by_part_id IS NULL
            )
        ),
    -- A fix is a maintenance entry OR a part, never both.
    CONSTRAINT vehicle_issues_at_most_one_fix
        CHECK (resolved_by_maintenance_id IS NULL OR resolved_by_part_id IS NULL),
    CONSTRAINT vehicle_issues_resolved_on_ge_noticed
        CHECK (resolved_on IS NULL OR resolved_on >= noticed_on),
    CONSTRAINT vehicle_issues_vehicle_fk
        FOREIGN KEY (vehicle_id, account_id)
        REFERENCES vehicles (id, account_id) ON DELETE CASCADE,
    CONSTRAINT vehicle_issues_maintenance_fk
        FOREIGN KEY (resolved_by_maintenance_id, vehicle_id)
        REFERENCES vehicle_maintenance (id, vehicle_id)
        ON DELETE SET NULL (resolved_by_maintenance_id),
    CONSTRAINT vehicle_issues_part_fk
        FOREIGN KEY (resolved_by_part_id, vehicle_id)
        REFERENCES vehicle_parts (id, vehicle_id)
        ON DELETE SET NULL (resolved_by_part_id),
    -- Target for the composite FK from vehicle_issue_dtcs (AD-2.4).
    CONSTRAINT vehicle_issues_id_vehicle_id_key UNIQUE (id, vehicle_id)
);

ALTER TABLE vehicle_issues ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_vehicle_issues_account
    ON vehicle_issues(account_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_issues_vehicle_noticed
    ON vehicle_issues(vehicle_id, noticed_on DESC);
CREATE INDEX IF NOT EXISTS idx_vehicle_issues_vehicle_status
    ON vehicle_issues(vehicle_id, status);
CREATE INDEX IF NOT EXISTS idx_vehicle_issues_resolved_by_maintenance
    ON vehicle_issues(resolved_by_maintenance_id)
    WHERE resolved_by_maintenance_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_vehicle_issues_resolved_by_part
    ON vehicle_issues(resolved_by_part_id)
    WHERE resolved_by_part_id IS NOT NULL;

-- Account-scoped access (identical to 004_freezer.sql / 006_vehicle.sql; AD-2)
DROP POLICY IF EXISTS "Users access own account vehicle_issues" ON vehicle_issues;
CREATE POLICY "Users access own account vehicle_issues"
    ON vehicle_issues FOR ALL
    USING (account_id IN (SELECT user_account_ids()))
    WITH CHECK (account_id IN (SELECT user_account_ids()));

DROP TRIGGER IF EXISTS trg_vehicle_issues_updated_at ON vehicle_issues;
CREATE TRIGGER trg_vehicle_issues_updated_at
    BEFORE UPDATE ON vehicle_issues
    FOR EACH ROW EXECUTE FUNCTION vehicle_set_updated_at();

-- ---------------------------------------------------------------------------
-- Odometer bump (AD-4): TWO triggers on issues.odometer_km (Postgres forbids
-- OLD in the WHEN clause of an INSERT trigger; see 006). NULL readings are
-- ignored by vehicle_bump_odometer(); deletes never lower the odometer.
-- ---------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_vehicle_issues_odometer_km_ins ON vehicle_issues;
CREATE TRIGGER trg_vehicle_issues_odometer_km_ins
    AFTER INSERT ON vehicle_issues
    FOR EACH ROW EXECUTE FUNCTION vehicle_bump_odometer('odometer_km');

DROP TRIGGER IF EXISTS trg_vehicle_issues_odometer_km_upd ON vehicle_issues;
CREATE TRIGGER trg_vehicle_issues_odometer_km_upd
    AFTER UPDATE OF odometer_km ON vehicle_issues
    FOR EACH ROW
    WHEN (NEW.odometer_km IS DISTINCT FROM OLD.odometer_km)
    EXECUTE FUNCTION vehicle_bump_odometer('odometer_km');

-- ---------------------------------------------------------------------------
-- vehicle_issue_dtcs (FR-22; AD-11)
--
-- * code CHECK is the same pattern normalizeDtc() uses in validation.ts.
-- * UNIQUE (issue_id, code): a code is listed once per issue.
-- * Owned by its issue: composite FK (issue_id, vehicle_id) ON DELETE CASCADE,
--   so a code can never point at an issue of another vehicle/account.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS vehicle_issue_dtcs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    vehicle_id UUID NOT NULL,
    issue_id UUID NOT NULL,
    code TEXT NOT NULL CHECK (code ~ '^[PBCU][0-9A-F]{4}$'),
    description TEXT CHECK (description IS NULL OR char_length(description) <= 200),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT vehicle_issue_dtcs_vehicle_fk
        FOREIGN KEY (vehicle_id, account_id)
        REFERENCES vehicles (id, account_id) ON DELETE CASCADE,
    CONSTRAINT vehicle_issue_dtcs_issue_fk
        FOREIGN KEY (issue_id, vehicle_id)
        REFERENCES vehicle_issues (id, vehicle_id) ON DELETE CASCADE,
    CONSTRAINT vehicle_issue_dtcs_issue_id_code_key UNIQUE (issue_id, code)
);

ALTER TABLE vehicle_issue_dtcs ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_vehicle_issue_dtcs_account
    ON vehicle_issue_dtcs(account_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_issue_dtcs_vehicle
    ON vehicle_issue_dtcs(vehicle_id);

DROP POLICY IF EXISTS "Users access own account vehicle_issue_dtcs" ON vehicle_issue_dtcs;
CREATE POLICY "Users access own account vehicle_issue_dtcs"
    ON vehicle_issue_dtcs FOR ALL
    USING (account_id IN (SELECT user_account_ids()))
    WITH CHECK (account_id IN (SELECT user_account_ids()));

DROP TRIGGER IF EXISTS trg_vehicle_issue_dtcs_updated_at ON vehicle_issue_dtcs;
CREATE TRIGGER trg_vehicle_issue_dtcs_updated_at
    BEFORE UPDATE ON vehicle_issue_dtcs
    FOR EACH ROW EXECUTE FUNCTION vehicle_set_updated_at();

-- ---------------------------------------------------------------------------
-- vehicle_history (FR-24, FR-25; AD-10): the one read model for the timeline.
-- UNION ALL of maintenance, rotations, tire installations (install branch and
-- remove branch), parts (install) and issues. Tread readings and standalone
-- expenses are not events.
--
-- security_invoker = true: the view runs with the CALLER's RLS on every source
-- table (PG >= 15), including the DTC sub-select. Every UNION column is
-- explicitly cast (required for CREATE OR REPLACE VIEW to stay stable); new
-- columns may only be appended and new event types added as new branches.
--
-- Fixed columns: account_id, vehicle_id, event_type, source_id, occurred_on,
--   odometer_km, subtype_key, title, detail, search_text, created_at
--
-- Per-branch mapping (raw facts only; labels, summaries and links are built in
-- src/lib/vehicle/history.ts):
--   event_type      source_id      occurred_on    odometer_km             subtype_key   title                 detail
--   maintenance     entry id       performed_on   odometer_km             service_key   NULL                  vendor · notes
--   rotation        rotation id    rotated_on     odometer_km             pattern       NULL                  location · notes
--   tire_installed  TIRE SET id    installed_on   installed_odometer_km   season        brand model           size
--   tire_removed    TIRE SET id    removed_on     removed_odometer_km     season        brand model           size
--   part_installed  part id        installed_on   installed_odometer_km   category      brand model           part no. · vendor · notes
--   issue           issue id       noticed_on     odometer_km             status        title                 DTC codes · symptoms
--
-- Deviation from the AD-10 wording: for the two tire branches source_id is the
-- Tire Set id (the page the event opens is /vehicle/tires/<set id>); the
-- installation id is not needed by any screen. Install and remove events of
-- one set therefore share a source_id, as the architecture notes.
--
-- search_text = lower-cased, space-joined notes, titles, symptoms, vendor,
-- brand/model/part number, location, size, the service key / pattern / season /
-- category with underscores turned into spaces and, for issues, the
-- troubleshooting notes, resolution and a correlated sub-select string_agg of
-- the DTC codes + descriptions (no GROUP BY across the UNION).
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW vehicle_history
WITH (security_invoker = true) AS
SELECT
    m.account_id::uuid AS account_id,
    m.vehicle_id::uuid AS vehicle_id,
    'maintenance'::text AS event_type,
    m.id::uuid AS source_id,
    m.performed_on::date AS occurred_on,
    m.odometer_km::int AS odometer_km,
    m.service_key::text AS subtype_key,
    NULL::text AS title,
    NULLIF(concat_ws(' · ', m.vendor, m.notes), '')::text AS detail,
    lower(concat_ws(' ',
        replace(m.service_key, '_', ' '),
        replace(m.service_type, '_', ' '),
        m.vendor,
        m.notes
    ))::text AS search_text,
    m.created_at::timestamptz AS created_at
FROM vehicle_maintenance m
UNION ALL
SELECT
    r.account_id::uuid,
    r.vehicle_id::uuid,
    'rotation'::text,
    r.id::uuid,
    r.rotated_on::date,
    r.odometer_km::int,
    r.pattern::text,
    NULL::text,
    NULLIF(concat_ws(' · ', r.location, r.notes), '')::text,
    lower(concat_ws(' ',
        replace(r.pattern, '_', ' '),
        r.location,
        r.notes
    ))::text,
    r.created_at::timestamptz
FROM vehicle_tire_rotations r
UNION ALL
SELECT
    i.account_id::uuid,
    i.vehicle_id::uuid,
    'tire_installed'::text,
    i.tire_set_id::uuid,
    i.installed_on::date,
    i.installed_odometer_km::int,
    s.season::text,
    concat_ws(' ', s.brand, s.model)::text,
    s.size::text,
    lower(concat_ws(' ',
        s.brand,
        s.model,
        s.size,
        replace(s.season, '_', ' ')
    ))::text,
    i.created_at::timestamptz
FROM vehicle_tire_installations i
JOIN vehicle_tire_sets s ON s.id = i.tire_set_id AND s.vehicle_id = i.vehicle_id
UNION ALL
SELECT
    i.account_id::uuid,
    i.vehicle_id::uuid,
    'tire_removed'::text,
    i.tire_set_id::uuid,
    i.removed_on::date,
    i.removed_odometer_km::int,
    s.season::text,
    concat_ws(' ', s.brand, s.model)::text,
    s.size::text,
    lower(concat_ws(' ',
        s.brand,
        s.model,
        s.size,
        replace(s.season, '_', ' ')
    ))::text,
    i.created_at::timestamptz
FROM vehicle_tire_installations i
JOIN vehicle_tire_sets s ON s.id = i.tire_set_id AND s.vehicle_id = i.vehicle_id
WHERE i.removed_on IS NOT NULL
UNION ALL
SELECT
    p.account_id::uuid,
    p.vehicle_id::uuid,
    'part_installed'::text,
    p.id::uuid,
    p.installed_on::date,
    p.installed_odometer_km::int,
    p.category::text,
    concat_ws(' ', p.brand, p.model)::text,
    NULLIF(concat_ws(' · ', p.part_number, p.vendor, p.notes), '')::text,
    lower(concat_ws(' ',
        replace(p.category, '_', ' '),
        p.brand,
        p.model,
        p.part_number,
        p.vendor,
        p.notes
    ))::text,
    p.created_at::timestamptz
FROM vehicle_parts p
UNION ALL
SELECT
    q.account_id::uuid,
    q.vehicle_id::uuid,
    'issue'::text,
    q.id::uuid,
    q.noticed_on::date,
    q.odometer_km::int,
    q.status::text,
    q.title::text,
    NULLIF(concat_ws(' · ',
        (SELECT string_agg(d.code, ', ' ORDER BY d.code)
           FROM vehicle_issue_dtcs d
          WHERE d.issue_id = q.id),
        q.symptoms
    ), '')::text,
    lower(concat_ws(' ',
        q.title,
        q.symptoms,
        q.troubleshooting_notes,
        q.resolution,
        (SELECT string_agg(concat_ws(' ', d.code, d.description), ' ' ORDER BY d.code)
           FROM vehicle_issue_dtcs d
          WHERE d.issue_id = q.id)
    ))::text,
    q.created_at::timestamptz
FROM vehicle_issues q;

-- ---------------------------------------------------------------------------
-- DOWN (manual; destroys all issue and DTC data)
-- ---------------------------------------------------------------------------
-- DROP VIEW IF EXISTS vehicle_history;
-- DROP TABLE IF EXISTS vehicle_issue_dtcs CASCADE;
-- DROP TABLE IF EXISTS vehicle_issues CASCADE;
