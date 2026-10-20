import type { Metadata } from "next";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { getHppHistoryRows } from "@/features/finance/hpp-queries";
import { HppHistoryView } from "@/features/finance/components/hpp-history-view";

export const metadata: Metadata = { title: "Riwayat HPP" };

export default async function HppHistoryPage() {
  await requirePermission(P.HPP_VIEW);
  const rows = await getHppHistoryRows();

  return (
    <PageContainer>
      <PageHeader
        title="Riwayat HPP"
        description="Perubahan harga bahan dan biaya produksi dari waktu ke waktu. Setiap penyimpanan komponen membuat snapshot baru."
      />

      <HppHistoryView
        rows={rows.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        }))}
      />
    </PageContainer>
  );
}
