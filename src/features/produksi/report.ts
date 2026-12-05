import { prisma } from "@/lib/db/prisma";

// Laporan hasil produksi (cutting + penjahit + kancing) — turunan transaksi.

export type ReportStage = "CUTTING" | "SEWIST" | "BUTTONING";

export interface ProduksiReportRow {
  id: string;
  date: string; // ISO
  stage: ReportStage;
  actor: string;
  productId: string;
  productCode: string;
  productName: string;
  colorName: string;
  qty: number; // dipotong / diambil
  setor: number | null; // null = belum disetor / cutting
  delta: number | null; // qty - setor
  keterangan: string | null;
}

export interface ProduksiReportSummary {
  cuttingPcs: number;
  sewistGiven: number;
  sewistSetor: number;
  sewistSelisih: number;
  buttoningGiven: number;
  buttoningSetor: number;
  buttoningSelisih: number;
  totalSetor: number;
}

export interface ProduksiReportFilters {
  from?: string;
  to?: string;
  stage?: string;
  productId?: string;
  colorId?: string;
}

export interface ProduksiReportOptions {
  products: { id: string; code: string; name: string }[];
  colors: { id: string; name: string }[];
}

function rangeFilter(filters: ProduksiReportFilters) {
  const gte = filters.from ? new Date(`${filters.from}T00:00:00`) : undefined;
  const lte = filters.to ? new Date(`${filters.to}T23:59:59`) : undefined;
  if (!gte && !lte) return undefined;
  return { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) };
}

export async function getProduksiReport(filters: ProduksiReportFilters = {}): Promise<{
  rows: ProduksiReportRow[];
  summary: ProduksiReportSummary;
  options: ProduksiReportOptions;
}> {
  const date = rangeFilter(filters);
  const productWhere = filters.productId ? { productId: filters.productId } : {};
  const colorWhere = filters.colorId ? { colorId: filters.colorId } : {};
  const where = { ...(date ? { date } : {}), ...productWhere, ...colorWhere };

  const [cuttings, sewings, products, colors] = await Promise.all([
    prisma.cutting.findMany({
      where,
      orderBy: { date: "desc" },
      include: {
        team: { select: { name: true } },
        product: { select: { code: true, name: true } },
        color: { select: { name: true } },
        items: { select: { qty: true } },
      },
    }),
    prisma.sewing.findMany({
      where,
      orderBy: { date: "desc" },
      include: {
        sewist: { select: { name: true } },
        product: { select: { code: true, name: true } },
        color: { select: { name: true } },
        items: { select: { qty: true } },
      },
    }),
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true },
    }),
    prisma.color.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  const rows: ProduksiReportRow[] = [];

  for (const c of cuttings) {
    const qty = c.items.reduce((a, i) => a + i.qty, 0);
    rows.push({
      id: `C-${c.id}`,
      date: c.date.toISOString(),
      stage: "CUTTING",
      actor: c.team.name,
      productId: c.productId,
      productCode: c.product.code,
      productName: c.product.name,
      colorName: c.color.name,
      qty,
      setor: null,
      delta: null,
      keterangan: c.note,
    });
  }

  for (const s of sewings) {
    const given = s.items.reduce((a, i) => a + i.qty, 0);
    const keterangan = [s.note, s.setorNote].filter(Boolean).join(" | ") || null;
    rows.push({
      id: `S-${s.id}`,
      date: s.date.toISOString(),
      stage: s.stage,
      actor: s.sewist.name,
      productId: s.productId,
      productCode: s.product.code,
      productName: s.product.name,
      colorName: s.color.name,
      qty: given,
      setor: s.setorQty,
      delta: s.setorQty == null ? null : given - s.setorQty,
      keterangan,
    });
  }

  const filtered = filters.stage
    ? rows.filter((r) => r.stage === (filters.stage as ReportStage))
    : rows;
  filtered.sort((a, b) => b.date.localeCompare(a.date));

  let cuttingPcs = 0;
  let sewistGiven = 0;
  let sewistSetor = 0;
  let buttoningGiven = 0;
  let buttoningSetor = 0;
  for (const r of filtered) {
    if (r.stage === "CUTTING") cuttingPcs += r.qty;
    else if (r.stage === "SEWIST") {
      sewistGiven += r.qty;
      sewistSetor += r.setor ?? 0;
    } else {
      buttoningGiven += r.qty;
      buttoningSetor += r.setor ?? 0;
    }
  }

  return {
    rows: filtered,
    summary: {
      cuttingPcs,
      sewistGiven,
      sewistSetor,
      sewistSelisih: sewistGiven - sewistSetor,
      buttoningGiven,
      buttoningSetor,
      buttoningSelisih: buttoningGiven - buttoningSetor,
      totalSetor: sewistSetor + buttoningSetor,
    },
    options: {
      products: products.map((p) => ({ id: p.id, code: p.code, name: p.name })),
      colors,
    },
  };
}
