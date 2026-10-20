-- Penjualan seller (LIVE/VIDEO) + periode & rekap bonus 6 bulan.

CREATE TYPE "SellerSaleSource" AS ENUM ('LIVE', 'VIDEO');
CREATE TYPE "SellerBonusPeriodStatus" AS ENUM ('ACTIVE', 'PENDING_VERIFICATION', 'APPROVED', 'CLOSED');
CREATE TYPE "SellerBonusStatus" AS ENUM ('DRAFT', 'PENDING_VERIFICATION', 'APPROVED', 'PAID', 'CLOSED');

CREATE TABLE "seller_bonus_periods" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "bonusPercent" DECIMAL(5,2) NOT NULL DEFAULT 0.2,
    "status" "SellerBonusPeriodStatus" NOT NULL DEFAULT 'ACTIVE',
    "note" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "seller_bonus_periods_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "seller_sales" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "sellerId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "source" "SellerSaleSource" NOT NULL,
    "qty" INTEGER NOT NULL,
    "revenue" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "periodId" TEXT NOT NULL,
    "userId" TEXT,
    "externalRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "seller_sales_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "seller_bonus_recaps" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "totalQtyLive" INTEGER NOT NULL DEFAULT 0,
    "totalQtyVideo" INTEGER NOT NULL DEFAULT 0,
    "totalQty" INTEGER NOT NULL DEFAULT 0,
    "revenueLive" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "revenueVideo" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "totalRevenue" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "bonusPercent" DECIMAL(5,2) NOT NULL DEFAULT 0.2,
    "bonusAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "status" "SellerBonusStatus" NOT NULL DEFAULT 'DRAFT',
    "snapshotRevenue" DECIMAL(18,2),
    "snapshotPercent" DECIMAL(5,2),
    "snapshotBonus" DECIMAL(18,2),
    "approvedAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    "paidAt" TIMESTAMP(3),
    "paymentNote" TEXT,
    "note" TEXT,
    "recalculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "seller_bonus_recaps_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "seller_bonus_periods_startDate_endDate_key" ON "seller_bonus_periods"("startDate", "endDate");
CREATE INDEX "seller_bonus_periods_status_startDate_idx" ON "seller_bonus_periods"("status", "startDate");
CREATE UNIQUE INDEX "seller_sales_externalRef_key" ON "seller_sales"("externalRef");
CREATE INDEX "seller_sales_date_idx" ON "seller_sales"("date");
CREATE INDEX "seller_sales_periodId_sellerId_idx" ON "seller_sales"("periodId", "sellerId");
CREATE INDEX "seller_sales_periodId_source_idx" ON "seller_sales"("periodId", "source");
CREATE INDEX "seller_sales_sellerId_date_idx" ON "seller_sales"("sellerId", "date");
CREATE INDEX "seller_sales_productId_idx" ON "seller_sales"("productId");
CREATE UNIQUE INDEX "seller_bonus_recaps_periodId_sellerId_key" ON "seller_bonus_recaps"("periodId", "sellerId");
CREATE INDEX "seller_bonus_recaps_periodId_status_idx" ON "seller_bonus_recaps"("periodId", "status");
CREATE INDEX "seller_bonus_recaps_sellerId_idx" ON "seller_bonus_recaps"("sellerId");

ALTER TABLE "seller_sales" ADD CONSTRAINT "seller_sales_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "seller_sales" ADD CONSTRAINT "seller_sales_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "seller_sales" ADD CONSTRAINT "seller_sales_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "seller_bonus_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "seller_sales" ADD CONSTRAINT "seller_sales_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "seller_bonus_recaps" ADD CONSTRAINT "seller_bonus_recaps_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "seller_bonus_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "seller_bonus_recaps" ADD CONSTRAINT "seller_bonus_recaps_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
