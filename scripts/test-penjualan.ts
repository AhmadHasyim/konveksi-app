/**
 * Test logic murni penjualan: merge item duplikat + format nomor.
 * Jalankan: npx tsx scripts/test-penjualan.ts
 */
import { mergeSaleItems, saleNumber } from "../src/features/penjualan/core";

let pass = 0;
let fail = 0;

function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}`, detail !== undefined ? JSON.stringify(detail) : "");
  }
}

function main() {
  // 1) Duplikat (produk+warna+ukuran sama) digabung jadi satu baris.
  const merged = mergeSaleItems([
    { productId: "p1", colorId: "c1", sizeId: "s1", qty: 5 },
    { productId: "p1", colorId: "c1", sizeId: "s1", qty: 3 },
  ]);
  check("duplikat digabung jadi 1 baris", merged.length === 1, merged);
  check("qty akumulasi 5+3=8", merged[0]?.qty === 8, merged[0]);

  // 2) Kombinasi berbeda tidak digabung.
  const diff = mergeSaleItems([
    { productId: "p1", colorId: "c1", sizeId: "s1", qty: 2 },
    { productId: "p1", colorId: "c1", sizeId: "s2", qty: 4 },
    { productId: "p1", colorId: "c2", sizeId: "s1", qty: 1 },
  ]);
  check("ukuran & warna berbeda tetap terpisah (3 baris)", diff.length === 3, diff);

  // 3) Urutan kemunculan pertama dipertahankan.
  const order = mergeSaleItems([
    { productId: "p2", colorId: "", sizeId: "", qty: 1 },
    { productId: "p1", colorId: "", sizeId: "", qty: 1 },
    { productId: "p2", colorId: "", sizeId: "", qty: 1 },
  ]);
  check("urutan asli dipertahankan (p2 dulu)", order[0]?.productId === "p2" && order[1]?.productId === "p1", order);
  check("p2 digabung = 2", order[0]?.qty === 2, order[0]);

  // 4) Input tidak dimutasi (copy per baris).
  const src = [{ productId: "p9", colorId: "", sizeId: "", qty: 7 }];
  mergeSaleItems([...src, { productId: "p9", colorId: "", sizeId: "", qty: 1 }]);
  check("input asli tidak dimutasi", src[0].qty === 7, src[0]);

  // 5) Format nomor TRX.
  check("nomor TRX-20261009-001", saleNumber("2026-10-09", 1) === "TRX-20261009-001");
  check("urutan dua digit urut (12)", saleNumber("2026-10-09", 12) === "TRX-20261009-012");

  console.log(`\n${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
}

main();
