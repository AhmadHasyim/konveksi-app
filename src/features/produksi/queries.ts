import { prisma } from "@/lib/db/prisma";

// Query server modul Produksi — dashboard posisi barang, riwayat stok masuk,
// laporan selisih produksi. Murni baca (tanpa auth) supaya bisa dites tsx.

function startOfMonth(d: Date): Date {
  const x = new Date(d);
  x.setDate(1);
  x.setHours(0, 0, 0, 0);
  return x;
}

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Stok masuk bahan (Tahap 0)
// ---------------------------------------------------------------------------

export interface PurchaseRow {
  id: string;
  date: string;
  supplierName: string;
  fabricCode: string;
  fabricName: string;
  unit: string;
  colorName: string;
  qty: number;
  unitPrice: number;
  total: number;
  note: string | null;
}

export async function getPurchases() {
  const [purchases, suppliers, fabrics, stocks, colors, entities] = await Promise.all([
    prisma.materialPurchase.findMany({
      orderBy: { date: "desc" },
      take: 300,
      include: { supplier: true, fabric: true, color: true, entity: true },
    }),
    prisma.supplier.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.fabric.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.fabricStock.findMany({ include: { fabric: true, color: true } }),
    prisma.color.findMany({ orderBy: { name: "asc" } }),
    prisma.entity.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);

  const rows: PurchaseRow[] = purchases.map((p) => ({
    id: p.id,
    date: p.date.toISOString(),
    supplierName: p.supplier.name,
    fabricCode: p.fabric.code,
    fabricName: p.fabric.name,
    unit: p.fabric.unit,
    colorName: p.color.name,
    qty: Number(p.qty),
    unitPrice: p.unitPrice,
    total: p.total,
    note: p.note,
  }));

  return {
    rows,
    suppliers: suppliers.map((s) => ({ id: s.id, name: s.name })),
    fabrics: fabrics.map((f) => ({ id: f.id, code: f.code, name: f.name, unit: f.unit })),
    stocks: stocks.map((s) => ({
      fabricId: s.fabricId,
      colorId: s.colorId,
      colorName: s.color.name,
      qty: Number(s.qty),
    })),
    colors: colors.map((c) => ({ id: c.id, name: c.name })),
    entities: entities.map((e) => ({ id: e.id, name: e.name })),
  };
}

// ---------------------------------------------------------------------------
// Dashboard: posisi barang per tahap (tracking)
// ---------------------------------------------------------------------------

export interface Holding {
  sewistId: string;
  sewistName: string;
  stage: "SEWIST" | "BUTTONING"; // penjahit / kancing — dihitung terpisah
  given: number;
  setor: number;
  held: number;
}

/** Masih di tangan penjahit/kancing = Σ diambil − Σ disetor (per karyawan × tahap). */
export async function getPenjahitHoldings(): Promise<Holding[]> {
  const sewings = await prisma.sewing.findMany({
    select: {
      setorQty: true,
      stage: true,
      sewist: { select: { id: true, name: true } },
      items: { select: { qty: true } },
    },
  });
  const map = new Map<string, Holding>();
  for (const s of sewings) {
    const given = s.items.reduce((a, i) => a + i.qty, 0);
    const setor = s.setorQty ?? 0;
    const key = `${s.sewist.id}|${s.stage}`;
    const h = map.get(key) ?? {
      sewistId: s.sewist.id,
      sewistName: s.sewist.name,
      stage: s.stage,
      given: 0,
      setor: 0,
      held: 0,
    };
    h.given += given;
    h.setor += setor;
    map.set(key, h);
  }
  return [...map.values()]
    .map((h) => ({ ...h, held: h.given - h.setor }))
    .filter((h) => h.held > 0)
    .sort((a, b) => b.held - a.held);
}

export interface TrackingSummary {
  fabricActive: number;
  fabricEmpty: number; // bahan tanpa stok (perlu stok masuk)
  cuttingMonthPcs: number;
  heldSewist: number; // masih di tangan penjahit
  heldButtoning: number; // masih di tangan kancing
  finishedGoodsPcs: number;
  monthUsagePcs: number; // disetor bulan ini
  lowStock: { name: string; colorName: string; unit: string; qty: number }[];
  cuttingSeries: { month: string; pcs: number }[]; // 6 bulan terakhir
}

export async function getTrackingSummary(): Promise<TrackingSummary> {
  const awal = startOfMonth(new Date());
  const since6 = new Date(awal);
  since6.setMonth(since6.getMonth() - 5);

  const [fabrics, fabricStocks, sewings, stocks, cuttingBulan] = await Promise.all([
    prisma.fabric.count({ where: { isActive: true } }),
    prisma.fabricStock.findMany({ include: { fabric: true, color: true } }),
    prisma.sewing.findMany({
      select: { setorQty: true, stage: true, date: true, items: { select: { qty: true } } },
    }),
    prisma.stock.aggregate({ _sum: { qty: true } }),
    prisma.cutting.findMany({
      where: { date: { gte: since6 } },
      select: { date: true, items: { select: { qty: true } } },
    }),
  ]);

  const held = (stage: "SEWIST" | "BUTTONING") =>
    sewings
      .filter((s) => s.stage === stage)
      .reduce((a, s) => a + Math.max(0, s.items.reduce((x, i) => x + i.qty, 0) - (s.setorQty ?? 0)), 0);
  const heldSewist = held("SEWIST");
  const heldButtoning = held("BUTTONING");
  const monthUsagePcs = sewings
    .filter((s) => s.date >= awal)
    .reduce((a, s) => a + (s.setorQty ?? 0), 0);

  // Stok bahan terendah (5 terbawah, termasuk yang 0)
  const lowStock = [...fabricStocks]
    .sort((a, b) => Number(a.qty) - Number(b.qty))
    .slice(0, 5)
    .map((s) => ({ name: s.fabric.name, colorName: s.color.name, unit: s.fabric.unit, qty: Number(s.qty) }));

  // Grafik 6 bulan: pcs hasil cutting per bulan
  const series = new Map<string, number>();
  for (let i = 0; i < 6; i++) {
    const d = new Date(awal);
    d.setMonth(d.getMonth() - (5 - i));
    series.set(monthKey(d), 0);
  }
  for (const c of cuttingBulan) {
    const k = monthKey(c.date);
    if (series.has(k)) series.set(k, (series.get(k) ?? 0) + c.items.reduce((a, i) => a + i.qty, 0));
  }

  return {
    fabricActive: fabrics,
    fabricEmpty: fabrics - new Set(fabricStocks.map((s) => s.fabricId)).size,
    cuttingMonthPcs: cuttingBulan
      .filter((c) => c.date >= awal)
      .reduce((a, c) => a + c.items.reduce((x, i) => x + i.qty, 0), 0),
    heldSewist,
    heldButtoning,
    finishedGoodsPcs: stocks._sum.qty ?? 0,
    monthUsagePcs,
    lowStock,
    cuttingSeries: [...series.entries()].map(([month, pcs]) => ({ month, pcs })),
  };
}

// ---------------------------------------------------------------------------
// Laporan selisih produksi per penjahit
// ---------------------------------------------------------------------------

export type SelisihStage = "CUTTING" | "SEWIST" | "BUTTONING";

export interface SelisihRow {
  sewingId: string;
  date: string;
  suratJalan: string | null;
  sewistName: string;
  stage: SelisihStage; // cutting / penjahit / kancing
  productName: string;
  colorName: string;
  given: number;
  setor: number | null;
  delta: number | null; // null = belum disetor
}

/** Selisih per ukuran: potongan cutting vs yang diambil penjahit (per produk × warna × ukuran). */
export interface SizeSelisihRow {
  key: string;
  productName: string;
  colorName: string;
  sizeLabel: string;
  cutting: number; // pcs dipotong
  dijahit: number; // pcs diambil penjahit (SEWIST + BUTTONING)
  selisih: number; // cutting − dijahit
}

export async function getSelisihReport(): Promise<{
  perSewist: Holding[];
  rows: SelisihRow[];
  perSize: SizeSelisihRow[];
  totalGiven: number;
  totalSetor: number;
  totalSelisih: number;
}> {
  const [sewings, cuttings] = await Promise.all([
    prisma.sewing.findMany({
      orderBy: { date: "desc" },
      take: 500,
      include: {
        sewist: { select: { name: true } },
        product: { select: { name: true } },
        color: { select: { name: true } },
        items: { select: { qty: true, sizeId: true, size: { select: { label: true } } } },
      },
      // stage ikut ter-include (field biasa)
    }),
    prisma.cutting.findMany({
      orderBy: { date: "desc" },
      take: 500,
      include: {
        team: { select: { name: true } },
        product: { select: { name: true } },
        color: { select: { name: true } },
        items: { select: { qty: true, sizeId: true, size: { select: { label: true } } } },
      },
    }),
  ]);

  // Semua per karyawan × tahap (termasuk yang sudah 0 — utk kolom "Kembali/Selisih" penuh)
  const allMap = new Map<string, Holding>();
  for (const s of sewings) {
    const given = s.items.reduce((a, i) => a + i.qty, 0);
    const setor = s.setorQty ?? 0;
    const key = `${s.sewist.name}|${s.stage}`;
    const h = allMap.get(key) ?? {
      sewistId: `${s.sewist.name}|${s.stage}`,
      sewistName: s.sewist.name,
      stage: s.stage,
      given: 0,
      setor: 0,
      held: 0,
    };
    h.given += given;
    h.setor += setor;
    allMap.set(key, h);
  }
  const perSewist = [...allMap.values()]
    .map((h) => ({ ...h, held: h.given - h.setor }))
    .sort((a, b) => b.held - a.held);

  const sewingRows: SelisihRow[] = sewings.map((s) => {
    const given = s.items.reduce((a, i) => a + i.qty, 0);
    return {
      sewingId: s.id,
      date: s.date.toISOString(),
      suratJalan: s.suratJalan,
      sewistName: s.sewist.name,
      stage: s.stage,
      productName: s.product.name,
      colorName: s.color.name,
      given,
      setor: s.setorQty,
      delta: s.setorQty == null ? null : given - s.setorQty,
    };
  });

  // Rincian juga memuat batch cutting (siapa memotong, berapa pcs per ukuran).
  const cuttingRows: SelisihRow[] = cuttings.map((c) => ({
    sewingId: `C-${c.id}`,
    date: c.date.toISOString(),
    suratJalan: null,
    sewistName: c.team.name,
    stage: "CUTTING" as const,
    productName: c.product.name,
    colorName: c.color.name,
    given: c.items.reduce((a, i) => a + i.qty, 0),
    setor: null,
    delta: null,
  }));

  const rows = [...sewingRows, ...cuttingRows].sort((a, b) => b.date.localeCompare(a.date));

  // Selisih per ukuran: cutting − pengambilan penjahit.
  const sizeMap = new Map<string, SizeSelisihRow>();
  for (const c of cuttings) {
    for (const it of c.items) {
      const key = `${c.productId}|${c.colorId}|${it.sizeId}`;
      const cur =
        sizeMap.get(key) ??
        {
          key,
          productName: c.product.name,
          colorName: c.color.name,
          sizeLabel: it.size.label,
          cutting: 0,
          dijahit: 0,
          selisih: 0,
        };
      cur.cutting += it.qty;
      sizeMap.set(key, cur);
    }
  }
  for (const s of sewings) {
    for (const it of s.items) {
      const key = `${s.productId}|${s.colorId}|${it.sizeId}`;
      const cur = sizeMap.get(key);
      if (cur) cur.dijahit += it.qty;
    }
  }
  const perSize = [...sizeMap.values()]
    .map((r) => ({ ...r, selisih: r.cutting - r.dijahit }))
    .sort((a, b) => b.selisih - a.selisih || a.productName.localeCompare(b.productName));

  const totalGiven = perSewist.reduce((a, h) => a + h.given, 0);
  const totalSetor = perSewist.reduce((a, h) => a + h.setor, 0);
  return { perSewist, rows, perSize, totalGiven, totalSetor, totalSelisih: totalGiven - totalSetor };
}
