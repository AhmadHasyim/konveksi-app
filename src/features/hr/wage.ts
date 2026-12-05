import { prisma } from "@/lib/db/prisma";
import { periodLabel } from "@/features/hr/shared";
import type { WageOption, WagePreview, WagePreviewRow, WageRateRow, WageStageKey } from "@/features/hr/wage-shared";

// Upah borongan: tarif per produk + ukuran + tahap, dihitung dari qty produksi.
// Aturan bisnis: upah cutting per orang = qty x tarif penuh (tidak dibagi antar anggota tim).

export async function getWageRates(): Promise<{
  rates: WageRateRow[];
  products: WageOption[];
  sizes: WageOption[];
}> {
  const [rates, products, sizes] = await Promise.all([
    prisma.wageRate.findMany({
      orderBy: [{ product: { name: "asc" } }, { size: { sortOrder: "asc" } }, { stage: "asc" }],
      include: {
        product: { select: { code: true, name: true } },
        size: { select: { code: true, label: true } },
      },
    }),
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true },
    }),
    prisma.size.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, code: true, label: true } }),
  ]);

  return {
    rates: rates.map((r) => ({
      id: r.id,
      productId: r.productId,
      productCode: r.product.code,
      productName: r.product.name,
      sizeId: r.sizeId,
      sizeCode: r.size.code,
      sizeLabel: r.size.label,
      stage: r.stage as WageStageKey,
      ratePerPcs: r.ratePerPcs,
      isActive: r.isActive,
    })),
    products: products.map((p) => ({ id: p.id, label: `${p.code} — ${p.name}` })),
    sizes: sizes.map((s) => ({ id: s.id, label: `${s.code} — ${s.label}` })),
  };
}

function monthRange(year: number, month: number) {
  const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const end = new Date(year, month, 1, 0, 0, 0, 0);
  return { start, end };
}

const rateKey = (productId: string, sizeId: string, stage: WageStageKey) => `${productId}:${sizeId}:${stage}`;

interface Cost {
  qty: number;
  amount: number;
}

const emptyCost = (): Cost => ({ qty: 0, amount: 0 });

export async function computePieceRates(year: number, month: number): Promise<WagePreview> {
  const { start, end } = monthRange(year, month);

  const [employees, rates, cuttings, sewings] = await Promise.all([
    prisma.employee.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, position: true, baseSalary: true, transportAllowance: true },
    }),
    prisma.wageRate.findMany({
      where: { isActive: true },
      select: { productId: true, sizeId: true, stage: true, ratePerPcs: true },
    }),
    prisma.cutting.findMany({
      where: { date: { gte: start, lt: end } },
      select: {
        productId: true,
        items: { select: { sizeId: true, qty: true } },
        team: { select: { members: { select: { employeeId: true } } } },
      },
    }),
    prisma.sewing.findMany({
      where: { date: { gte: start, lt: end } },
      select: {
        productId: true,
        sewistId: true,
        stage: true,
        items: { select: { sizeId: true, qty: true } },
      },
    }),
  ]);

  const rateMap = new Map<string, number>();
  for (const r of rates) {
    rateMap.set(rateKey(r.productId, r.sizeId, r.stage as WageStageKey), r.ratePerPcs);
  }

  const acc = new Map<
    string,
    { cutting: Cost; sewist: Cost; buttoning: Cost; missingRateQty: number }
  >();
  const ensure = (employeeId: string) => {
    let entry = acc.get(employeeId);
    if (!entry) {
      entry = { cutting: emptyCost(), sewist: emptyCost(), buttoning: emptyCost(), missingRateQty: 0 };
      acc.set(employeeId, entry);
    }
    return entry;
  };

  for (const cutting of cuttings) {
    for (const member of cutting.team.members) {
      const entry = ensure(member.employeeId);
      for (const item of cutting.items) {
        const rate = rateMap.get(rateKey(cutting.productId, item.sizeId, "CUTTING")) ?? 0;
        entry.cutting.qty += item.qty;
        if (rate > 0) entry.cutting.amount += item.qty * rate;
        else entry.missingRateQty += item.qty;
      }
    }
  }

  for (const sewing of sewings) {
    const entry = ensure(sewing.sewistId);
    const stage: WageStageKey = sewing.stage === "BUTTONING" ? "BUTTONING" : "SEWIST";
    const cost = stage === "BUTTONING" ? entry.buttoning : entry.sewist;
    for (const item of sewing.items) {
      const rate = rateMap.get(rateKey(sewing.productId, item.sizeId, stage)) ?? 0;
      cost.qty += item.qty;
      if (rate > 0) cost.amount += item.qty * rate;
      else entry.missingRateQty += item.qty;
    }
  }

  const rows: WagePreviewRow[] = employees.map((e) => {
    const entry = acc.get(e.id) ?? {
      cutting: emptyCost(),
      sewist: emptyCost(),
      buttoning: emptyCost(),
      missingRateQty: 0,
    };
    const totalQty = entry.cutting.qty + entry.sewist.qty + entry.buttoning.qty;
    return {
      employeeId: e.id,
      employeeName: e.name,
      employeeCode: e.code,
      position: e.position,
      baseSalary: e.baseSalary,
      transportAllowance: e.transportAllowance,
      cuttingQty: entry.cutting.qty,
      cuttingAmount: entry.cutting.amount,
      sewistQty: entry.sewist.qty,
      sewistAmount: entry.sewist.amount,
      buttoningQty: entry.buttoning.qty,
      buttoningAmount: entry.buttoning.amount,
      totalQty,
      totalAmount: entry.cutting.amount + entry.sewist.amount + entry.buttoning.amount,
      missingRateQty: entry.missingRateQty,
    };
  });

  return {
    year,
    month,
    periodLabel: periodLabel(year, month),
    rows,
    totals: {
      cuttingAmount: rows.reduce((s, r) => s + r.cuttingAmount, 0),
      sewistAmount: rows.reduce((s, r) => s + r.sewistAmount, 0),
      buttoningAmount: rows.reduce((s, r) => s + r.buttoningAmount, 0),
      totalAmount: rows.reduce((s, r) => s + r.totalAmount, 0),
    },
  };
}
