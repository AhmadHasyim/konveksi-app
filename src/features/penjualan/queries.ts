import { prisma } from "@/lib/db/prisma";
import type { SalesChannel, SaleStatus } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// Riwayat transaksi penjualan barang jadi (read-only, tanpa dummy).
// ---------------------------------------------------------------------------

export interface SaleItemRow {
  productId: string;
  productName: string;
  productCode: string;
  colorName: string | null;
  sizeLabel: string | null;
  qty: number;
  unitPrice: number;
  subtotal: number;
  hppPerUnit: number | null;
  returnedQty: number;
}

export interface SaleRow {
  id: string;
  number: string;
  date: string; // YYYY-MM-DD
  channel: string | null;
  status: SaleStatus;
  note: string | null;
  userName: string | null;
  cancelledAt: string | null;
  createdAt: string;
  totalQty: number;
  totalAmount: number;
  items: SaleItemRow[];
}

export interface SaleListResult {
  rows: SaleRow[];
  /** total pcs transaksi yang masih aktif (tidak dibatalkan) */
  activeQty: number;
  /** total pcs seluruh transaksi (termasuk yang dibatalkan) */
  allQty: number;
  cancelledCount: number;
}

/** Riwayat penjualan — terbaru dulu, filter dilakukan di client (volume kecil). */
export async function getSaleTransactions(): Promise<SaleListResult> {
  const sales = await prisma.saleTransaction.findMany({
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    include: {
      user: { select: { username: true } },
      items: {
        include: {
          product: { select: { name: true, code: true } },
          color: { select: { name: true } },
          size: { select: { label: true } },
          returnItems: { select: { qty: true } },
        },
      },
    },
  });

  const rows: SaleRow[] = sales.map((s) => ({
    id: s.id,
    number: s.number,
    date: s.date.toISOString().slice(0, 10),
    channel: s.channel,
    status: s.status,
    note: s.note,
    userName: s.user?.username ?? null,
    cancelledAt: s.cancelledAt?.toISOString() ?? null,
    createdAt: s.createdAt.toISOString(),
    totalQty: s.items.reduce((sum, i) => sum + i.qty, 0),
    totalAmount: s.items.reduce((sum, i) => sum + i.subtotal, 0),
    items: s.items.map((i) => ({
      productId: i.productId,
      productName: i.product.name,
      productCode: i.product.code,
      colorName: i.color?.name ?? null,
      sizeLabel: i.size?.label ?? null,
      qty: i.qty,
      unitPrice: i.unitPrice,
      subtotal: i.subtotal,
      hppPerUnit: i.hppPerUnit,
      returnedQty: i.returnItems.reduce((sum, r) => sum + r.qty, 0),
    })),
  }));

  const active = rows.filter((r) => r.status !== "CANCELLED");
  return {
    rows,
    activeQty: active.reduce((s, r) => s + r.totalQty, 0),
    allQty: rows.reduce((s, r) => s + r.totalQty, 0),
    cancelledCount: rows.length - active.length,
  };
}

/** Opsi produk aktif + ukuran per produk (untuk form & filter). */
export async function getSaleProductOptions() {
  const [products, colors] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        code: true,
        basePrice: true,
        sizes: { select: { sizeId: true, size: { select: { id: true, code: true, label: true, sortOrder: true } } } },
      },
    }),
    prisma.color.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, code: true, hex: true } }),
  ]);

  return {
    products: products.map((p) => ({
      id: p.id,
      label: `${p.name} (${p.code})`,
      basePrice: p.basePrice,
      sizes: p.sizes
        .sort((a, b) => a.size.sortOrder - b.size.sortOrder || a.size.label.localeCompare(b.size.label))
        .map((s) => ({ id: s.sizeId, label: s.size.label })),
    })),
    colors: colors.map((c) => ({ id: c.id, label: c.name, hex: c.hex })),
  };
}

export const CHANNEL_LABELS: Record<SalesChannel, string> = {
  SHOPEE: "Shopee",
  TIKTOK: "TikTok",
  LIVE: "Live",
  DROPSHIP: "Dropship",
  RESELLER: "Reseller",
  OFFLINE: "Offline",
};
