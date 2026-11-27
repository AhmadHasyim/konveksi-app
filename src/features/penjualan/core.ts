/** Logic murni transaksi penjualan — tanpa Prisma/session supaya bisa dites via tsx. */

export interface SaleItemInput {
  productId: string;
  colorId: string;
  sizeId: string;
  qty: number;
  unitPrice?: number;
}

/**
 * Gabung item duplikat (produk+warna+ukuran sama) — guard stok harus melihat
 * total gabungan, bukan dua baris terpisah yang masing-masing lolos cek.
 * Urutan kemunculan pertama dipertahankan.
 */
export function mergeSaleItems(items: SaleItemInput[]): SaleItemInput[] {
  const merged = new Map<string, SaleItemInput>();
  for (const it of items) {
    const key = `${it.productId}|${it.colorId}|${it.sizeId}`;
    const cur = merged.get(key);
    if (cur) cur.qty += it.qty;
    else merged.set(key, { ...it });
  }
  return [...merged.values()];
}

/** Nomor transaksi: TRX-YYYYMMDD-001 (urut per hari). */
export function saleNumber(day: string, seq: number): string {
  const d = day.replaceAll("-", "");
  return `TRX-${d}-${String(seq).padStart(3, "0")}`;
}
