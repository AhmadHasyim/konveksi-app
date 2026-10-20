import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { PERMISSION_CODES } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { getMonitoringStok } from "@/features/persediaan/queries";
import { MonitoringView } from "@/features/persediaan/components/monitoring-view";

export const metadata: Metadata = { title: "Monitoring Stok" };

export default async function PersediaanPage() {
  await requirePermission(PERMISSION_CODES.INVENTORY_VIEW);
  const data = await getMonitoringStok();

  return (
    <PageContainer>
      <PageHeader
        title="Monitoring Stok"
        description="Tiga jenis stok dalam satu layar: barang jadi, bahan baku, dan bahan jadi (semi jadi) — semua angka transaksi, tanpa input manual."
      />
      <MonitoringView data={data} />
    </PageContainer>
  );
}
