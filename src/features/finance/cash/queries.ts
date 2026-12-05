import { prisma } from "@/lib/db/prisma";

export interface CashRow {
  id: string;
  date: string; // YYYY-MM-DD
  type: "IN" | "OUT";
  category: string;
  amount: number;
  description: string;
  receiptNo: string | null;
  entityId: string;
  entityName: string;
  source: string; // MANUAL | AUTO
  refType: string | null;
  refId: string | null;
}

export interface CashEntity {
  id: string;
  name: string;
}

/** Daftar transaksi kas terbaru (filter tanggal dilakukan di client seperti audit log). */
export async function getCashRows() {
  const rows = await prisma.cashTransaction.findMany({
    take: 2000,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      date: true,
      type: true,
      category: true,
      amount: true,
      description: true,
      receiptNo: true,
      entityId: true,
      source: true,
      refType: true,
      refId: true,
      entity: { select: { name: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    date: r.date.toISOString().slice(0, 10),
    type: r.type,
    category: r.category,
    amount: r.amount,
    description: r.description,
    receiptNo: r.receiptNo,
    entityId: r.entityId,
    entityName: r.entity.name,
    source: r.source,
    refType: r.refType,
    refId: r.refId,
  })) satisfies CashRow[];
}

/** Entitas aktif (brand) sebagai tujuan kas. */
export async function getCashEntities(): Promise<CashEntity[]> {
  return prisma.entity.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}
