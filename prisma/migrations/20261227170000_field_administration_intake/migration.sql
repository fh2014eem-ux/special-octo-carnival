CREATE TABLE "FieldAdministrationRecord" (
  "id" TEXT NOT NULL,
  "recordNumber" TEXT NOT NULL,
  "branch" TEXT NOT NULL,
  "projectNumber" TEXT NOT NULL,
  "projectName" TEXT NOT NULL,
  "awarenessType" TEXT NOT NULL,
  "projectType" TEXT NOT NULL,
  "facilitator" TEXT NOT NULL,
  "committeeType" TEXT,
  "startDate" TIMESTAMP(3),
  "endDate" TIMESTAMP(3),
  "activityStatus" TEXT,
  "activityTypeDetail" TEXT,
  "trainingLocation" TEXT,
  "description" TEXT,
  "totalTrainees" INTEGER NOT NULL DEFAULT 0,
  "directBeneficiaries" INTEGER NOT NULL DEFAULT 0,
  "indirectBeneficiaries" INTEGER NOT NULL DEFAULT 0,
  "postersCount" INTEGER NOT NULL DEFAULT 0,
  "brochuresCount" INTEGER NOT NULL DEFAULT 0,
  "boxesCount" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'APPROVED',
  "payload" JSONB NOT NULL,
  "createdById" TEXT,
  "createdByName" TEXT,
  "approvedAt" TIMESTAMP(3),
  "approvedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FieldAdministrationRecord_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FieldAdministrationAttachment" (
  "id" TEXT NOT NULL,
  "recordId" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "fileContent" BYTEA NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FieldAdministrationAttachment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FieldAdministrationRecord_recordNumber_key" ON "FieldAdministrationRecord"("recordNumber");
CREATE INDEX "FieldAdministrationRecord_branch_status_createdAt_idx" ON "FieldAdministrationRecord"("branch", "status", "createdAt");
CREATE INDEX "FieldAdministrationRecord_projectNumber_createdAt_idx" ON "FieldAdministrationRecord"("projectNumber", "createdAt");
CREATE INDEX "FieldAdministrationRecord_activityStatus_createdAt_idx" ON "FieldAdministrationRecord"("activityStatus", "createdAt");
CREATE INDEX "FieldAdministrationAttachment_recordId_idx" ON "FieldAdministrationAttachment"("recordId");

ALTER TABLE "FieldAdministrationAttachment"
  ADD CONSTRAINT "FieldAdministrationAttachment_recordId_fkey"
  FOREIGN KEY ("recordId") REFERENCES "FieldAdministrationRecord"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
