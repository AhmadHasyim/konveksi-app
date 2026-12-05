-- Revisi: pembelian tunai -> kas keluar, keterangan setor, upah borongan, snapshot HPP.

-- Drift lama: enum/kolom tahap jahit (aman bila sudah ada di database).
DO $$ BEGIN
    CREATE TYPE "SewingStage" AS ENUM ('SEWIST', 'BUTTONING');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "sewings" ADD COLUMN IF NOT EXISTS "stage" "SewingStage" NOT NULL DEFAULT 'SEWIST';

-- Upah borongan: tahap upah (cutting/penjahit/kancing).
DO $$ BEGIN
    CREATE TYPE "WageStage" AS ENUM ('CUTTING', 'SEWIST', 'BUTTONING');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Kas: penanda sumber entri otomatis + jejak ke dokumen asal.
ALTER TABLE "cash_transactions" ADD COLUMN IF NOT EXISTS "refId" TEXT,
ADD COLUMN IF NOT EXISTS "refType" TEXT,
ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'MANUAL';

-- Pembelian: entitas kas + link ke kas keluar otomatis.
ALTER TABLE "material_purchases" ADD COLUMN IF NOT EXISTS "cashTransactionId" TEXT,
ADD COLUMN IF NOT EXISTS "entityId" TEXT;

-- Payroll: komponen upah borongan.
ALTER TABLE "payrolls" ADD COLUMN IF NOT EXISTS "pieceRate" INTEGER NOT NULL DEFAULT 0;

-- Setor: keterangan saat setor.
ALTER TABLE "sewings" ADD COLUMN IF NOT EXISTS "setorNote" TEXT;

-- Tarif upah borongan per produk + ukuran + tahap.
CREATE TABLE IF NOT EXISTS "wage_rates" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "sizeId" TEXT NOT NULL,
    "stage" "WageStage" NOT NULL,
    "ratePerPcs" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wage_rates_pkey" PRIMARY KEY ("id")
);

-- Snapshot HPP bulanan.
CREATE TABLE IF NOT EXISTS "hpp_snapshots" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "periodYear" INTEGER NOT NULL,
    "periodMonth" INTEGER NOT NULL,
    "materialCost" INTEGER NOT NULL DEFAULT 0,
    "laborCost" INTEGER NOT NULL DEFAULT 0,
    "overheadCost" INTEGER NOT NULL DEFAULT 0,
    "otherCost" INTEGER NOT NULL DEFAULT 0,
    "totalHpp" INTEGER NOT NULL DEFAULT 0,
    "basePrice" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "closedBy" TEXT,
    "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hpp_snapshots_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "wage_rates_productId_stage_idx" ON "wage_rates"("productId", "stage");
CREATE UNIQUE INDEX IF NOT EXISTS "wage_rates_productId_sizeId_stage_key" ON "wage_rates"("productId", "sizeId", "stage");
CREATE INDEX IF NOT EXISTS "hpp_snapshots_periodYear_periodMonth_idx" ON "hpp_snapshots"("periodYear", "periodMonth");
CREATE UNIQUE INDEX IF NOT EXISTS "hpp_snapshots_productId_periodYear_periodMonth_key" ON "hpp_snapshots"("productId", "periodYear", "periodMonth");
CREATE UNIQUE INDEX IF NOT EXISTS "material_purchases_cashTransactionId_key" ON "material_purchases"("cashTransactionId");

-- Foreign keys (dibungkus agar aman bila sudah ada).
DO $$ BEGIN
    ALTER TABLE "material_purchases" ADD CONSTRAINT "material_purchases_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "entities"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
    ALTER TABLE "material_purchases" ADD CONSTRAINT "material_purchases_cashTransactionId_fkey" FOREIGN KEY ("cashTransactionId") REFERENCES "cash_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
    ALTER TABLE "wage_rates" ADD CONSTRAINT "wage_rates_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
    ALTER TABLE "wage_rates" ADD CONSTRAINT "wage_rates_sizeId_fkey" FOREIGN KEY ("sizeId") REFERENCES "sizes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
    ALTER TABLE "hpp_snapshots" ADD CONSTRAINT "hpp_snapshots_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
