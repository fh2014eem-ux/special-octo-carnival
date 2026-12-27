CREATE TABLE "ChmMisSyncLog" (
  "id" TEXT NOT NULL,
  "batchId" TEXT NOT NULL,
  "direction" TEXT NOT NULL DEFAULT 'MIS_TO_CHM',
  "status" TEXT NOT NULL,
  "summary" JSONB NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "error" TEXT,
  CONSTRAINT "ChmMisSyncLog_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ChmMisSyncLog_batchId_key" ON "ChmMisSyncLog"("batchId");
CREATE INDEX "ChmMisSyncLog_startedAt_idx" ON "ChmMisSyncLog"("startedAt");
CREATE INDEX "ChmMisSyncLog_status_startedAt_idx" ON "ChmMisSyncLog"("status", "startedAt");
