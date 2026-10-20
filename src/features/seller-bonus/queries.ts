import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { calcBonus, dec, moneyNumber } from "./calc";
import {
  type BonusStatusValue,
  type PeriodStatusValue,
  type SellerSaleSourceValue,
} from "./shared";

export interface SellerScope {
  all: boolean;
  employeeId: string | null;
}

export interface SellerOption {
  id: string;
  code: string;
  name: string;
  position: string;
}

export interface PeriodRow {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  bonusPercent: number;
  status: PeriodStatusValue;
  note: string | null;
  approvedAt: Date | null;
  approvedBy: string | null;
  closedAt: Date | null;
}

export interface PeriodSummaryRow extends PeriodRow {
  salesCount: number;
  sellerCount: number;
  totalRevenue: number;
  totalBonus: number;
  paidBonus: number;
}

export interface ProductOption {
  id: string;
  code: string;
  name: string;
  basePrice: number;
}

export interface SaleRow {
  id: string;
  date: string;
  sellerId: string;
  sellerCode: string;
  sellerName: string;
  productId: string;
  productCode: string;
  productName: string;
  source: SellerSaleSourceValue;
  qty: number;
  revenue: number;
  pricePerPcs: number;
  basePrice: number;
  note: string | null;
  externalRef: string | null;
  periodId: string;
  periodName: string;
  periodStatus: PeriodStatusValue;
  userName: string | null;
  createdAt: Date;
}

export interface RecapRow {
  id: string;
  periodId: string;
  periodName: string;
  periodStatus: PeriodStatusValue;
  sellerId: string;
  sellerCode: string;
  sellerName: string;
  totalQtyLive: number;
  totalQtyVideo: number;
  totalQty: number;
  revenueLive: number;
  revenueVideo: number;
  totalRevenue: number;
  bonusPercent: number;
  bonusAmount: number;
  status: BonusStatusValue;
  snapshotRevenue: number | null;
  snapshotPercent: number | null;
  snapshotBonus: number | null;
  approvedAt: Date | null;
  approvedBy: string | null;
  paidAt: Date | null;
  paymentNote: string | null;
  note: string | null;
  recalculatedAt: Date;
}

export interface DashboardRow {
  sellerId: string;
  sellerCode: string;
  sellerName: string;
  position: string;
  qtyLive: number;
  qtyVideo: number;
  totalQty: number;
  revenueLive: number;
  revenueVideo: number;
  totalRevenue: number;
  bonusPercent: number;
  bonusAmount: number;
  bonusStatus: BonusStatusValue | null;
}

export interface DashboardData {
  period: PeriodRow | null;
  rows: DashboardRow[];
  totals: {
    qtyLive: number;
    qtyVideo: number;
    totalQty: number;
    revenueLive: number;
    revenueVideo: number;
    totalRevenue: number;
    bonusAmount: number;
  };
}

function scopeWhere(scope: SellerScope): { sellerId?: string } {
  if (scope.all) return {};
  return { sellerId: scope.employeeId ?? "__none__" };
}

function periodRow(period: {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date;
  bonusPercent: Prisma.Decimal;
  status: string;
  note: string | null;
  approvedAt: Date | null;
  approvedBy: string | null;
  closedAt: Date | null;
}): PeriodRow {
  return {
    id: period.id,
    name: period.name,
    startDate: period.startDate.toISOString().slice(0, 10),
    endDate: period.endDate.toISOString().slice(0, 10),
    bonusPercent: moneyNumber(period.bonusPercent),
    status: period.status as PeriodStatusValue,
    note: period.note,
    approvedAt: period.approvedAt,
    approvedBy: period.approvedBy,
    closedAt: period.closedAt,
  };
}

export async function getPeriods(): Promise<PeriodRow[]> {
  const periods = await prisma.sellerBonusPeriod.findMany({
    orderBy: [{ startDate: "desc" }, { name: "asc" }],
  });
  return periods.map(periodRow);
}

export async function getPeriodSummaries(): Promise<PeriodSummaryRow[]> {
  const periods = await prisma.sellerBonusPeriod.findMany({
    orderBy: [{ startDate: "desc" }, { name: "asc" }],
    include: {
      recaps: {
        select: {
          bonusAmount: true,
          totalRevenue: true,
          status: true,
          sellerId: true,
        },
      },
      _count: { select: { sales: true } },
    },
  });

  return periods.map((period) => {
    const totalRevenue = period.recaps.reduce(
      (sum, recap) => sum.add(dec(recap.totalRevenue)),
      dec(0),
    );
    const totalBonus = period.recaps.reduce(
      (sum, recap) => sum.add(dec(recap.bonusAmount)),
      dec(0),
    );
    const paidBonus = period.recaps
      .filter((recap) => recap.status === "PAID")
      .reduce((sum, recap) => sum.add(dec(recap.bonusAmount)), dec(0));

    return {
      ...periodRow(period),
      salesCount: period._count.sales,
      sellerCount: new Set(period.recaps.map((r) => r.sellerId)).size,
      totalRevenue: moneyNumber(totalRevenue),
      totalBonus: moneyNumber(totalBonus),
      paidBonus: moneyNumber(paidBonus),
    };
  });
}

export async function getSellerOptions(): Promise<SellerOption[]> {
  return prisma.employee.findMany({
    where: { isActive: true, position: { in: ["HOST_LIVE", "SALES"] } },
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true, position: true },
  });
}

export async function getProductOptions(): Promise<ProductOption[]> {
  return prisma.product.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true, basePrice: true },
  });
}

export async function getSalesRows(input: {
  periodId?: string | null;
  sellerId?: string | null;
  source?: SellerSaleSourceValue | null;
  scope: SellerScope;
  take?: number;
}): Promise<SaleRow[]> {
  const sales = await prisma.sellerSale.findMany({
    where: {
      ...(input.periodId ? { periodId: input.periodId } : {}),
      ...(input.sellerId ? { sellerId: input.sellerId } : {}),
      ...(input.source ? { source: input.source } : {}),
      ...scopeWhere(input.scope),
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: input.take ?? 2000,
    select: {
      id: true,
      date: true,
      sellerId: true,
      productId: true,
      source: true,
      qty: true,
      revenue: true,
      note: true,
      externalRef: true,
      periodId: true,
      createdAt: true,
      seller: { select: { code: true, name: true } },
      product: { select: { code: true, name: true, basePrice: true } },
      period: { select: { name: true, status: true } },
      user: { select: { username: true } },
    },
  });

  return sales.map((sale) => ({
    id: sale.id,
    date: sale.date.toISOString().slice(0, 10),
    sellerId: sale.sellerId,
    sellerCode: sale.seller.code,
    sellerName: sale.seller.name,
    productId: sale.productId,
    productCode: sale.product.code,
    productName: sale.product.name,
    source: sale.source as SellerSaleSourceValue,
    qty: sale.qty,
    revenue: sale.revenue,
    pricePerPcs: sale.qty > 0 ? Math.round(sale.revenue / sale.qty) : 0,
    basePrice: sale.product.basePrice,
    note: sale.note,
    externalRef: sale.externalRef,
    periodId: sale.periodId,
    periodName: sale.period.name,
    periodStatus: sale.period.status as PeriodStatusValue,
    userName: sale.user?.username ?? null,
    createdAt: sale.createdAt,
  }));
}

function recapRow(recap: {
  id: string;
  periodId: string;
  sellerId: string;
  totalQtyLive: number;
  totalQtyVideo: number;
  totalQty: number;
  revenueLive: Prisma.Decimal;
  revenueVideo: Prisma.Decimal;
  totalRevenue: Prisma.Decimal;
  bonusPercent: Prisma.Decimal;
  bonusAmount: Prisma.Decimal;
  status: string;
  snapshotRevenue: Prisma.Decimal | null;
  snapshotPercent: Prisma.Decimal | null;
  snapshotBonus: Prisma.Decimal | null;
  approvedAt: Date | null;
  approvedBy: string | null;
  paidAt: Date | null;
  paymentNote: string | null;
  note: string | null;
  recalculatedAt: Date;
  period: { name: string; status: string };
  seller: { code: string; name: string };
}): RecapRow {
  return {
    id: recap.id,
    periodId: recap.periodId,
    periodName: recap.period.name,
    periodStatus: recap.period.status as PeriodStatusValue,
    sellerId: recap.sellerId,
    sellerCode: recap.seller.code,
    sellerName: recap.seller.name,
    totalQtyLive: recap.totalQtyLive,
    totalQtyVideo: recap.totalQtyVideo,
    totalQty: recap.totalQty,
    revenueLive: moneyNumber(recap.revenueLive),
    revenueVideo: moneyNumber(recap.revenueVideo),
    totalRevenue: moneyNumber(recap.totalRevenue),
    bonusPercent: moneyNumber(recap.bonusPercent),
    bonusAmount: moneyNumber(recap.bonusAmount),
    status: recap.status as BonusStatusValue,
    snapshotRevenue:
      recap.snapshotRevenue === null ? null : moneyNumber(recap.snapshotRevenue),
    snapshotPercent:
      recap.snapshotPercent === null ? null : moneyNumber(recap.snapshotPercent),
    snapshotBonus:
      recap.snapshotBonus === null ? null : moneyNumber(recap.snapshotBonus),
    approvedAt: recap.approvedAt,
    approvedBy: recap.approvedBy,
    paidAt: recap.paidAt,
    paymentNote: recap.paymentNote,
    note: recap.note,
    recalculatedAt: recap.recalculatedAt,
  };
}

export async function getRecapRows(input: {
  periodId: string;
  scope: SellerScope;
}): Promise<RecapRow[]> {
  const recaps = await prisma.sellerBonusRecap.findMany({
    where: { periodId: input.periodId, ...scopeWhere(input.scope) },
    orderBy: [{ totalRevenue: "desc" }, { seller: { name: "asc" } }],
    include: {
      period: { select: { name: true, status: true } },
      seller: { select: { code: true, name: true } },
    },
  });
  return recaps.map(recapRow);
}

export async function getRecapDetail(
  recapId: string,
  scope: SellerScope,
): Promise<{ recap: RecapRow; sales: SaleRow[] } | null> {
  const recap = await prisma.sellerBonusRecap.findFirst({
    where: { id: recapId, ...scopeWhere(scope) },
    include: {
      period: { select: { name: true, status: true } },
      seller: { select: { code: true, name: true } },
    },
  });
  if (!recap) return null;

  const sales = await getSalesRows({
    periodId: recap.periodId,
    sellerId: recap.sellerId,
    scope,
  });
  return { recap: recapRow(recap), sales };
}

export async function getDashboardData(input: {
  periodId?: string | null;
  scope: SellerScope;
}): Promise<DashboardData> {
  const period = input.periodId
    ? await prisma.sellerBonusPeriod.findUnique({ where: { id: input.periodId } })
    : await prisma.sellerBonusPeriod.findFirst({
        orderBy: [{ startDate: "desc" }, { name: "asc" }],
      });

  if (!period) {
    return {
      period: null,
      rows: [],
      totals: {
        qtyLive: 0,
        qtyVideo: 0,
        totalQty: 0,
        revenueLive: 0,
        revenueVideo: 0,
        totalRevenue: 0,
        bonusAmount: 0,
      },
    };
  }

  const [sellers, sales, recaps] = await Promise.all([
    getSellerOptions(),
    prisma.sellerSale.findMany({
      where: { periodId: period.id, ...scopeWhere(input.scope) },
      select: {
        sellerId: true,
        source: true,
        qty: true,
        revenue: true,
        seller: { select: { code: true, name: true, position: true } },
      },
    }),
    prisma.sellerBonusRecap.findMany({
      where: { periodId: period.id, ...scopeWhere(input.scope) },
      select: {
        sellerId: true,
        status: true,
        totalQtyLive: true,
        totalQtyVideo: true,
        totalQty: true,
        revenueLive: true,
        revenueVideo: true,
        totalRevenue: true,
        bonusAmount: true,
      },
    }),
  ]);

  const recapBySeller = new Map(recaps.map((recap) => [recap.sellerId, recap]));
  const rowsBySeller = new Map<string, DashboardRow>();
  const visibleSellers = input.scope.all
    ? sellers
    : sellers.filter((seller) => seller.id === input.scope.employeeId);

  const finalStatuses = new Set(["APPROVED", "PAID", "CLOSED"]);
  const periodPercent = period.bonusPercent;
  const isFinal = (status: string | undefined) =>
    status ? finalStatuses.has(status) : false;

  function baseRow(
    seller: { id: string; code: string; name: string; position: string },
  ): DashboardRow {
    const recap = recapBySeller.get(seller.id);
    const frozen = isFinal(recap?.status);
    return {
      sellerId: seller.id,
      sellerCode: seller.code,
      sellerName: seller.name,
      position: seller.position,
      qtyLive: frozen ? (recap?.totalQtyLive ?? 0) : 0,
      qtyVideo: frozen ? (recap?.totalQtyVideo ?? 0) : 0,
      totalQty: frozen ? (recap?.totalQty ?? 0) : 0,
      revenueLive: frozen ? moneyNumber(recap?.revenueLive ?? 0) : 0,
      revenueVideo: frozen ? moneyNumber(recap?.revenueVideo ?? 0) : 0,
      totalRevenue: frozen ? moneyNumber(recap?.totalRevenue ?? 0) : 0,
      bonusPercent: moneyNumber(periodPercent),
      bonusAmount: frozen ? moneyNumber(recap?.bonusAmount ?? 0) : 0,
      bonusStatus: (recap?.status as BonusStatusValue) ?? null,
    };
  }

  for (const seller of visibleSellers) {
    rowsBySeller.set(seller.id, baseRow(seller));
  }

  for (const sale of sales) {
    if (isFinal(recapBySeller.get(sale.sellerId)?.status)) continue;

    let row = rowsBySeller.get(sale.sellerId);
    if (!row) {
      row = baseRow({
        id: sale.sellerId,
        code: sale.seller.code,
        name: sale.seller.name,
        position: sale.seller.position,
      });
      rowsBySeller.set(sale.sellerId, row);
    }
    if (sale.source === "LIVE") {
      row.qtyLive += sale.qty;
      row.revenueLive += sale.revenue;
    } else {
      row.qtyVideo += sale.qty;
      row.revenueVideo += sale.revenue;
    }
    row.totalQty += sale.qty;
    row.totalRevenue += sale.revenue;
  }

  const rows = [...rowsBySeller.values()]
    .map((row) => ({
      ...row,
      bonusAmount: isFinal(row.bonusStatus ?? undefined)
        ? row.bonusAmount
        : moneyNumber(calcBonus(row.totalRevenue, periodPercent)),
    }))
    .sort((a, b) => b.totalRevenue - a.totalRevenue);

  const totals = rows.reduce(
    (acc, row) => ({
      qtyLive: acc.qtyLive + row.qtyLive,
      qtyVideo: acc.qtyVideo + row.qtyVideo,
      totalQty: acc.totalQty + row.totalQty,
      revenueLive: acc.revenueLive + row.revenueLive,
      revenueVideo: acc.revenueVideo + row.revenueVideo,
      totalRevenue: acc.totalRevenue + row.totalRevenue,
      bonusAmount: acc.bonusAmount + row.bonusAmount,
    }),
    {
      qtyLive: 0,
      qtyVideo: 0,
      totalQty: 0,
      revenueLive: 0,
      revenueVideo: 0,
      totalRevenue: 0,
      bonusAmount: 0,
    },
  );

  return { period: periodRow(period), rows, totals };
}
