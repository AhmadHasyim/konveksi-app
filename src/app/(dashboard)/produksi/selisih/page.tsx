import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { PERMISSION_CODES } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { getSelisihReport } from "@/features/produksi/queries";
import { SelisihView } from "@/features/produksi/components/selisih-view";

export const metadata: Metadata = { title: "Selisih Produksi" };

export default async function SelisihProduksiPage() {
  await requirePermission(PERMISSION_CODES.PRODUCTION_VIEW);

  const report = await getSelisihReport();

  return (
    <PageContainer>
      <PageHeader
        title="Selisih Produksi"
        description="Rekap cutting, pengeluaran & pengembalian per penjahit — Diberikan − Kembali = Selisih, plus selisih potongan per ukuran. Semua angka dihitung dari transaksi, bukan input manual."
      />
      <SelisihView
        perSewist={report.perSewist}
        rows={report.rows}
        perSize={report.perSize}
        totalGiven={report.totalGiven}
        totalSetor={report.totalSetor}
        totalSelisih={report.totalSelisih}
      />
    </PageContainer>
  );
}
