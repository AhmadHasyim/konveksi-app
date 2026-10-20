-- Relasi batch cutting → pengambilan penjahit/kancing.

-- AlterTable
ALTER TABLE "sewings" ADD COLUMN "cuttingId" TEXT;

-- CreateIndex
CREATE INDEX "sewings_cuttingId_idx" ON "sewings"("cuttingId");

-- AddForeignKey
ALTER TABLE "sewings" ADD CONSTRAINT "sewings_cuttingId_fkey" FOREIGN KEY ("cuttingId") REFERENCES "cuttings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
