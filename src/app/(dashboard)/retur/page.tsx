import type { Metadata } from "next";
import { prisma } from "@/lib/db/prisma";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { requirePermission, hasPermission, requireUser } from "@/lib/permissions";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { ReturView, type ReturnRow, type EligibleOrder, type EligibleSale } from "@/features/retur/components/retur-view";

export const metadata: Metadata = { title: "Retur" };

export default async function ReturPage() {
  await requirePermission(P.SALES_VIEW);
  const user = await requireUser();

  const [returns, eligible, sales] = await Promise.all([
    prisma.return.findMany({
      orderBy: { date: "desc" },
      take: 200,
      include: {
        order: { select: { orderNumber: true, channel: true } },
        saleTransaction: { select: { number: true, channel: true } },
        user: { select: { username: true } },
        items: {
          include: {
            orderItem: { include: { product: { select: { code: true, name: true } } } },
            saleTransactionItem: {
              include: { product: { select: { code: true, name: true } } },
            },
          },
        },
      },
    }),
    prisma.salesOrder.findMany({
      where: { status: { in: ["SHIPPED", "COMPLETED", "RETURNED"] } },
      orderBy: { date: "desc" },
      take: 50,
      include: {
        shipment: { include: { items: true } },
        items: { include: { product: { select: { code: true, name: true } } } },
      },
    }),
    prisma.saleTransaction.findMany({
      where: { status: "COMPLETED" },
      orderBy: { date: "desc" },
      take: 50,
      include: {
        items: {
          include: {
            product: { select: { code: true, name: true } },
            returnItems: { select: { qty: true } },
          },
        },
      },
    }),
  ]);

  const rows: ReturnRow[] = returns.map((r) => {
    const isSale = r.saleTransaction !== null;
    const productOf = (i: { orderItem?: { product: { code: string; name: string } } | null; saleTransactionItem?: { product: { code: string; name: string } } | null }) =>
      isSale
        ? `${i.saleTransactionItem?.product.code ?? "?"} · ${i.saleTransactionItem?.product.name ?? "?"}`
        : `${i.orderItem?.product.code ?? "?"} · ${i.orderItem?.product.name ?? "?"}`;
    return {
      id: r.id,
      source: isSale ? "SALE" : "ORDER",
      refId: r.orderId ?? r.saleTransactionId ?? "",
      date: r.date.toISOString(),
      refNumber: isSale ? r.saleTransaction!.number : r.order!.orderNumber,
      channel: (isSale ? r.saleTransaction!.channel : r.order!.channel) ?? null,
      operator: r.user?.username ?? null,
      note: r.note,
      items: r.items.map((i) => ({
        product: productOf(i),
        qty: i.qty,
        restock: i.restock,
      })),
      totalQty: r.items.reduce((s, i) => s + i.qty, 0),
      restockQty: r.items.filter((i) => i.restock).reduce((s, i) => s + i.qty, 0),
    };
  });

  const eligibleRows: EligibleOrder[] = eligible.map((o) => {
    const shippedQty = new Map(o.shipment?.items.map((i) => [i.orderItemId, i.qty]) ?? []);
    return {
      id: o.id,
      orderNumber: o.orderNumber,
      channel: o.channel,
      items: o.items
        .filter((i) => (shippedQty.get(i.id) ?? 0) > 0)
        .map((i) => ({
          orderItemId: i.id,
          product: `${i.product.code} · ${i.product.name}`,
          shippedQty: shippedQty.get(i.id) ?? 0,
        })),
    };
  });

  const saleRows: EligibleSale[] = sales.map((s) => ({
    id: s.id,
    number: s.number,
    channel: s.channel,
    date: s.date.toISOString(),
    items: s.items
      .map((i) => ({
        saleTransactionItemId: i.id,
        product: `${i.product.code} · ${i.product.name}`,
        soldQty: i.qty,
        returnedQty: i.returnItems.reduce((sum, r) => sum + r.qty, 0),
      }))
      .filter((i) => i.soldQty - i.returnedQty > 0),
  }));

  return (
    <PageContainer>
      <PageHeader
        title="Retur"
        description="Penerimaan barang retur dari order marketplace atau transaksi penjualan. Stok hanya naik untuk item yang ditandai layak jual."
      />
      <ReturView
        rows={rows}
        eligible={eligibleRows}
        eligibleSales={saleRows}
        canManage={hasPermission(user, P.INVENTORY_MANAGE)}
      />
    </PageContainer>
  );
}
