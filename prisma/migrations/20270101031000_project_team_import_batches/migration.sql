CREATE TABLE "project_team_import_batches" (
  "id" TEXT NOT NULL,
  "file_name" TEXT NOT NULL,
  "source_system" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'VALIDATING',
  "rows_read" INTEGER NOT NULL DEFAULT 0,
  "rows_accepted" INTEGER NOT NULL DEFAULT 0,
  "rows_rejected" INTEGER NOT NULL DEFAULT 0,
  "validation_errors" JSONB,
  "imported_by_id" TEXT,
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "project_team_import_batches_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "project_team_import_batches_status_started_at_idx"
  ON "project_team_import_batches"("status", "started_at");
ALTER TABLE "project_team_import_batches"
  ADD CONSTRAINT "project_team_import_batches_imported_by_id_fkey"
  FOREIGN KEY ("imported_by_id") REFERENCES "user"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "project_team_assignments"
  ADD CONSTRAINT "project_team_assignments_source_batch_id_fkey"
  FOREIGN KEY ("source_batch_id") REFERENCES "project_team_import_batches"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
