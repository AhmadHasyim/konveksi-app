import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { requirePermission, hasPermission } from "@/lib/permissions";
import { getSaleTransactions, getSaleProductOptions } from "@/features/penjualan/queries";
import { TransaksiView } from "@/features/penjualan/components/transaksi-view";

export const metadata: Metadata = { title: "Transaksi Penjualan" };

export default async function TransaksiPenjualanPage() {
  const user = await requirePermission(P.SALES_VIEW);

  const [sales, ops] = await Promise.all([getSaleTransactions(), getSaleProductOptions()]);

  return (
    <PageContainer>
      <PageHeader
        title="Penjualan Barang Jadi"
        description="Input penjualan langsung (multi-item) — stok gudang otomatis berkurang saat disimpan, diperiksa dulu sebelum transaksi divalidasi. Salah? Batalkan, stok kembali lewat transaksi pembalik."
      />
      <TransaksiView
        rows={sales.rows}
        ops={ops}
        canCreate={hasPermission(user, P.SALES_CREATE)}
        canCancel={hasPermission(user, P.SALES_UPDATE)}
      />
    </PageContainer>
  );
}
