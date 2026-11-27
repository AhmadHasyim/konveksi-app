"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { logAudit } from "@/lib/audit/log";
import { fail, type ActionResponse } from "@/types/response";
import { prisma } from "@/lib/db/prisma";

const adjustSchema = z.object({
  stockId: z.string().min(1),
  delta: z.number().int().refine((n) => n !== 0, "Selisih tidak boleh 0"),
  reason: z.string().trim().min(3, "Alasan minimal 3 karakter").max(200),
});

/**
 * Koreksi stok manual (opname / salah input). Tercatat sebagai mutasi
 * ADJUSTMENT_IN/OUT agar angka stok selalu punya jejak penjelasan.
 */
export async function adjustStock(input: {
  stockId: string;
  delta: number;
  reason: string;
}): Promise<ActionResponse<{ qty: number }>> {
  try {
    const user = await requirePermission(P.INVENTORY_MANAGE);
    const data = adjustSchema.parse(input);

    const stock = await prisma.stock.findUnique({
      where: { id: data.stockId },
      select: { id: true, qty: true },
    });
    if (!stock) return fail("NOT_FOUND", "Baris stok tidak ditemukan.");
    if (data.delta < 0 && stock.qty + data.delta < 0) {
      return fail("VALIDATION", `Stok kurang — tersedia ${stock.qty} pcs.`);
    }

    const qty = await prisma.$transaction(async (tx) => {
      const updated = await tx.stock.update({
        where: { id: stock.id },
        data: { qty: { increment: data.delta } },
      });
      await tx.stockMovement.create({
        data: {
          stockId: stock.id,
          type: data.delta > 0 ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT",
          qty: Math.abs(data.delta),
          refType: "ADJUSTMENT",
          refId: stock.id,
          userId: user.id,
          note: `Koreksi stok: ${data.reason}`,
        },
      });
      return updated.qty;
    });

    await logAudit({
      userId: user.id,
      action: "UPDATE",
      module: "stok",
      recordId: stock.id,
      before: { qty: stock.qty },
      after: { qty, delta: data.delta, reason: data.reason },
    });

    revalidatePath("/stok/barang-jadi");
    revalidatePath("/stok/mutasi");
    revalidatePath("/persediaan");
    return { success: true, data: { qty } };
  } catch (err) {
    console.error("[stock:adjust]", err);
    if (err instanceof z.ZodError) {
      return fail(
        "VALIDATION",
        "Data tidak valid.",
        err.flatten().fieldErrors as Record<string, string[]>,
      );
    }
    return fail("GENERIC", "Terjadi kesalahan. Silakan coba lagi.");
  }
}
