/**
 * Test query Produksi (posisi barang, selisih, stok masuk) — tanpa auth.
 * Jalankan: npx tsx scripts/test-produksi.ts
 */
import {
  getTrackingSummary,
  getPenjahitHoldings,
  getSelisihReport,
  getPurchases,
} from "../src/features/produksi/queries";

let pass = 0;
let fail = 0;
function ok(name: string, cond: boolean, extra = "") {
  if (cond) {
    pass++;
    console.log(`PASS  ${name}${extra ? ` — ${extra}` : ""}`);
  } else {
    fail++;
    console.log(`FAIL  ${name}${extra ? ` — ${extra}` : ""}`);
  }
}

async function main() {
  const summary = await getTrackingSummary();
  ok("tracking: field lengkap", typeof summary.fabricActive === "number" && typeof summary.finishedGoodsPcs === "number");
  ok("tracking: series tepat 6 bulan", summary.cuttingSeries.length === 6, summary.cuttingSeries.map((s) => s.month).join(","));
  ok("tracking: lowStock max 5", summary.lowStock.length <= 5);

  const holdings = await getPenjahitHoldings();
  ok("holdings: hanya yang > 0", holdings.every((h) => h.held > 0), `${holdings.length} penjahit`);

  const report = await getSelisihReport();
  ok(
    "selisih: total konsisten (diberikan − kembali = selisih)",
    report.totalGiven - report.totalSetor === report.totalSelisih,
    `${report.totalGiven} − ${report.totalSetor} = ${report.totalSelisih}`,
  );
  ok(
    "selisih: Σ per-penjahit = total",
    report.perSewist.reduce((a, h) => a + h.held, 0) === report.totalSelisih,
  );

  const purchases = await getPurchases();
  ok(
    "stok masuk: riwayat & opsi bahan/warna tersedia",
    Array.isArray(purchases.rows) && purchases.colors.length > 0 && purchases.fabrics.length > 0,
    `${purchases.rows.length} transaksi, ${purchases.fabrics.length} bahan, ${purchases.colors.length} warna`,
  );
  if (purchases.suppliers.length === 0) {
    console.log("INFO  supplier belum diisi — isi via /master/supplier sebelum catat stok masuk");
  }

  console.log(`\n${pass} pass, ${fail} fail`);
  if (fail > 0) process.exit(1);
}

main();
