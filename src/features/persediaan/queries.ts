import { prisma } from "@/lib/db/prisma";

// ---------------------------------------------------------------------------
// Monitoring Stok — tiga jenis stok dalam satu layar:
//   1. Barang Jadi   = tabel `stocks` (transaksi nyata, mutasi tercatat)
//   2. Bahan Baku    = tabel `fabric_stocks` (masuk/keluar bahan)
//   3. Bahan Jadi    = hasil cutting yang BELUM tuntas menjadi barang jadi
//      (perhitungan transaksi: total disetor — bukan tabel stok terpisah).
// ---------------------------------------------------------------------------

export interface StockFlow {
  date: string; // YYYY-MM-DD
  qty: number;
  dir: "in" | "out";
}

export interface StockBarangJadi {
  key: string;
  productCode: string;
  productName: string;
  colorName: string;
  sizeLabel: string;
  qty: number;
  /** mutasi stok barang jadi (untuk filter tanggal) */
  flows: StockFlow[];
}

export interface StockBahanBaku {
  key: string;
  fabricName: string;
  colorName: string;
  qty: number;
  /** pembelian (in) + pengeluaran bahan (out) */
  flows: StockFlow[];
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
  /** cutting (in) + setoran (out) untuk filter tanggal */
  flows: StockFlow[];
}

export interface MonitoringStok {
  barangJadi: StockBarangJadi[];
  bahanBaku: StockBahanBaku[];
  bahanJadi: StockBahanJadi[];
  totals: { barangJadiPcs: number; bahanBakuRoll: number; bahanJadiPcs: number };
}

export async function getMonitoringStok(): Promise<MonitoringStok> {
  const [stocks, fabricStocks, cuttings, sewings, movements, purchases, usages] = await Promise.all([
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
        date: true,
        product: { select: { code: true, name: true } },
        color: { select: { name: true } },
        items: { select: { qty: true } },
      },
    }),
    prisma.sewing.findMany({
      select: { productId: true, colorId: true, setorQty: true, date: true },
    }),
    prisma.stockMovement.findMany({
      select: { stockId: true, type: true, qty: true, createdAt: true },
    }),
    prisma.materialPurchase.findMany({
      select: { fabricId: true, colorId: true, date: true, qty: true },
    }),
    prisma.materialUsage.findMany({
      select: { fabricId: true, colorId: true, date: true, qty: true },
    }),
  ]);

  const day = (d: Date) => d.toISOString().slice(0, 10);
  const OUT_TYPES = new Set([
    "PRODUCTION_OUT",
    "SALE_SHIPMENT",
    "SALES_OUT",
    "ADJUSTMENT_OUT",
  ]);

  const stockFlows = new Map<string, StockFlow[]>();
  for (const m of movements) {
    const list = stockFlows.get(m.stockId) ?? [];
    list.push({
      date: day(m.createdAt),
      qty: m.qty,
      dir: OUT_TYPES.has(m.type) ? "out" : "in",
    });
    stockFlows.set(m.stockId, list);
  }

  const fabricFlows = new Map<string, StockFlow[]>();
  const pushFabric = (fabricId: string, colorId: string, date: Date, qty: number, dir: "in" | "out") => {
    const key = `${fabricId}|${colorId}`;
    const list = fabricFlows.get(key) ?? [];
    list.push({ date: day(date), qty: Number(qty), dir });
    fabricFlows.set(key, list);
  };
  for (const p of purchases) pushFabric(p.fabricId, p.colorId, p.date, Number(p.qty), "in");
  for (const u of usages) pushFabric(u.fabricId, u.colorId, u.date, u.qty, "out");

  const semiFlows = new Map<string, StockFlow[]>();
  const pushSemi = (productId: string, colorId: string, date: Date, qty: number, dir: "in" | "out") => {
    const key = `${productId}|${colorId}`;
    const list = semiFlows.get(key) ?? [];
    list.push({ date: day(date), qty, dir });
    semiFlows.set(key, list);
  };
  for (const c of cuttings) {
    const qty = c.items.reduce((s, i) => s + i.qty, 0);
    if (qty > 0) pushSemi(c.productId, c.colorId, c.date, qty, "in");
  }
  for (const s of sewings) {
    if (s.setorQty == null || s.setorQty <= 0) continue;
    pushSemi(s.productId, s.colorId, s.date, s.setorQty, "out");
  }

  const barangJadi: StockBarangJadi[] = stocks
    .map((s) => ({
      key: s.id,
      productCode: s.product.code,
      productName: s.product.name,
      colorName: s.color?.name ?? "—",
      sizeLabel: s.size?.label ?? "—",
      qty: s.qty,
      flows: stockFlows.get(s.id) ?? [],
    }))
    .sort((a, b) => a.productName.localeCompare(b.productName) || a.sizeLabel.localeCompare(b.sizeLabel));

  const bahanBaku: StockBahanBaku[] = fabricStocks
    .map((f) => ({
      key: f.id,
      fabricName: f.fabric.name,
      colorName: f.color.name,
      qty: Number(f.qty),
      flows: fabricFlows.get(`${f.fabricId}|${f.colorId}`) ?? [],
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
      flows: [],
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
  for (const [key, list] of semiFlows) {
    const cur = map.get(key);
    if (cur) cur.flows = list;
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
