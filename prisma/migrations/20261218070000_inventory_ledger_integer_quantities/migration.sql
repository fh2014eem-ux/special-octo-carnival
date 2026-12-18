-- CHM-SFD inventory ledger. Integer quantities only.
-- Apply only to a disposable/local test database after review.

CREATE TABLE "InventoryBalance" (
  "id" TEXT NOT NULL,
  "branch" TEXT NOT NULL,
  "itemName" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "quantityOnHand" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InventoryBalance_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InventoryBalance_quantityOnHand_nonnegative" CHECK ("quantityOnHand" >= 0)
);
CREATE UNIQUE INDEX "InventoryBalance_branch_itemName_unit_key" ON "InventoryBalance"("branch", "itemName", "unit");
CREATE INDEX "InventoryBalance_branch_itemName_idx" ON "InventoryBalance"("branch", "itemName");

CREATE TABLE "InventoryRequest" (
  "id" TEXT NOT NULL,
  "requestNumber" TEXT NOT NULL,
  "branch" TEXT NOT NULL,
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "itemName" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "requestedQuantity" INTEGER NOT NULL,
  "approvedQuantity" INTEGER,
  "purpose" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "expectedReceiptAt" TIMESTAMP(3),
  "receivedAt" TIMESTAMP(3),
  "recipientName" TEXT,
  "projectNumber" TEXT,
  "projectName" TEXT,
  "approvedById" TEXT,
  "approvedByName" TEXT,
  "approvedAt" TIMESTAMP(3),
  "createdById" TEXT NOT NULL,
  "createdByName" TEXT NOT NULL,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InventoryRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InventoryRequest_requestedQuantity_positive" CHECK ("requestedQuantity" > 0),
  CONSTRAINT "InventoryRequest_approvedQuantity_valid" CHECK ("approvedQuantity" IS NULL OR ("approvedQuantity" >= 0 AND "approvedQuantity" <= "requestedQuantity"))
);
CREATE UNIQUE INDEX "InventoryRequest_requestNumber_key" ON "InventoryRequest"("requestNumber");
CREATE INDEX "InventoryRequest_branch_status_requestedAt_idx" ON "InventoryRequest"("branch", "status", "requestedAt");
CREATE INDEX "InventoryRequest_projectNumber_idx" ON "InventoryRequest"("projectNumber");
CREATE INDEX "InventoryRequest_itemName_unit_idx" ON "InventoryRequest"("itemName", "unit");

CREATE TABLE "InventoryMovement" (
  "id" TEXT NOT NULL,
  "movementNumber" TEXT NOT NULL,
  "branch" TEXT NOT NULL,
  "movementDate" TIMESTAMP(3) NOT NULL,
  "movementType" TEXT NOT NULL,
  "itemName" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "balanceBefore" INTEGER NOT NULL,
  "balanceAfter" INTEGER NOT NULL,
  "fromTo" TEXT,
  "projectNumber" TEXT,
  "projectName" TEXT,
  "requestId" TEXT,
  "notes" TEXT,
  "createdById" TEXT NOT NULL,
  "createdByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InventoryMovement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InventoryMovement_quantity_positive" CHECK ("quantity" > 0),
  CONSTRAINT "InventoryMovement_balances_nonnegative" CHECK ("balanceBefore" >= 0 AND "balanceAfter" >= 0),
  CONSTRAINT "InventoryMovement_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "InventoryRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "InventoryMovement_movementNumber_key" ON "InventoryMovement"("movementNumber");
CREATE INDEX "InventoryMovement_branch_movementDate_idx" ON "InventoryMovement"("branch", "movementDate");
CREATE INDEX "InventoryMovement_branch_itemName_unit_idx" ON "InventoryMovement"("branch", "itemName", "unit");
CREATE INDEX "InventoryMovement_projectNumber_idx" ON "InventoryMovement"("projectNumber");
CREATE INDEX "InventoryMovement_requestId_idx" ON "InventoryMovement"("requestId");
