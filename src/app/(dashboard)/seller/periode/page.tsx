import type { Metadata } from "next";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { getPeriodSummaries } from "@/features/seller-bonus/queries";
import { BonusPeriodView } from "@/features/seller-bonus/components/bonus-period-view";

export const metadata: Metadata = { title: "Periode Bonus Seller" };

export default async function SellerPeriodPage() {
  const user = await requirePermission(P.SELLER_BONUS_MANAGE);
  const rows = await getPeriodSummaries();

  return (
    <PageContainer>
      <PageHeader
        title="Periode & Pengaturan Bonus"
        description="Atur periode 6 bulan dan persentase bonus. Hanya Owner yang dapat mengesahkan, membayar, dan menutup bonus."
      />
      <BonusPeriodView
        rows={rows}
        canApprove={hasPermission(user, P.SELLER_BONUS_APPROVE)}
      />
    </PageContainer>
  );
}
