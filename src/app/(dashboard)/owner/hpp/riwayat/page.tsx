import type { Metadata } from "next";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { getHppHistoryRows, getSaleMarginRows } from "@/features/finance/hpp-queries";
import { HppHistoryView } from "@/features/finance/components/hpp-history-view";
import { SaleMarginView } from "@/features/finance/components/sale-margin-view";

export const metadata: Metadata = { title: "Riwayat HPP" };

export default async function HppHistoryPage() {
  await requirePermission(P.HPP_VIEW);
  const [rows, sales] = await Promise.all([getHppHistoryRows(), getSaleMarginRows()]);

  return (
    <PageContainer>
      <PageHeader
        title="Riwayat HPP"
        description="Perubahan harga bahan dan biaya produksi dari waktu ke waktu, serta histori penjualan dengan HPP & laba per transaksi."
      />

      <div className="space-y-6">
        <SaleMarginView rows={sales} />

        <HppHistoryView
          rows={rows.map((r) => ({
            ...r,
            createdAt: r.createdAt.toISOString(),
          }))}
        />
      </div>
    </PageContainer>
  );
}
