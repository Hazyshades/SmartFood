-- CreateTable
CREATE TABLE "City" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "City_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Retailer" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Retailer_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "ReferenceStore" (
    "id" TEXT NOT NULL,
    "cityId" TEXT NOT NULL,
    "retailerCode" TEXT NOT NULL,
    "storeCode" TEXT NOT NULL,
    "storeName" TEXT NOT NULL,
    "address" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReferenceStore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RawProductSnapshot" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "retailerCode" TEXT NOT NULL,
    "sourceProductId" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "cityId" TEXT NOT NULL,
    "referenceStoreCode" TEXT,
    "payload" JSONB NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RawProductSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "canonicalKey" TEXT NOT NULL,
    "barcode" TEXT,
    "name" TEXT NOT NULL,
    "brand" TEXT,
    "packageText" TEXT,
    "imageUrls" JSONB NOT NULL,
    "searchText" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductSourceLink" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "retailerCode" TEXT NOT NULL,
    "sourceProductId" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductSourceLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductOffer" (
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
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NutritionFact" (
    "productId" TEXT NOT NULL,
    "proteinPer100g" DECIMAL(6,2),
    "fatPer100g" DECIMAL(6,2),
    "carbsPer100g" DECIMAL(6,2),
    "kcalPer100g" DECIMAL(7,2),
    "confidence" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NutritionFact_pkey" PRIMARY KEY ("productId")
);

-- CreateTable
CREATE TABLE "IngredientText" (
    "productId" TEXT NOT NULL,
    "rawText" TEXT NOT NULL,
    "confidence" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IngredientText_pkey" PRIMARY KEY ("productId")
);

-- CreateTable
CREATE TABLE "IngredientFlag" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "flagKey" TEXT NOT NULL,
    "value" BOOLEAN,
    "confidence" TEXT NOT NULL,
    "matchedTerms" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IngredientFlag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FilterPreset" (
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "includeFlags" JSONB NOT NULL,
    "excludeFlags" JSONB NOT NULL,
    "minProteinPer100g" DECIMAL(6,2),
    "maxCarbsPer100g" DECIMAL(6,2),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FilterPreset_pkey" PRIMARY KEY ("slug")
);

-- CreateIndex
CREATE INDEX "ReferenceStore_cityId_idx" ON "ReferenceStore"("cityId");

-- CreateIndex
CREATE INDEX "ReferenceStore_retailerCode_idx" ON "ReferenceStore"("retailerCode");

-- CreateIndex
CREATE UNIQUE INDEX "ReferenceStore_cityId_retailerCode_storeCode_key" ON "ReferenceStore"("cityId", "retailerCode", "storeCode");

-- CreateIndex
CREATE INDEX "RawProductSnapshot_retailerCode_sourceProductId_idx" ON "RawProductSnapshot"("retailerCode", "sourceProductId");

-- CreateIndex
CREATE INDEX "RawProductSnapshot_cityId_idx" ON "RawProductSnapshot"("cityId");

-- CreateIndex
CREATE INDEX "RawProductSnapshot_fetchedAt_idx" ON "RawProductSnapshot"("fetchedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Product_canonicalKey_key" ON "Product"("canonicalKey");

-- CreateIndex
CREATE UNIQUE INDEX "Product_barcode_key" ON "Product"("barcode");

-- CreateIndex
CREATE INDEX "Product_name_idx" ON "Product"("name");

-- CreateIndex
CREATE INDEX "Product_brand_idx" ON "Product"("brand");

-- CreateIndex
CREATE INDEX "ProductSourceLink_productId_idx" ON "ProductSourceLink"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductSourceLink_retailerCode_sourceProductId_key" ON "ProductSourceLink"("retailerCode", "sourceProductId");

-- CreateIndex
CREATE INDEX "ProductOffer_productId_idx" ON "ProductOffer"("productId");

-- CreateIndex
CREATE INDEX "ProductOffer_cityId_idx" ON "ProductOffer"("cityId");

-- CreateIndex
CREATE INDEX "ProductOffer_retailerCode_idx" ON "ProductOffer"("retailerCode");

-- CreateIndex
CREATE INDEX "ProductOffer_cityId_retailerCode_idx" ON "ProductOffer"("cityId", "retailerCode");

-- CreateIndex
CREATE INDEX "NutritionFact_proteinPer100g_idx" ON "NutritionFact"("proteinPer100g");

-- CreateIndex
CREATE INDEX "NutritionFact_carbsPer100g_idx" ON "NutritionFact"("carbsPer100g");

-- CreateIndex
CREATE INDEX "NutritionFact_confidence_idx" ON "NutritionFact"("confidence");

-- CreateIndex
CREATE INDEX "IngredientText_confidence_idx" ON "IngredientText"("confidence");

-- CreateIndex
CREATE INDEX "IngredientFlag_flagKey_value_idx" ON "IngredientFlag"("flagKey", "value");

-- CreateIndex
CREATE INDEX "IngredientFlag_confidence_idx" ON "IngredientFlag"("confidence");

-- CreateIndex
CREATE UNIQUE INDEX "IngredientFlag_productId_flagKey_key" ON "IngredientFlag"("productId", "flagKey");

-- AddForeignKey
ALTER TABLE "ReferenceStore" ADD CONSTRAINT "ReferenceStore_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferenceStore" ADD CONSTRAINT "ReferenceStore_retailerCode_fkey" FOREIGN KEY ("retailerCode") REFERENCES "Retailer"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductSourceLink" ADD CONSTRAINT "ProductSourceLink_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductOffer" ADD CONSTRAINT "ProductOffer_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductOffer" ADD CONSTRAINT "ProductOffer_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionFact" ADD CONSTRAINT "NutritionFact_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IngredientText" ADD CONSTRAINT "IngredientText_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IngredientFlag" ADD CONSTRAINT "IngredientFlag_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
