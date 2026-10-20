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
