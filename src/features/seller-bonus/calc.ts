import { Prisma } from "@/generated/prisma/client";

/**
 * Perhitungan bonus memakai Decimal (bukan float) agar nominal rupiah
 * tetap akurat. Persentase disimpan sebagai persen (0.2 = 0,2%).
 */
export type DecimalInput = Prisma.Decimal | number | string;

export function dec(value: DecimalInput): Prisma.Decimal {
  return new Prisma.Decimal(value);
}

/** 0.2 (%) → 0.002 (rate). */
export function bonusRate(percent: DecimalInput): Prisma.Decimal {
  return dec(percent).div(100);
}

/** Bonus = omzet × persen / 100, dibulatkan 2 desimal. */
export function calcBonus(
  totalRevenue: DecimalInput,
  percent: DecimalInput,
): Prisma.Decimal {
  return dec(totalRevenue).mul(bonusRate(percent)).toDecimalPlaces(2);
}

/** Nominal rupiah untuk ditampilkan (number aman untuk nilai wajar). */
export function moneyNumber(value: DecimalInput | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return Number(dec(value).toDecimalPlaces(2));
}
