"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/prisma";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { logAudit } from "@/lib/audit/log";
import { ok, fail, type ActionResponse } from "@/types/response";
import { computePieceRates } from "@/features/hr/wage";

const wageRateSchema = z.object({
  id: z.string().min(1).optional(),
  productId: z.string().min(1, "Produk wajib dipilih"),
  sizeId: z.string().min(1, "Ukuran wajib dipilih"),
  stage: z.enum(["CUTTING", "SEWIST", "BUTTONING"]),
  ratePerPcs: z.number().int().min(0).max(10_000_000),
  isActive: z.boolean().default(true),
});

const syncSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  month: z.number().int().min(1).max(12),
});

function fieldErrors(error: z.ZodError): Record<string, string[]> {
  return error.flatten().fieldErrors as Record<string, string[]>;
}

async function resolveUserId(id: string | null | undefined): Promise<string | null> {
  if (!id) return null;
  const u = await prisma.user.findUnique({ where: { id }, select: { id: true } });
  return u?.id ?? null;
}

export async function saveWageRate(input: unknown): Promise<ActionResponse<{ id: string }>> {
  const parsed = wageRateSchema.safeParse(input);
  if (!parsed.success)
    return fail("VALIDATION_ERROR", "Periksa kembali isian form.", fieldErrors(parsed.error));

  const data = parsed.data;
  try {
    await requirePermission(P.PAYROLL_MANAGE);

    const duplicate = await prisma.wageRate.findFirst({
      where: {
        productId: data.productId,
        sizeId: data.sizeId,
        stage: data.stage,
        ...(data.id ? { NOT: { id: data.id } } : {}),
      },
      select: { id: true },
    });
    if (duplicate) {
      return fail("DUPLICATE", "Tarif untuk produk + ukuran + tahap ini sudah ada.", {
        productId: ["Kombinasi tarif sudah terdaftar"],
      });
    }

    const payload = {
      productId: data.productId,
      sizeId: data.sizeId,
      stage: data.stage,
      ratePerPcs: data.ratePerPcs,
      isActive: data.isActive,
    };
    const id = data.id
      ? (await prisma.wageRate.update({ where: { id: data.id }, data: payload })).id
      : (await prisma.wageRate.create({ data: payload })).id;

    revalidatePath("/hr/upah");
    return ok({ id }, data.id ? "Tarif diperbarui." : "Tarif ditambahkan.");
  } catch (error) {
    console.error("[hr/saveWageRate]", error);
    return fail("SERVER_ERROR", "Gagal menyimpan tarif upah. Coba lagi.");
  }
}

export async function deleteWageRate(id: string): Promise<ActionResponse<{ id: string }>> {
  try {
    await requirePermission(P.PAYROLL_MANAGE);
    await prisma.wageRate.delete({ where: { id } });
    revalidatePath("/hr/upah");
    return ok({ id }, "Tarif upah dihapus.");
  } catch (error) {
    console.error("[hr/deleteWageRate]", error);
    return fail("SERVER_ERROR", "Gagal menghapus tarif upah. Coba lagi.");
  }
}

/**
 * Tarik upah borongan bulan terpilih ke payroll:
 * - slip yang sudah ada → pieceRate + total diperbarui
 * - belum ada → dibuat DRAFT dengan gaji pokok & transport dari master karyawan
 * Hanya karyawan dengan upah > 0 yang disentuh (tidak menimpa slip tanpa produksi).
 */
export async function syncPieceRates(
  input: unknown,
): Promise<ActionResponse<{ created: number; updated: number; totalAmount: number }>> {
  const parsed = syncSchema.safeParse(input);
  if (!parsed.success)
    return fail("VALIDATION_ERROR", "Periode tidak valid.", fieldErrors(parsed.error));

  const { year, month } = parsed.data;
  try {
    const user = await requirePermission(P.PAYROLL_MANAGE);
    const userId = await resolveUserId(user.id);
    const preview = await computePieceRates(year, month);
    const rows = preview.rows.filter((r) => r.totalAmount > 0);

    if (rows.length === 0) {
      return fail(
        "EMPTY",
        "Tidak ada upah borongan pada periode ini. Cek tarif upah dan data produksi.",
      );
    }

    let created = 0;
    let updated = 0;
    let totalAmount = 0;

    await prisma.$transaction(async (tx) => {
      for (const row of rows) {
        totalAmount += row.totalAmount;
        const existing = await tx.payroll.findUnique({
          where: { employeeId_year_month: { employeeId: row.employeeId, year, month } },
          select: { id: true, basePay: true, transport: true, overtime: true, bonus: true, deduction: true },
        });

        if (existing) {
          const total =
            existing.basePay + existing.transport + existing.overtime + existing.bonus + row.totalAmount - existing.deduction;
          await tx.payroll.update({
            where: { id: existing.id },
            data: { pieceRate: row.totalAmount, total },
          });
          updated += 1;
        } else {
          const basePay = row.baseSalary;
          const transport = row.transportAllowance;
          const total = basePay + transport + row.totalAmount;
          await tx.payroll.create({
            data: {
              employeeId: row.employeeId,
              year,
              month,
              basePay,
              transport,
              pieceRate: row.totalAmount,
              total,
              status: "DRAFT",
              note: `Upah borongan otomatis ${preview.periodLabel}`,
            },
          });
          created += 1;
        }
      }
    });

    await logAudit({
      userId,
      action: "UPDATE",
      module: "hr",
      recordId: `${year}-${String(month).padStart(2, "0")}`,
      after: { jenis: "SYNC_UPAH_BORONGAN", created, updated, totalAmount },
    });

    revalidatePath("/hr/payroll");
    revalidatePath("/hr/upah");
    return ok(
      { created, updated, totalAmount },
      `Upah ${preview.periodLabel} ditarik — ${created} slip dibuat, ${updated} slip diperbarui.`,
    );
  } catch (error) {
    console.error("[hr/syncPieceRates]", error);
    return fail("SERVER_ERROR", "Gagal menarik upah ke payroll. Coba lagi.");
  }
}
