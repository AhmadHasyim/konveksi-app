"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/prisma";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { logAudit } from "@/lib/audit/log";
import { ok, fail, type ActionResponse } from "@/types/response";
import { mergeSaleItems } from "@/features/penjualan/core";

// ---------------------------------------------------------------------------
// Transaksi Penjualan Barang Jadi
// Transaksi manual admin (tanpa alur order/picking): simpan = stok gudang
// berkurang (SALES_OUT) dalam SATU database transaction; batal = transaksi
// pembalik (SALES_REVERSAL) — riwayat tidak pernah dihapus.
// ---------------------------------------------------------------------------

function fieldErrors(error: z.ZodError): Record<string, string[]> {
  return error.flatten().fieldErrors as Record<string, string[]>;
}

const itemSchema = z.object({
  productId: z.string().min(1, "Produk wajib dipilih"),
  colorId: z.string().optional().default(""),
  sizeId: z.string().optional().default(""),
  qty: z.number().int().min(1, "Jumlah minimal 1 pcs").max(1_000_000),
  unitPrice: z.number().int().min(0).max(2_000_000_000).optional().default(0),
});

const createSchema = z.object({
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal wajib diisi"),
  channel: z.string().optional().default(""),
  note: z.string().trim().max(255).optional().default(""),
  items: z.array(itemSchema).min(1, "Minimal satu item").max(50),
});

/** Resolved user id utk kolom userId (null bila session id tak ada di users). */
async function resolveUserId(): Promise<string | null> {
  try {
    const { getCurrentUser } = await import("@/lib/permissions");
    const u = await getCurrentUser();
    if (!u?.id) return null;
    const db = await prisma.user.findUnique({ where: { id: u.id }, select: { id: true } });
    return db?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Simpan transaksi penjualan: tulis SaleTransaction + items, kurangi Stock
 * per item (updateMany bersyarat = guard stok di database), dan catat
 * StockMovement SALES_OUT. Satu $transaction — bila stok kurang di item
 * manapun seluruh transaksi batal (rollback), riwayat tidak setengah jadi.
 */
export async function createSaleTransaction(
  input: unknown,
): Promise<ActionResponse<{ id: string; number: string; totalQty: number; totalAmount: number }>> {
  try {
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) return fail("VALIDATION", "Periksa isian transaksi", fieldErrors(parsed.error));
    const data = parsed.data;
    await requirePermission(P.SALES_CREATE);

    // Gabung item duplikat (produk+warna+ukuran sama) supaya guard stok benar.
    const items = mergeSaleItems(data.items);

    // Produk/warna/ukuran wajib aktif & ada — batch query (bukan loop).
    const colorIds = [...new Set(items.map((i) => i.colorId).filter(Boolean))];
    const sizeIds = [...new Set(items.map((i) => i.sizeId).filter(Boolean))];
    const [products, colors, sizes] = await Promise.all([
      prisma.product.findMany({
        where: { id: { in: [...new Set(items.map((i) => i.productId))] }, isActive: true },
        select: {
          id: true,
          name: true,
          hpp: true,
          hppComponents: { select: { total: true } },
        },
      }),
      prisma.color.findMany({ where: { id: { in: colorIds } }, select: { id: true, name: true } }),
      prisma.size.findMany({ where: { id: { in: sizeIds } }, select: { id: true, label: true } }),
    ]);
    const productMap = new Map(products.map((p) => [p.id, p.name]));
    // HPP efektif: Σ komponen bila ada, fallback HPP manual. Disimpan sebagai
    // snapshot per item supaya histori laba tidak berubah saat HPP master diubah.
    const hppMap = new Map(
      products.map((p) => [
        p.id,
        p.hppComponents.length > 0
          ? p.hppComponents.reduce((s, c) => s + c.total, 0)
          : p.hpp,
      ]),
    );
    const colorMap = new Map(colors.map((c) => [c.id, c.name]));
    const sizeMap = new Map(sizes.map((s) => [s.id, s.label]));
    const missing = items.find((i) => !productMap.has(i.productId));
    if (missing) return fail("INVALID_PRODUCT", "Produk tidak ditemukan atau tidak aktif");

    const userId = await resolveUserId();
    const day = data.date.replaceAll("-", "");
    const date = new Date(`${data.date}T00:00:00`);
    const label = (i: (typeof items)[number]) =>
      [productMap.get(i.productId), i.colorId ? colorMap.get(i.colorId) ?? "warna?" : null, i.sizeId ? sizeMap.get(i.sizeId) ?? "ukuran?" : null]
        .filter(Boolean)
        .join(" · ");

    // Nomor TRX-YYYYMMDD-NNN: retry bila tabrakan konkurensi (P2002).
    // count() di dalam 1 transaksi tidak melindungi dari 2 request paralel.
    let trx: { id: string; number: string } | null = null;
    for (let attempt = 0; attempt < 5 && !trx; attempt++) {
      try {
        trx = await prisma.$transaction(async (tx) => {
          const last = await tx.saleTransaction.findFirst({
            where: { number: { startsWith: `TRX-${day}` } },
            orderBy: { number: "desc" },
            select: { number: true },
          });
          const lastSeq = last ? Number(last.number.split("-").pop()) : 0;
          const seq = (Number.isFinite(lastSeq) && lastSeq >= 1 ? Math.floor(lastSeq) : 0) + 1;
          const number = `TRX-${day}-${String(seq).padStart(3, "0")}`;

          const created = await tx.saleTransaction.create({
            data: {
              number,
              date,
              channel: (data.channel || null) as never,
              status: "COMPLETED",
              note: data.note || null,
              userId,
              items: {
                create: items.map((i) => ({
                  productId: i.productId,
                  colorId: i.colorId || null,
                  sizeId: i.sizeId || null,
                  qty: i.qty,
                  unitPrice: i.unitPrice ?? 0,
                  hppPerUnit: hppMap.get(i.productId) ?? null,
                  subtotal: (i.unitPrice ?? 0) * i.qty,
                })),
              },
            },
            select: { id: true, number: true },
          });

          for (const it of items) {
            const stock = await tx.stock.findFirst({
              where: { productId: it.productId, colorId: it.colorId || null, sizeId: it.sizeId || null },
            });
            if (!stock) {
              throw new Error(`Stok tidak ada di gudang untuk ${label(it)} — barang belum pernah masuk (catat produksi dulu)`);
            }
            const upd = await tx.stock.updateMany({
              where: { id: stock.id, qty: { gte: it.qty } },
              data: { qty: { decrement: it.qty } },
            });
            if (upd.count === 0) {
              throw new Error(`Stok kurang untuk ${label(it)} — butuh ${it.qty} pcs, tersedia ${stock.qty} pcs`);
            }
            await tx.stockMovement.create({
              data: {
                stockId: stock.id,
                type: "SALES_OUT",
                qty: it.qty,
                refType: "SALE",
                refId: created.id,
                userId,
                note: `Penjualan ${number}`,
              },
            });
          }
          return created;
        });
      } catch (txErr) {
        // Nomor tabrakan (konkurensi) → coba nomor berikutnya.
        // Error stok (Stok ...) jangan di-retry — langsung lempar.
        if ((txErr as { code?: string })?.code === "P2002") continue;
        throw txErr;
      }
    }
    if (!trx) return fail("CONFLICT", "Gagal membuat nomor transaksi unik. Silakan coba lagi.");

    const totalQty = items.reduce((s, i) => s + i.qty, 0);
    const totalAmount = items.reduce((s, i) => s + (i.unitPrice ?? 0) * i.qty, 0);
    await logAudit({ userId, action: "CREATE", module: "penjualan", recordId: trx.number, after: { number: trx.number, totalQty, totalAmount, items: items.length } });
    revalidatePath("/penjualan/transaksi");
    return ok({ id: trx.id, number: trx.number, totalQty, totalAmount });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (msg.startsWith("Stok ")) return fail("STOCK_SHORT", msg);
    if (msg === "Permission ditolak") return fail("FORBIDDEN", "Anda tidak punya akses input penjualan");
    console.error("[penjualan/createSaleTransaction]", error);
    return fail("SERVER_ERROR", "Gagal menyimpan transaksi. Coba lagi.");
  }
}

/**
 * Batalkan transaksi: stok DIKEMBALIKAN lewat transaksi pembalik
 * (SALES_REVERSAL) — baris transaksi & item tidak dihapus, status menjadi
 * CANCELLED agar riwayat tetap terbaca.
 */
export async function cancelSaleTransaction(input: { id: string }): Promise<ActionResponse<{ id: string }>> {
  try {
    const id = String(input?.id ?? "").trim();
    if (!id) return fail("VALIDATION", "Transaksi tidak ditemukan");
    await requirePermission(P.SALES_UPDATE);
    const userId = await resolveUserId();

    const existing = await prisma.saleTransaction.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!existing) return fail("NOT_FOUND", "Transaksi tidak ditemukan");
    if (existing.status === "CANCELLED") return fail("VALIDATION", "Transaksi sudah pernah dibatalkan");

    await prisma.$transaction(async (tx) => {
      await tx.saleTransaction.update({
        where: { id },
        data: { status: "CANCELLED", cancelledAt: new Date() },
      });
      for (const it of existing.items) {
        let stock = await tx.stock.findFirst({
          where: { productId: it.productId, colorId: it.colorId, sizeId: it.sizeId },
        });
        if (!stock) {
          // Baris stok hilang (mis. warna/ukuran sempat diubah) — buat ulang agar pembalik tetap tercatat.
          stock = await tx.stock.create({
            data: { productId: it.productId, colorId: it.colorId, sizeId: it.sizeId, qty: 0 },
          });
        }
        await tx.stock.update({ where: { id: stock.id }, data: { qty: { increment: it.qty } } });
        await tx.stockMovement.create({
          data: {
            stockId: stock.id,
            type: "SALES_REVERSAL",
            qty: it.qty,
            refType: "SALE",
            refId: existing.id,
            userId,
            note: `Pembalik ${existing.number} (dibatalkan)`,
          },
        });
      }
    });

    await logAudit({
      userId,
      action: "CANCEL",
      module: "penjualan",
      recordId: existing.number,
      before: { status: existing.status },
      after: { status: "CANCELLED" },
    });
    revalidatePath("/penjualan/transaksi");
    return ok({ id });
  } catch (error) {
    if (error instanceof Error && error.message === "Permission ditolak") {
      return fail("FORBIDDEN", "Anda tidak punya akses membatalkan penjualan");
    }
    console.error("[penjualan/cancelSaleTransaction]", error);
    return fail("SERVER_ERROR", "Gagal membatalkan transaksi. Coba lagi.");
  }
}
