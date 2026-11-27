import { prisma } from "@/lib/db/prisma";
import { breakdownFrom, type HppBreakdown } from "./hpp-shared";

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
