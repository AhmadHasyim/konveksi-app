import type { Metadata } from "next";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { CashView } from "@/features/finance/cash/cash-view";
import { getCashEntities, getCashRows } from "@/features/finance/cash/queries";

export const metadata: Metadata = { title: "Kas" };

export default async function KasPage() {
  const user = await requirePermission(P.FINANCIAL_REPORT_VIEW);

  const [rows, entities] = await Promise.all([getCashRows(), getCashEntities()]);

  return (
    <PageContainer>
      <PageHeader
        title="Kas"
        description="Arus kas masuk/keluar per entitas — angka ini yang masuk ke Laporan Keuangan (saldo kas)."
      />
      <CashView rows={rows} entities={entities} canManage={hasPermission(user, P.FINANCIAL_REPORT_VIEW)} />
    </PageContainer>
  );
}
