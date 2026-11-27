import { prisma } from "@/lib/db/prisma";
import { rangeStart, type RangeKey } from "@/features/analytics/shared";

/** Rekap harian penjualan terealisasi (order SHIPPED/COMPLETED + transaksi penjualan barang jadi) — dipakai halaman & export. */
export interface LaporanDailyRow {
  date: string;
  orders: number;
  qty: number;
  amount: number;
}

export async function getLaporanDaily(range: RangeKey) {
  const from = rangeStart(range);
  const [orders, sales] = await Promise.all([
    prisma.salesOrder.findMany({
      where: {
        status: { in: ["SHIPPED", "COMPLETED"] },
        ...(from ? { date: { gte: from } } : {}),
      },
      select: { date: true, totalQty: true, totalAmount: true },
    }),
    prisma.saleTransaction.findMany({
      where: { status: "COMPLETED", ...(from ? { date: { gte: from } } : {}) },
      select: {
        date: true,
        items: { select: { qty: true, subtotal: true, unitPrice: true } },
      },
    }),
  ]);

  const byDay = new Map<string, LaporanDailyRow>();
  const bump = (key: string, qty: number, amount: number) => {
    const row = byDay.get(key) ?? { date: key, orders: 0, qty: 0, amount: 0 };
    row.orders += 1;
    row.qty += qty;
    row.amount += amount;
    byDay.set(key, row);
  };

  let totalAmount = 0;
  let totalQty = 0;
  let orderCount = 0;

  for (const o of orders) {
    const key = o.date.toISOString().slice(0, 10);
    bump(key, o.totalQty, o.totalAmount);
    totalAmount += o.totalAmount;
    totalQty += o.totalQty;
    orderCount += 1;
  }
  for (const s of sales) {
    const key = s.date.toISOString().slice(0, 10);
    const qty = s.items.reduce((a, i) => a + i.qty, 0);
    const amount = s.items.reduce((a, i) => a + (i.unitPrice > 0 ? i.subtotal : i.unitPrice * i.qty), 0);
    bump(key, qty, amount);
    totalAmount += amount;
    totalQty += qty;
    orderCount += 1;
  }

  const rows = [...byDay.values()].sort((a, b) => b.date.localeCompare(a.date));
  return {
    rows,
    totalAmount,
    totalQty,
    orderCount,
    aov: orderCount > 0 ? Math.round(totalAmount / orderCount) : 0,
  };
}
