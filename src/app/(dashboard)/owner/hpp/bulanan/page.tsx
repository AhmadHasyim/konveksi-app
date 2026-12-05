import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { getHppPeriodComparison, getHppSnapshots } from "@/features/finance/hpp-queries";
import { HppMonthlyView } from "@/features/finance/components/hpp-monthly-view";

export const metadata: Metadata = { title: "HPP Bulanan" };

function parsePeriod(sp: Record<string, string | string[] | undefined>) {
  const now = new Date();
  const y = typeof sp.year === "string" ? Number(sp.year) : NaN;
  const m = typeof sp.month === "string" ? Number(sp.month) : NaN;
  const year = Number.isInteger(y) && y >= 2020 && y <= 2100 ? y : now.getFullYear();
  const month = Number.isInteger(m) && m >= 1 && m <= 12 ? m : now.getMonth() + 1;
  return { year, month };
}

export default async function HppMonthlyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(P.HPP_VIEW);

  const sp = await searchParams;
  const { year, month } = parsePeriod(sp);
  const [comparison, snapshots] = await Promise.all([
    getHppPeriodComparison(year, month),
    getHppSnapshots(),
  ]);

  return (
    <PageContainer>
      <PageHeader
        title="HPP Bulanan"
        description="Tutup HPP tiap bulan menjadi snapshot permanen, lalu bandingkan HPP antar bulan per produk."
      />
      <HppMonthlyView comparison={comparison} snapshots={snapshots} />
    </PageContainer>
  );
}
