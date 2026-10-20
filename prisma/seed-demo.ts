import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import type { AttendanceCode, CashCategory, StockMovementType } from "../src/generated/prisma/enums";
import { alokasiSelisih } from "../src/features/produksi/core";

config({ path: ".env.local" });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL belum di-set di .env.local");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const now = new Date();
const Y = now.getFullYear();
const M = now.getMonth();
const D = now.getDate();

const at = (offset: number) => new Date(Date.UTC(Y, M, D + offset));
const ymd = (date: Date) => date.toISOString().slice(0, 10);
const compact = (date: Date) => ymd(date).replaceAll("-", "");

let randState = 20261019;
const rnd = () => {
  randState = (randState * 1664525 + 1013904223) >>> 0;
  return randState / 2 ** 32;
};
const randInt = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
const pick = <T>(items: readonly T[]): T => items[randInt(0, items.length - 1)]!;
const shuffled = <T>(items: readonly T[]): T[] => [...items].sort(() => rnd() - 0.5);
const clampDay = (offset: number) => Math.min(0, offset);

const CUSTOMERS = [
  "Ibu Rina - Jakarta",
  "Dewi Sartika - Bandung",
  "Nur Aisyah - Surabaya",
  "Maya Putri - Bekasi",
  "Siti Rahma - Medan",
  "Lestari - Semarang",
  "Fitri Handayani - Makassar",
  "Ayu Lestari - Depok",
];

const OPERATIONAL = [
  ["Listrik workshop", 1_450_000],
  ["Laundry kain dan boneka", 850_000],
  ["Packing dan plastik", 420_000],
  ["Bensin operasional", 650_000],
  ["Konsumsi tim produksi", 1_200_000],
  ["Internet dan telepon", 550_000],
] as const;

async function main() {
  const [products, colors, sizes, fabrics, employees, teams, suppliers, entities, users] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
    prisma.color.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.size.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.fabric.findMany({ orderBy: { code: "asc" } }),
    prisma.employee.findMany({ where: { position: "SEWIST", isActive: true }, orderBy: { code: "asc" } }),
    prisma.productionTeam.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.supplier.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
    prisma.entity.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
    prisma.user.findMany({ where: { isActive: true }, select: { id: true }, take: 1 }),
  ]);

  if (!products.length || !colors.length || !sizes.length || !fabrics.length || !employees.length || !teams.length)
    throw new Error("Master data belum lengkap. Jalankan prisma/seed-master.ts terlebih dahulu.");
  if (!suppliers.length) throw new Error("Supplier belum ada. Tambahkan minimal satu supplier.");
  if (!entities.length) throw new Error("Entity/brand belum ada. Jalankan prisma/seed-master.ts.");

  const userId = users[0]?.id ?? null;
  const supplier = suppliers[0]!;
  const sizeByCode = new Map(sizes.map((s) => [s.code, s]));
  const colorByCode = new Map(colors.map((c) => [c.code, c]));
  const fabricByCode = new Map(fabrics.map((f) => [f.code, f]));
  const productByCode = new Map(products.map((p) => [p.code, p]));
  const apparelSizes = ["S", "M", "L", "XL"].map((code) => sizeByCode.get(code)).filter((s): s is NonNullable<typeof s> => !!s);

  console.log("Menghapus data transaksi lama...");
  await prisma.stockMovement.deleteMany();
  await prisma.stock.deleteMany();
  await prisma.stockScan.deleteMany();
  await prisma.returnItem.deleteMany();
  await prisma.return.deleteMany();
  await prisma.shipmentItem.deleteMany();
  await prisma.shipment.deleteMany();
  await prisma.pickingItem.deleteMany();
  await prisma.picking.deleteMany();
  await prisma.saleTransactionItem.deleteMany();
  await prisma.saleTransaction.deleteMany();
  await prisma.salesOrderItem.deleteMany();
  await prisma.salesOrder.deleteMany();
  await prisma.materialUsage.deleteMany();
  await prisma.materialPurchase.deleteMany();
  await prisma.fabricStock.deleteMany();
  await prisma.sewingItem.deleteMany();
  await prisma.sewing.deleteMany();
  await prisma.cuttingItem.deleteMany();
  await prisma.cutting.deleteMany();
  await prisma.cashTransaction.deleteMany();
  await prisma.attendance.deleteMany();
  await prisma.payroll.deleteMany();
  await prisma.salesTarget.deleteMany();
  await prisma.resellerPayment.deleteMany();
  await prisma.auditLog.deleteMany();

  const apparelSizeIds = apparelSizes.map((size) => size.id);
  await prisma.productSize.deleteMany({ where: { sizeId: { notIn: apparelSizeIds } } });

  const fabricQty = new Map<string, number>();
  const fabricKey = (fabricId: string, colorId: string) => `${fabricId}|${colorId}`;

  const purchasePlan = [
    ["BRO", "BURGUNDY", -21, 48, 128_000],
    ["BRO", "HITAM", -20, 36, 131_000],
    ["TIL", "DUSTY", -19, 42, 112_000],
    ["FUK", "GOLD", -18, 30, 142_000],
    ["PUR", "NAVY", -17, 34, 96_000],
    ["RBK", "SAGE", -16, 45, 104_000],
    ["BRO", "BABYBLUE", -15, 28, 133_000],
    ["TIL", "MAROON", -14, 38, 109_000],
    ["PUR", "HITAM", -12, 40, 98_000],
    ["RBK", "COKSU", -11, 32, 101_000],
  ] as const;

  console.log("Membuat pembelian bahan dan stok kain...");
  for (const [fabricCode, colorCode, offset, qty, unitPrice] of purchasePlan) {
    const fabric = fabricByCode.get(fabricCode);
    const color = colorByCode.get(colorCode);
    if (!fabric || !color) continue;
    const date = at(offset);
    const purchase = await prisma.materialPurchase.create({
      data: {
        date,
        supplierId: supplier.id,
        fabricId: fabric.id,
        colorId: color.id,
        qty,
        unitPrice,
        total: qty * unitPrice,
        note: `Pembelian ${fabric.name} warna ${color.name}`,
      },
    });
    fabricQty.set(fabricKey(fabric.id, color.id), (fabricQty.get(fabricKey(fabric.id, color.id)) ?? 0) + qty);
    await prisma.cashTransaction.create({
      data: {
        entityId: pick(entities).id,
        date,
        description: `Beli bahan ${fabric.name} ${color.name}`,
        receiptNo: `KW-${compact(date)}-${purchase.id.slice(-4).toUpperCase()}`,
        type: "OUT",
        category: "MATERIAL",
        amount: qty * unitPrice,
      },
    });
  }

  const usagePlan = [
    ["BRO", "BURGUNDY", -18, 15],
    ["TIL", "DUSTY", -16, 12],
    ["FUK", "GOLD", -15, 10],
    ["PUR", "NAVY", -13, 9],
    ["RBK", "SAGE", -12, 14],
    ["BRO", "BABYBLUE", -10, 8],
    ["TIL", "MAROON", -9, 11],
  ] as const;

  console.log("Membuat pengeluaran bahan...");
  for (const [fabricCode, colorCode, offset, qty] of usagePlan) {
    const fabric = fabricByCode.get(fabricCode);
    const color = colorByCode.get(colorCode);
    if (!fabric || !color) continue;
    const key = fabricKey(fabric.id, color.id);
    const available = fabricQty.get(key) ?? 0;
    const use = Math.min(qty, available);
    if (use <= 0) continue;
    fabricQty.set(key, available - use);
    await prisma.materialUsage.create({
      data: {
        date: at(offset),
        teamId: pick(teams).id,
        fabricId: fabric.id,
        colorId: color.id,
        roll: Math.max(1, Math.round(use / 8)),
        qty: use,
        note: `Pengeluaran ${fabric.name} ${color.name} untuk cutting`,
      },
    });
  }

  for (const [key, qty] of fabricQty) {
    if (qty <= 0) continue;
    const [fabricId, colorId] = key.split("|");
    if (!fabricId || !colorId) continue;
    await prisma.fabricStock.create({ data: { fabricId, colorId, qty } });
  }

  const stockQty = new Map<string, number>();
  const stockLots = new Map<string, { date: Date; qty: number }[]>();
  const stockMeta = new Map<string, { productId: string; colorId: string; sizeId: string }>();
  const stockKey = (productId: string, colorId: string, sizeId: string) => `${productId}|${colorId}|${sizeId}`;

  async function moveStock(
    productId: string,
    colorId: string,
    sizeId: string,
    delta: number,
    movement: {
      type: StockMovementType;
      refType?: string;
      refId?: string;
      note?: string;
      date: Date;
    },
  ) {
    const key = stockKey(productId, colorId, sizeId);
    const before = stockQty.get(key) ?? 0;
    const after = before + delta;
    if (after < 0) throw new Error(`Stok negatif untuk ${key}: ${before} ${delta}`);
    stockQty.set(key, after);
    stockMeta.set(key, { productId, colorId, sizeId });

    const keyLots = stockLots.get(key) ?? [];
    if (delta > 0) {
      keyLots.push({ date: movement.date, qty: delta });
    } else {
      let need = -delta;
      for (const lot of [...keyLots].sort((a, b) => a.date.getTime() - b.date.getTime())) {
        if (need <= 0) break;
        if (lot.date > movement.date) continue;
        const take = Math.min(lot.qty, need);
        lot.qty -= take;
        need -= take;
      }
      if (need > 0) throw new Error(`Lot stok tidak cukup untuk ${key} pada ${ymd(movement.date)}`);
    }
    stockLots.set(key, keyLots.filter((lot) => lot.qty > 0));
    const stock = await prisma.stock.upsert({
      where: { productId_colorId_sizeId: { productId, colorId, sizeId } },
      create: { productId, colorId, sizeId, qty: after },
      update: { qty: after },
      select: { id: true },
    });
    await prisma.stockMovement.create({
      data: {
        stockId: stock.id,
        type: movement.type,
        qty: Math.abs(delta),
        refType: movement.refType ?? null,
        refId: movement.refId ?? null,
        userId,
        note: movement.note ?? null,
        createdAt: movement.date,
      },
    });
  }

  const availableStock = (onDate?: Date) =>
    [...stockQty.entries()]
      .map(([key, total]) => {
        const lots = stockLots.get(key) ?? [];
        const qty = onDate
          ? lots.filter((lot) => lot.date <= onDate).reduce((sum, lot) => sum + lot.qty, 0)
          : total;
        return { ...stockMeta.get(key)!, qty };
      })
      .filter((item) => item.qty > 0);

  const cuttingPlan = [
    [-16, "E", "BURGUNDY", 0],
    [-14, "GS", "HITAM", 1],
    [-12, "IDH", "NAVY", 2],
    [-10, "KB", "DUSTY", 3],
    [-8, "KIM", "GOLD", 4],
    [-6, "PE", "SAGE", 0],
    [-4, "PG", "BABYBLUE", 1],
    [-2, "PS", "MAROON", 2],
  ] as const;

  console.log("Membuat cutting, pengambilan penjahit, dan kancing...");
  for (let batch = 0; batch < cuttingPlan.length; batch++) {
    const [offset, productCode, colorCode, teamIndex] = cuttingPlan[batch]!;
    const product = productByCode.get(productCode);
    const color = colorByCode.get(colorCode);
    const team = teams[teamIndex % teams.length]!;
    if (!product || !color || !apparelSizes.length) continue;

    const cutItems = apparelSizes.map((size) => ({ sizeId: size.id, qty: randInt(18, 34) }));
    const cuttingDate = at(offset);
    const cutting = await prisma.cutting.create({
      data: {
        date: cuttingDate,
        teamId: team.id,
        productId: product.id,
        colorId: color.id,
        roll: randInt(1, 4),
        surplus: randInt(0, 2),
        note: `Batch cutting ${product.code} ${color.name}`,
        items: { create: cutItems },
      },
    });

    const remaining = new Map(cutItems.map((item) => [item.sizeId, item.qty]));
    const sewistCount = batch % 4 === 0 ? 2 : 1;

    for (let s = 0; s < sewistCount; s++) {
      const candidates = apparelSizes.filter((size) => (remaining.get(size.id) ?? 0) > 0);
      const chosen = shuffled(candidates).slice(0, randInt(1, Math.min(3, candidates.length)));
      const sewingItems = chosen
        .map((size) => {
          const left = remaining.get(size.id) ?? 0;
          const qty = Math.min(left, randInt(6, 16));
          remaining.set(size.id, left - qty);
          return { sizeId: size.id, qty };
        })
        .filter((item) => item.qty > 0);

      if (!sewingItems.length) continue;

      const sewist = pick(employees);
      const total = sewingItems.reduce((sum, item) => sum + item.qty, 0);
      const settled = (batch + s) % 3 !== 2;
      const selisih = settled ? (rnd() < 0.3 ? randInt(1, 2) : 0) : 0;
      const setorQty = settled ? total - selisih : null;
      const sewingDate = at(clampDay(offset + randInt(1, 3)));
      const setorDate = settled ? at(clampDay(offset + randInt(3, 4))) : null;

      const sewing = await prisma.sewing.create({
        data: {
          date: sewingDate,
          stage: "SEWIST",
          productId: product.id,
          colorId: color.id,
          sewistId: sewist.id,
          cuttingId: cutting.id,
          suratJalan: rnd() < 0.6 ? `SJ-${compact(sewingDate)}-${String(batch + 1).padStart(2, "0")}` : null,
          setorQty,
          setorDate,
          note: settled ? "Setoran penjahit" : "Masih dikerjakan penjahit",
          items: { create: sewingItems },
        },
      });

      if (settled && setorDate) {
        const alloc = alokasiSelisih(sewingItems, total - (setorQty ?? total));
        for (const item of sewingItems) {
          const qty = alloc.get(item.sizeId) ?? 0;
          if (qty <= 0) continue;
          await moveStock(product.id, color.id, item.sizeId, qty, {
            type: "PRODUCTION_IN",
            refType: "PRODUCTION",
            refId: sewing.id,
            note: `Setor jahit ${sewist.name} - ${product.code} - selisih ${total - (setorQty ?? total)}`,
            date: setorDate,
          });
        }
      }
    }

    if (batch % 2 === 1) {
      const buttonDate = at(clampDay(offset + randInt(4, 6)));
      const stockForBatch = availableStock(buttonDate).filter(
        (item) => item.productId === product.id && item.colorId === color.id,
      );
      const chosen = shuffled(stockForBatch).slice(0, Math.min(2, stockForBatch.length));
      if (chosen.length) {
        const buttonItems = chosen.map((item) => ({
          sizeId: item.sizeId,
          qty: Math.min(item.qty, randInt(2, 8)),
        }));
        const total = buttonItems.reduce((sum, item) => sum + item.qty, 0);
        const selisih = rnd() < 0.25 ? 1 : 0;
        const setorQty = total - selisih;
        const setorDate = at(clampDay(offset + randInt(6, 7)));
        const sewist = pick(employees);

        const buttoning = await prisma.sewing.create({
          data: {
            date: buttonDate,
            stage: "BUTTONING",
            productId: product.id,
            colorId: color.id,
            sewistId: sewist.id,
            cuttingId: cutting.id,
            suratJalan: `SJ-${compact(buttonDate)}-K${String(batch + 1).padStart(2, "0")}`,
            setorQty,
            setorDate,
            note: "Pemasangan kancing dan finishing",
            items: { create: buttonItems },
          },
        });

        for (const item of buttonItems) {
          await moveStock(product.id, color.id, item.sizeId, -item.qty, {
            type: "PRODUCTION_OUT",
            refType: "PRODUCTION",
            refId: buttoning.id,
            note: `Ambil kancing - ${product.code} ${color.name}`,
            date: buttonDate,
          });
        }

        const alloc = alokasiSelisih(buttonItems, selisih);
        for (const item of buttonItems) {
          const qty = alloc.get(item.sizeId) ?? 0;
          if (qty <= 0) continue;
          await moveStock(product.id, color.id, item.sizeId, qty, {
            type: "PRODUCTION_IN",
            refType: "PRODUCTION",
            refId: buttoning.id,
            note: `Setor kancing ${sewist.name} - ${product.code}`,
            date: setorDate,
          });
        }
      }
    }
  }

  console.log("Membuat order marketplace dan pengiriman...");
  const orderPlans = [
    [-11, "SHOPEE", "PENDING"],
    [-10, "TIKTOK", "PICKING"],
    [-9, "LIVE", "PICKED"],
    [-7, "SHOPEE", "READY_TO_SHIP"],
    [-5, "OFFLINE", "SHIPPED"],
    [-3, "TIKTOK", "COMPLETED"],
    [-1, "SHOPEE", "RETURNED"],
  ] as const;

  const orderSeq = new Map<string, number>();
  const shippingSeq = new Map<string, number>();

  for (let index = 0; index < orderPlans.length; index++) {
    const [offset, channel, status] = orderPlans[index]!;
    const orderDate = at(offset);
    const stock = shuffled(availableStock(orderDate)).slice(0, randInt(1, 2));
    if (!stock.length) continue;

    const items = stock.map((entry) => {
      const product = products.find((p) => p.id === entry.productId)!;
      const qty = Math.min(entry.qty, randInt(1, 4));
      return {
        productId: entry.productId,
        colorId: entry.colorId,
        sizeId: entry.sizeId,
        orderedQty: qty,
        unitPrice: product.basePrice,
        subtotal: qty * product.basePrice,
      };
    });

    const totalQty = items.reduce((sum, item) => sum + item.orderedQty, 0);
    const totalAmount = items.reduce((sum, item) => sum + item.subtotal, 0);
    const key = compact(orderDate);
    const seq = (orderSeq.get(key) ?? 0) + 1;
    orderSeq.set(key, seq);
    const shippingNumber = status === "SHIPPED" || status === "COMPLETED" || status === "RETURNED"
      ? `RESI${key}${String((shippingSeq.get(key) ?? 0) + 1).padStart(3, "0")}`
      : null;
    if (shippingNumber) shippingSeq.set(key, (shippingSeq.get(key) ?? 0) + 1);

    const order = await prisma.salesOrder.create({
      data: {
        orderNumber: `ORD-${key}-${String(seq).padStart(3, "0")}`,
        date: orderDate,
        entityId: pick(entities).id,
        channel,
        status,
        totalQty,
        totalAmount,
        customerName: pick(CUSTOMERS),
        customerPhone: `08${randInt(11, 89)}${String(randInt(1000000, 9999999))}`,
        shippingNumber,
        note: `Order ${channel} - ${status}`,
        items: { create: items },
      },
      include: { items: true },
    });

    if (status !== "PENDING") {
      const picking = await prisma.picking.create({
        data: {
          orderId: order.id,
          pickedByUser: userId,
          pickedAt: status === "PICKING" ? null : at(clampDay(offset + 1)),
          note: status === "PICKING" ? "Sedang disiapkan gudang" : "Barang sudah diambil",
          items: {
            create: order.items.map((item) => ({
              orderItemId: item.id,
              actualQty: status === "PICKING" ? 0 : item.orderedQty,
              note: status === "PICKING" ? "Menunggu picking" : null,
            })),
          },
        },
      });

      if (status === "SHIPPED" || status === "COMPLETED" || status === "RETURNED") {
        const shippedAt = at(clampDay(offset + 2));
        await prisma.shipment.create({
          data: {
            orderId: order.id,
            shippingNumber: shippingNumber!,
            shippedAt,
            userId,
            items: {
              create: order.items.map((item) => ({ orderItemId: item.id, qty: item.orderedQty })),
            },
          },
        });

        for (const item of order.items) {
          await moveStock(item.productId, item.colorId ?? "", item.sizeId ?? "", -item.orderedQty, {
            type: "SALE_SHIPMENT",
            refType: "SHIPMENT",
            refId: picking.id,
            note: `Kirim ${order.orderNumber} - ${shippingNumber}`,
            date: shippedAt,
          });
        }

        if (status === "RETURNED" && order.items[0]) {
          const returItem = order.items[0];
          const qty = Math.min(1, returItem.orderedQty);
          const returDate = at(clampDay(offset + 4));
          await prisma.return.create({
            data: {
              orderId: order.id,
              date: returDate,
              userId,
              note: "Retur layak jual",
              items: {
                create: [{ orderItemId: returItem.id, qty, restock: true }],
              },
            },
          });
          await moveStock(returItem.productId, returItem.colorId ?? "", returItem.sizeId ?? "", qty, {
            type: "RETURN_IN",
            refType: "RETURN",
            refId: order.id,
            note: `Retur masuk ${order.orderNumber}`,
            date: returDate,
          });
        }
      }
    }
  }

  console.log("Membuat transaksi penjualan barang jadi...");
  const salePlans = [
    [-12, "SHOPEE"],
    [-10, "TIKTOK"],
    [-8, "LIVE"],
    [-6, "OFFLINE"],
    [-4, "SHOPEE"],
    [-3, "TIKTOK"],
    [-2, "LIVE"],
    [-1, "OFFLINE"],
  ] as const;

  const saleSeq = new Map<string, number>();
  const sales: { id: string; number: string; date: Date; items: { productId: string; colorId: string | null; sizeId: string | null; qty: number }[] }[] = [];

  for (const [offset, channel] of salePlans) {
    const date = at(offset);
    const key = compact(date);
    const stock = shuffled(availableStock(date)).slice(0, randInt(1, 3));
    if (!stock.length) continue;

    const items = stock.map((entry) => ({
      productId: entry.productId,
      colorId: entry.colorId,
      sizeId: entry.sizeId,
      qty: Math.min(entry.qty, randInt(1, 3)),
    }));

    const seq = (saleSeq.get(key) ?? 0) + 1;
    saleSeq.set(key, seq);
    const number = `TRX-${key}-${String(seq).padStart(3, "0")}`;

    const sale = await prisma.saleTransaction.create({
      data: {
        number,
        date,
        channel,
        status: "COMPLETED",
        note: `Penjualan ${channel}`,
        userId,
        items: { create: items },
      },
    });

    for (const item of items) {
      await moveStock(item.productId, item.colorId, item.sizeId, -item.qty, {
        type: "SALES_OUT",
        refType: "SALE",
        refId: sale.id,
        note: `Penjualan ${number}`,
        date,
      });
    }

    const amount = items.reduce((sum, item) => {
      const product = products.find((p) => p.id === item.productId)!;
      return sum + item.qty * product.basePrice;
    }, 0);
    await prisma.cashTransaction.create({
      data: {
        entityId: pick(entities).id,
        date,
        description: `Penerimaan penjualan ${number}`,
        receiptNo: number,
        type: "IN",
        category: "SALES",
        amount,
      },
    });

    sales.push({ id: sale.id, number, date, items });
  }

  if (sales.length) {
    const cancelled = sales[sales.length - 1]!;
    const cancelDate = at(0);
    await prisma.saleTransaction.update({
      where: { id: cancelled.id },
      data: { status: "CANCELLED", cancelledAt: cancelDate },
    });
    for (const item of cancelled.items) {
      await moveStock(item.productId, item.colorId ?? "", item.sizeId ?? "", item.qty, {
        type: "SALES_REVERSAL",
        refType: "SALE",
        refId: cancelled.id,
        note: `Pembalik ${cancelled.number}`,
        date: cancelDate,
      });
    }
  }

  console.log("Membuat presensi, payroll, target, dan kas operasional...");
  const attendanceCodes: AttendanceCode[] = ["WORK", "WORK", "WORK", "WORK", "LEAVE", "SICK", "MENSTRUAL"];
  const attendance: { employeeId: string; date: Date; code: AttendanceCode }[] = [];
  for (const employee of employees) {
    for (let offset = -10; offset <= -1; offset++) {
      const date = at(offset);
      const weekday = date.getUTCDay();
      if (weekday === 0 || weekday === 6) continue;
      attendance.push({ employeeId: employee.id, date, code: pick(attendanceCodes) });
    }
  }
  await prisma.attendance.createMany({ data: attendance });

  const previousMonth = M === 0 ? { year: Y - 1, month: 12 } : { year: Y, month: M };
  const currentMonth = { year: Y, month: M + 1 };
  let previousPayrollTotal = 0;

  for (const employee of employees) {
    const overtime = randInt(0, 250_000);
    const bonus = randInt(0, 200_000);
    const deduction = rnd() < 0.3 ? randInt(50_000, 150_000) : 0;
    const total = employee.baseSalary + employee.transportAllowance + overtime + bonus - deduction;
    previousPayrollTotal += total;
    await prisma.payroll.create({
      data: {
        employeeId: employee.id,
        year: previousMonth.year,
        month: previousMonth.month,
        basePay: employee.baseSalary,
        transport: employee.transportAllowance,
        overtime,
        bonus,
        deduction,
        total,
        status: "PAID",
        paidAt: at(-8),
        note: "Gaji bulan lalu sudah dibayar",
      },
    });

    const currentTotal = employee.baseSalary + employee.transportAllowance;
    await prisma.payroll.create({
      data: {
        employeeId: employee.id,
        year: currentMonth.year,
        month: currentMonth.month,
        basePay: employee.baseSalary,
        transport: employee.transportAllowance,
        overtime: 0,
        bonus: 0,
        deduction: 0,
        total: currentTotal,
        status: "DRAFT",
        note: "Draft payroll bulan berjalan",
      },
    });
  }

  await prisma.salesTarget.createMany({
    data: [
      {
        year: previousMonth.year,
        month: previousMonth.month,
        targetPcs: 1_800,
        targetAmount: 120_000_000,
        commissionPct: 2,
        upTargetPct: 3,
      },
      {
        year: currentMonth.year,
        month: currentMonth.month,
        targetPcs: 2_000,
        targetAmount: 135_000_000,
        commissionPct: 2,
        upTargetPct: 3,
      },
    ],
  });

  const operationalPlans = [
    [-17, "OPERATIONAL", 0],
    [-13, "OPERATIONAL", 1],
    [-9, "OPERATIONAL", 2],
    [-6, "OPERATIONAL", 3],
    [-4, "OPERATIONAL", 4],
    [-2, "OPERATIONAL", 5],
  ] as const;
  for (const [offset, category, index] of operationalPlans) {
    const [description, amount] = OPERATIONAL[index]!;
    await prisma.cashTransaction.create({
      data: {
        entityId: pick(entities).id,
        date: at(offset),
        description,
        type: "OUT",
        category: category as CashCategory,
        amount,
      },
    });
  }
  await prisma.cashTransaction.create({
    data: {
      entityId: pick(entities).id,
      date: at(-8),
      description: `Pembayaran gaji ${previousMonth.month}/${previousMonth.year}`,
      type: "OUT",
      category: "PAYROLL",
      amount: previousPayrollTotal,
    },
  });

  await prisma.stockScan.createMany({
    data: [
      { code: "SCAN-DEMO-01", qty: 12, note: "Hitung cepat stok gudang", userId },
      { code: "SCAN-DEMO-02", qty: 8, note: "Verifikasi barang jadi", userId },
      { code: "SCAN-DEMO-03", qty: 5, note: "Cek packing", userId },
    ],
  });

  const [cuttingCount, sewingCount, stockCount, saleCount, orderCount, movementCount] = await Promise.all([
    prisma.cutting.count(),
    prisma.sewing.count(),
    prisma.stock.count(),
    prisma.saleTransaction.count(),
    prisma.salesOrder.count(),
    prisma.stockMovement.count(),
  ]);

  console.log("Selesai.");
  console.log(`  Cutting: ${cuttingCount}`);
  console.log(`  Sewing: ${sewingCount}`);
  console.log(`  Baris stok barang jadi: ${stockCount}`);
  console.log(`  Mutasi stok: ${movementCount}`);
  console.log(`  Order: ${orderCount}`);
  console.log(`  Transaksi penjualan: ${saleCount}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
