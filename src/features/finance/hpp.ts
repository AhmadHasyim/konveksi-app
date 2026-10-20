import { prisma } from "@/lib/db/prisma";
import { breakdownFrom } from "./hpp-shared";

/**
 * Hitung ulang HPP produk dari komponen biaya, simpan ke Product.hpp,
 * lalu catat snapshot ke Riwayat HPP. Semua dalam satu transaksi.
 */
export async function recalculateProductHpp(
  productId: string,
  userId: string | null,
  note?: string,
) {
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { id: true, basePrice: true },
    });
    if (!product) return null;

    const components = await tx.hppComponent.findMany({
      where: { productId },
      select: { type: true, total: true },
    });
    const breakdown = breakdownFrom(components);
    const hpp = breakdown.componentCount > 0 ? breakdown.totalHpp : null;

    await tx.product.update({
      where: { id: productId },
      data: { hpp },
    });

    await tx.hppHistory.create({
      data: {
        productId,
        materialCost: breakdown.materialCost,
        laborCost: breakdown.laborCost,
        overheadCost: breakdown.overheadCost,
        otherCost: breakdown.otherCost,
        totalHpp: breakdown.totalHpp,
        basePrice: product.basePrice,
        note,
        userId,
      },
    });

    return { productId, hpp, ...breakdown };
  });
}

/** Catat snapshot HPP manual (produk tanpa komponen) ke Riwayat HPP. */
export async function recordManualHppSnapshot(
  productId: string,
  userId: string | null,
  hpp: number,
  basePrice: number,
  note: string,
) {
  await prisma.hppHistory.create({
    data: {
      productId,
      materialCost: 0,
      laborCost: 0,
      overheadCost: 0,
      otherCost: hpp,
      totalHpp: hpp,
      basePrice,
      note,
      userId,
    },
  });
}
