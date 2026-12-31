-- Link referrals to their optional assigned user account.
-- Additive only: existing referrals remain unassigned and are preserved.
ALTER TABLE "ComplaintReferral"
  ADD COLUMN "recipientUserId" TEXT;

ALTER TABLE "ComplaintReferral"
  ADD CONSTRAINT "ComplaintReferral_recipientUserId_fkey"
  FOREIGN KEY ("recipientUserId") REFERENCES "user"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "ComplaintReferral_recipientUserId_status_dueAt_idx"
  ON "ComplaintReferral"("recipientUserId", "status", "dueAt");
