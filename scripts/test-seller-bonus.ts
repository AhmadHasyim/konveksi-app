import { prisma } from "../src/lib/db/prisma";
import { calcBonus } from "../src/features/seller-bonus/calc";
import {
  findPeriodForDate,
  recalculateRecaps,
} from "../src/features/seller-bonus/recalculate";
import {
  getDashboardData,
  getRecapRows,
  getSalesRows,
} from "../src/features/seller-bonus/queries";

const PREFIX = "TEST-BONUS";

function assert(condition: boolean, label: string) {
  if (!condition) throw new Error(`FAIL: ${label}`);
  console.log(`PASS  ${label}`);
}

function assertNumber(actual: number, expected: number, label: string) {
  assert(actual === expected, `${label} (aktual ${actual}, harapan ${expected})`);
}

function date(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

async function cleanup() {
  const periods = await prisma.sellerBonusPeriod.findMany({
    where: { name: { startsWith: PREFIX } },
    select: { id: true },
  });
  const periodIds = periods.map((p) => p.id);
  if (periodIds.length > 0) {
    await prisma.sellerSale.deleteMany({ where: { periodId: { in: periodIds } } });
    await prisma.sellerBonusRecap.deleteMany({ where: { periodId: { in: periodIds } } });
    await prisma.sellerBonusPeriod.deleteMany({ where: { id: { in: periodIds } } });
  }
  await prisma.sellerSale.deleteMany({
    where: { seller: { code: { startsWith: PREFIX } } },
  });
  await prisma.sellerBonusRecap.deleteMany({
    where: { seller: { code: { startsWith: PREFIX } } },
  });
  await prisma.employee.deleteMany({ where: { code: { startsWith: PREFIX } } });
  await prisma.product.deleteMany({ where: { code: { startsWith: PREFIX } } });
}

async function main() {
  await cleanup();

  const suffix = Date.now().toString(36).toUpperCase();
  const sellerLive = await prisma.employee.create({
    data: {
      code: `${PREFIX}-LIVE-${suffix}`,
      name: "Test Host Live",
      position: "HOST_LIVE",
    },
  });
  const sellerVideo = await prisma.employee.create({
    data: {
      code: `${PREFIX}-VIDEO-${suffix}`,
      name: "Test Sales Video",
      position: "SALES",
    },
  });
  const product = await prisma.product.create({
    data: {
      code: `${PREFIX}-P-${suffix}`,
      name: "Test Produk Bonus",
      basePrice: 100_000,
    },
  });
  const period = await prisma.sellerBonusPeriod.create({
    data: {
      name: `${PREFIX} 2099 S1`,
      startDate: date("2099-01-01"),
      endDate: date("2099-06-30"),
      bonusPercent: 0.2,
    },
  });

  const sale = (input: {
    date: string;
    sellerId: string;
    source: "LIVE" | "VIDEO";
    qty: number;
    revenue: number;
  }) =>
    prisma.sellerSale.create({
      data: {
        date: date(input.date),
        sellerId: input.sellerId,
        productId: product.id,
        periodId: period.id,
        source: input.source,
        qty: input.qty,
        revenue: input.revenue,
        note: `${PREFIX} ${suffix}`,
      },
    });

  await sale({
    date: "2099-01-10",
    sellerId: sellerLive.id,
    source: "LIVE",
    qty: 100,
    revenue: 100_000_000,
  });
  await sale({
    date: "2099-02-10",
    sellerId: sellerLive.id,
    source: "VIDEO",
    qty: 50,
    revenue: 50_000_000,
  });
  await sale({
    date: "2099-03-10",
    sellerId: sellerVideo.id,
    source: "LIVE",
    qty: 10,
    revenue: 10_000_000,
  });

  await prisma.$transaction((tx) => recalculateRecaps(tx, period.id));

  const recapLive = await prisma.sellerBonusRecap.findUniqueOrThrow({
    where: { periodId_sellerId: { periodId: period.id, sellerId: sellerLive.id } },
  });
  const recapVideo = await prisma.sellerBonusRecap.findUniqueOrThrow({
    where: { periodId_sellerId: { periodId: period.id, sellerId: sellerVideo.id } },
  });

  assertNumber(recapLive.totalQtyLive, 100, "Qty LIVE terpisah");
  assertNumber(recapLive.totalQtyVideo, 50, "Qty VIDEO terpisah");
  assertNumber(recapLive.totalQty, 150, "Total qty = LIVE + VIDEO");
  assertNumber(Number(recapLive.totalRevenue), 150_000_000, "Total omzet LIVE + VIDEO");
  assertNumber(Number(recapLive.bonusAmount), 300_000, "Bonus 0,2% dari 150 juta");
  assertNumber(Number(recapVideo.bonusAmount), 20_000, "Bonus seller kedua 0,2%");

  const inPeriod = await prisma.$transaction((tx) =>
    findPeriodForDate(tx, date("2099-06-30")),
  );
  const outPeriod = await prisma.$transaction((tx) =>
    findPeriodForDate(tx, date("2099-07-01")),
  );
  assert(inPeriod?.id === period.id, "Tanggal akhir periode masih termasuk");
  assert(outPeriod === null, "Tanggal di luar periode tidak menemukan periode");

  assertNumber(Number(calcBonus(0, 0.2)), 0, "Omzet 0 menghasilkan bonus 0");

  // Freeze: rekap APPROVED tidak boleh berubah saat sales bertambah.
  await prisma.sellerBonusRecap.update({
    where: { id: recapLive.id },
    data: {
      status: "APPROVED",
      snapshotRevenue: recapLive.totalRevenue,
      snapshotPercent: recapLive.bonusPercent,
      snapshotBonus: recapLive.bonusAmount,
      approvedAt: new Date(),
      approvedBy: "test",
    },
  });

  await sale({
    date: "2099-04-10",
    sellerId: sellerLive.id,
    source: "VIDEO",
    qty: 25,
    revenue: 50_000_000,
  });
  await sale({
    date: "2099-04-11",
    sellerId: sellerVideo.id,
    source: "VIDEO",
    qty: 20,
    revenue: 40_000_000,
  });

  await prisma.$transaction((tx) => recalculateRecaps(tx, period.id));

  const frozen = await prisma.sellerBonusRecap.findUniqueOrThrow({
    where: { id: recapLive.id },
  });
  const updatedVideo = await prisma.sellerBonusRecap.findUniqueOrThrow({
    where: { id: recapVideo.id },
  });
  assert(frozen.status === "APPROVED", "Rekap disahkan tetap berstatus APPROVED");
  assertNumber(Number(frozen.totalRevenue), 150_000_000, "Snapshot omzet rekap disahkan beku");
  assertNumber(Number(frozen.bonusAmount), 300_000, "Nominal bonus disahkan beku");

  const dashboardFrozen = await getDashboardData({
    periodId: period.id,
    scope: { all: true, employeeId: null },
  });
  const frozenDashboardRow = dashboardFrozen.rows.find(
    (row) => row.sellerId === sellerLive.id,
  );
  assertNumber(
    frozenDashboardRow?.totalRevenue ?? 0,
    150_000_000,
    "Dashboard memakai snapshot rekap disahkan",
  );
  assertNumber(
    Number(updatedVideo.totalRevenue),
    50_000_000,
    "Rekap draft ikut ter-update",
  );
  assertNumber(Number(updatedVideo.bonusAmount), 100_000, "Bonus draft ikut ter-update");

  // Koreksi resmi: buka snapshot lalu hitung ulang.
  await prisma.sellerBonusRecap.update({
    where: { id: frozen.id },
    data: {
      status: "PENDING_VERIFICATION",
      snapshotRevenue: null,
      snapshotPercent: null,
      snapshotBonus: null,
      approvedAt: null,
      approvedBy: null,
    },
  });
  await prisma.$transaction((tx) => recalculateRecaps(tx, period.id));
  const reopened = await prisma.sellerBonusRecap.findUniqueOrThrow({
    where: { id: frozen.id },
  });
  assertNumber(Number(reopened.totalRevenue), 200_000_000, "Rekap hasil buka ulang");
  assertNumber(Number(reopened.bonusAmount), 400_000, "Bonus hasil buka ulang");

  const ownSales = await getSalesRows({
    periodId: period.id,
    scope: { all: false, employeeId: sellerLive.id },
  });
  assert(ownSales.length === 3, "Seller hanya melihat 3 penjualan miliknya");

  const dashboardAll = await getDashboardData({
    periodId: period.id,
    scope: { all: true, employeeId: null },
  });
  assertNumber(
    dashboardAll.totals.totalRevenue,
    250_000_000,
    "Dashboard total omzet semua seller",
  );
  assertNumber(dashboardAll.totals.bonusAmount, 500_000, "Dashboard estimasi bonus");

  const dashboardOwn = await getDashboardData({
    periodId: period.id,
    scope: { all: false, employeeId: sellerLive.id },
  });
  assert(dashboardOwn.rows.length === 1, "Dashboard seller hanya 1 baris");
  assertNumber(
    dashboardOwn.totals.totalRevenue,
    200_000_000,
    "Dashboard seller hanya omzet sendiri",
  );

  const recaps = await getRecapRows({
    periodId: period.id,
    scope: { all: false, employeeId: sellerVideo.id },
  });
  assert(recaps.length === 1 && recaps[0].sellerId === sellerVideo.id, "Scope rekap seller");

  console.log("\nSemua skenario pengujian lulus.");
}

main()
  .catch(async (error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await cleanup();
    await prisma.$disconnect();
  });
