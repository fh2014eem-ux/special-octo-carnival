-- CHM-SFD-TEST public schema export
-- Source: Neon project royal-king-86822409 / branch br-square-cherry-bchi22jm / neondb
-- Catalog inspection date: 2026-12-01
-- Reconstructed from table/column/constraint/index/view metadata. Review before restore.
BEGIN;

CREATE TABLE IF NOT EXISTS public.chm_projects (
  project_id bigint NOT NULL,
  project_number text NOT NULL,
  project_name text NOT NULL,
  project_type text,
  project_status text,
  branch_name text,
  project_officer text,
  main_sector text,
  sub_sector text,
  unit_name text,
  funder text,
  agreement_number text,
  agreement_name text,
  contract_number text,
  implementing_partner text,
  address text,
  community_type text,
  start_date date,
  end_date date,
  completion_pct numeric,
  source_updated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chm_projects_pkey PRIMARY KEY (project_id),
  CONSTRAINT chm_projects_project_number_key UNIQUE (project_number),
  CONSTRAINT chm_projects_completion_pct_ck CHECK (completion_pct IS NULL OR (completion_pct >= 0 AND completion_pct <= 100))
);

CREATE TABLE IF NOT EXISTS public.chm_branches (
  branch_id bigint NOT NULL,
  branch_name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chm_branches_pkey PRIMARY KEY (branch_id),
  CONSTRAINT chm_branches_branch_name_key UNIQUE (branch_name)
);

CREATE TABLE IF NOT EXISTS public.chm_reference_categories (
  category_id bigint NOT NULL,
  main_category text,
  sub_category text,
  sub_category_2 text,
  is_active boolean NOT NULL DEFAULT true,
  CONSTRAINT chm_reference_categories_pkey PRIMARY KEY (category_id),
  CONSTRAINT chm_reference_categories_main_category_sub_category_sub_cat_key
    UNIQUE NULLS NOT DISTINCT (main_category, sub_category, sub_category_2)
);

CREATE TABLE IF NOT EXISTS public.chm_reference_locations (
  location_id bigint NOT NULL,
  governorate text NOT NULL,
  district text,
  subdistrict text,
  village_or_neighborhood text,
  is_active boolean NOT NULL DEFAULT true,
  CONSTRAINT chm_reference_locations_pkey PRIMARY KEY (location_id),
  CONSTRAINT chm_reference_locations_governorate_district_subdistrict_vi_key
    UNIQUE NULLS NOT DISTINCT (governorate, district, subdistrict, village_or_neighborhood)
);

CREATE TABLE IF NOT EXISTS public.chm_attachments (
  attachment_id uuid NOT NULL DEFAULT gen_random_uuid(),
  entity_type text NOT NULL,
  entity_id text,
  original_file_name text NOT NULL,
  mime_type text NOT NULL,
  file_size_bytes bigint NOT NULL,
  storage_provider text NOT NULL,
  object_key text NOT NULL,
  uploaded_by text,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  file_status text NOT NULL DEFAULT 'active',
  notes text,
  CONSTRAINT chm_attachments_pkey PRIMARY KEY (attachment_id),
  CONSTRAINT chm_attachments_file_size_bytes_check CHECK (file_size_bytes > 0),
  CONSTRAINT chm_attachments_file_status_check CHECK (file_status = ANY (ARRAY['pending','active','deleted','rejected']::text[])),
  CONSTRAINT chm_attachments_storage_provider_check CHECK (storage_provider = ANY (ARRAY['google_drive_temp','neon_object_storage','institution_storage']::text[]))
);

CREATE TABLE IF NOT EXISTS public.chm_field_activities (
  activity_no bigint NOT NULL,
  record_no bigint NOT NULL,
  project_number text NOT NULL,
  branch_name text,
  awareness_type text,
  executor_name text,
  activity_status text,
  activity_date date,
  has_complaint_box boolean,
  reported_box_count integer NOT NULL DEFAULT 0,
  box_installation_date date,
  box_location text,
  box_location_reason text,
  box_selected_by text,
  source_sheet text NOT NULL DEFAULT 'الإدارة_الميدانية',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chm_field_activities_pkey PRIMARY KEY (activity_no),
  CONSTRAINT chm_field_activities_record_no_key UNIQUE (record_no),
  CONSTRAINT chm_field_activities_project_number_fkey FOREIGN KEY (project_number)
    REFERENCES public.chm_projects(project_number) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chm_field_activities_reported_box_count_check CHECK (reported_box_count >= 0)
);

CREATE TABLE IF NOT EXISTS public.chm_complaint_boxes (
  box_no bigint NOT NULL,
  project_number text NOT NULL,
  source_activity_no bigint,
  source_type text NOT NULL,
  box_count_in_project integer NOT NULL DEFAULT 1,
  installed_at date,
  box_location text,
  location_reason text,
  selected_by text,
  responsible_opener text,
  opener_title text,
  opener_phone text,
  opener_notes text,
  minute_delivery_responsible text,
  delivery_responsible_title text,
  delivery_responsible_phone text,
  delivery_responsible_notes text,
  box_status text NOT NULL DEFAULT 'يعمل',
  not_installed_reason text,
  project_completion_pct numeric,
  photos_attachment_group text,
  notes text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chm_complaint_boxes_pkey PRIMARY KEY (box_no),
  CONSTRAINT chm_box_no_project_uk UNIQUE (box_no, project_number),
  CONSTRAINT chm_complaint_boxes_project_number_fkey FOREIGN KEY (project_number)
    REFERENCES public.chm_projects(project_number) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chm_complaint_boxes_source_activity_no_fkey FOREIGN KEY (source_activity_no)
    REFERENCES public.chm_field_activities(activity_no) ON DELETE SET NULL,
  CONSTRAINT chm_complaint_boxes_source_type_check CHECK (source_type = ANY (ARRAY['field_awareness','manual']::text[])),
  CONSTRAINT chm_complaint_boxes_box_count_in_project_check CHECK (box_count_in_project > 0),
  CONSTRAINT chm_complaint_boxes_box_status_check CHECK (box_status = ANY (ARRAY['يعمل','متوقف مؤقتا','إعادة تفعيل','إزالة التركيب','لم يتم تركيب']::text[])),
  CONSTRAINT chm_box_completion_pct_ck CHECK (project_completion_pct IS NULL OR (project_completion_pct >= 0 AND project_completion_pct <= 100)),
  CONSTRAINT chm_box_not_installed_reason_ck CHECK (box_status <> 'لم يتم تركيب' OR NULLIF(btrim(not_installed_reason),'') IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.chm_box_opening_minutes (
  activity_no bigint NOT NULL,
  minute_no bigint NOT NULL,
  box_no bigint NOT NULL,
  project_number text NOT NULL,
  sequence_no integer NOT NULL,
  scheduled_opening_date date NOT NULL,
  opening_date date NOT NULL,
  previous_opening_date date,
  expected_delivery_date date,
  received_date date NOT NULL,
  entered_at timestamptz NOT NULL DEFAULT now(),
  total_documents integer NOT NULL,
  rejected_documents integer NOT NULL,
  accepted_documents integer NOT NULL,
  complaints_count integer NOT NULL DEFAULT 0,
  reports_count integer NOT NULL DEFAULT 0,
  requests_count integer NOT NULL DEFAULT 0,
  suggestions_count integer NOT NULL DEFAULT 0,
  inquiries_count integer NOT NULL DEFAULT 0,
  appreciations_count integer NOT NULL DEFAULT 0,
  rejection_reason text,
  delay_status text,
  entry_delay_days integer NOT NULL DEFAULT 0,
  entry_delay_reason text,
  expected_receipt_date date,
  delivery_delay_days integer NOT NULL DEFAULT 0,
  delivery_delay_reason text,
  opening_delay_days integer NOT NULL DEFAULT 0,
  opening_delay_reason text,
  delivered_by text,
  delivery_method text NOT NULL,
  primary_attachment_id uuid NOT NULL,
  created_by text,
  notes text,
  CONSTRAINT chm_box_opening_minutes_pkey PRIMARY KEY (activity_no),
  CONSTRAINT chm_box_opening_minutes_minute_no_key UNIQUE (minute_no),
  CONSTRAINT chm_minutes_box_sequence_uk UNIQUE (box_no, sequence_no),
  CONSTRAINT chm_box_opening_minutes_primary_attachment_id_fkey FOREIGN KEY (primary_attachment_id)
    REFERENCES public.chm_attachments(attachment_id) ON DELETE RESTRICT,
  CONSTRAINT chm_minutes_box_project_fk FOREIGN KEY (box_no, project_number)
    REFERENCES public.chm_complaint_boxes(box_no, project_number) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chm_box_opening_minutes_sequence_no_check CHECK (sequence_no > 0),
  CONSTRAINT chm_box_opening_minutes_total_documents_check CHECK (total_documents >= 0),
  CONSTRAINT chm_box_opening_minutes_accepted_documents_check CHECK (accepted_documents >= 0),
  CONSTRAINT chm_box_opening_minutes_rejected_documents_check CHECK (rejected_documents >= 0),
  CONSTRAINT chm_box_opening_minutes_complaints_count_check CHECK (complaints_count >= 0),
  CONSTRAINT chm_box_opening_minutes_reports_count_check CHECK (reports_count >= 0),
  CONSTRAINT chm_box_opening_minutes_requests_count_check CHECK (requests_count >= 0),
  CONSTRAINT chm_box_opening_minutes_suggestions_count_check CHECK (suggestions_count >= 0),
  CONSTRAINT chm_box_opening_minutes_inquiries_count_check CHECK (inquiries_count >= 0),
  CONSTRAINT chm_box_opening_minutes_appreciations_count_check CHECK (appreciations_count >= 0),
  CONSTRAINT chm_box_opening_minutes_entry_delay_days_check CHECK (entry_delay_days >= 0),
  CONSTRAINT chm_box_opening_minutes_delivery_delay_days_check CHECK (delivery_delay_days >= 0),
  CONSTRAINT chm_box_opening_minutes_opening_delay_days_check CHECK (opening_delay_days >= 0),
  CONSTRAINT chm_box_opening_minutes_delivery_method_check CHECK (delivery_method = ANY (ARRAY['تطبيق الهاتف','يدويا','واتساب','أخرى']::text[])),
  CONSTRAINT chm_minutes_docs_total_ck CHECK (total_documents = accepted_documents + rejected_documents),
  CONSTRAINT chm_minutes_operations_total_ck CHECK (accepted_documents = complaints_count + reports_count + requests_count + suggestions_count + inquiries_count + appreciations_count),
  CONSTRAINT chm_minutes_entry_delay_reason_ck CHECK (entry_delay_days = 0 OR NULLIF(btrim(entry_delay_reason),'') IS NOT NULL),
  CONSTRAINT chm_minutes_delivery_delay_reason_ck CHECK (delivery_delay_days = 0 OR NULLIF(btrim(delivery_delay_reason),'') IS NOT NULL),
  CONSTRAINT chm_minutes_opening_delay_reason_ck CHECK (opening_delay_days = 0 OR NULLIF(btrim(opening_delay_reason),'') IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.chm_audit_events (
  event_id bigint NOT NULL,
  actor text,
  branch_name text,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  action text NOT NULL,
  before_data jsonb,
  after_data jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chm_audit_events_pkey PRIMARY KEY (event_id)
);

CREATE INDEX IF NOT EXISTS chm_projects_name_search_idx ON public.chm_projects USING btree (lower(project_name));
CREATE INDEX IF NOT EXISTS chm_boxes_project_idx ON public.chm_complaint_boxes USING btree (project_number, box_no);
CREATE INDEX IF NOT EXISTS chm_boxes_source_activity_idx ON public.chm_complaint_boxes USING btree (source_activity_no);
CREATE INDEX IF NOT EXISTS chm_field_activities_project_idx ON public.chm_field_activities USING btree (project_number, created_at DESC);
CREATE INDEX IF NOT EXISTS chm_minutes_box_date_idx ON public.chm_box_opening_minutes USING btree (box_no, opening_date DESC);
CREATE INDEX IF NOT EXISTS chm_minutes_project_date_idx ON public.chm_box_opening_minutes USING btree (project_number, opening_date DESC);

CREATE SEQUENCE IF NOT EXISTS public.chm_audit_events_event_id_seq;
CREATE SEQUENCE IF NOT EXISTS public.chm_box_opening_minutes_activity_no_seq;
CREATE SEQUENCE IF NOT EXISTS public.chm_box_opening_minutes_minute_no_seq;
CREATE SEQUENCE IF NOT EXISTS public.chm_branches_branch_id_seq;
CREATE SEQUENCE IF NOT EXISTS public.chm_complaint_boxes_box_no_seq;
CREATE SEQUENCE IF NOT EXISTS public.chm_field_activities_activity_no_seq;
CREATE SEQUENCE IF NOT EXISTS public.chm_field_activities_record_no_seq;
CREATE SEQUENCE IF NOT EXISTS public.chm_projects_project_id_seq;
CREATE SEQUENCE IF NOT EXISTS public.chm_reference_categories_category_id_seq;
CREATE SEQUENCE IF NOT EXISTS public.chm_reference_locations_location_id_seq;

CREATE OR REPLACE VIEW public.v_chm_box_dashboard AS
SELECT b.box_no, b.project_number, p.project_name, p.branch_name, p.project_officer,
       p.main_sector, p.unit_name, p.funder, b.source_type, b.source_activity_no,
       b.installed_at, b.box_location, b.location_reason, b.selected_by, b.box_status,
       b.not_installed_reason, count(m.minute_no) AS opening_minutes_count,
       max(m.opening_date) AS last_opening_date, max(m.minute_no) AS last_minute_no,
       COALESCE(sum(m.accepted_documents),0::bigint) AS accepted_documents_total,
       COALESCE(sum(m.rejected_documents),0::bigint) AS rejected_documents_total,
       COALESCE(sum(m.complaints_count),0::bigint) AS complaints_total,
       COALESCE(sum(m.reports_count),0::bigint) AS reports_total,
       COALESCE(sum(m.requests_count),0::bigint) AS requests_total,
       COALESCE(sum(m.suggestions_count),0::bigint) AS suggestions_total,
       COALESCE(sum(m.inquiries_count),0::bigint) AS inquiries_total,
       COALESCE(sum(m.appreciations_count),0::bigint) AS appreciations_total
FROM public.chm_complaint_boxes b
JOIN public.chm_projects p ON p.project_number=b.project_number
LEFT JOIN public.chm_box_opening_minutes m ON m.box_no=b.box_no
GROUP BY b.box_no,p.project_name,p.branch_name,p.project_officer,p.main_sector,p.unit_name,p.funder;

CREATE OR REPLACE VIEW public.v_chm_minutes_history AS
SELECT m.minute_no,m.activity_no,m.box_no,m.project_number,p.project_name,p.branch_name,
       m.sequence_no,m.opening_date,m.entered_at,m.received_date,m.total_documents,
       m.accepted_documents,m.rejected_documents,
       m.complaints_count+m.reports_count+m.requests_count+m.suggestions_count+m.inquiries_count+m.appreciations_count AS operations_total,
       m.expected_delivery_date,m.delivery_delay_days,m.opening_delay_days,m.delivery_method,
       m.delivered_by,m.primary_attachment_id
FROM public.chm_box_opening_minutes m
JOIN public.chm_projects p ON p.project_number=m.project_number;

CREATE OR REPLACE VIEW public.v_chm_box_alerts AS
WITH box_stats AS (
  SELECT b.box_no,b.project_number,p.project_name,p.branch_name,b.box_status,b.installed_at,
         max(m.opening_date) AS last_opening_date,count(m.minute_no) AS opening_minutes_count
  FROM public.chm_complaint_boxes b
  JOIN public.chm_projects p ON p.project_number=b.project_number
  LEFT JOIN public.chm_box_opening_minutes m ON m.box_no=b.box_no
  GROUP BY b.box_no,b.project_number,p.project_name,p.branch_name,b.box_status,b.installed_at
), due_dates AS (
  SELECT box_stats.*,
    CASE WHEN last_opening_date IS NOT NULL THEN (last_opening_date + interval '7 days')::date
         ELSE (COALESCE(installed_at,CURRENT_DATE) +
           ((4-EXTRACT(dow FROM COALESCE(installed_at,CURRENT_DATE))::integer+7)%7)::double precision * interval '1 day')::date
    END AS next_expected_opening_date
  FROM box_stats
)
SELECT box_no,project_number,project_name,branch_name,box_status,installed_at,last_opening_date,
       opening_minutes_count,next_expected_opening_date,
       CASE WHEN box_status <> 'يعمل' THEN 'الصندوق غير نشط'
            WHEN CURRENT_DATE > next_expected_opening_date THEN 'متأخر في الفتح'
            WHEN CURRENT_DATE = next_expected_opening_date THEN 'موعد الفتح اليوم'
            ELSE 'ضمن الموعد' END AS alert_status,
       GREATEST(CURRENT_DATE-next_expected_opening_date,0) AS opening_delay_days
FROM due_dates;

COMMIT;
