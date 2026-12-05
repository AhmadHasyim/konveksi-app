import ExcelJS from "exceljs";
import { CSV_HEADERS } from "@/features/order/csv";
import type { LaporanDailyRow } from "@/features/analytics/laporan";
import type { RecapRow } from "@/features/seller-bonus/queries";
import type { ProduksiReportRow, ProduksiReportSummary } from "@/features/produksi/report";


/** Builder file .xlsx (server-only) — dipakai route /api/export/* */

const MONEY = "#,##0";
const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF0D9488" }, // teal-600 — ikut tema aplikasi
};

function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = HEADER_FILL;
}

function cellToString(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const result = (v as { result?: unknown }).result;
    return result === null || result === undefined ? "" : String(result);
  }
  return String(v);
}

/** Baca .xlsx → tabel string (jalur impor §37 + test unit tanpa DB). */
export async function xlsxToTable(buf: ArrayBuffer): Promise<string[][]> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const table: string[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const values = row.values as unknown[];
    table.push(values.slice(1).map(cellToString)); // exceljs 1-based
  });
  return table;
}

async function toBuffer(wb: ExcelJS.Workbook): Promise<Buffer> {
  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out as ArrayBuffer);
}

/** Laporan penjualan harian (§26). */
export async function laporanHarianXlsx(
  rows: LaporanDailyRow[],
  totals: { totalAmount: number; totalQty: number; orderCount: number },
  range: string,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "KonveksiApp";
  const ws = wb.addWorksheet(`Laporan ${range}`);
  ws.columns = [
    { header: "Tanggal", key: "date", width: 14 },
    { header: "Jumlah order", key: "orders", width: 14 },
    { header: "Total qty", key: "qty", width: 12 },
    { header: "Total omzet", key: "amount", width: 18 },
  ];
  styleHeader(ws.getRow(1));
  for (const r of rows) {
    ws.addRow({ date: r.date, orders: r.orders, qty: r.qty, amount: r.amount });
  }
  ws.getColumn("amount").numFmt = MONEY;
  const tr = ws.addRow({ date: "TOTAL", orders: totals.orderCount, qty: totals.totalQty, amount: totals.totalAmount });
  tr.font = { bold: true };
  tr.getCell("amount").numFmt = MONEY;
  ws.views = [{ state: "frozen", ySplit: 1 }];
  return toBuffer(wb);
}

/** Laporan keuangan owner — KPI + komposisi per marketplace (SENSITIF: route sudah gate FINANCIAL_REPORT_VIEW). */
export async function laporanKeuanganXlsx(
  agg: {
    revenue: number;
    hpp: number;
    margin: number;
    marginPct: number;
    orderCount: number;
    qty: number;
    perChannel: { channel: string; revenue: number }[];
  },
  cash: { in: number; out: number; balance: number; count: number },
  period: string,
  channelLabel: (c: string) => string,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(`Keuangan ${period}`);
  ws.columns = [
    { header: "Metrik", key: "metric", width: 34 },
    { header: "Nilai", key: "value", width: 20 },
  ];
  styleHeader(ws.getRow(1));
  ws.addRow({ metric: "Pendapatan" }).getCell(2).numFmt = MONEY;
  ws.getCell(ws.rowCount, 2).value = agg.revenue;
  ws.addRow({ metric: "HPP" }).getCell(2).numFmt = MONEY;
  ws.getCell(ws.rowCount, 2).value = agg.hpp;
  ws.addRow({ metric: "Laba Kotor" }).getCell(2).numFmt = MONEY;
  ws.getCell(ws.rowCount, 2).value = agg.margin;
  ws.addRow({ metric: "Margin (%)", value: agg.marginPct });
  ws.addRow({ metric: "Order", value: agg.orderCount });
  ws.addRow({ metric: "Qty terjual", value: agg.qty });
  ws.addRow({ metric: "Kas Masuk" }).getCell(2).numFmt = MONEY;
  ws.getCell(ws.rowCount, 2).value = cash.in;
  ws.addRow({ metric: "Kas Keluar" }).getCell(2).numFmt = MONEY;
  ws.getCell(ws.rowCount, 2).value = cash.out;
  ws.addRow({ metric: "Saldo Periode" }).getCell(2).numFmt = MONEY;
  ws.getCell(ws.rowCount, 2).value = cash.balance;

  if (agg.perChannel.length) {
    ws.addRow({});
    const head = ws.addRow({ metric: "Marketplace", value: "Omzet" });
    styleHeader(head);
    for (const c of agg.perChannel) {
      const r = ws.addRow({ metric: channelLabel(c.channel), value: c.revenue });
      r.getCell(2).numFmt = MONEY;
    }
  }
  ws.views = [{ state: "frozen", ySplit: 1 }];
  return toBuffer(wb);
}

/** Template impor order (.xlsx) — baris header + contoh. */
export async function templateOrderXlsx(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Order");
  ws.columns = [
    ...CSV_HEADERS.map((h) => ({ header: h, key: h, width: h === "pelanggan" || h === "catatan" ? 20 : 15 })),
  ];
  styleHeader(ws.getRow(1));
  ws.addRow({
    tanggal: "2026-10-03", channel: "SHOPEE", pelanggan: "Siti Aminah", telepon: "08123456789",
    resi: "SPX123456789", kode_produk: "PJ01", qty: 2, harga_satuan: 85000, catatan: "",
  });
  ws.addRow({
    tanggal: "03/10/2026", channel: "TIKTOK", pelanggan: "Budi", telepon: "08987654321",
    resi: "", kode_produk: "G01", qty: 1, harga_satuan: 58500, catatan: "tanpa resi",
  });
  ws.views = [{ state: "frozen", ySplit: 1 }];
  return toBuffer(wb);
}

/** Rekap bonus seller per periode (LIVE + VIDEO, 0,2% default). */
export async function sellerBonusXlsx(
  rows: RecapRow[],
  periodName: string,
  totals: { totalRevenue: number; totalBonus: number },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "KonveksiApp";
  const ws = wb.addWorksheet("Bonus Seller");
  ws.columns = [
    { header: "Seller", key: "seller", width: 28 },
    { header: "Kode", key: "code", width: 12 },
    { header: "Qty LIVE", key: "qtyLive", width: 11 },
    { header: "Qty VIDEO", key: "qtyVideo", width: 11 },
    { header: "Omzet LIVE", key: "revLive", width: 16 },
    { header: "Omzet VIDEO", key: "revVideo", width: 16 },
    { header: "Total Omzet", key: "revenue", width: 18 },
    { header: "Bonus %", key: "percent", width: 9 },
    { header: "Nominal Bonus", key: "bonus", width: 16 },
    { header: "Status", key: "status", width: 20 },
  ];
  styleHeader(ws.getRow(1));
  for (const row of rows) {
    const values: Record<string, string | number> = {
      seller: row.sellerName,
      code: row.sellerCode,
      qtyLive: row.totalQtyLive,
      qtyVideo: row.totalQtyVideo,
      revLive: row.revenueLive,
      revVideo: row.revenueVideo,
      revenue: row.totalRevenue,
      percent: row.bonusPercent,
      bonus: row.bonusAmount,
      status: row.status,
    };
    const added = ws.addRow(values);
    for (const key of ["revLive", "revVideo", "revenue", "bonus"]) {
      added.getCell(key).numFmt = MONEY;
    }
  }
  const total = ws.addRow({
    seller: "TOTAL",
    revenue: totals.totalRevenue,
    bonus: totals.totalBonus,
  });
  total.font = { bold: true };
  total.getCell("revenue").numFmt = MONEY;
  total.getCell("bonus").numFmt = MONEY;
  ws.views = [{ state: "frozen", ySplit: 1 }];
  const info = wb.addWorksheet("Info");
  info.columns = [
    { header: "Keterangan", key: "label", width: 24 },
    { header: "Nilai", key: "value", width: 30 },
  ];
  styleHeader(info.getRow(1));
  info.addRow({ label: "Periode", value: periodName });
  info.addRow({ label: "Rumus", value: "Bonus = (Omzet LIVE + Omzet VIDEO) x persen / 100" });
  info.addRow({ label: "Status", value: "Snapshot disahkan tidak berubah otomatis" });
  return toBuffer(wb);
}

const PRODUCTION_STAGE_LABEL: Record<string, string> = {
  CUTTING: "Cutting",
  SEWIST: "Penjahit",
  BUTTONING: "Kancing",
};

/** Laporan hasil produksi (cutting/penjahit/kancing + setoran). */
export async function laporanProduksiXlsx(
  rows: ProduksiReportRow[],
  summary: ProduksiReportSummary,
  period: string,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "KonveksiApp";
  const ws = wb.addWorksheet("Hasil Produksi");
  ws.columns = [
    { header: "Tanggal", key: "date", width: 13 },
    { header: "Tahap", key: "stage", width: 12 },
    { header: "Aktor", key: "actor", width: 22 },
    { header: "Kode", key: "code", width: 12 },
    { header: "Produk", key: "product", width: 26 },
    { header: "Warna", key: "color", width: 15 },
    { header: "Dipotong/Diambil", key: "qty", width: 17 },
    { header: "Disetor", key: "setor", width: 12 },
    { header: "Selisih", key: "delta", width: 10 },
    { header: "Keterangan", key: "note", width: 30 },
  ];
  styleHeader(ws.getRow(1));
  for (const r of rows) {
    ws.addRow({
      date: r.date.slice(0, 10),
      stage: PRODUCTION_STAGE_LABEL[r.stage] ?? r.stage,
      actor: r.actor,
      code: r.productCode,
      product: r.productName,
      color: r.colorName,
      qty: r.qty,
      setor: r.setor ?? "",
      delta: r.delta ?? "",
      note: r.keterangan ?? "",
    });
  }
  ws.views = [{ state: "frozen", ySplit: 1 }];

  const info = wb.addWorksheet("Ringkasan");
  info.columns = [
    { header: "Ringkasan", key: "label", width: 26 },
    { header: "Nilai", key: "value", width: 20 },
  ];
  styleHeader(info.getRow(1));
  info.addRow({ label: "Periode", value: period });
  info.addRow({ label: "Total cutting (pcs)", value: summary.cuttingPcs });
  info.addRow({ label: "Penjahit diambil (pcs)", value: summary.sewistGiven });
  info.addRow({ label: "Penjahit disetor (pcs)", value: summary.sewistSetor });
  info.addRow({ label: "Penjahit selisih (pcs)", value: summary.sewistSelisih });
  info.addRow({ label: "Kancing diambil (pcs)", value: summary.buttoningGiven });
  info.addRow({ label: "Kancing disetor (pcs)", value: summary.buttoningSetor });
  info.addRow({ label: "Kancing selisih (pcs)", value: summary.buttoningSelisih });
  info.addRow({ label: "Total disetor (pcs)", value: summary.totalSetor });
  return toBuffer(wb);
}