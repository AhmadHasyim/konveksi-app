import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { PERMISSION_CODES } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/db/prisma";
import { HasilView, type HasilRow, type StockMoveInfo } from "@/features/produksi/components/hasil-view";

export const metadata: Metadata = { title: "Hasil Produksi" };

export default async function HasilProduksiPage() {
  await requirePermission(PERMISSION_CODES.PRODUCTION_VIEW);

  const [cuttings, sewings, teams, employees, products, productSizes, colors, fabricStocks] = await Promise.all([
    prisma.cutting.findMany({
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      include: {
        team: { select: { name: true } },
        product: { select: { code: true, name: true } },
        color: { select: { name: true } },
        items: { select: { qty: true, size: { select: { code: true, label: true } } } },
      },
    }),
    prisma.sewing.findMany({
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      include: {
        product: { select: { code: true, name: true } },
        color: { select: { name: true } },
        sewist: { select: { name: true } },
        items: { select: { qty: true, size: { select: { code: true, label: true } } } },
      },
    }),
    prisma.productionTeam.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.employee.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.product.findMany({
      where: { isActive: true },
      select: { id: true, code: true, name: true },
      orderBy: { code: "asc" },
    }),
    prisma.productSize.findMany({
      select: { productId: true, sizeId: true, sortOrder: true, size: { select: { code: true, label: true } } },
    }),
    prisma.color.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.fabricStock.findMany({
      where: { qty: { gt: 0 } },
      select: {
        colorId: true,
        qty: true,
        fabric: { select: { code: true, name: true, unit: true } },
      },
    }),
  ]);

  // Mutasi stok terkait tiap batch jahit (produksi berulang → PRODUCTION_IN/OUT).
  const moves = await prisma.stockMovement.findMany({
    where: { refType: "PRODUCTION", refId: { in: sewings.map((s) => s.id) } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      type: true,
      qty: true,
      note: true,
      createdAt: true,
      refId: true,
      stock: {
        select: { color: { select: { name: true } }, size: { select: { label: true } } },
      },
    },
  });
  const movesByRef = new Map<string, StockMoveInfo[]>();
  for (const m of moves) {
    if (!m.refId) continue;
    const list = movesByRef.get(m.refId) ?? [];
    list.push({
      id: m.id,
      date: m.createdAt.toISOString(),
      type: m.type,
      qty: m.qty,
      note: m.note,
      colorName: m.stock.color?.name ?? null,
      sizeLabel: m.stock.size?.label ?? null,
    });
    movesByRef.set(m.refId, list);
  }

  // Gabung cutting + jahit dalam satu daftar; urut tanggal naik (A→Z).
  const rows: HasilRow[] = [
    ...cuttings.map<HasilRow>((c) => ({
      id: `C-${c.id}`,
      date: c.date.toISOString(),
      kind: "CUTTING",
      stage: null,
      productId: c.productId,
      colorId: c.colorId,
      cuttingId: c.id,
      productCode: c.product.code,
      productName: c.product.name,
      colorName: c.color.name,
      actor: c.team.name,
      qty: c.items.reduce((sum, i) => sum + i.qty, 0),
      roll: c.roll,
      surplus: c.surplus,
      setorQty: null,
      setorDate: null,
      setorNote: null,
      suratJalan: null,
      note: c.note,
      items: c.items.map((i) => ({ code: i.size.code, label: i.size.label, qty: i.qty })),
    })),
    ...sewings.map<HasilRow>((s) => ({
      id: `S-${s.id}`,
      date: s.date.toISOString(),
      kind: "SEWING",
      stage: s.stage,
      productId: s.productId,
      colorId: s.colorId,
      cuttingId: s.cuttingId,
      productCode: s.product.code,
      productName: s.product.name,
      colorName: s.color.name,
      actor: s.sewist.name,
      qty: s.items.reduce((sum, i) => sum + i.qty, 0),
      roll: null,
      surplus: null,
      setorQty: s.setorQty,
      setorDate: s.setorDate ? s.setorDate.toISOString() : null,
      setorNote: s.setorNote,
      suratJalan: s.suratJalan,
      note: s.note,
      items: s.items.map((i) => ({ code: i.size.code, label: i.size.label, qty: i.qty })),
      stockMoves: movesByRef.get(s.id) ?? [],
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <PageContainer>
      <PageHeader
        title="Hasil Produksi"
        description="Catat cutting, pengambilan penjahit, dan setoran di sini — tiap batch menampilkan sisa potongan per ukuran, pengambilan penjahit tidak bisa melebihi sisa, dan stok naik saat disetor."
      />
      <HasilView
        rows={rows}
        ops={{
          teams,
          employees,
          products,
          cuttings: cuttings.map((c) => ({
            id: c.id,
            productId: c.productId,
            colorId: c.colorId,
            date: c.date.toISOString(),
            teamName: c.team.name,
            colorName: c.color.name,
            qty: c.items.reduce((sum, i) => sum + i.qty, 0),
          })),
          productSizes: productSizes.map((s) => ({
            productId: s.productId,
            sizeId: s.sizeId,
            code: s.size.code,
            label: s.size.label,
            sortOrder: s.sortOrder,
          })),
          colors,
          fabricStocks: fabricStocks.map((s) => ({
            colorId: s.colorId,
            qty: Number(s.qty),
            fabricCode: s.fabric.code,
            fabricName: s.fabric.name,
            unit: s.fabric.unit,
          })),
        }}
      />
    </PageContainer>
  );
}
