-- Project team membership and central mobile permission workflow.
-- Existing project/reference records are preserved; no operational rows are deleted.
CREATE TABLE "project_team_roles" (
  "id" TEXT NOT NULL,
  "role_code" TEXT NOT NULL,
  "role_name" TEXT NOT NULL,
  "recommended_minimum" INTEGER NOT NULL DEFAULT 0,
  "recommended_maximum" INTEGER,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "project_team_roles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "project_team_roles_role_code_key" ON "project_team_roles"("role_code");

CREATE TABLE "project_team_assignments" (
  "id" TEXT NOT NULL,
  "project_number" TEXT NOT NULL,
  "role_id" TEXT NOT NULL,
  "user_id" TEXT,
  "staff_code" TEXT,
  "full_name" TEXT NOT NULL,
  "phone" TEXT,
  "source_system" TEXT NOT NULL DEFAULT 'manual_excel',
  "source_batch_id" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "active_from" DATE,
  "active_to" DATE,
  "notes" TEXT,
  "created_by_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "project_team_assignments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "project_team_assignments_project_number_role_id_staff_code_key"
  ON "project_team_assignments"("project_number", "role_id", "staff_code");
CREATE INDEX "project_team_assignments_project_number_active_role_id_idx"
  ON "project_team_assignments"("project_number", "active", "role_id");
CREATE INDEX "project_team_assignments_user_id_active_idx"
  ON "project_team_assignments"("user_id", "active");
CREATE INDEX "project_team_assignments_source_batch_id_idx"
  ON "project_team_assignments"("source_batch_id");
ALTER TABLE "project_team_assignments"
  ADD CONSTRAINT "project_team_assignments_project_number_fkey"
  FOREIGN KEY ("project_number") REFERENCES "chm_reference_projects"("project_number")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "project_team_assignments"
  ADD CONSTRAINT "project_team_assignments_role_id_fkey"
  FOREIGN KEY ("role_id") REFERENCES "project_team_roles"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "project_team_assignments"
  ADD CONSTRAINT "project_team_assignments_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "user"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "project_permission_requests" (
  "id" TEXT NOT NULL,
  "project_number" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "requested_by_id" TEXT NOT NULL,
  "modules" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewed_by_id" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "review_notes" TEXT,
  "activated_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "project_permission_requests_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "project_permission_requests_project_number_status_created_at_idx"
  ON "project_permission_requests"("project_number", "status", "created_at");
CREATE INDEX "project_permission_requests_user_id_status_idx"
  ON "project_permission_requests"("user_id", "status");
ALTER TABLE "project_permission_requests"
  ADD CONSTRAINT "project_permission_requests_project_number_fkey"
  FOREIGN KEY ("project_number") REFERENCES "chm_reference_projects"("project_number")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "project_permission_requests"
  ADD CONSTRAINT "project_permission_requests_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "user"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "project_permission_requests"
  ADD CONSTRAINT "project_permission_requests_requested_by_id_fkey"
  FOREIGN KEY ("requested_by_id") REFERENCES "user"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "project_permission_requests"
  ADD CONSTRAINT "project_permission_requests_reviewed_by_id_fkey"
  FOREIGN KEY ("reviewed_by_id") REFERENCES "user"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "project_permission_request_events" (
  "id" TEXT NOT NULL,
  "request_id" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "performed_by" TEXT NOT NULL,
  "details" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "project_permission_request_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "project_permission_request_events_request_id_created_at_idx"
  ON "project_permission_request_events"("request_id", "created_at");
ALTER TABLE "project_permission_request_events"
  ADD CONSTRAINT "project_permission_request_events_request_id_fkey"
  FOREIGN KEY ("request_id") REFERENCES "project_permission_requests"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "project_team_roles" ("id", "role_code", "role_name", "recommended_minimum", "recommended_maximum", "updated_at") VALUES
  ('project-role-consultant-engineer', 'CONSULTANT_ENGINEER', 'المهندس الاستشاري', 1, 2, CURRENT_TIMESTAMP),
  ('project-role-community-consultant', 'COMMUNITY_CONSULTANT', 'الاستشاري المجتمعي', 0, NULL, CURRENT_TIMESTAMP),
  ('project-role-resident-technician', 'RESIDENT_TECHNICIAN', 'الفني المقيم', 2, 3, CURRENT_TIMESTAMP),
  ('project-role-awareness-consultant', 'AWARENESS_CONSULTANT', 'استشاري التوعية', 0, NULL, CURRENT_TIMESTAMP),
  ('project-role-savings-empowerment-training', 'SAVINGS_EMPOWERMENT_TRAINING_CONSULTANT', 'استشاري ادخار - تمكين - تدريب', 1, 30, CURRENT_TIMESTAMP),
  ('project-role-training', 'TRAINING', 'تدريب', 0, NULL, CURRENT_TIMESTAMP),
  ('project-role-other', 'OTHER', 'اخرى', 0, NULL, CURRENT_TIMESTAMP);
