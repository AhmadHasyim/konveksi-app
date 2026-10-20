/**
 * Test logika alur produksi (alokasi selisih setor) — tanpa DB/auth.
 * Jalankan: npx tsx scripts/test-alur-produksi.ts
 */
import { alokasiSelisih } from "../src/features/produksi/core";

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
const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

// Contoh spesifikasi: Budi ambil S=50 M=100 L=50 (total 200), setor 195 → selisih 1.
const items = [
  { sizeId: "S", qty: 50 },
  { sizeId: "M", qty: 100 },
  { sizeId: "L", qty: 50 },
];

const a1 = alokasiSelisih(items, 1);
ok("selisih 1 → total masuk 199", sum(a1) === 199, `S=${a1.get("S")} M=${a1.get("M")} L=${a1.get("L")}`);
ok("selisih 1 dipotong dari ukuran terbesar (M)", a1.get("M") === 99 && a1.get("S") === 50 && a1.get("L") === 50);

const a0 = alokasiSelisih(items, 0);
ok("selisih 0 → semua penuh", sum(a0) === 200 && a0.get("M") === 100);

// Selisih besar melebihi satu ukuran: potongan menyebar ke ukuran besar dulu.
// Tie qty (L & S sama-sama 50) dipotong mengikuti urutan input (sort stabil).
const a2 = alokasiSelisih(items, 120);
ok("selisih 120 → total 80", sum(a2) === 80, `M=${a2.get("M")} S=${a2.get("S")} L=${a2.get("L")}`);
ok("M habis dulu (100), sisa 20 dari tie berikutnya (S)", a2.get("M") === 0 && a2.get("S") === 30 && a2.get("L") === 50);

const a3 = alokasiSelisih(items, 999);
ok("selisih > total → semua 0, tak negatif", sum(a3) === 0 && [...a3.values()].every((v) => v >= 0));

const a4 = alokasiSelisih([{ sizeId: "ALL", qty: 10 }], 0);
ok("single ukuran tanpa selisih", a4.get("ALL") === 10);

console.log(`\n${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
