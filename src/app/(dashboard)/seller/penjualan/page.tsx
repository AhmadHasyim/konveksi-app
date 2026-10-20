import type { Metadata } from "next";
import Link from "next/link";
import { Radio, ReceiptText, ShoppingCart, Video } from "lucide-react";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { buttonStyles } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils/format";
import {
  getDashboardData,
  getPeriods,
  getProductOptions,
  getSalesRows,
  getSellerOptions,
} from "@/features/seller-bonus/queries";
import { getSellerScope } from "@/features/seller-bonus/scope";
import {
  formatPercent,
  resolvePeriod,
} from "@/features/seller-bonus/shared";
import { PeriodFilter } from "@/features/seller-bonus/components/period-filter";
import { SellerSaleView } from "@/features/seller-bonus/components/seller-sale-view";

export const metadata: Metadata = { title: "Penjualan Seller" };

export default async function SellerSalesPage({
  searchParams,
}: {
  searchParams: Promise<{ periodId?: string }>;
}) {
  const user = await requirePermission(P.SELLER_SALE_VIEW);
  const { periodId } = await searchParams;
  const scope = getSellerScope(user);
  const canManage = hasPermission(user, P.SELLER_SALE_MANAGE);
  const canZeroRevenue =
    hasPermission(user, P.SELLER_BONUS_MANAGE) ||
    hasPermission(user, P.SELLER_BONUS_APPROVE);

  const periods = await getPeriods();
  const period = resolvePeriod(periods, periodId);
  const [rows, allSellers, products, dashboard] = await Promise.all([
    period
      ? getSalesRows({ periodId: period.id, scope })
      : Promise.resolve([]),
    getSellerOptions(),
    canManage ? getProductOptions() : Promise.resolve([]),
    getDashboardData({ periodId: period?.id ?? null, scope }),
  ]);

  const sellers = scope.all
    ? allSellers
    : allSellers.filter((seller) => seller.id === scope.employeeId);

  return (
    <PageContainer>
      <PageHeader
        title="Penjualan Seller"
        description="Catat omzet LIVE dan VIDEO per produk. Data ini menjadi sumber perhitungan bonus 6 bulan."
        actions={
          <>
            {periods.length > 0 ? (
              <PeriodFilter
                periods={periods}
                value={period?.id ?? null}
                path="/seller/penjualan"
                className="h-9 w-64"
              />
            ) : null}
            {hasPermission(user, P.SELLER_BONUS_MANAGE) && periods.length === 0 ? (
              <Link href="/seller/periode" className={buttonStyles("primary", "sm")}>
                Buat Periode
              </Link>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Qty Terjual"
          value={`${dashboard.totals.totalQty.toLocaleString("id-ID")} pcs`}
          icon={ShoppingCart}
          accent="indigo"
          comparison={`${rows.length} baris input`}
        />
        <StatCard
          label="Qty LIVE"
          value={`${dashboard.totals.qtyLive.toLocaleString("id-ID")} pcs`}
          icon={Radio}
          accent="amber"
          comparison={formatCurrency(dashboard.totals.revenueLive)}
        />
        <StatCard
          label="Qty VIDEO"
          value={`${dashboard.totals.qtyVideo.toLocaleString("id-ID")} pcs`}
          icon={Video}
          accent="blue"
          comparison={formatCurrency(dashboard.totals.revenueVideo)}
        />
        <StatCard
          label="Total Omzet"
          value={formatCurrency(dashboard.totals.totalRevenue)}
          icon={ReceiptText}
          accent="emerald"
          comparison={
            period
              ? `Bonus ${formatPercent(period.bonusPercent)} · ${formatCurrency(dashboard.totals.bonusAmount)}`
              : "Belum ada periode"
          }
        />
      </div>

      {!period ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Belum ada periode bonus. Penjualan tidak dapat dicatat sebelum periode dibuat.
        </div>
      ) : null}

      <SellerSaleView
        rows={rows}
        periods={periods}
        sellers={sellers}
        products={products}
        selectedPeriod={period}
        canManage={canManage}
        canZeroRevenue={canZeroRevenue}
      />
    </PageContainer>
  );
}
