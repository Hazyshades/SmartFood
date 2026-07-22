-- CreateTable
CREATE TABLE "OfferObservation" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "cityId" TEXT NOT NULL,
    "retailerCode" TEXT NOT NULL,
    "retailerName" TEXT NOT NULL,
    "referenceStoreCode" TEXT,
    "referenceStoreName" TEXT,
    "priceValue" DECIMAL(10,2),
    "priceCurrency" TEXT NOT NULL DEFAULT 'RUB',
    "availability" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "observedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ingestionRunId" TEXT,

    CONSTRAINT "OfferObservation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OfferObservation_productId_cityId_retailerCode_observedAt_idx" ON "OfferObservation"("productId", "cityId", "retailerCode", "observedAt");

-- CreateIndex
CREATE INDEX "OfferObservation_cityId_idx" ON "OfferObservation"("cityId");

-- CreateIndex
CREATE INDEX "OfferObservation_retailerCode_idx" ON "OfferObservation"("retailerCode");

-- CreateIndex
CREATE INDEX "OfferObservation_observedAt_idx" ON "OfferObservation"("observedAt");

-- CreateIndex
CREATE INDEX "OfferObservation_ingestionRunId_idx" ON "OfferObservation"("ingestionRunId");

-- AddForeignKey
ALTER TABLE "OfferObservation" ADD CONSTRAINT "OfferObservation_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferObservation" ADD CONSTRAINT "OfferObservation_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferObservation" ADD CONSTRAINT "OfferObservation_ingestionRunId_fkey" FOREIGN KEY ("ingestionRunId") REFERENCES "IngestionRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;
