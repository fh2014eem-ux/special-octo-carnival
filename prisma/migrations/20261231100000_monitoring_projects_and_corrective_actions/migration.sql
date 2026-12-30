-- Extend field monitoring reports to cover multiple projects and the full location hierarchy.
ALTER TABLE "FieldMonitoringVisit"
  ADD COLUMN "projectNumbers" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "projectNames" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "governorate" TEXT,
  ADD COLUMN "directorate" TEXT,
  ADD COLUMN "subDistrict" TEXT,
  ADD COLUMN "village" TEXT;

-- Preserve the legacy single-project fields while backfilling the new collection fields.
UPDATE "FieldMonitoringVisit"
SET
  "projectNumbers" = CASE WHEN "projectNumber" <> '' THEN ARRAY["projectNumber"] ELSE ARRAY[]::TEXT[] END,
  "projectNames" = CASE WHEN "projectName" <> '' THEN ARRAY["projectName"] ELSE ARRAY[]::TEXT[] END
WHERE cardinality("projectNumbers") = 0 OR cardinality("projectNames") = 0;

CREATE TABLE "CorrectiveAction" (
  "id" TEXT NOT NULL,
  "department" TEXT NOT NULL,
  "actionType" TEXT NOT NULL,
  "actionDate" TIMESTAMP(3) NOT NULL,
  "executor" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "analysis" TEXT,
  "recommendation" TEXT,
  "proposal" TEXT,
  "projectNumber" TEXT,
  "projectName" TEXT,
  "branch" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "createdById" TEXT NOT NULL,
  "createdByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CorrectiveAction_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CorrectiveAction_branch_department_actionDate_idx"
  ON "CorrectiveAction"("branch", "department", "actionDate");
CREATE INDEX "CorrectiveAction_status_actionDate_idx"
  ON "CorrectiveAction"("status", "actionDate");
