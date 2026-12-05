import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { PERMISSION_CODES } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { getPurchases } from "@/features/produksi/queries";
import { StokMasukView } from "@/features/produksi/components/stok-masuk-view";

export const metadata: Metadata = { title: "Stok Masuk Bahan" };

export default async function StokMasukBahanPage() {
  await requirePermission(PERMISSION_CODES.PRODUCTION_VIEW);

  const data = await getPurchases();

  return (
    <PageContainer>
      <PageHeader
        title="Stok Masuk Bahan"
        description="Pembelian bahan dari supplier — setiap transaksi menambah stok bahan (per warna) dan otomatis mencatat kas keluar di menu Kas."
      />
      <StokMasukView
        rows={data.rows}
        suppliers={data.suppliers}
        fabrics={data.fabrics}
        colors={data.colors}
        stocks={data.stocks}
        entities={data.entities}
      />
    </PageContainer>
  );
}
