CREATE TABLE "ExternalSubmission" (
  "id" TEXT NOT NULL,
  "submissionNumber" TEXT NOT NULL,
  "module" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "sourceReference" TEXT,
  "idempotencyKey" TEXT,
  "branch" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'RECEIVED',
  "payload" JSONB NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  "reviewedById" TEXT,
  "reviewedByName" TEXT,
  "reviewNote" TEXT,
  "rejectionReason" TEXT,
  "targetRecordId" TEXT,
  "targetRecordType" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ExternalSubmission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExternalSubmissionAttachment" (
  "id" TEXT NOT NULL,
  "submissionId" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "fileContent" BYTEA NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExternalSubmissionAttachment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ExternalSubmission_submissionNumber_key" ON "ExternalSubmission"("submissionNumber");
CREATE UNIQUE INDEX "ExternalSubmission_idempotencyKey_key" ON "ExternalSubmission"("idempotencyKey");
CREATE INDEX "ExternalSubmission_branch_status_receivedAt_idx" ON "ExternalSubmission"("branch", "status", "receivedAt");
CREATE INDEX "ExternalSubmission_module_status_receivedAt_idx" ON "ExternalSubmission"("module", "status", "receivedAt");
CREATE INDEX "ExternalSubmission_source_receivedAt_idx" ON "ExternalSubmission"("source", "receivedAt");
CREATE INDEX "ExternalSubmissionAttachment_submissionId_idx" ON "ExternalSubmissionAttachment"("submissionId");

ALTER TABLE "ExternalSubmissionAttachment"
  ADD CONSTRAINT "ExternalSubmissionAttachment_submissionId_fkey"
  FOREIGN KEY ("submissionId") REFERENCES "ExternalSubmission"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
