import { prisma } from "@/lib/db/prisma";

// Konstanta periode dipisah ke period.ts — file ini di-import oleh komponen
// client, tidak boleh menarik prisma/pg ke bundle browser (lihat: "dns" error).
import type { PeriodKey } from "./period";
export { PERIOD_OPTIONS, parsePeriod } from "./period";
export type { PeriodKey };

export function periodRange(period: PeriodKey): { start: Date | null; end: Date } {
  const end = new Date();
  if (period === "today") {
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    return { start, end };
  }
  if (period === "7d") return { start: new Date(end.getTime() - 6 * 86400_000), end };
  if (period === "30d") return { start: new Date(end.getTime() - 29 * 86400_000), end };
  if (period === "month") {
    const start = new Date(end.getFullYear(), end.getMonth(), 1);
    return { start, end };
  }
  return { start: null, end };
}

export interface ProductMargin {
  productId: string;
  code: string;
  name: string;
  qty: number;
  revenue: number;
  hpp: number;
  hppPerUnit: number | null;
  margin: number;
}

export interface FinanceAgg {
  revenue: number;
  hpp: number;
  margin: number;
  marginPct: number; // 0-100, 1 desimal
  orderCount: number;
  qty: number;
  missingHpp: number; // item tanpa HPP produk
  perProduct: ProductMargin[];
  perChannel: { channel: string; qty: number; revenue: number }[];
}

/**
 * Agregasi finansial dari order SHIPPED/COMPLETED + transaksi penjualan
 * barang jadi (SaleTransaction COMPLETED) pada rentang periode.
 * HPP order = Σ qty × Product.hpp; HPP transaksi = snapshot hppPerUnit
 * (fallback HPP produk bila transaksi lama belum punya snapshot).
 */
export async function financeAgg(period: PeriodKey): Promise<FinanceAgg> {
  const { start, end } = periodRange(period);

  const dateFilter = start ? { gte: start, lte: end } : { lte: end };

  const [items, saleItems] = await Promise.all([
    prisma.salesOrderItem.findMany({
      where: {
        order: {
          status: { in: ["SHIPPED", "COMPLETED"] },
          date: dateFilter,
        },
      },
      select: {
        orderedQty: true,
        subtotal: true,
        productId: true,
        product: { select: { code: true, name: true, hpp: true } },
        order: { select: { channel: true, id: true } },
      },
    }),
    prisma.saleTransactionItem.findMany({
      where: {
        transaction: { status: "COMPLETED", date: dateFilter },
      },
      select: {
        qty: true,
        subtotal: true,
        unitPrice: true,
        hppPerUnit: true,
        productId: true,
        product: { select: { code: true, name: true, hpp: true } },
        transaction: { select: { channel: true, id: true } },
      },
    }),
  ]);

  const byProduct = new Map<string, ProductMargin>();
  const byChannel = new Map<string, { qty: number; revenue: number }>();
  let revenue = 0;
  let hpp = 0;
  let qty = 0;
  let missingHpp = 0;
  const orderIds = new Set<string>();

  const accumulate = (p: {
    productId: string;
    code: string;
    name: string;
    hpp: number | null;
  }, lineQty: number, lineRevenue: number, lineHpp: number | null, channel: string, refId: string) => {
    if (lineHpp === null) missingHpp += lineQty;
    const effHpp = lineHpp ?? 0;

    revenue += lineRevenue;
    hpp += effHpp;
    qty += lineQty;
    orderIds.add(refId);

    const cur =
      byProduct.get(p.productId) ??
      ({
        productId: p.productId,
        code: p.code,
        name: p.name,
        qty: 0,
        revenue: 0,
        hpp: 0,
        hppPerUnit: lineHpp === null ? null : Math.round(lineHpp / Math.max(1, lineQty)),
        margin: 0,
      } satisfies ProductMargin);
    cur.qty += lineQty;
    cur.revenue += lineRevenue;
    cur.hpp += effHpp;
    if (lineHpp !== null && lineQty > 0) cur.hppPerUnit = Math.round(lineHpp / lineQty);
    cur.margin = cur.revenue - cur.hpp;
    byProduct.set(p.productId, cur);

    const ch = byChannel.get(channel) ?? { qty: 0, revenue: 0 };
    ch.qty += lineQty;
    ch.revenue += lineRevenue;
    byChannel.set(channel, ch);
  };

  for (const i of items) {
    const unitHpp = i.product.hpp;
    accumulate(
      { productId: i.productId, ...i.product },
      i.orderedQty,
      i.subtotal,
      unitHpp === null ? null : unitHpp * i.orderedQty,
      i.order.channel,
      i.order.id,
    );
  }

  for (const s of saleItems) {
    const unitHpp = s.hppPerUnit ?? s.product.hpp;
    const subtotal = s.unitPrice > 0 ? s.subtotal : s.unitPrice * s.qty;
    accumulate(
      { productId: s.productId, ...s.product },
      s.qty,
      subtotal,
      unitHpp === null ? null : unitHpp * s.qty,
      s.transaction.channel ?? "OFFLINE",
      s.transaction.id,
    );
  }

  const perProduct = [...byProduct.values()].sort((a, b) => b.revenue - a.revenue);
  const perChannel = [...byChannel.entries()]
    .map(([channel, v]) => ({ channel, ...v }))
    .sort((a, b) => b.revenue - a.revenue);

  return {
    revenue,
    hpp,
    margin: revenue - hpp,
    marginPct: revenue > 0 ? Math.round(((revenue - hpp) / revenue) * 1000) / 10 : 0,
    orderCount: orderIds.size,
    qty,
    missingHpp,
    perProduct,
    perChannel,
  };
}

/** Ringkasan kas (CashTransaction IN/OUT) pada periode yang sama. */
export async function cashAgg(period: PeriodKey) {
  const { start, end } = periodRange(period);
  const rows = await prisma.cashTransaction.findMany({
    where: {
      ...(start ? { date: { gte: start, lte: end } } : { date: { lte: end } }),
    },
    select: { type: true, amount: true },
  });
  let inn = 0;
  let out = 0;
  for (const r of rows) {
    if (r.type === "IN") inn += r.amount;
    else out += r.amount;
  }
  return { in: inn, out, balance: inn - out, count: rows.length };
}
