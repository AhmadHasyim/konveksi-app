import type { Metadata } from "next";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { getHppProducts } from "@/features/finance/hpp-queries";
import { HppSimulationView } from "@/features/finance/components/hpp-simulation-view";

export const metadata: Metadata = { title: "Simulasi Harga Jual" };

export default async function HppSimulationPage() {
  await requirePermission(P.HPP_VIEW);
  const products = await getHppProducts();

  return (
    <PageContainer>
      <PageHeader
        title="Simulasi Harga Jual"
        description="Hitung harga jual berdasarkan target keuntungan. Data SENSITIF — hanya Owner (permission HPP_VIEW)."
      />

      <HppSimulationView
        products={products.map((p) => ({
          id: p.id,
          code: p.code,
          name: p.name,
          basePrice: p.basePrice,
          hpp: p.hpp,
        }))}
      />
    </PageContainer>
  );
}
