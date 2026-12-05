ALTER TABLE "FieldAwareness"
  ADD COLUMN "requestKey" TEXT;

CREATE UNIQUE INDEX "FieldAwareness_requestKey_key"
  ON "FieldAwareness"("requestKey");

ALTER TABLE "FieldBox"
  ADD COLUMN "sourceType" TEXT NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "sourceAwarenessId" TEXT,
  ADD COLUMN "sourceBoxIndex" INTEGER,
  ADD COLUMN "sourceBoxKey" TEXT,
  ADD COLUMN "manualRequestKey" TEXT;

CREATE UNIQUE INDEX "FieldBox_sourceBoxKey_key"
  ON "FieldBox"("sourceBoxKey");

CREATE UNIQUE INDEX "FieldBox_sourceAwarenessId_sourceBoxIndex_key"
  ON "FieldBox"("sourceAwarenessId", "sourceBoxIndex");

CREATE UNIQUE INDEX "FieldBox_manualRequestKey_sourceBoxIndex_key"
  ON "FieldBox"("manualRequestKey", "sourceBoxIndex");

CREATE INDEX "FieldBox_sourceAwarenessId_idx"
  ON "FieldBox"("sourceAwarenessId");

ALTER TABLE "FieldBox"
  ADD CONSTRAINT "FieldBox_sourceAwarenessId_fkey"
  FOREIGN KEY ("sourceAwarenessId") REFERENCES "FieldAwareness"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
