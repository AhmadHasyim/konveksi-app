import { prisma } from "@/lib/db/prisma";

// ---------------------------------------------------------------------------
// Monitoring Stok — tiga jenis stok dalam satu layar:
//   1. Barang Jadi   = tabel `stocks` (transaksi nyata, mutasi tercatat)
//   2. Bahan Baku    = tabel `fabric_stocks` (masuk/keluar bahan)
//   3. Bahan Jadi    = hasil cutting yang BELUM tuntas menjadi barang jadi
//      (perhitungan transaksi: total disetor — bukan tabel stok terpisah).
// ---------------------------------------------------------------------------

export interface StockBarangJadi {
  key: string;
  productCode: string;
  productName: string;
  colorName: string;
  sizeLabel: string;
  qty: number;
}

export interface StockBahanBaku {
  key: string;
  fabricName: string;
  colorName: string;
  qty: number;
}

export interface StockBahanJadi {
  key: string;
  productCode: string;
  productName: string;
  colorName: string;
  /** total potongan tercatat (cutting) */
  dihasilkan: number;
  /** total disetor menjadi barang jadi (penjahit + kancing) */
  disetor: number;
  /** dihasilkan − disetor: masih di proses / reject / selisih */
  sisa: number;
}

export interface MonitoringStok {
  barangJadi: StockBarangJadi[];
  bahanBaku: StockBahanBaku[];
  bahanJadi: StockBahanJadi[];
  totals: { barangJadiPcs: number; bahanBakuRoll: number; bahanJadiPcs: number };
}

export async function getMonitoringStok(): Promise<MonitoringStok> {
  const [stocks, fabrics, cuttings, sewings] = await Promise.all([
    prisma.stock.findMany({
      include: {
        product: { select: { code: true, name: true } },
        color: { select: { name: true } },
        size: { select: { label: true } },
      },
    }),
    prisma.fabricStock.findMany({
      include: { fabric: { select: { name: true } }, color: { select: { name: true } } },
    }),
    prisma.cutting.findMany({
      select: {
        productId: true,
        colorId: true,
        product: { select: { code: true, name: true } },
        color: { select: { name: true } },
        items: { select: { qty: true } },
      },
    }),
    prisma.sewing.findMany({
      select: { productId: true, colorId: true, setorQty: true },
    }),
  ]);

  const barangJadi: StockBarangJadi[] = stocks
    .map((s) => ({
      key: s.id,
      productCode: s.product.code,
      productName: s.product.name,
      colorName: s.color?.name ?? "—",
      sizeLabel: s.size?.label ?? "—",
      qty: s.qty,
    }))
    .sort((a, b) => a.productName.localeCompare(b.productName) || a.sizeLabel.localeCompare(b.sizeLabel));

  const bahanBaku: StockBahanBaku[] = fabrics
    .map((f) => ({
      key: f.id,
      fabricName: f.fabric.name,
      colorName: f.color.name,
      qty: Number(f.qty),
    }))
    .sort((a, b) => a.fabricName.localeCompare(b.fabricName) || a.colorName.localeCompare(b.colorName));

  // Bahan jadi (semi jadi): agregat transaksi per produk + warna.
  const map = new Map<string, StockBahanJadi>();
  for (const c of cuttings) {
    const key = `${c.productId}|${c.colorId ?? ""}`;
    const cur = map.get(key) ?? {
      key,
      productCode: c.product.code,
      productName: c.product.name,
      colorName: c.color?.name ?? "—",
      dihasilkan: 0,
      disetor: 0,
      sisa: 0,
    };
    cur.dihasilkan += c.items.reduce((s, i) => s + i.qty, 0);
    map.set(key, cur);
  }
  for (const s of sewings) {
    if (s.setorQty == null) continue;
    const key = `${s.productId}|${s.colorId ?? ""}`;
    const cur = map.get(key);
    if (cur) cur.disetor += s.setorQty;
  }
  const bahanJadi = [...map.values()]
    .map((r) => ({ ...r, sisa: r.dihasilkan - r.disetor }))
    .sort((a, b) => a.productName.localeCompare(b.productName));

  return {
    barangJadi,
    bahanBaku,
    bahanJadi,
    totals: {
      barangJadiPcs: barangJadi.reduce((s, r) => s + r.qty, 0),
      bahanBakuRoll: bahanBaku.reduce((s, r) => s + r.qty, 0),
      bahanJadiPcs: bahanJadi.reduce((s, r) => s + Math.max(0, r.sisa), 0),
    },
  };
}
