export const SELLER_SALE_SOURCES = ["LIVE", "VIDEO"] as const;
export type SellerSaleSourceValue = (typeof SELLER_SALE_SOURCES)[number];

export const SOURCE_LABEL: Record<SellerSaleSourceValue, string> = {
  LIVE: "Live",
  VIDEO: "Video",
};

export const PERIOD_STATUSES = [
  "ACTIVE",
  "PENDING_VERIFICATION",
  "APPROVED",
  "CLOSED",
] as const;
export type PeriodStatusValue = (typeof PERIOD_STATUSES)[number];

export const PERIOD_STATUS_LABEL: Record<PeriodStatusValue, string> = {
  ACTIVE: "Berjalan",
  PENDING_VERIFICATION: "Menunggu Verifikasi",
  APPROVED: "Disahkan",
  CLOSED: "Ditutup",
};

export const PERIOD_STATUS_TONE: Record<
  PeriodStatusValue,
  "info" | "warning" | "success" | "neutral"
> = {
  ACTIVE: "info",
  PENDING_VERIFICATION: "warning",
  APPROVED: "success",
  CLOSED: "neutral",
};

export const BONUS_STATUSES = [
  "DRAFT",
  "PENDING_VERIFICATION",
  "APPROVED",
  "PAID",
  "CLOSED",
] as const;
export type BonusStatusValue = (typeof BONUS_STATUSES)[number];

export const BONUS_STATUS_LABEL: Record<BonusStatusValue, string> = {
  DRAFT: "Draft",
  PENDING_VERIFICATION: "Menunggu Verifikasi",
  APPROVED: "Disahkan",
  PAID: "Dibayar",
  CLOSED: "Ditutup",
};

export const BONUS_STATUS_TONE: Record<
  BonusStatusValue,
  "neutral" | "warning" | "success" | "primary" | "info"
> = {
  DRAFT: "neutral",
  PENDING_VERIFICATION: "warning",
  APPROVED: "success",
  PAID: "primary",
  CLOSED: "info",
};

export const DEFAULT_BONUS_PERCENT = 0.2;

export const BONUS_FORMULA_LABEL =
  "Bonus = (Omzet LIVE + Omzet VIDEO) × 0,2%";

/** Persentase 0.2 → "0,2%". */
export function formatPercent(value: number): string {
  return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(value)}%`;
}

/** "2026-01-01" → "Jan – Jun 2026" untuk nama periode semester. */
export function periodRangeLabel(start: string, end: string): string {
  const startDate = new Date(`${start}T00:00:00.000Z`);
  const endDate = new Date(`${end}T00:00:00.000Z`);
  const fmt = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${fmt.format(startDate)} – ${fmt.format(endDate)}`;
}

export function dateInputValue(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toISOString().slice(0, 10);
}

/** Rentang semester: 1 Jan–30 Jun atau 1 Jul–31 Des. */
export function semesterRange(
  year: number,
  semester: 1 | 2,
): { start: string; end: string; name: string } {
  const start = semester === 1 ? `${year}-01-01` : `${year}-07-01`;
  const end = semester === 1 ? `${year}-06-30` : `${year}-12-31`;
  return {
    start,
    end,
    name: `Semester ${semester} ${year}`,
  };
}

/** True bila tanggal (YYYY-MM-DD) berada di dalam rentang inklusif. */
export function isDateInRange(date: string, start: string, end: string): boolean {
  return date >= start && date <= end;
}

/** Pilih periode yang diminta, atau periode berjalan, atau periode terbaru. */
export function resolvePeriod<T extends { id: string; startDate: string; endDate: string }>(
  periods: T[],
  requested?: string | null,
): T | null {
  if (requested) {
    const found = periods.find((period) => period.id === requested);
    if (found) return found;
  }
  const today = new Date().toISOString().slice(0, 10);
  return (
    periods.find((period) => isDateInRange(today, period.startDate, period.endDate)) ??
    periods[0] ??
    null
  );
}
