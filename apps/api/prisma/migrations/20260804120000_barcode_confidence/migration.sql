-- AlterTable
ALTER TABLE "Product"
  ADD COLUMN "barcodeSource" TEXT,
  ADD COLUMN "barcodeConfidence" TEXT NOT NULL DEFAULT 'unknown';

-- Backfill existing rows: retailer-provided EANs are treated as confirmed.
UPDATE "Product"
   SET "barcodeSource" = 'retailer',
       "barcodeConfidence" = 'confirmed'
 WHERE "barcode" IS NOT NULL;

-- CreateIndex
CREATE INDEX "Product_barcodeConfidence_idx" ON "Product"("barcodeConfidence");
