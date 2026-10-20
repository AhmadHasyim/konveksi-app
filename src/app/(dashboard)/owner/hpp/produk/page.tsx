import type { Metadata } from "next";
import { Layers, Percent, ReceiptText, Shirt } from "lucide-react";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { hasPermission, requirePermission, requireUser } from "@/lib/permissions";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { getHppProducts } from "@/features/finance/hpp-queries";
import { HppListView } from "@/features/finance/components/hpp-list-view";
import { formatCurrency } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Daftar HPP Produk" };

export default async function HppProductListPage() {
  await requirePermission(P.HPP_VIEW);
  const user = await requireUser();
  const products = await getHppProducts();

  const withHpp = products.filter((p) => p.hpp !== null);
  const averageHpp =
    withHpp.length > 0
      ? Math.round(withHpp.reduce((sum, p) => sum + (p.hpp ?? 0), 0) / withHpp.length)
      : 0;
  const margins = withHpp
    .filter((p) => p.basePrice > 0)
    .map((p) => ((p.basePrice - (p.hpp ?? 0)) / p.basePrice) * 100);
  const averageMargin =
    margins.length > 0
      ? Math.round((margins.reduce((a, b) => a + b, 0) / margins.length) * 10) / 10
      : 0;

  return (
    <PageContainer>
      <PageHeader
        title="Daftar HPP Produk"
        description="HPP seluruh model pakaian dari komponen biaya. Data SENSITIF — hanya Owner (permission HPP_VIEW)."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Produk Aktif"
          value={String(products.length)}
          icon={Shirt}
          accent="indigo"
          comparison={`${withHpp.length} sudah punya HPP`}
        />
        <StatCard
          label="Rata-rata HPP"
          value={formatCurrency(averageHpp)}
          icon={ReceiptText}
          accent="blue"
          comparison={`${products.length - withHpp.length} belum diisi`}
        />
        <StatCard
          label="Rata-rata Margin"
          value={`${averageMargin}%`}
          icon={Percent}
          accent="amber"
          comparison="Terhadap harga jual"
        />
        <StatCard
          label="Komponen Tercatat"
          value={String(products.reduce((sum, p) => sum + p.componentCount, 0))}
          icon={Layers}
          accent="emerald"
          comparison="Bahan & biaya produksi"
        />
      </div>

      <HppListView
        rows={products.map((p) => ({
          id: p.id,
          code: p.code,
          name: p.name,
          basePrice: p.basePrice,
          hpp: p.hpp,
          hasComponents: p.hasComponents,
          componentCount: p.componentCount,
          materialCost: p.materialCost,
          laborCost: p.laborCost,
          overheadCost: p.overheadCost,
          otherCost: p.otherCost,
        }))}
        canManage={hasPermission(user, P.HPP_MANAGE)}
      />
    </PageContainer>
  );
}
