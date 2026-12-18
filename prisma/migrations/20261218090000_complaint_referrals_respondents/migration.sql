-- CHM-SFD normalized operation referrals and respondents.
-- Ensure the operation attachment table exists on older test branches.
-- Newer branches already have this table. IF NOT EXISTS preserves their records.
CREATE TABLE IF NOT EXISTS "ComplaintOperationAttachment" (
  "id" TEXT NOT NULL,
  "operationId" TEXT NOT NULL,
  "stage" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "fileContent" BYTEA NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ComplaintOperationAttachment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ComplaintOperationAttachment_operationId_fkey"
    FOREIGN KEY ("operationId") REFERENCES "ComplaintOperation"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ComplaintOperationAttachment_operationId_idx"
  ON "ComplaintOperationAttachment"("operationId");

-- Safe additive migration: preserves existing additionalData and attachment records.
-- Apply only to a disposable or local test database after review. Do not run on production.

CREATE TABLE "ComplaintReferral" (
  "id" TEXT NOT NULL,
  "operationId" TEXT NOT NULL,
  "referralNumber" INTEGER NOT NULL,
  "referredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "referredByUserId" TEXT,
  "referredByName" TEXT NOT NULL,
  "branch" TEXT NOT NULL,
  "referredTo" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "dueAt" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "respondedAt" TIMESTAMP(3),
  "responseSummary" TEXT,
  "decision" TEXT,
  "responseNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ComplaintReferral_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ComplaintReferral_referralNumber_positive" CHECK ("referralNumber" > 0),
  CONSTRAINT "ComplaintReferral_operationId_fkey"
    FOREIGN KEY ("operationId") REFERENCES "ComplaintOperation"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ComplaintReferral_operationId_referralNumber_key"
  ON "ComplaintReferral"("operationId", "referralNumber");
CREATE INDEX "ComplaintReferral_operationId_referredAt_idx"
  ON "ComplaintReferral"("operationId", "referredAt");
CREATE INDEX "ComplaintReferral_branch_status_dueAt_idx"
  ON "ComplaintReferral"("branch", "status", "dueAt");

CREATE TABLE "ComplaintReferralRespondent" (
  "id" TEXT NOT NULL,
  "referralId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT,
  "branch" TEXT NOT NULL,
  "projectNumber" TEXT,
  "projectName" TEXT,
  "projectSnapshot" JSONB,
  "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastReferredAt" TIMESTAMP(3),
  "referralCount" INTEGER NOT NULL DEFAULT 1,
  "active" BOOLEAN NOT NULL DEFAULT TRUE,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ComplaintReferralRespondent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ComplaintReferralRespondent_referralCount_positive" CHECK ("referralCount" > 0),
  CONSTRAINT "ComplaintReferralRespondent_referralId_fkey"
    FOREIGN KEY ("referralId") REFERENCES "ComplaintReferral"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ComplaintReferralRespondent_referralId_active_idx"
  ON "ComplaintReferralRespondent"("referralId", "active");
CREATE INDEX "ComplaintReferralRespondent_branch_name_idx"
  ON "ComplaintReferralRespondent"("branch", "name");

ALTER TABLE "ComplaintOperationAttachment"
  ADD COLUMN "referralId" TEXT;

ALTER TABLE "ComplaintOperationAttachment"
  ADD CONSTRAINT "ComplaintOperationAttachment_referralId_fkey"
  FOREIGN KEY ("referralId") REFERENCES "ComplaintReferral"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "ComplaintOperationAttachment_referralId_idx"
  ON "ComplaintOperationAttachment"("referralId");
