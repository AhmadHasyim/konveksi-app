"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/prisma";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { logAudit } from "@/lib/audit/log";
import {
  fail,
  ok,
  GENERIC_ERROR_MESSAGE,
  type ActionFailure,
  type ActionResponse,
} from "@/types/response";
import { dec } from "./calc";
import { findPeriodForDate, recalculateRecaps } from "./recalculate";

const SELLER_PATHS = [
  "/seller",
  "/seller/dashboard",
  "/seller/penjualan",
  "/seller/bonus",
  "/seller/periode",
] as const;

function revalidateSellerPaths() {
  for (const path of SELLER_PATHS) revalidatePath(path);
}

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid");

const saleSchema = z.object({
  id: z.string().min(1).optional(),
  date: dateString,
  sellerId: z.string().min(1, "Seller wajib dipilih"),
  productId: z.string().min(1, "Produk wajib dipilih"),
  source: z.enum(["LIVE", "VIDEO"]),
  qty: z.number().int().min(1, "Qty minimal 1").max(1_000_000),
  revenue: z.number().int().min(0, "Omzet tidak boleh negatif").max(2_000_000_000),
  note: z.string().trim().max(255).optional().default(""),
  externalRef: z.string().trim().max(120).optional().default(""),
});

const periodSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1, "Nama periode wajib diisi").max(120),
  startDate: dateString,
  endDate: dateString,
  bonusPercent: z.number().min(0, "Persentase tidak boleh negatif").max(100),
  note: z.string().trim().max(255).optional().default(""),
});

const periodIdSchema = z.object({ periodId: z.string().min(1) });

function parseDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function isLocked(status: string): boolean {
  return status === "APPROVED" || status === "CLOSED";
}

function validationFailure(error: z.ZodError): ActionFailure {
  return fail(
    "VALIDATION_ERROR",
    "Periksa kembali isian form.",
    error.flatten().fieldErrors as Record<string, string[]>,
  );
}

export async function saveSellerSale(
  input: z.infer<typeof saleSchema>,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = saleSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const data = parsed.data;

  try {
    const user = await requirePermission(P.SELLER_SALE_MANAGE);

    if (
      data.revenue === 0 &&
      !hasPermission(user, P.SELLER_BONUS_MANAGE) &&
      !hasPermission(user, P.SELLER_BONUS_APPROVE)
    ) {
      return fail("FORBIDDEN", "Omzet 0 hanya dapat diinput oleh Owner.");
    }

    const date = parseDate(data.date);
    const result = await prisma.$transaction(async (tx) => {
      const period = await findPeriodForDate(tx, date);
      if (!period) {
        return fail(
          "NO_PERIOD",
          "Tanggal ini belum masuk periode bonus. Buat periode terlebih dahulu.",
        );
      }
      if (isLocked(period.status)) {
        return fail(
          "LOCKED",
          "Periode sudah disahkan/ditutup. Buka periode (Owner) sebelum mengoreksi data.",
        );
      }

      const seller = await tx.employee.findUnique({
        where: { id: data.sellerId },
        select: { id: true, name: true, position: true, isActive: true },
      });
      if (!seller || !seller.isActive) {
        return fail("NOT_FOUND", "Seller tidak ditemukan atau tidak aktif.");
      }
      if (!["HOST_LIVE", "SALES"].includes(seller.position)) {
        return fail("INVALID", "Karyawan ini bukan seller LIVE/VIDEO.");
      }

      const product = await tx.product.findUnique({
        where: { id: data.productId },
        select: { id: true, name: true, isActive: true },
      });
      if (!product || !product.isActive) {
        return fail("NOT_FOUND", "Produk tidak ditemukan atau tidak aktif.");
      }

      const before = data.id
        ? await tx.sellerSale.findUnique({ where: { id: data.id } })
        : null;
      if (data.id && !before) {
        return fail("NOT_FOUND", "Data penjualan tidak ditemukan.");
      }

      if (before && before.periodId !== period.id) {
        const oldPeriod = await tx.sellerBonusPeriod.findUnique({
          where: { id: before.periodId },
          select: { status: true },
        });
        if (oldPeriod && isLocked(oldPeriod.status)) {
          return fail(
            "LOCKED",
            "Periode asal sudah disahkan/ditutup. Buka periode sebelum memindahkan data.",
          );
        }
      }

      if (data.externalRef) {
        const duplicate = await tx.sellerSale.findUnique({
          where: { externalRef: data.externalRef },
          select: { id: true },
        });
        if (duplicate && duplicate.id !== before?.id) {
          return fail(
            "DUPLICATE",
            "Referensi transaksi sudah dipakai — kemungkinan data ini sudah pernah dicatat.",
          );
        }
      }

      const payload = {
        date,
        sellerId: data.sellerId,
        productId: data.productId,
        source: data.source,
        qty: data.qty,
        revenue: data.revenue,
        note: data.note || null,
        externalRef: data.externalRef || null,
        periodId: period.id,
        userId: user.id,
      };

      const sale = before
        ? await tx.sellerSale.update({ where: { id: before.id }, data: payload })
        : await tx.sellerSale.create({ data: payload });

      if (before && before.periodId !== period.id) {
        await recalculateRecaps(tx, before.periodId);
      }
      await recalculateRecaps(tx, period.id);

      return {
        success: true as const,
        id: sale.id,
        before,
        sellerName: seller.name,
      };
    });

    if (!result.success) return result;

    await logAudit({
      userId: user.id,
      action: data.id ? "UPDATE" : "CREATE",
      module: "seller",
      recordId: result.id,
      before: result.before
        ? {
            date: result.before.date.toISOString(),
            qty: result.before.qty,
            revenue: result.before.revenue,
            source: result.before.source,
          }
        : null,
      after: {
        date: data.date,
        seller: result.sellerName,
        source: data.source,
        qty: data.qty,
        revenue: data.revenue,
      },
    });

    revalidateSellerPaths();
    return ok(
      { id: result.id },
      data.id ? "Penjualan seller diperbarui." : "Penjualan seller dicatat.",
    );
  } catch (err) {
    console.error("[seller:sale]", err);
    return fail("GENERIC", GENERIC_ERROR_MESSAGE);
  }
}

export async function deleteSellerSale(
  id: string,
): Promise<ActionResponse<{ id: string }>> {
  try {
    const user = await requirePermission(P.SELLER_SALE_MANAGE);

    const result = await prisma.$transaction(async (tx) => {
      const sale = await tx.sellerSale.findUnique({
        where: { id },
        include: { period: { select: { status: true } } },
      });
      if (!sale) return fail("NOT_FOUND", "Data penjualan tidak ditemukan.");
      if (isLocked(sale.period.status)) {
        return fail(
          "LOCKED",
          "Periode sudah disahkan/ditutup. Buka periode sebelum menghapus data.",
        );
      }

      await tx.sellerSale.delete({ where: { id } });
      await recalculateRecaps(tx, sale.periodId);
      return { success: true as const, before: sale };
    });

    if (!result.success) return result;

    await logAudit({
      userId: user.id,
      action: "DELETE",
      module: "seller",
      recordId: id,
      before: {
        date: result.before.date.toISOString(),
        sellerId: result.before.sellerId,
        qty: result.before.qty,
        revenue: result.before.revenue,
        source: result.before.source,
      },
      after: null,
    });

    revalidateSellerPaths();
    return ok({ id }, "Penjualan seller dihapus.");
  } catch (err) {
    console.error("[seller:delete-sale]", err);
    return fail("GENERIC", GENERIC_ERROR_MESSAGE);
  }
}

export async function savePeriod(
  input: z.infer<typeof periodSchema>,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = periodSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const data = parsed.data;

  if (data.startDate > data.endDate) {
    return fail("VALIDATION_ERROR", "Tanggal mulai harus sebelum tanggal selesai.", {
      endDate: ["Tanggal selesai tidak valid"],
    });
  }

  try {
    const user = await requirePermission(P.SELLER_BONUS_MANAGE);
    const start = parseDate(data.startDate);
    const end = parseDate(data.endDate);

    const result = await prisma.$transaction(async (tx) => {
      const overlap = await tx.sellerBonusPeriod.findFirst({
        where: {
          ...(data.id ? { id: { not: data.id } } : {}),
          startDate: { lte: end },
          endDate: { gte: start },
        },
        select: { name: true },
      });
      if (overlap) {
        return fail(
          "OVERLAP",
          `Rentang tanggal bertabrakan dengan periode "${overlap.name}".`,
        );
      }

      const before = data.id
        ? await tx.sellerBonusPeriod.findUnique({ where: { id: data.id } })
        : null;
      if (data.id && !before) return fail("NOT_FOUND", "Periode tidak ditemukan.");
      if (before && isLocked(before.status)) {
        return fail(
          "LOCKED",
          "Periode yang sudah disahkan/ditutup tidak dapat diubah.",
        );
      }

      if (before) {
        const outside = await tx.sellerSale.count({
          where: {
            periodId: before.id,
            OR: [{ date: { lt: start } }, { date: { gt: end } }],
          },
        });
        if (outside > 0) {
          return fail(
            "IN_USE",
            `${outside} transaksi berada di luar rentang baru. Pindahkan datanya terlebih dahulu.`,
          );
        }
      }

      const period = before
        ? await tx.sellerBonusPeriod.update({
            where: { id: before.id },
            data: {
              name: data.name,
              startDate: start,
              endDate: end,
              bonusPercent: dec(data.bonusPercent),
              note: data.note || null,
            },
          })
        : await tx.sellerBonusPeriod.create({
            data: {
              name: data.name,
              startDate: start,
              endDate: end,
              bonusPercent: dec(data.bonusPercent),
              note: data.note || null,
            },
          });

      await recalculateRecaps(tx, period.id);
      return { success: true as const, id: period.id, before };
    });

    if (!result.success) return result;

    await logAudit({
      userId: user.id,
      action: data.id ? "UPDATE" : "CREATE",
      module: "seller",
      recordId: result.id,
      before: result.before
        ? {
            name: result.before.name,
            startDate: result.before.startDate.toISOString(),
            endDate: result.before.endDate.toISOString(),
            bonusPercent: Number(result.before.bonusPercent),
          }
        : null,
      after: {
        name: data.name,
        startDate: data.startDate,
        endDate: data.endDate,
        bonusPercent: data.bonusPercent,
      },
    });

    revalidateSellerPaths();
    return ok(
      { id: result.id },
      data.id ? "Periode bonus diperbarui." : "Periode bonus dibuat.",
    );
  } catch (err) {
    console.error("[seller:period]", err);
    return fail("GENERIC", GENERIC_ERROR_MESSAGE);
  }
}

export async function submitPeriod(
  periodId: string,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = periodIdSchema.safeParse({ periodId });
  if (!parsed.success) return fail("VALIDATION_ERROR", "Periode tidak valid.");

  try {
    const user = await requirePermission(P.SELLER_BONUS_MANAGE);

    const result = await prisma.$transaction(async (tx) => {
      const period = await tx.sellerBonusPeriod.findUnique({ where: { id: periodId } });
      if (!period) return fail("NOT_FOUND", "Periode tidak ditemukan.");
      if (period.status !== "ACTIVE") {
        return fail(
          "INVALID_STATUS",
          "Hanya periode berjalan yang dapat diajukan verifikasi.",
        );
      }

      await recalculateRecaps(tx, periodId);
      const recapCount = await tx.sellerBonusRecap.count({ where: { periodId } });
      if (recapCount === 0) {
        return fail("EMPTY", "Belum ada penjualan seller pada periode ini.");
      }

      await tx.sellerBonusRecap.updateMany({
        where: { periodId, status: "DRAFT" },
        data: { status: "PENDING_VERIFICATION" },
      });
      await tx.sellerBonusPeriod.update({
        where: { id: periodId },
        data: { status: "PENDING_VERIFICATION" },
      });
      return { success: true as const, id: periodId };
    });

    if (!result.success) return result;

    await logAudit({
      userId: user.id,
      action: "SUBMIT",
      module: "seller",
      recordId: periodId,
      after: { status: "PENDING_VERIFICATION" },
    });
    revalidateSellerPaths();
    return ok({ id: periodId }, "Periode diajukan untuk verifikasi Owner.");
  } catch (err) {
    console.error("[seller:submit]", err);
    return fail("GENERIC", GENERIC_ERROR_MESSAGE);
  }
}

export async function approvePeriod(
  periodId: string,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = periodIdSchema.safeParse({ periodId });
  if (!parsed.success) return fail("VALIDATION_ERROR", "Periode tidak valid.");

  try {
    const user = await requirePermission(P.SELLER_BONUS_APPROVE);

    const result = await prisma.$transaction(async (tx) => {
      const period = await tx.sellerBonusPeriod.findUnique({ where: { id: periodId } });
      if (!period) return fail("NOT_FOUND", "Periode tidak ditemukan.");
      if (period.status === "APPROVED" || period.status === "CLOSED") {
        return fail("INVALID_STATUS", "Periode sudah disahkan/ditutup.");
      }

      await recalculateRecaps(tx, periodId);
      const recaps = await tx.sellerBonusRecap.findMany({
        where: { periodId, status: { notIn: ["APPROVED", "PAID", "CLOSED"] } },
      });
      if (recaps.length === 0) {
        return fail("EMPTY", "Tidak ada rekap yang dapat disahkan.");
      }

      const approvedAt = new Date();
      for (const recap of recaps) {
        await tx.sellerBonusRecap.update({
          where: { id: recap.id },
          data: {
            status: "APPROVED",
            snapshotRevenue: recap.totalRevenue,
            snapshotPercent: recap.bonusPercent,
            snapshotBonus: recap.bonusAmount,
            approvedAt,
            approvedBy: user.username,
          },
        });
      }

      await tx.sellerBonusPeriod.update({
        where: { id: periodId },
        data: {
          status: "APPROVED",
          approvedAt,
          approvedBy: user.username,
          closedAt: null,
        },
      });
      return { success: true as const, id: periodId, count: recaps.length };
    });

    if (!result.success) return result;

    await logAudit({
      userId: user.id,
      action: "APPROVE",
      module: "seller",
      recordId: periodId,
      after: { status: "APPROVED", recaps: result.count },
    });
    revalidateSellerPaths();
    return ok({ id: periodId }, "Bonus seller disahkan (snapshot tersimpan).");
  } catch (err) {
    console.error("[seller:approve]", err);
    return fail("GENERIC", GENERIC_ERROR_MESSAGE);
  }
}

export async function returnPeriod(
  periodId: string,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = periodIdSchema.safeParse({ periodId });
  if (!parsed.success) return fail("VALIDATION_ERROR", "Periode tidak valid.");

  try {
    const user = await requirePermission(P.SELLER_BONUS_APPROVE);

    const result = await prisma.$transaction(async (tx) => {
      const period = await tx.sellerBonusPeriod.findUnique({ where: { id: periodId } });
      if (!period) return fail("NOT_FOUND", "Periode tidak ditemukan.");
      if (period.status !== "PENDING_VERIFICATION") {
        return fail(
          "INVALID_STATUS",
          "Hanya periode yang menunggu verifikasi dapat dikembalikan.",
        );
      }

      await tx.sellerBonusRecap.updateMany({
        where: { periodId, status: "PENDING_VERIFICATION" },
        data: { status: "DRAFT" },
      });
      await tx.sellerBonusPeriod.update({
        where: { id: periodId },
        data: { status: "ACTIVE" },
      });
      return { success: true as const, id: periodId };
    });

    if (!result.success) return result;

    await logAudit({
      userId: user.id,
      action: "RETURN",
      module: "seller",
      recordId: periodId,
      after: { status: "ACTIVE" },
    });
    revalidateSellerPaths();
    return ok({ id: periodId }, "Periode dikembalikan untuk perbaikan.");
  } catch (err) {
    console.error("[seller:return]", err);
    return fail("GENERIC", GENERIC_ERROR_MESSAGE);
  }
}

export async function reopenPeriod(
  periodId: string,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = periodIdSchema.safeParse({ periodId });
  if (!parsed.success) return fail("VALIDATION_ERROR", "Periode tidak valid.");

  try {
    const user = await requirePermission(P.SELLER_BONUS_APPROVE);

    const result = await prisma.$transaction(async (tx) => {
      const period = await tx.sellerBonusPeriod.findUnique({ where: { id: periodId } });
      if (!period) return fail("NOT_FOUND", "Periode tidak ditemukan.");
      if (!["APPROVED", "CLOSED"].includes(period.status)) {
        return fail(
          "INVALID_STATUS",
          "Hanya periode disahkan/ditutup yang dapat dibuka kembali.",
        );
      }

      await tx.sellerBonusRecap.updateMany({
        where: { periodId, status: { in: ["APPROVED", "CLOSED"] } },
        data: {
          status: "PENDING_VERIFICATION",
          snapshotRevenue: null,
          snapshotPercent: null,
          snapshotBonus: null,
          approvedAt: null,
          approvedBy: null,
        },
      });
      await tx.sellerBonusPeriod.update({
        where: { id: periodId },
        data: {
          status: "PENDING_VERIFICATION",
          approvedAt: null,
          approvedBy: null,
          closedAt: null,
        },
      });
      await recalculateRecaps(tx, periodId);
      return { success: true as const, id: periodId };
    });

    if (!result.success) return result;

    await logAudit({
      userId: user.id,
      action: "REOPEN",
      module: "seller",
      recordId: periodId,
      after: { status: "PENDING_VERIFICATION" },
    });
    revalidateSellerPaths();
    return ok({ id: periodId }, "Periode dibuka kembali untuk koreksi resmi.");
  } catch (err) {
    console.error("[seller:reopen]", err);
    return fail("GENERIC", GENERIC_ERROR_MESSAGE);
  }
}

export async function closePeriod(
  periodId: string,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = periodIdSchema.safeParse({ periodId });
  if (!parsed.success) return fail("VALIDATION_ERROR", "Periode tidak valid.");

  try {
    const user = await requirePermission(P.SELLER_BONUS_APPROVE);

    const result = await prisma.$transaction(async (tx) => {
      const period = await tx.sellerBonusPeriod.findUnique({ where: { id: periodId } });
      if (!period) return fail("NOT_FOUND", "Periode tidak ditemukan.");
      if (period.status !== "APPROVED") {
        return fail("INVALID_STATUS", "Periode harus disahkan sebelum ditutup.");
      }

      const unfinished = await tx.sellerBonusRecap.count({
        where: { periodId, status: { in: ["DRAFT", "PENDING_VERIFICATION"] } },
      });
      if (unfinished > 0) {
        return fail("INVALID_STATUS", "Masih ada rekap yang belum disahkan.");
      }

      await tx.sellerBonusRecap.updateMany({
        where: { periodId, status: "APPROVED" },
        data: { status: "CLOSED" },
      });
      await tx.sellerBonusPeriod.update({
        where: { id: periodId },
        data: { status: "CLOSED", closedAt: new Date() },
      });
      return { success: true as const, id: periodId };
    });

    if (!result.success) return result;

    await logAudit({
      userId: user.id,
      action: "CLOSE",
      module: "seller",
      recordId: periodId,
      after: { status: "CLOSED" },
    });
    revalidateSellerPaths();
    return ok({ id: periodId }, "Periode bonus ditutup.");
  } catch (err) {
    console.error("[seller:close]", err);
    return fail("GENERIC", GENERIC_ERROR_MESSAGE);
  }
}

const paySchema = z.object({
  recapId: z.string().min(1),
  paymentNote: z.string().trim().max(255).optional().default(""),
});

export async function paySellerBonus(
  input: z.infer<typeof paySchema>,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = paySchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const data = parsed.data;

  try {
    const user = await requirePermission(P.SELLER_BONUS_APPROVE);

    const recap = await prisma.sellerBonusRecap.findUnique({
      where: { id: data.recapId },
      select: { id: true, status: true, bonusAmount: true, sellerId: true },
    });
    if (!recap) return fail("NOT_FOUND", "Rekap bonus tidak ditemukan.");
    if (recap.status !== "APPROVED") {
      return fail(
        "INVALID_STATUS",
        "Hanya bonus yang sudah disahkan yang dapat dibayar.",
      );
    }

    await prisma.sellerBonusRecap.update({
      where: { id: recap.id },
      data: {
        status: "PAID",
        paidAt: new Date(),
        paymentNote: data.paymentNote || null,
      },
    });

    await logAudit({
      userId: user.id,
      action: "PAY",
      module: "seller",
      recordId: recap.id,
      before: { status: "APPROVED" },
      after: { status: "PAID", bonusAmount: Number(recap.bonusAmount) },
    });

    revalidateSellerPaths();
    return ok({ id: recap.id }, "Bonus seller ditandai sudah dibayar.");
  } catch (err) {
    console.error("[seller:pay]", err);
    return fail("GENERIC", GENERIC_ERROR_MESSAGE);
  }
}

export async function recalculateSellerBonus(
  periodId: string,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = periodIdSchema.safeParse({ periodId });
  if (!parsed.success) return fail("VALIDATION_ERROR", "Periode tidak valid.");

  try {
    const user = await requirePermission(P.SELLER_BONUS_MANAGE);
    await prisma.$transaction(async (tx) => {
      await recalculateRecaps(tx, periodId);
    });

    await logAudit({
      userId: user.id,
      action: "RECALCULATE",
      module: "seller",
      recordId: periodId,
      after: { status: "RECALCULATED" },
    });
    revalidateSellerPaths();
    return ok({ id: periodId }, "Rekap bonus dihitung ulang.");
  } catch (err) {
    console.error("[seller:recalculate]", err);
    return fail("GENERIC", GENERIC_ERROR_MESSAGE);
  }
}
