"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { logAudit } from "@/lib/audit/log";
import { fail, ok, type ActionResponse } from "@/types/response";
import { prisma } from "@/lib/db/prisma";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const cashSchema = z.object({
  date: z.string().regex(dateRegex, "Format tanggal YYYY-MM-DD"),
  type: z.enum(["IN", "OUT"]),
  category: z.enum(["SALES", "WITHDRAWAL", "MATERIAL", "PAYROLL", "OPERATIONAL", "OTHER"]),
  amount: z.number().int().min(1, "Nominal minimal Rp 1").max(2_000_000_000),
  description: z.string().trim().min(3, "Keterangan minimal 3 karakter").max(200),
  receiptNo: z.string().trim().max(50).optional().default(""),
  entityId: z.string().min(1, "Entitas wajib dipilih"),
});

/** Catat kas masuk/keluar (sheet cash flow manual: tarik saldo, beli bahan, dll). */
export async function createCashTx(
  input: z.infer<typeof cashSchema>,
): Promise<ActionResponse<{ id: string }>> {
  try {
    const user = await requirePermission(P.FINANCIAL_REPORT_VIEW);
    const data = cashSchema.parse(input);

    const row = await prisma.cashTransaction.create({
      data: {
        entityId: data.entityId,
        date: new Date(data.date),
        description: data.description,
        receiptNo: data.receiptNo || null,
        type: data.type,
        category: data.category,
        amount: data.amount,
      },
    });

    await logAudit({
      userId: user.id,
      action: "CREATE",
      module: "finance",
      recordId: row.id,
      after: data,
    });

    revalidatePath("/owner/kas");
    revalidatePath("/owner/laporan-keuangan");
    return ok({ id: row.id }, "Transaksi kas tersimpan.");
  } catch (err) {
    console.error("[cash:create]", err);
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

/** Hapus transaksi kas (koreksi salah catat) — tetap tercatat di audit log. */
/** Ubah transaksi kas manual. Entri otomatis (mis. pembelian) tidak bisa diedit. */
export async function updateCashTx(
  input: z.infer<typeof cashSchema> & { id: string },
): Promise<ActionResponse<{ id: string }>> {
  try {
    const user = await requirePermission(P.FINANCIAL_REPORT_VIEW);
    const { id } = input;
    if (!id) return fail("VALIDATION", "Transaksi tidak ditemukan.");
    const data = cashSchema.parse(input);

    const existing = await prisma.cashTransaction.findUnique({ where: { id } });
    if (!existing) return fail("NOT_FOUND", "Transaksi kas tidak ditemukan.");
    if (existing.source === "AUTO") {
      return fail(
        "IN_USE",
        "Transaksi otomatis dari pembelian bahan tidak bisa diedit. Koreksi lewat pembelian.",
      );
    }

    await prisma.cashTransaction.update({
      where: { id },
      data: {
        entityId: data.entityId,
        date: new Date(data.date),
        description: data.description,
        receiptNo: data.receiptNo || null,
        type: data.type,
        category: data.category,
        amount: data.amount,
      },
    });

    await logAudit({
      userId: user.id,
      action: "UPDATE",
      module: "finance",
      recordId: id,
      before: {
        type: existing.type,
        category: existing.category,
        amount: existing.amount,
        description: existing.description,
      },
      after: data,
    });

    revalidatePath("/owner/kas");
    revalidatePath("/owner/laporan-keuangan");
    return ok({ id }, "Transaksi kas diperbarui.");
  } catch (err) {
    console.error("[cash:update]", err);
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

export async function deleteCashTx(id: string): Promise<ActionResponse<{ id: string }>> {
  try {
    const user = await requirePermission(P.FINANCIAL_REPORT_VIEW);
    if (!id) return fail("VALIDATION", "Transaksi tidak ditemukan.");

    const row = await prisma.cashTransaction.findUnique({ where: { id } });
    if (!row) return fail("NOT_FOUND", "Transaksi kas tidak ditemukan.");

    await prisma.cashTransaction.delete({ where: { id } });
    await logAudit({
      userId: user.id,
      action: "DELETE",
      module: "finance",
      recordId: id,
      before: {
        type: row.type,
        category: row.category,
        amount: row.amount,
        description: row.description,
      },
    });

    revalidatePath("/owner/kas");
    revalidatePath("/owner/laporan-keuangan");
    return ok({ id }, "Transaksi kas dihapus.");
  } catch (err) {
    console.error("[cash:delete]", err);
    return fail("GENERIC", "Terjadi kesalahan. Silakan coba lagi.");
  }
}
