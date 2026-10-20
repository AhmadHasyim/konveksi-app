import type { Metadata } from "next";
import Link from "next/link";
import { BadgeDollarSign, Radio, ReceiptText, Video } from "lucide-react";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { buttonStyles } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils/format";
import { getDashboardData, getPeriods } from "@/features/seller-bonus/queries";
import { getSellerScope } from "@/features/seller-bonus/scope";
import { resolvePeriod, formatPercent } from "@/features/seller-bonus/shared";
import { PeriodFilter } from "@/features/seller-bonus/components/period-filter";
import { SellerDashboardView } from "@/features/seller-bonus/components/seller-dashboard-view";

export const metadata: Metadata = { title: "Dashboard Seller" };

export default async function SellerDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ periodId?: string }>;
}) {
  const user = await requirePermission(P.SELLER_BONUS_VIEW);
  const { periodId } = await searchParams;
  const periods = await getPeriods();
  const period = resolvePeriod(periods, periodId);
  const data = await getDashboardData({
    periodId: period?.id ?? null,
    scope: getSellerScope(user),
  });

  return (
    <PageContainer>
      <PageHeader
        title="Dashboard Penjualan Seller"
        description="Performa LIVE & VIDEO per seller. Bonus dihitung dari total omzet kedua sumber."
        actions={
          periods.length > 0 ? (
            <PeriodFilter
              periods={periods}
              value={period?.id ?? null}
              path="/seller/dashboard"
              className="h-9 w-64"
            />
          ) : null
        }
      />

      {!data.period ? (
        <Card className="rounded-xl border-dashed">
          <CardContent className="space-y-3 p-8 text-center">
            <p className="font-medium text-slate-900">Belum ada periode bonus</p>
            <p className="text-sm text-slate-600">
              Buat periode 6 bulan terlebih dahulu agar penjualan seller dan bonus dapat
              dihitung.
            </p>
            {hasPermission(user, P.SELLER_BONUS_MANAGE) ? (
              <Link href="/seller/periode" className={buttonStyles("primary", "sm")}>
                Buat Periode Bonus
              </Link>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Omzet LIVE"
              value={formatCurrency(data.totals.revenueLive)}
              icon={Radio}
              accent="amber"
              comparison={`${data.totals.qtyLive.toLocaleString("id-ID")} pcs`}
            />
            <StatCard
              label="Omzet VIDEO"
              value={formatCurrency(data.totals.revenueVideo)}
              icon={Video}
              accent="blue"
              comparison={`${data.totals.qtyVideo.toLocaleString("id-ID")} pcs`}
            />
            <StatCard
              label="Total Omzet"
              value={formatCurrency(data.totals.totalRevenue)}
              icon={ReceiptText}
              accent="indigo"
              comparison={`${data.totals.totalQty.toLocaleString("id-ID")} pcs`}
            />
            <StatCard
              label="Estimasi Bonus"
              value={formatCurrency(data.totals.bonusAmount)}
              icon={BadgeDollarSign}
              accent="emerald"
              comparison={`${data.period.name} · ${formatPercent(data.period.bonusPercent)} dari omzet`}
            />
          </div>

          <div className="rounded-xl border border-teal-100 bg-teal-50/60 px-4 py-3 text-sm text-teal-800">
            <b>{data.period.name}</b> · Bonus = (Omzet LIVE + Omzet VIDEO) ×{" "}
            {formatPercent(data.period.bonusPercent)}. Persentase mengikuti pengaturan
            periode. Qty tidak digabung untuk perhitungan bonus, hanya omzetnya.
          </div>

          <SellerDashboardView rows={data.rows} />
        </>
      )}
    </PageContainer>
  );
}
