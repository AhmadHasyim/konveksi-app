import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db/prisma";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { hasPermission, requirePermission, requireUser } from "@/lib/permissions";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { buttonStyles } from "@/components/ui/button";
import { getHppComponentRows } from "@/features/finance/hpp-queries";
import { HppComponentsView } from "@/features/finance/components/hpp-components-view";

export const metadata: Metadata = { title: "Komponen Biaya HPP" };

export default async function HppComponentsPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string }>;
}) {
  await requirePermission(P.HPP_VIEW);
  const user = await requireUser();
  const { product } = await searchParams;

  const [products, components] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true },
    }),
    getHppComponentRows(),
  ]);

  return (
    <PageContainer>
      <PageHeader
        title="Komponen Biaya"
        description="Catat kebutuhan bahan dan biaya produksi per model pakaian. HPP produk dihitung otomatis dari total komponen."
        actions={
          <Link href="/owner/hpp/produk" className={buttonStyles("outline", "default")}>
            <ArrowLeft className="size-4" /> Daftar HPP
          </Link>
        }
      />

      <HppComponentsView
        products={products}
        components={components}
        canManage={hasPermission(user, P.HPP_MANAGE)}
        initialProductId={product}
      />
    </PageContainer>
  );
}
