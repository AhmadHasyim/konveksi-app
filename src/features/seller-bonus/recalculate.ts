import type { Prisma } from "@/generated/prisma/client";
import { calcBonus, dec } from "./calc";

interface RecalcGroup {
  liveQty: number;
  videoQty: number;
  liveRevenue: Prisma.Decimal;
  videoRevenue: Prisma.Decimal;
}

/**
 * Hitung ulang rekap seluruh seller pada periode dari data penjualan aktual.
 * Rekap yang sudah disahkan/dibayar/ditutup TIDAK diubah (snapshot beku).
 * Dipanggil di dalam transaksi bisnis (create/update/delete penjualan).
 */
export async function recalculateRecaps(
  tx: Prisma.TransactionClient,
  periodId: string,
): Promise<void> {
  const period = await tx.sellerBonusPeriod.findUnique({ where: { id: periodId } });
  if (!period) return;

  const [sales, existing] = await Promise.all([
    tx.sellerSale.findMany({
      where: { periodId },
      select: { sellerId: true, source: true, qty: true, revenue: true },
    }),
    tx.sellerBonusRecap.findMany({ where: { periodId } }),
  ]);

  const groups = new Map<string, RecalcGroup>();
  for (const sale of sales) {
    const current =
      groups.get(sale.sellerId) ??
      ({
        liveQty: 0,
        videoQty: 0,
        liveRevenue: dec(0),
        videoRevenue: dec(0),
      } satisfies RecalcGroup);
    if (sale.source === "LIVE") {
      current.liveQty += sale.qty;
      current.liveRevenue = current.liveRevenue.add(dec(sale.revenue));
    } else {
      current.videoQty += sale.qty;
      current.videoRevenue = current.videoRevenue.add(dec(sale.revenue));
    }
    groups.set(sale.sellerId, current);
  }

  const existingBySeller = new Map(existing.map((recap) => [recap.sellerId, recap]));
  const sellerIds = new Set<string>([
    ...existing.map((recap) => recap.sellerId),
    ...groups.keys(),
  ]);

  for (const sellerId of sellerIds) {
    const previous = existingBySeller.get(sellerId);
    if (previous && ["APPROVED", "PAID", "CLOSED"].includes(previous.status)) {
      continue;
    }

    const group = groups.get(sellerId);
    if (!group) {
      if (previous) await tx.sellerBonusRecap.delete({ where: { id: previous.id } });
      continue;
    }

    const totalRevenue = group.liveRevenue.add(group.videoRevenue);
    const payload = {
      totalQtyLive: group.liveQty,
      totalQtyVideo: group.videoQty,
      totalQty: group.liveQty + group.videoQty,
      revenueLive: group.liveRevenue,
      revenueVideo: group.videoRevenue,
      totalRevenue,
      bonusPercent: dec(period.bonusPercent),
      bonusAmount: calcBonus(totalRevenue, period.bonusPercent),
      recalculatedAt: new Date(),
    };

    if (previous) {
      await tx.sellerBonusRecap.update({ where: { id: previous.id }, data: payload });
    } else {
      await tx.sellerBonusRecap.create({
        data: { periodId, sellerId, ...payload },
      });
    }
  }
}

/** Cari periode yang mencakup tanggal tertentu. */
export async function findPeriodForDate(
  tx: Prisma.TransactionClient,
  date: Date,
) {
  return tx.sellerBonusPeriod.findFirst({
    where: { startDate: { lte: date }, endDate: { gte: date } },
    orderBy: { startDate: "desc" },
  });
}
