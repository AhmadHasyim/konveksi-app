"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/prisma";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { logAudit } from "@/lib/audit/log";
import { alokasiSelisih } from "@/features/produksi/core";
import { ok, fail, type ActionResponse } from "@/types/response";

// ---------------------------------------------------------------------------
// Pengeluaran bahan baku (sheet BAHAN)
// ---------------------------------------------------------------------------

function fieldErrors(error: z.ZodError): Record<string, string[]> {
  return error.flatten().fieldErrors as Record<string, string[]>;
}

const usageSchema = z.object({
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal wajib diisi"),
  teamId: z.string().min(1, "Tim wajib dipilih"),
  fabricId: z.string().min(1, "Bahan wajib dipilih"),
  colorId: z.string().min(1, "Warna wajib dipilih"),
  roll: z.number().int().min(0).max(9_999),
  qty: z.number().int().min(1, "Jumlah harus lebih dari 0").max(1_000_000),
  note: z.string().trim().max(255).optional().default(""),
});

/**
 * Catat pengeluaran bahan: tulis MaterialUsage + kurangi FabricStock.
 * Guard stok cukup dilakukan di database (updateMany bersyarat) supaya aman
 * saat dua user menulis bersamaan. Bahan baku tidak punya baris `stocks`
 * (stocks = barang jadi), jadi StockMovement PRODUCTION_OUT tidak ditulis.
 */
export async function createMaterialUsage(input: unknown): Promise<ActionResponse<{ id: string }>> {
  const parsed = usageSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Periksa kembali isian form.", fieldErrors(parsed.error));
  }
  const data = parsed.data;

  try {
    await requirePermission(P.PRODUCTION_MANAGE);

    const date = new Date(`${data.date}T00:00:00`);

    const id = await prisma.$transaction(async (tx) => {
      const dec = await tx.fabricStock.updateMany({
        where: { fabricId: data.fabricId, colorId: data.colorId, qty: { gte: data.qty } },
        data: { qty: { decrement: data.qty } },
      });
      if (dec.count === 0) throw new Error("STOCK_GUARD");

      const usage = await tx.materialUsage.create({
        data: {
          date,
          teamId: data.teamId,
          fabricId: data.fabricId,
          colorId: data.colorId,
          roll: data.roll,
          qty: data.qty,
          note: data.note || null,
        },
      });
      return usage.id;
    });

    revalidatePath("/produksi/pengeluaran-bahan");
    return ok({ id }, "Pengeluaran bahan tercatat.");
  } catch (error) {
    if (error instanceof Error && error.message === "STOCK_GUARD") {
      const stock = await prisma.fabricStock.findUnique({
        where: { fabricId_colorId: { fabricId: data.fabricId, colorId: data.colorId } },
        select: { qty: true },
      });
      return fail(
        "INSUFFICIENT_STOCK",
        stock
          ? `Stok kurang — tersisa ${Number(stock.qty)}.`
          : "Stok bahan ini belum tercatat. Tambah stok dulu di modul Persediaan.",
        { qty: ["Stok tidak cukup"] },
      );
    }
    console.error("[produksi/createMaterialUsage]", error);
    return fail("SERVER_ERROR", "Gagal menyimpan pengeluaran bahan. Coba lagi.");
  }
}

// ---------------------------------------------------------------------------
// Stok masuk bahan dari supplier (pembelian) — alur Tahap 0
// ---------------------------------------------------------------------------

const purchaseSchema = z.object({
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal wajib diisi"),
  supplierId: z.string().min(1, "Supplier wajib dipilih"),
  fabricId: z.string().min(1, "Bahan wajib dipilih"),
  colorId: z.string().min(1, "Warna wajib dipilih"),
  entityId: z.string().min(1, "Entitas kas wajib dipilih"),
  qty: z.number().min(0.01, "Jumlah harus lebih dari 0").max(1_000_000),
  unitPrice: z.number().int().min(0).max(1_000_000_000),
  note: z.string().trim().max(255).optional().default(""),
});

/**
 * Catat stok masuk bahan: tulis MaterialPurchase + tambah FabricStock,
 * lalu otomatis catat kas keluar (CashTransaction OUT / MATERIAL) karena
 * pembelian supplier dibayar tunai. Semua dalam satu transaksi.
 */
export async function createMaterialPurchase(
  input: unknown,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = purchaseSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Periksa kembali isian form.", fieldErrors(parsed.error));
  }
  const data = parsed.data;

  try {
    await requirePermission(P.PRODUCTION_MANAGE);

    const date = new Date(`${data.date}T00:00:00`);
    const qty = Math.round(data.qty * 100) / 100;
    const total = Math.round(qty * data.unitPrice);

    const id = await prisma.$transaction(async (tx) => {
      const [supplier, fabric, color, entity] = await Promise.all([
        tx.supplier.findUnique({ where: { id: data.supplierId }, select: { name: true } }),
        tx.fabric.findUnique({ where: { id: data.fabricId }, select: { code: true, name: true } }),
        tx.color.findUnique({ where: { id: data.colorId }, select: { name: true } }),
        tx.entity.findUnique({ where: { id: data.entityId }, select: { id: true } }),
      ]);
      if (!supplier || !fabric || !color) throw new Error("REF_INVALID");
      if (!entity) throw new Error("ENTITY_INVALID");

      const purchase = await tx.materialPurchase.create({
        data: {
          date,
          supplierId: data.supplierId,
          fabricId: data.fabricId,
          colorId: data.colorId,
          entityId: data.entityId,
          qty,
          unitPrice: data.unitPrice,
          total,
          note: data.note || null,
        },
      });

      await tx.fabricStock.upsert({
        where: { fabricId_colorId: { fabricId: data.fabricId, colorId: data.colorId } },
        create: { fabricId: data.fabricId, colorId: data.colorId, qty },
        update: { qty: { increment: qty } },
      });

      if (total > 0) {
        const cash = await tx.cashTransaction.create({
          data: {
            entityId: data.entityId,
            date,
            description: `Pembelian ${fabric.name} ${color.name} - ${supplier.name}`,
            type: "OUT",
            category: "MATERIAL",
            amount: total,
            receiptNo: data.note || null,
            refType: "MATERIAL_PURCHASE",
            refId: purchase.id,
            source: "AUTO",
          },
        });
        await tx.materialPurchase.update({
          where: { id: purchase.id },
          data: { cashTransactionId: cash.id },
        });
      }

      return purchase.id;
    });

    revalidatePath("/produksi/stok-masuk-bahan");
    revalidatePath("/owner/kas");
    revalidatePath("/owner/laporan-keuangan");
    return ok({ id }, "Stok masuk tercatat + kas keluar otomatis.");
  } catch (error) {
    console.error("[produksi/createMaterialPurchase]", error);
    if (error instanceof Error && error.message === "ENTITY_INVALID") {
      return fail("VALIDATION", "Entitas kas tidak valid.", { entityId: ["Pilih entitas yang valid."] });
    }
    if (error instanceof Error && error.message === "REF_INVALID") {
      return fail("VALIDATION", "Supplier/bahan/warna tidak ditemukan.");
    }
    return fail("SERVER_ERROR", "Gagal menyimpan stok masuk. Coba lagi.");
  }
}

// ---------------------------------------------------------------------------
// Cutting, pengambilan jahit, dan setor — inti alur bahan → barang jadi
// ---------------------------------------------------------------------------

const itemSchema = z.object({
  sizeId: z.string().min(1, "Ukuran wajib dipilih"),
  qty: z.number().int().min(0).max(99_999),
});

/**
 * userId yang valid di tabel users — token uji/mock bisa membawa id sintetis
 * (mis. "forge-user") yang melanggar FK audit_logs/stock_movements.
 */
async function resolveUserId(id: string | null | undefined): Promise<string | null> {
  if (!id) return null;
  const u = await prisma.user.findUnique({ where: { id }, select: { id: true } });
  return u?.id ?? null;
}

/** Cek semua ukuran berlaku untuk produk (ProductSize). Pesan null = aman. */
async function checkSizes(
  productId: string,
  items: { sizeId: string }[],
): Promise<string | null> {
  const rows = await prisma.productSize.findMany({
    where: { productId },
    select: { sizeId: true },
  });
  const valid = new Set(rows.map((r) => r.sizeId));
  return items.some((i) => !valid.has(i.sizeId))
    ? "Ada ukuran yang tidak berlaku untuk produk ini."
    : null;
}

const cuttingSchema = z.object({
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal wajib diisi"),
  teamId: z.string().min(1, "Tim cutting wajib dipilih"),
  productId: z.string().min(1, "Produk wajib dipilih"),
  colorId: z.string().min(1, "Warna wajib dipilih"),
  roll: z.number().int().min(0).max(9_999),
  surplus: z.number().int().min(0).max(99_999),
  note: z.string().trim().max(255).optional().default(""),
  items: z.array(itemSchema).min(1, "Isi qty minimal satu ukuran"),
});

/**
 * Transaksi cutting: potongan per ukuran masuk CuttingItem.
 * TIDAK menyentuh stok barang jadi — potongan masih semi jadi;
 * bahan sudah tercatat turun lewat Pengeluaran Bahan (PRODUCTION_OUT).
 */
export async function createCutting(input: unknown): Promise<ActionResponse<{ id: string }>> {
  try {
    const user = await requirePermission(P.PRODUCTION_MANAGE);
    const userId = await resolveUserId(user.id);
    const v = cuttingSchema.safeParse(input);
    if (!v.success) return fail("VALIDATION", "Input cutting tidak valid.", fieldErrors(v.error));
    const data = v.data;
    const items = data.items.filter((i) => i.qty > 0);
    if (items.length === 0)
      return fail("VALIDATION", "Isi qty minimal satu ukuran.", { items: ["Qty semua ukuran masih 0."] });
    const sizeErr = await checkSizes(data.productId, items);
    if (sizeErr) return fail("VALIDATION", sizeErr, { productId: [sizeErr] });

    // Cutting hanya boleh dicatat bila bahan untuk warna tsb masih ada.
    // (Bahan dipakai per warna; stok bahan dikelola di Stok Masuk / Pengeluaran Bahan.)
    const [color, fabricStock] = await Promise.all([
      prisma.color.findUnique({ where: { id: data.colorId }, select: { name: true } }),
      prisma.fabricStock.findFirst({
        where: { colorId: data.colorId, qty: { gt: 0 } },
        select: { id: true },
      }),
    ]);
    if (!color) return fail("VALIDATION", "Warna tidak ditemukan.", { colorId: ["Pilih warna yang valid."] });
    if (!fabricStock) {
      const message = `Stok bahan warna ${color.name} kosong. Catat stok masuk bahan dulu sebelum cutting.`;
      return fail("INSUFFICIENT_STOCK", message, { colorId: [message] });
    }

    const cutting = await prisma.cutting.create({
      data: {
        date: new Date(`${data.date}T00:00:00`),
        teamId: data.teamId,
        productId: data.productId,
        colorId: data.colorId,
        roll: data.roll,
        surplus: data.surplus,
        note: data.note || null,
        items: { create: items },
      },
    });
    const id = cutting.id;

    await logAudit({
      userId,
      action: "CREATE",
      module: "produksi",
      recordId: id,
      after: { jenis: "CUTTING", total: items.reduce((s, i) => s + i.qty, 0) },
    });
    revalidatePath("/produksi/hasil");
    revalidatePath("/produksi");
    return ok({ id }, "Transaksi cutting tersimpan.");
  } catch (error) {
    console.error("[produksi/createCutting]", error);
    return fail("SERVER_ERROR", "Gagal menyimpan cutting. Coba lagi.");
  }
}

const sewingSchema = z.object({
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal wajib diisi"),
  productId: z.string().min(1, "Produk wajib dipilih"),
  colorId: z.string().min(1, "Warna wajib dipilih"),
  sewistId: z.string().min(1, "Penjahit wajib dipilih"),
  cuttingId: z.string().min(1, "Batch cutting wajib dipilih"),
  stage: z.enum(["SEWIST", "BUTTONING"]).default("SEWIST"),
  suratJalan: z.string().trim().max(60).optional().default(""),
  note: z.string().trim().max(255).optional().default(""),
  items: z.array(itemSchema).min(1, "Isi qty minimal satu ukuran"),
});

/**
 * Pengambilan barang — 3 aktor produksi: cutting (createCutting), penjahit & kancing (ini).
 * - stage SEWIST  (penjahit): ambil potongan, stok BELUM tersentuh — nanti naik saat setor.
 * - stage BUTTONING (kancing): ambil dari gudang barang jadi → stok KELUAR (PRODUCTION_OUT);
 *   stok masuk lagi saat setor. Guard cukup pakai updateMany bersyarat (aman race).
 */
export async function createSewing(input: unknown): Promise<ActionResponse<{ id: string }>> {
  try {
    const user = await requirePermission(P.PRODUCTION_MANAGE);
    const userId = await resolveUserId(user.id);
    const v = sewingSchema.safeParse(input);
    if (!v.success) return fail("VALIDATION", "Input pengambilan tidak valid.", fieldErrors(v.error));
    const data = v.data;
    const items = data.items.filter((i) => i.qty > 0);
    if (items.length === 0)
      return fail("VALIDATION", "Isi qty minimal satu ukuran.", { items: ["Qty semua ukuran masih 0."] });

    const [sizeErr, sewist, cutting] = await Promise.all([
      checkSizes(data.productId, items),
      prisma.employee.findFirst({ where: { id: data.sewistId, isActive: true }, select: { id: true } }),
      prisma.cutting.findFirst({
        where: { id: data.cuttingId, productId: data.productId, colorId: data.colorId },
        select: { id: true },
      }),
    ]);
    if (sizeErr) return fail("VALIDATION", sizeErr, { productId: [sizeErr] });
    if (!sewist) return fail("VALIDATION", "Penjahit tidak ditemukan/nonaktif.", { sewistId: ["Pilih penjahit aktif."] });
    if (!cutting)
      return fail("VALIDATION", "Batch cutting tidak ditemukan atau tidak cocok dengan produk/warna.", {
        cuttingId: ["Pilih batch cutting yang sesuai produk & warna."],
      });

    // Penjahit hanya boleh mengambil sisa potongan batch ini per ukuran.
    if (data.stage === "SEWIST") {
      const [cutItems, takenItems] = await Promise.all([
        prisma.cuttingItem.findMany({
          where: { cuttingId: data.cuttingId },
          select: { sizeId: true, qty: true, size: { select: { code: true } } },
        }),
        prisma.sewingItem.findMany({
          where: { sewing: { is: { cuttingId: data.cuttingId, stage: "SEWIST" } } },
          select: { sizeId: true, qty: true },
        }),
      ]);
      const cut = new Map(cutItems.map((i) => [i.sizeId, i.qty]));
      const code = new Map(cutItems.map((i) => [i.sizeId, i.size.code]));
      const taken = new Map<string, number>();
      for (const i of takenItems) taken.set(i.sizeId, (taken.get(i.sizeId) ?? 0) + i.qty);
      const merged = new Map<string, number>();
      for (const i of items) merged.set(i.sizeId, (merged.get(i.sizeId) ?? 0) + i.qty);

      for (const [sizeId, qty] of merged) {
        const remaining = Math.max(0, (cut.get(sizeId) ?? 0) - (taken.get(sizeId) ?? 0));
        if (qty > remaining) {
          const label = code.get(sizeId) ?? sizeId;
          const message = `Qty ukuran ${label} melebihi sisa potongan (sisa ${remaining} pcs).`;
          return fail("VALIDATION", message, { items: [message] });
        }
      }
    }

    const sewing = await prisma.sewing.create({
      data: {
        date: new Date(`${data.date}T00:00:00`),
        stage: data.stage,
        productId: data.productId,
        colorId: data.colorId,
        sewistId: data.sewistId,
        cuttingId: data.cuttingId,
        suratJalan: data.suratJalan || null,
        note: data.note || null,
        items: { create: items },
      },
    });
    const id = sewing.id;

    // Tahap kancing: barang diambil dari gudang → kurangi stok + mutasi PRODUCTION_OUT.
    if (data.stage === "BUTTONING") {
      for (const it of items) {
        const stock = await prisma.stock.findFirst({
          where: {
            productId: data.productId,
            colorId: { equals: data.colorId },
            sizeId: { equals: it.sizeId },
          },
        });
        if (!stock) {
          throw new Error(
            `Stok kurang untuk tahap kancing: tidak ada baris stok (produk/warna/ukuran yang dipilih).`,
          );
        }
        const upd = await prisma.stock.updateMany({
          where: { id: stock.id, qty: { gte: it.qty } },
          data: { qty: { decrement: it.qty } },
        });
        if (upd.count === 0) {
          throw new Error(`Stok kurang untuk tahap kancing (butuh ${it.qty}, tersedia ${stock.qty}).`);
        }
        await prisma.stockMovement.create({
          data: {
            stockId: stock.id,
            type: "PRODUCTION_OUT",
            qty: it.qty,
            refType: "PRODUCTION",
            refId: id,
            userId,
            note: `Ambil kancing · ${data.note || "tanpa catatan"}`,
          },
        });
      }
    }

    await logAudit({
      userId,
      action: "CREATE",
      module: "produksi",
      recordId: id,
      after: {
        jenis: data.stage === "BUTTONING" ? "AMBIL_KANCING" : "AMBIL",
        total: items.reduce((s, i) => s + i.qty, 0),
      },
    });
    revalidatePath("/produksi/hasil");
    revalidatePath("/produksi");
    revalidatePath("/stok/barang-jadi/mutasi");
    return ok(
      { id },
      data.stage === "BUTTONING"
        ? "Pengambilan kancing tercatat — stok keluar gudang."
        : "Pengambilan tercatat — barang di tangan penjahit.",
    );
  } catch (error) {
    console.error("[produksi/createSewing]", error);
    const msg = error instanceof Error ? error.message : "";
    // Stok kurang saat tahap kancing — pesan spesifik boleh tampil ke user.
    if (msg.includes("Stok kurang")) return fail("STOCK_SHORT", msg);
    return fail("SERVER_ERROR", "Gagal menyimpan pengambilan. Coba lagi.");
  }
}

const setorSchema = z.object({
  id: z.string().min(1),
  setorQty: z.number().int().min(0).max(99_999),
  setorDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal setor wajib diisi"),
  setorNote: z.string().trim().max(255).optional().default(""),
});

/**
 * Setor pengembalian: hitung selisih otomatis (diberikan − disetor),
 * stok barang jadi naik per ukuran (PRODUCTION_IN + StockMovement).
 * Selisih dipotong dari ukuran terbesar agar total stok = total disetor.
 */
export async function setorSewing(input: unknown): Promise<ActionResponse<{ masuk: number; selisih: number }>> {
  try {
    const user = await requirePermission(P.PRODUCTION_MANAGE);
    const userId = await resolveUserId(user.id);
    const v = setorSchema.safeParse(input);
    if (!v.success) return fail("VALIDATION", "Input setor tidak valid.", fieldErrors(v.error));
    const { id, setorQty, setorDate, setorNote } = v.data;

    const result = await prisma.$transaction(async (tx) => {
      const sewing = await tx.sewing.findUnique({
        where: { id },
        include: {
          items: true,
          sewist: { select: { name: true } },
          product: { select: { code: true, name: true } },
        },
      });
      if (!sewing) throw new Error("Transaksi jahit tidak ditemukan.");
      if (sewing.setorQty !== null)
        throw new Error(`Sudah pernah disetor (${sewing.setorQty} pcs) — tidak bisa setor ulang.`);
      const total = sewing.items.reduce((s, i) => s + i.qty, 0);
      if (setorQty > total)
        throw new Error(`Disetor melebihi jumlah diberikan (${total} pcs).`);

      const selisih = total - setorQty;
      const alloc = alokasiSelisih(sewing.items, selisih);

      await tx.sewing.update({
        where: { id },
        data: { setorQty, setorDate: new Date(`${setorDate}T00:00:00`), setorNote: setorNote || null },
      });

      let masuk = 0;
      for (const it of sewing.items) {
        const qty = alloc.get(it.sizeId) ?? 0;
        if (qty <= 0) continue;
        const stock = await tx.stock.findFirst({
          where: {
            productId: sewing.productId,
            colorId: { equals: sewing.colorId },
            sizeId: { equals: it.sizeId },
          },
        });
        const stockId = stock
          ? (await tx.stock.update({ where: { id: stock.id }, data: { qty: { increment: qty } } })).id
          : (await tx.stock.create({ data: { productId: sewing.productId, colorId: sewing.colorId, sizeId: it.sizeId, qty } })).id;
        await tx.stockMovement.create({
          data: {
            stockId,
            type: "PRODUCTION_IN",
            qty,
            refType: "PRODUCTION",
            refId: sewing.id,
            userId,
            note: `Setor jahit ${sewing.sewist.name} · ${sewing.product.code} · selisih ${selisih}`,
          },
        });
        masuk += qty;
      }
      return { masuk, selisih };
    });

    await logAudit({
      userId,
      action: "CREATE",
      module: "produksi",
      recordId: id,
      after: { jenis: "SETOR", setorQty, selisih: result.selisih },
    });
    revalidatePath("/produksi/hasil");
    revalidatePath("/produksi");
    revalidatePath("/stok/barang-jadi/mutasi");
    return ok(result, `Setor tercatat — ${result.masuk} pcs masuk gudang${result.selisih > 0 ? `, selisih ${result.selisih}` : ""}.`);
  } catch (error) {
    console.error("[produksi/setorSewing]", error);
    const msg = error instanceof Error ? error.message : "";
    // Pesan validasi transaksi (sudah setor / melebihi) boleh tampil ke user.
    if (msg.includes("setor")) return fail("VALIDATION", msg);
    return fail("SERVER_ERROR", "Gagal menyimpan setor. Coba lagi.");
  }
}

