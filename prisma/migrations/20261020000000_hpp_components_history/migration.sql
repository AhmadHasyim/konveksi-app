-- HPP: komponen biaya per produk + snapshot riwayat perubahan HPP.

CREATE TYPE "HppCostType" AS ENUM ('MATERIAL', 'LABOR', 'OVERHEAD', 'OTHER');

CREATE TABLE "hpp_components" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "HppCostType" NOT NULL DEFAULT 'MATERIAL',
    "unit" TEXT NOT NULL DEFAULT 'pcs',
    "qty" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "unitCost" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hpp_components_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "hpp_histories" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "materialCost" INTEGER NOT NULL DEFAULT 0,
    "laborCost" INTEGER NOT NULL DEFAULT 0,
    "overheadCost" INTEGER NOT NULL DEFAULT 0,
    "otherCost" INTEGER NOT NULL DEFAULT 0,
    "totalHpp" INTEGER NOT NULL DEFAULT 0,
    "basePrice" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hpp_histories_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "hpp_components_productId_idx" ON "hpp_components"("productId");
CREATE INDEX "hpp_components_type_idx" ON "hpp_components"("type");
CREATE INDEX "hpp_histories_productId_createdAt_idx" ON "hpp_histories"("productId", "createdAt");
CREATE INDEX "hpp_histories_createdAt_idx" ON "hpp_histories"("createdAt");

ALTER TABLE "hpp_components" ADD CONSTRAINT "hpp_components_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "hpp_histories" ADD CONSTRAINT "hpp_histories_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "hpp_histories" ADD CONSTRAINT "hpp_histories_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
