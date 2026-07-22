-- AlterTable
ALTER TABLE "IngestionRun" ADD COLUMN "qualityGateStatus" TEXT,
ADD COLUMN "qualityReport" JSONB;

-- CreateIndex
CREATE INDEX "IngestionRun_qualityGateStatus_idx" ON "IngestionRun"("qualityGateStatus");
