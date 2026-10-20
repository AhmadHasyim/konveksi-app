export const appConfig = {
  name: "Sistem Manajemen Konveksi & Penjualan",
  shortName: "KonveksiApp",
  brandName: "GLAMORE KEBAYA",
  brandSubtitle: "MANAGEMENT SYSTEM",
  description:
    "Aplikasi internal untuk manajemen konveksi, penjualan, produksi, stok, target sales, bonus, payroll, dan reporting.",
  version: "0.1.0",
  footerNote: "GLAMORE KEBAYA MANAGEMENT SYSTEM",
} as const;

export type AppConfig = typeof appConfig;
