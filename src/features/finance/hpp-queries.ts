import { prisma } from "@/lib/db/prisma";
import { breakdownFrom, type HppBreakdown } from "./hpp-shared";

export interface HppSnapshotRow {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  periodYear: number;
  periodMonth: number;
  materialCost: number;
  laborCost: number;
  overheadCost: number;
  otherCost: number;
  totalHpp: number;
  basePrice: number;
  note: string | null;
  closedBy: string | null;
  closedAt: string;
}

/** Snapshot HPP bulanan yang sudah ditutup (terbaru dulu). */
export async function getHppSnapshots(limit = 600): Promise<HppSnapshotRow[]> {
  const rows = await prisma.hppSnapshot.findMany({
    orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { product: { name: "asc" } }],
    take: limit,
    include: { product: { select: { code: true, name: true } } },
  });

  const userIds = [...new Set(rows.map((r) => r.closedBy).filter((v): v is string => Boolean(v)))];
  const users = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, username: true } })
    : [];
  const userMap = new Map(users.map((u) => [u.id, u.username]));

  return rows.map((r) => ({
    id: r.id,
    productId: r.productId,
    productCode: r.product.code,
    productName: r.product.name,
    periodYear: r.periodYear,
    periodMonth: r.periodMonth,
    materialCost: r.materialCost,
    laborCost: r.laborCost,
    overheadCost: r.overheadCost,
    otherCost: r.otherCost,
    totalHpp: r.totalHpp,
    basePrice: r.basePrice,
    note: r.note,
    closedBy: r.closedBy ? (userMap.get(r.closedBy) ?? "—") : null,
    closedAt: r.closedAt.toISOString(),
  }));
}

export interface HppComparisonRow {
  productId: string;
  productCode: string;
  productName: string;
  currentHpp: number | null;
  previousHpp: number | null;
  change: number | null;
  changePct: number | null;
  basePrice: number | null;
}

export interface HppComparison {
  year: number;
  month: number;
  periodLabel: string;
  previousLabel: string;
  rows: HppComparisonRow[];
  totals: { current: number; previous: number; change: number };
}

function prevPeriod(year: number, month: number) {
  return month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
}

/** Komparasi snapshot HPP periode terpilih vs bulan sebelumnya, per produk. */
export async function getHppPeriodComparison(year: number, month: number): Promise<HppComparison> {
  const prev = prevPeriod(year, month);
  const [current, previous] = await Promise.all([
    prisma.hppSnapshot.findMany({
      where: { periodYear: year, periodMonth: month },
      include: { product: { select: { code: true, name: true } } },
    }),
    prisma.hppSnapshot.findMany({
      where: { periodYear: prev.year, periodMonth: prev.month },
      include: { product: { select: { code: true, name: true } } },
    }),
  ]);

  const currentMap = new Map(current.map((r) => [r.productId, r]));
  const previousMap = new Map(previous.map((r) => [r.productId, r]));
  const ids = new Set<string>([...currentMap.keys(), ...previousMap.keys()]);

  const rows: HppComparisonRow[] = [...ids].map((id) => {
    const cur = currentMap.get(id);
    const old = previousMap.get(id);
    const source = cur ?? old;
    const currentHpp = cur?.totalHpp ?? null;
    const previousHpp = old?.totalHpp ?? null;
    const change = currentHpp !== null && previousHpp !== null ? currentHpp - previousHpp : null;
    return {
      productId: id,
      productCode: source?.product.code ?? "",
      productName: source?.product.name ?? "Produk dihapus",
      currentHpp,
      previousHpp,
      change,
      changePct: change !== null && previousHpp ? Math.round((change / previousHpp) * 1000) / 10 : null,
      basePrice: source?.basePrice ?? null,
    };
  });
  rows.sort((a, b) => a.productName.localeCompare(b.productName, "id"));

  const monthNames = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
  ];

  return {
    year,
    month,
    periodLabel: `${monthNames[month - 1] ?? month} ${year}`,
    previousLabel: `${monthNames[prev.month - 1] ?? prev.month} ${prev.year}`,
    rows,
    totals: {
      current: current.reduce((s, r) => s + r.totalHpp, 0),
      previous: previous.reduce((s, r) => s + r.totalHpp, 0),
      change:
        current.reduce((s, r) => s + r.totalHpp, 0) -
        previous.reduce((s, r) => s + r.totalHpp, 0),
    },
  };
}

export interface HppProductRow extends HppBreakdown {
  id: string;
  code: string;
  name: string;
  type: string;
  basePrice: number;
  hpp: number | null;
  hasComponents: boolean;
}

/** Semua produk aktif + HPP efektif (komponen bila ada, fallback HPP manual). */
export async function getHppProducts(): Promise<HppProductRow[]> {
  const products = await prisma.product.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      type: true,
      basePrice: true,
      hpp: true,
      hppComponents: { select: { type: true, total: true } },
    },
  });

  return products.map((product) => {
    const breakdown = breakdownFrom(product.hppComponents);
    return {
      id: product.id,
      code: product.code,
      name: product.name,
      type: product.type,
      basePrice: product.basePrice,
      hpp: breakdown.componentCount > 0 ? breakdown.totalHpp : product.hpp,
      hasComponents: breakdown.componentCount > 0,
      ...breakdown,
    };
  });
}

export interface HppComponentRow {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  name: string;
  type: string;
  unit: string;
  qty: number;
  unitCost: number;
  total: number;
  note: string | null;
}

export async function getHppComponentRows(): Promise<HppComponentRow[]> {
  const components = await prisma.hppComponent.findMany({
    orderBy: [{ product: { name: "asc" } }, { type: "asc" }, { name: "asc" }],
    select: {
      id: true,
      productId: true,
      name: true,
      type: true,
      unit: true,
      qty: true,
      unitCost: true,
      total: true,
      note: true,
      product: { select: { code: true, name: true } },
    },
  });

  return components.map((component) => ({
    id: component.id,
    productId: component.productId,
    productCode: component.product.code,
    productName: component.product.name,
    name: component.name,
    type: component.type,
    unit: component.unit,
    qty: Number(component.qty),
    unitCost: component.unitCost,
    total: component.total,
    note: component.note,
  }));
}

export interface HppHistoryRow {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  materialCost: number;
  laborCost: number;
  overheadCost: number;
  otherCost: number;
  totalHpp: number;
  basePrice: number;
  note: string | null;
  userName: string | null;
  createdAt: Date;
  previousTotal: number | null;
  change: number | null;
}

export async function getHppHistoryRows(limit = 300): Promise<HppHistoryRow[]> {
  const histories = await prisma.hppHistory.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      productId: true,
      materialCost: true,
      laborCost: true,
      overheadCost: true,
      otherCost: true,
      totalHpp: true,
      basePrice: true,
      note: true,
      createdAt: true,
      product: { select: { code: true, name: true } },
      user: { select: { username: true } },
    },
  });

  const byProduct = new Map<string, typeof histories>();
  for (const row of histories) {
    const list = byProduct.get(row.productId) ?? [];
    list.push(row);
    byProduct.set(row.productId, list);
  }

  const previousByHistory = new Map<string, number | null>();
  for (const list of byProduct.values()) {
    const ascending = [...list].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
    let previous: number | null = null;
    for (const row of ascending) {
      previousByHistory.set(row.id, previous);
      previous = row.totalHpp;
    }
  }

  return histories.map((row) => {
    const previousTotal = previousByHistory.get(row.id) ?? null;
    return {
      id: row.id,
      productId: row.productId,
      productCode: row.product.code,
      productName: row.product.name,
      materialCost: row.materialCost,
      laborCost: row.laborCost,
      overheadCost: row.overheadCost,
      otherCost: row.otherCost,
      totalHpp: row.totalHpp,
      basePrice: row.basePrice,
      note: row.note,
      userName: row.user?.username ?? null,
      createdAt: row.createdAt,
      previousTotal,
      change: previousTotal === null ? null : row.totalHpp - previousTotal,
    };
  });
}

/** Baris histori penjualan barang jadi — harga jual, HPP snapshot, laba per item. */
export interface SaleMarginRow {
  id: string;
  number: string;
  date: string;
  channel: string | null;
  status: string;
  productId: string;
  productCode: string;
  productName: string;
  colorName: string | null;
  sizeLabel: string | null;
  qty: number;
  returnedQty: number;
  unitPrice: number;
  hppPerUnit: number | null;
  revenue: number;
  hpp: number;
  margin: number;
  marginPct: number | null;
}

/** Histori penjualan + margin — HPP pakai snapshot saat transaksi (hppPerUnit). */
export async function getSaleMarginRows(limit = 500): Promise<SaleMarginRow[]> {
  const items = await prisma.saleTransactionItem.findMany({
    orderBy: { transaction: { date: "desc" } },
    take: limit,
    select: {
      id: true,
      qty: true,
      unitPrice: true,
      subtotal: true,
      hppPerUnit: true,
      productId: true,
      product: { select: { code: true, name: true, hpp: true } },
      color: { select: { name: true } },
      size: { select: { label: true } },
      returnItems: { select: { qty: true } },
      transaction: {
        select: {
          number: true,
          date: true,
          channel: true,
          status: true,
        },
      },
    },
  });

  return items.map((i) => {
    const hppPerUnit = i.hppPerUnit ?? i.product.hpp;
    const revenue = i.unitPrice > 0 ? i.subtotal : i.unitPrice * i.qty;
    const hpp = hppPerUnit === null ? 0 : hppPerUnit * i.qty;
    const margin = revenue - hpp;
    return {
      id: i.id,
      number: i.transaction.number,
      date: i.transaction.date.toISOString().slice(0, 10),
      channel: i.transaction.channel,
      status: i.transaction.status,
      productId: i.productId,
      productCode: i.product.code,
      productName: i.product.name,
      colorName: i.color?.name ?? null,
      sizeLabel: i.size?.label ?? null,
      qty: i.qty,
      returnedQty: i.returnItems.reduce((s, r) => s + r.qty, 0),
      unitPrice: i.unitPrice,
      hppPerUnit,
      revenue,
      hpp,
      margin,
      marginPct: revenue > 0 ? Math.round((margin / revenue) * 1000) / 10 : null,
    };
  });
}
