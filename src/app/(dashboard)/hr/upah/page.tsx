import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { PERMISSION_CODES } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { getWageRates, computePieceRates } from "@/features/hr/wage";
import { WageView } from "@/features/hr/components/wage-view";

export const metadata: Metadata = { title: "Tarif & Upah Borongan" };

function parsePeriod(sp: Record<string, string | string[] | undefined>) {
  const now = new Date();
  const y = typeof sp.year === "string" ? Number(sp.year) : NaN;
  const m = typeof sp.month === "string" ? Number(sp.month) : NaN;
  const year = Number.isInteger(y) && y >= 2020 && y <= 2100 ? y : now.getFullYear();
  const month = Number.isInteger(m) && m >= 1 && m <= 12 ? m : now.getMonth() + 1;
  return { year, month };
}

export default async function UpahPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSION_CODES.PAYROLL_VIEW);

  const sp = await searchParams;
  const { year, month } = parsePeriod(sp);
  const [{ rates, products, sizes }, preview] = await Promise.all([
    getWageRates(),
    computePieceRates(year, month),
  ]);

  return (
    <PageContainer>
      <PageHeader
        title="Tarif & Upah Borongan"
        description="Atur tarif per produk + ukuran + tahap, lalu tarik upah borongan ke payroll bulanan."
      />
      <WageView rates={rates} products={products} sizes={sizes} preview={preview} />
    </PageContainer>
  );
}
