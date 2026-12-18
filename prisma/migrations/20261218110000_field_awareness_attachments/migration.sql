CREATE TABLE "FieldAwarenessAttachment" (
    "id" TEXT NOT NULL,
    "fieldAwarenessId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "fileContent" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FieldAwarenessAttachment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FieldAwarenessAttachment_fieldAwarenessId_idx"
ON "FieldAwarenessAttachment"("fieldAwarenessId");

ALTER TABLE "FieldAwarenessAttachment"
ADD CONSTRAINT "FieldAwarenessAttachment_fieldAwarenessId_fkey"
FOREIGN KEY ("fieldAwarenessId") REFERENCES "FieldAwareness"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
