"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/prisma";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { logAudit } from "@/lib/audit/log";
import { ok, fail, GENERIC_ERROR_MESSAGE, type ActionResponse } from "@/types/response";
import { recalculateProductHpp, recordManualHppSnapshot } from "./hpp";

const hppSchema = z.object({
  productId: z.string().min(1),
  hpp: z.number().int().min(0).max(100_000_000).nullable(),
});

const hppComponentSchema = z.object({
  id: z.string().min(1).optional(),
  productId: z.string().min(1),
  name: z.string().trim().min(1, "Wajib diisi").max(120),
  type: z.enum(["MATERIAL", "LABOR", "OVERHEAD", "OTHER"]),
  unit: z.string().trim().min(1, "Wajib diisi").max(20),
  qty: z.number().min(0.01, "Minimal 0,01").max(1_000_000),
  unitCost: z.number().int().min(0).max(2_000_000_000),
  note: z.string().trim().max(255).optional().default(""),
});

const HPP_PATHS = [
  "/owner/hpp",
  "/owner/hpp/produk",
  "/owner/hpp/komponen",
  "/owner/hpp/simulasi",
  "/owner/hpp/riwayat",
  "/owner/keuntungan",
  "/owner/margin",
  "/owner/laporan-keuangan",
] as const;

function revalidateHppPaths() {
  for (const path of HPP_PATHS) revalidatePath(path);
}

/**
 * Simpan HPP produk. Data SENSITIF — hanya HPP_MANAGE (OWNER).
 * Nilai null = bersihkan HPP (produk belum punya harga pokok).
 */
export async function updateHpp(
  input: z.infer<typeof hppSchema>,
): Promise<ActionResponse<{ id: string }>> {
  try {
    const user = await requirePermission(P.HPP_MANAGE);
    const data = hppSchema.parse(input);

    const before = await prisma.product.findUnique({
      where: { id: data.productId },
      select: {
        id: true,
        hpp: true,
        name: true,
        basePrice: true,
        _count: { select: { hppComponents: true } },
      },
    });
    if (!before) return fail("NOT_FOUND", "Produk tidak ditemukan.");
    if (before._count.hppComponents > 0) {
      return fail(
        "IN_USE",
        "HPP produk ini dihitung dari komponen biaya. Ubah komponen di menu Komponen Biaya.",
      );
    }

    await prisma.product.update({ where: { id: data.productId }, data: { hpp: data.hpp } });

    if (data.hpp !== null) {
      await recordManualHppSnapshot(
        data.productId,
        user.id,
        data.hpp,
        before.basePrice,
        "Input HPP manual",
      );
    }

    await logAudit({
      userId: user.id,
      action: "HPP",
      module: "finance",
      recordId: data.productId,
      before: { hpp: before.hpp },
      after: { hpp: data.hpp },
    });
    revalidateHppPaths();
    return ok({ id: data.productId }, "HPP tersimpan.");
  } catch (err) {
    console.error("[finance:hpp]", err);
    return fail("GENERIC", GENERIC_ERROR_MESSAGE);
  }
}

/**
 * Simpan komponen biaya HPP (bahan baku / tenaga kerja / overhead).
 * Setelah simpan, HPP produk dihitung ulang: Σ total komponen.
 */
export async function saveHppComponent(
  input: z.infer<typeof hppComponentSchema>,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = hppComponentSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "VALIDATION_ERROR",
      "Periksa kembali isian form.",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  const data = parsed.data;
  try {
    const user = await requirePermission(P.HPP_MANAGE);

    const product = await prisma.product.findUnique({
      where: { id: data.productId },
      select: { id: true, name: true },
    });
    if (!product) return fail("NOT_FOUND", "Produk tidak ditemukan.");

    const total = Math.round(data.qty * data.unitCost);
    if (total > 2_000_000_000) {
      return fail("VALIDATION_ERROR", "Total komponen terlalu besar.", {
        unitCost: ["Total komponen melebihi batas"],
      });
    }

    const payload = {
      productId: data.productId,
      name: data.name,
      type: data.type,
      unit: data.unit,
      qty: data.qty,
      unitCost: data.unitCost,
      total,
      note: data.note || null,
    };

    const before = data.id
      ? await prisma.hppComponent.findUnique({
          where: { id: data.id },
          select: { id: true, name: true, total: true, productId: true },
        })
      : null;

    const component = data.id
      ? await prisma.hppComponent.update({ where: { id: data.id }, data: payload })
      : await prisma.hppComponent.create({ data: payload });

    await recalculateProductHpp(
      data.productId,
      user.id,
      `${data.id ? "Ubah" : "Tambah"} komponen: ${data.name}`,
    );

    if (before && before.productId !== data.productId) {
      await recalculateProductHpp(
        before.productId,
        user.id,
        `Komponen "${before.name}" dipindahkan ke produk lain`,
      );
    }

    await logAudit({
      userId: user.id,
      action: "HPP_COMPONENT",
      module: "finance",
      recordId: component.id,
      before: before ? { name: before.name, total: before.total } : null,
      after: { name: data.name, type: data.type, total },
    });

    revalidateHppPaths();
    return ok(
      { id: component.id },
      data.id ? "Komponen diperbarui & HPP dihitung ulang." : "Komponen ditambahkan & HPP dihitung ulang.",
    );
  } catch (err) {
    console.error("[finance:saveHppComponent]", err);
    return fail("GENERIC", GENERIC_ERROR_MESSAGE);
  }
}

export async function deleteHppComponent(
  id: string,
): Promise<ActionResponse<{ id: string }>> {
  try {
    const user = await requirePermission(P.HPP_MANAGE);

    const before = await prisma.hppComponent.findUnique({
      where: { id },
      select: { id: true, name: true, productId: true, total: true },
    });
    if (!before) return fail("NOT_FOUND", "Komponen tidak ditemukan.");

    await prisma.hppComponent.delete({ where: { id } });
    await recalculateProductHpp(
      before.productId,
      user.id,
      `Hapus komponen: ${before.name}`,
    );

    await logAudit({
      userId: user.id,
      action: "HPP_COMPONENT_DELETE",
      module: "finance",
      recordId: before.id,
      before: { name: before.name, total: before.total },
      after: null,
    });

    revalidateHppPaths();
    return ok({ id }, "Komponen dihapus & HPP dihitung ulang.");
  } catch (err) {
    console.error("[finance:deleteHppComponent]", err);
    return fail("GENERIC", GENERIC_ERROR_MESSAGE);
  }
}
