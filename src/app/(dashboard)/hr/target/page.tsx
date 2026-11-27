import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { PERMISSION_CODES } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/db/prisma";
import { TargetView, type TargetRow } from "@/features/hr/components/target-view";

export const metadata: Metadata = { title: "Target Sales" };

export default async function TargetPage() {
  await requirePermission(PERMISSION_CODES.PAYROLL_VIEW);

  const currentYear = new Date().getFullYear();

  const targets = await prisma.salesTarget.findMany({
    orderBy: [{ year: "asc" }, { month: "asc" }],
  });

  // Aktual per periode: agregat order non-batal + transaksi penjualan barang jadi.
  const minYear = targets.length > 0 ? Math.min(...targets.map((t) => t.year)) : currentYear;
  const since = new Date(minYear, 0, 1);
  const [orders, sales] = await Promise.all([
    prisma.salesOrder.findMany({
      where: { date: { gte: since, lte: new Date() }, status: { not: "CANCELLED" } },
      select: { date: true, totalQty: true, totalAmount: true },
    }),
    prisma.saleTransaction.findMany({
      where: { date: { gte: since, lte: new Date() }, status: "COMPLETED" },
      select: { date: true, items: { select: { qty: true, subtotal: true, unitPrice: true } } },
    }),
  ]);

  const actuals = new Map<string, { pcs: number; amount: number }>();
  const add = (d: Date, pcs: number, amount: number) => {
    const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
    const cur = actuals.get(key) ?? { pcs: 0, amount: 0 };
    cur.pcs += pcs;
    cur.amount += amount;
    actuals.set(key, cur);
  };
  for (const o of orders) add(o.date, o.totalQty, o.totalAmount);
  for (const s of sales) {
    add(
      s.date,
      s.items.reduce((a, i) => a + i.qty, 0),
      s.items.reduce((a, i) => a + (i.unitPrice > 0 ? i.subtotal : i.unitPrice * i.qty), 0),
    );
  }

  const rows: TargetRow[] = targets.map((t) => {
    const actual = actuals.get(`${t.year}-${t.month}`) ?? { pcs: 0, amount: 0 };
    return {
      id: t.id,
      year: t.year,
      month: t.month,
      targetPcs: t.targetPcs,
      targetAmount: t.targetAmount,
      commissionPct: Number(t.commissionPct),
      upTargetPct: Number(t.upTargetPct),
      actualPcs: actual.pcs,
      actualAmount: actual.amount,
    };
  });

  return (
    <PageContainer>
      <PageHeader
        title="Target Sales"
        description="Target pcs & omzet bulanan beserta komisi dan up-target — capaian dihitung dari order non-batal dan transaksi penjualan barang jadi."
      />
      <TargetView rows={rows} currentYear={currentYear} />
    </PageContainer>
  );
}
