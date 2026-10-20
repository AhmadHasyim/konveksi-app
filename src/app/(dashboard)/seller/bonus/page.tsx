import type { Metadata } from "next";
import { BadgeDollarSign, Banknote, ReceiptText, Users } from "lucide-react";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { formatCurrency } from "@/lib/utils/format";
import {
  getPeriods,
  getRecapRows,
  getSalesRows,
} from "@/features/seller-bonus/queries";
import { getSellerScope } from "@/features/seller-bonus/scope";
import { formatPercent, resolvePeriod } from "@/features/seller-bonus/shared";
import { PeriodFilter } from "@/features/seller-bonus/components/period-filter";
import { BonusRecapView } from "@/features/seller-bonus/components/bonus-recap-view";

export const metadata: Metadata = { title: "Rekap Bonus Seller" };

export default async function SellerBonusPage({
  searchParams,
}: {
  searchParams: Promise<{ periodId?: string }>;
}) {
  const user = await requirePermission(P.SELLER_BONUS_VIEW);
  const { periodId } = await searchParams;
  const scope = getSellerScope(user);
  const periods = await getPeriods();
  const period = resolvePeriod(periods, periodId);

  const [rows, sales] = period
    ? await Promise.all([
        getRecapRows({ periodId: period.id, scope }),
        getSalesRows({ periodId: period.id, scope }),
      ])
    : [[], []];

  const totalRevenue = rows.reduce((sum, row) => sum + row.totalRevenue, 0);
  const totalBonus = rows.reduce((sum, row) => sum + row.bonusAmount, 0);
  const paidBonus = rows
    .filter((row) => row.status === "PAID")
    .reduce((sum, row) => sum + row.bonusAmount, 0);
  const approvedBonus = rows
    .filter((row) => ["APPROVED", "PAID"].includes(row.status))
    .reduce((sum, row) => sum + (row.snapshotBonus ?? row.bonusAmount), 0);

  return (
    <PageContainer>
      <PageHeader
        title="Rekap Bonus Seller"
        description="Verifikasi dan pembayaran bonus 6 bulan. Nilai yang disahkan dibekukan sebagai snapshot."
        actions={
          periods.length > 0 ? (
            <PeriodFilter
              periods={periods}
              value={period?.id ?? null}
              path="/seller/bonus"
              className="h-9 w-64"
            />
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Seller"
          value={String(rows.length)}
          icon={Users}
          accent="indigo"
          comparison={period ? period.name : "Belum ada periode"}
        />
        <StatCard
          label="Total Omzet"
          value={formatCurrency(totalRevenue)}
          icon={ReceiptText}
          accent="blue"
          comparison="LIVE + VIDEO"
        />
        <StatCard
          label="Total Bonus"
          value={formatCurrency(totalBonus)}
          icon={BadgeDollarSign}
          accent="emerald"
          comparison={
            period
              ? `${formatPercent(period.bonusPercent)} · disahkan ${formatCurrency(approvedBonus)}`
              : "Belum ada periode"
          }
        />
        <StatCard
          label="Sudah Dibayar"
          value={formatCurrency(paidBonus)}
          icon={Banknote}
          accent="amber"
          comparison={`${rows.filter((row) => row.status === "PAID").length} seller`}
        />
      </div>

      <BonusRecapView
        rows={rows}
        sales={sales}
        selectedPeriodId={period?.id ?? null}
        canApprove={hasPermission(user, P.SELLER_BONUS_APPROVE)}
        canManage={hasPermission(user, P.SELLER_BONUS_MANAGE)}
      />
    </PageContainer>
  );
}
