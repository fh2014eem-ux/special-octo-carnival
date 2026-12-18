-- CHM-SFD reference snapshots for the independently maintained locations and projects workbooks.
-- This migration is additive and does not touch complaint or production data.
CREATE TABLE IF NOT EXISTS chm_reference_locations (
  location_key text PRIMARY KEY,
  governorate text NOT NULL,
  directorate text NOT NULL,
  sub_district text NOT NULL DEFAULT '',
  village text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chm_reference_locations_hierarchy_idx
  ON chm_reference_locations (governorate, directorate, sub_district);

CREATE TABLE IF NOT EXISTS chm_reference_projects (
  project_number text PRIMARY KEY,
  project_name text NOT NULL DEFAULT '',
  branch text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chm_reference_projects_name_idx
  ON chm_reference_projects (project_name);

CREATE TABLE IF NOT EXISTS chm_reference_categories (
  category_key text PRIMARY KEY,
  primary_category text NOT NULL,
  sub_category text NOT NULL DEFAULT '',
  second_sub_category text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz(6) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chm_reference_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name text NOT NULL,
  imported_by text NOT NULL,
  row_counts jsonb NOT NULL,
  created_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chm_reference_imports_created_at_idx
  ON chm_reference_imports (created_at DESC);
