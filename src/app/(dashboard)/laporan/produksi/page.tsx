import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { PERMISSION_CODES } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { getProduksiReport } from "@/features/produksi/report";
import { ProduksiReportView } from "@/features/produksi/components/produksi-report-view";

export const metadata: Metadata = { title: "Laporan Hasil Produksi" };

function pick(sp: Record<string, string | string[] | undefined>, key: string): string {
  const v = sp[key];
  return typeof v === "string" ? v : "";
}

export default async function LaporanProduksiPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSION_CODES.PRODUCTION_VIEW);

  const sp = await searchParams;
  const query = {
    from: pick(sp, "from"),
    to: pick(sp, "to"),
    stage: pick(sp, "stage"),
    productId: pick(sp, "productId"),
    colorId: pick(sp, "colorId"),
  };

  const { rows, summary, options } = await getProduksiReport(query);

  return (
    <PageContainer>
      <PageHeader
        title="Laporan Hasil Produksi"
        description="Rekap cutting, penjahit, dan kancing — termasuk jumlah disetor, selisih, dan keterangan setor."
      />
      <ProduksiReportView rows={rows} summary={summary} options={options} query={query} />
    </PageContainer>
  );
}
