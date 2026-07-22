-- CreateTable
CREATE TABLE "IngestionRun" (
    "id" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "dataRoot" TEXT NOT NULL,
    "cityId" TEXT NOT NULL,
    "productsUpserted" INTEGER NOT NULL DEFAULT 0,
    "offersUpserted" INTEGER NOT NULL DEFAULT 0,
    "snapshotsCreated" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IngestionRun_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "IngestionRun" ADD CONSTRAINT "IngestionRun_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "IngestionRun_cityId_idx" ON "IngestionRun"("cityId");

-- CreateIndex
CREATE INDEX "IngestionRun_status_idx" ON "IngestionRun"("status");

-- CreateIndex
CREATE INDEX "IngestionRun_startedAt_idx" ON "IngestionRun"("startedAt");

-- AlterTable
ALTER TABLE "RawProductSnapshot" ADD COLUMN "ingestionRunId" TEXT;

-- AlterTable
ALTER TABLE "ProductOffer" ADD COLUMN "ingestionRunId" TEXT;

-- Dedupe current offers before unique constraint: keep newest observedAt, then newest updatedAt/id
DELETE FROM "ProductOffer" AS offer
USING "ProductOffer" AS newer
WHERE offer."productId" = newer."productId"
  AND offer."cityId" = newer."cityId"
  AND offer."retailerCode" = newer."retailerCode"
  AND (
    offer."observedAt" < newer."observedAt"
    OR (
      offer."observedAt" = newer."observedAt"
      AND offer."updatedAt" < newer."updatedAt"
    )
    OR (
      offer."observedAt" = newer."observedAt"
      AND offer."updatedAt" = newer."updatedAt"
      AND offer."id" < newer."id"
    )
  );

-- CreateIndex
CREATE UNIQUE INDEX "ProductOffer_productId_cityId_retailerCode_key" ON "ProductOffer"("productId", "cityId", "retailerCode");

-- CreateIndex
CREATE INDEX "ProductOffer_ingestionRunId_idx" ON "ProductOffer"("ingestionRunId");

-- CreateIndex
CREATE INDEX "RawProductSnapshot_ingestionRunId_idx" ON "RawProductSnapshot"("ingestionRunId");

-- AddForeignKey
ALTER TABLE "RawProductSnapshot" ADD CONSTRAINT "RawProductSnapshot_ingestionRunId_fkey" FOREIGN KEY ("ingestionRunId") REFERENCES "IngestionRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductOffer" ADD CONSTRAINT "ProductOffer_ingestionRunId_fkey" FOREIGN KEY ("ingestionRunId") REFERENCES "IngestionRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;
