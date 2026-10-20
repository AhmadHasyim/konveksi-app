// Logika murni alur produksi — tanpa auth/DB, supaya bisa dites tsx.

/**
 * Alokasi selisih setor per ukuran: total disetor = total diberikan − selisih.
 * Selisih dipotong dari ukuran terbesar lebih dulu (deterministik).
 * Mengembalikan qty yang benar-benar masuk stok per sizeId.
 */
export function alokasiSelisih(
  items: { sizeId: string; qty: number }[],
  selisih: number,
): Map<string, number> {
  let sisa = Math.max(0, selisih);
  const out = new Map<string, number>();
  for (const it of [...items].sort((a, b) => b.qty - a.qty)) {
    const potong = Math.min(sisa, it.qty);
    sisa -= potong;
    out.set(it.sizeId, it.qty - potong);
  }
  return out;
}
