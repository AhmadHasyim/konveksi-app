-- Penjualan barang jadi (transaksi manual) + tautan retur ke transaksi penjualan.
-- Idempoten: aman dijalankan pada database yang sudah dibuat lewat `prisma db push`.

DO $$ BEGIN
    CREATE TYPE "SaleStatus" AS ENUM ('COMPLETED', 'CANCELLED');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

ALTER TYPE "StockMovementType" ADD VALUE IF NOT EXISTS 'SALES_OUT';
ALTER TYPE "StockMovementType" ADD VALUE IF NOT EXISTS 'SALES_REVERSAL';

CREATE TABLE IF NOT EXISTS "sale_transactions" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "channel" "SalesChannel",
    "status" "SaleStatus" NOT NULL DEFAULT 'COMPLETED',
    "note" TEXT,
    "userId" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sale_transactions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "sale_transaction_items" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "colorId" TEXT,
    "sizeId" TEXT,
    "qty" INTEGER NOT NULL,
    "unitPrice" INTEGER NOT NULL DEFAULT 0,
    "hppPerUnit" INTEGER,
    "subtotal" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "sale_transaction_items_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "sale_transaction_items" ADD COLUMN IF NOT EXISTS "unitPrice" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "sale_transaction_items" ADD COLUMN IF NOT EXISTS "hppPerUnit" INTEGER;
ALTER TABLE "sale_transaction_items" ADD COLUMN IF NOT EXISTS "subtotal" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS "sale_transactions_number_key" ON "sale_transactions"("number");
CREATE INDEX IF NOT EXISTS "sale_transactions_date_idx" ON "sale_transactions"("date");
CREATE INDEX IF NOT EXISTS "sale_transactions_status_idx" ON "sale_transactions"("status");
CREATE INDEX IF NOT EXISTS "sale_transaction_items_transactionId_idx" ON "sale_transaction_items"("transactionId");
CREATE INDEX IF NOT EXISTS "sale_transaction_items_productId_idx" ON "sale_transaction_items"("productId");

DO $$ BEGIN
    ALTER TABLE "sale_transactions" ADD CONSTRAINT "sale_transactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "sale_transaction_items" ADD CONSTRAINT "sale_transaction_items_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "sale_transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "sale_transaction_items" ADD CONSTRAINT "sale_transaction_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "sale_transaction_items" ADD CONSTRAINT "sale_transaction_items_colorId_fkey" FOREIGN KEY ("colorId") REFERENCES "colors"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "sale_transaction_items" ADD CONSTRAINT "sale_transaction_items_sizeId_fkey" FOREIGN KEY ("sizeId") REFERENCES "sizes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Retur bisa berasal dari order marketplace ATAU transaksi penjualan barang jadi.
ALTER TABLE "returns" ADD COLUMN IF NOT EXISTS "saleTransactionId" TEXT;
ALTER TABLE "returns" ALTER COLUMN "orderId" DROP NOT NULL;
ALTER TABLE "return_items" ADD COLUMN IF NOT EXISTS "saleTransactionItemId" TEXT;
ALTER TABLE "return_items" ALTER COLUMN "orderItemId" DROP NOT NULL;

CREATE INDEX IF NOT EXISTS "returns_saleTransactionId_idx" ON "returns"("saleTransactionId");
CREATE INDEX IF NOT EXISTS "return_items_saleTransactionItemId_idx" ON "return_items"("saleTransactionItemId");

DO $$ BEGIN
    ALTER TABLE "returns" ADD CONSTRAINT "returns_saleTransactionId_fkey" FOREIGN KEY ("saleTransactionId") REFERENCES "sale_transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "return_items" ADD CONSTRAINT "return_items_saleTransactionItemId_fkey" FOREIGN KEY ("saleTransactionItemId") REFERENCES "sale_transaction_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
