import type { Metadata } from "next";
import Link from "next/link";
import { Lightbulb, type LucideIcon } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { PrintButton } from "@/components/shared/print-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Alur Kerja" };

// ---------------------------------------------------------------------------
// Panduan alur untuk USER AKHIR — bahasa sederhana, tanpa istilah teknis.
// Boleh dicetak (tombol Cetak) dan dikirim sebagai PDF.
// ---------------------------------------------------------------------------

interface Step {
  n: number;
  title: string;
  desc: string;
  href?: string;
  linkLabel?: string;
  who?: string; // siapa yang mengerjakan
}

interface Flow {
  title: string;
  subtitle: string;
  tone: "teal" | "emerald" | "amber" | "rose";
  icon: LucideIcon;
  steps: Step[];
  tip?: string;
}

const TONES = {
  teal: { bar: "bg-teal-600", chip: "bg-teal-50 border-teal-200 text-teal-700" },
  emerald: { bar: "bg-emerald-600", chip: "bg-emerald-50 border-emerald-200 text-emerald-700" },
  amber: { bar: "bg-amber-500", chip: "bg-amber-50 border-amber-200 text-amber-700" },
  rose: { bar: "bg-rose-500", chip: "bg-rose-50 border-rose-200 text-rose-700" },
};

const FLOWS: Flow[] = [
  {
    title: "Alur 1 — Produksi: dari kain sampai barang jadi",
    subtitle: "Dikerjakan berurutan tiap ada order produksi. Langkah 1 cukup sekali di awal.",
    tone: "emerald",
    icon: Lightbulb,
    steps: [
      {
        n: 1,
        title: "Isi Master Data (sekali saja)",
        desc: "Produk, warna, ukuran, bahan baku, karyawan, dan supplier diisi sekali — supaya pilihan tersedia di semua form.",
        href: "/master/produk",
        linkLabel: "Master Produk",
        who: "Admin",
      },
      {
        n: 2,
        title: "Catat bahan masuk",
        desc: "Kain/bahan diterima dari supplier → catat: tanggal, supplier, bahan, warna, jumlah, harga. Stok bahan naik.",
        href: "/produksi/stok-masuk-bahan",
        linkLabel: "Stok Masuk Bahan",
        who: "Gudang",
      },
      {
        n: 3,
        title: "Catat bahan keluar ke cutting",
        desc: "Bahan diserahkan ke tim cutting → catat jumlahnya. Stok bahan turun otomatis.",
        href: "/produksi/pengeluaran-bahan",
        linkLabel: "Pengeluaran Bahan",
        who: "Gudang",
      },
      {
        n: 4,
        title: "Catat hasil cutting",
        desc: "Potong kain per ukuran (mis. S=100, M=150, L=150, XL=100). Belum menambah stok barang jadi — masih semi jadi.",
        href: "/produksi/hasil",
        linkLabel: "Hasil Produksi → Catat Cutting",
        who: "Produksi",
      },
      {
        n: 5,
        title: "Penjahit & kancing ambil barang",
        desc: "Di menu yang sama → “Catat Pengambilan”, pilih tahap Penjahit atau Kancing + jumlah per ukuran. Sistem menghitung siapa masih memegang berapa. Tahap kancing = barang keluar gudang dulu.",
        href: "/produksi/hasil",
        linkLabel: "Hasil Produksi → Catat Pengambilan",
        who: "Produksi",
      },
      {
        n: 6,
        title: "Setor hasil kembali",
        desc: "Klik “Setor” pada baris yang sudah selesai. Selisih (kurang/rusak) dihitung otomatis — stok barang jadi naik sesuai jumlah disetor.",
        href: "/produksi/hasil",
        linkLabel: "Hasil Produksi → Setor",
        who: "Produksi",
      },
    ],
    tip: "Bingung mulai dari mana? Buka menu Produksi — di atas halaman ada kartu “Alur Penginputan” langkah 1–6 yang bisa diklik langsung. Aturan pengaman: stok tidak boleh minus, pengambilan tidak boleh melebihi sisa potongan, dan setor hanya bisa sekali per baris.",
  },
  {
    title: "Alur 2 — Jual langsung (toko / reseller / offline)",
    subtitle: "Stok berkurang saat transaksi disimpan; riwayat tidak pernah dihapus.",
    tone: "teal",
    icon: Lightbulb,
    steps: [
      {
        n: 1,
        title: "Buat transaksi penjualan",
        desc: "Penjualan → “Transaksi Baru”: pilih produk, warna, ukuran, tanggal, channel (boleh kosong), jumlah pcs, dan harga satuan — boleh banyak item sekaligus dalam satu transaksi. Total rupiah terhitung otomatis. Simpan → nomor TRX + stok barang jadi otomatis berkurang. Kalau stok kurang, sistem menolak dan menyebutkan sisa stok.",
        href: "/penjualan/transaksi",
        linkLabel: "Transaksi Penjualan",
        who: "Admin / Penjualan",
      },
      {
        n: 2,
        title: "Salah input?",
        desc: "Jangan hapus — klik “Batalkan” pada barisnya. Stok dikembalikan otomatis lewat transaksi pembalik, riwayat tetap ada dengan status Dibatalkan.",
        href: "/penjualan/transaksi",
        linkLabel: "Riwayat & pembatalan",
        who: "Admin",
      },
    ],
    tip: "Sebelum Simpan, cek 3 hal: tanggal, warna+ukuran, dan harga per pcs (bukan total). Salah input? Klik Batalkan — jangan membuat transaksi baru sebagai penutup.",
  },
  {
    title: "Alur 3 — Pesanan marketplace (Shopee / TikTok / Live)",
    subtitle: "Order tidak langsung mengurangi stok — stok berkurang saat pengiriman dikonfirmasi.",
    tone: "teal",
    icon: Lightbulb,
    steps: [
      {
        n: 1,
        title: "Masukkan order",
        desc: "Menu Order & Resi: input manual satu per satu, atau Impor CSV/Excel hasil export marketplace. Tambahkan nomor resi begitu ada.",
        href: "/order",
        linkLabel: "Order & Resi",
        who: "Admin / Sales",
      },
      {
        n: 2,
        title: "Siapkan barang (Picking)",
        desc: "Pesanan yang sudah ada resi disiapkan fisiknya di menu Picking — cek jumlah tiap ukuran yang benar-benar diambil.",
        href: "/picking",
        linkLabel: "Picking",
        who: "Gudang",
      },
      {
        n: 3,
        title: "Konfirmasi pengiriman",
        desc: "Setelah barang diserahkan ke ekspedisi → Pengiriman → konfirmasi. Stok baru berkurang di langkah ini (jumlah aktual yang dikirim).",
        href: "/pengiriman",
        linkLabel: "Pengiriman",
        who: "Gudang / Admin",
      },
      {
        n: 4,
        title: "Barang dikembalikan pembeli?",
        desc: "Catat di menu Retur. Pilih sumbernya: Order marketplace atau Transaksi Penjualan. Centang “restock” hanya bila barang layak jual kembali — stok naik otomatis.",
        href: "/retur",
        linkLabel: "Retur",
        who: "Admin",
      },
    ],
  },
  {
    title: "Alur 4 — Pantauan stok & kinerja",
    subtitle: "Tidak perlu input — semua angka dihitung dari transaksi.",
    tone: "amber",
    icon: Lightbulb,
    steps: [
      {
        n: 1,
        title: "Monitoring Stok",
        desc: "Saldo tiga jenis stok dalam satu layar: barang jadi, bahan baku, dan bahan jadi (semi jadi). Atur rentang tanggal untuk melihat masuk, keluar, dan saldo sampai tanggal itu.",
        href: "/persediaan",
        linkLabel: "Monitoring Stok",
        who: "Semua (sesuai hak akses)",
      },
      {
        n: 2,
        title: "Mutasi Stok",
        desc: "Jejak seluruh masuk/keluar barang jadi: tanggal, produk, jumlah, siapa yang input.",
        href: "/stok/mutasi",
        linkLabel: "Mutasi Stok",
        who: "Gudang / Admin",
      },
      {
        n: 3,
        title: "Selisih Produksi",
        desc: "Siapa penjahit/kancing yang masih kurang menyetor — per orang dan per ukuran, bisa dicetak.",
        href: "/produksi/selisih",
        linkLabel: "Selisih Produksi",
        who: "Produksi / Owner",
      },
      {
        n: 4,
        title: "Koreksi stok (bila perlu)",
        desc: "Angka fisik berbeda dengan sistem? Buka Barang Jadi → tombol “Koreksi” pada baris stok: isi selisih (+/−) dan alasan. Tercatat sebagai ADJUSTMENT di Mutasi Stok.",
        href: "/stok/barang-jadi",
        linkLabel: "Barang Jadi → Koreksi",
        who: "Gudang / Admin (hak kelola stok)",
      },
      {
        n: 5,
        title: "Catat arus kas",
        desc: "Owner mencatat kas masuk/keluar (tarik saldo marketplace, beli bahan, gaji, operasional) di menu Kas — otomatis masuk saldo di Laporan Keuangan.",
        href: "/owner/kas",
        linkLabel: "Kas",
        who: "Owner",
      },
      {
        n: 6,
        title: "Laporan & Keuangan",
        desc: "Laporan penjualan, produk terlaris (Analytics) dan HPP, riwayat HPP + laba penjualan, keuntungan, margin, laporan keuangan (Owner).",
        href: "/laporan",
        linkLabel: "Laporan",
        who: "Owner",
      },
    ],
    tip: "Hak akses menyesuaikan login: menu yang tidak berwenang tidak tampil. Admin mengatur hak akses di Pengaturan → Role & Permission (perubahan aktif setelah user login ulang).",
  },
];

function StepRow({ s }: { s: Step }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-white">
        {s.n}
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-slate-800">{s.title}</span>
          {s.who && (
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500">
              {s.who}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-[13px] leading-relaxed text-slate-600">{s.desc}</p>
        {s.href && s.linkLabel && (
          <Link
            href={s.href}
            className="mt-1 inline-block rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700 hover:bg-teal-100"
          >
            → {s.linkLabel}
          </Link>
        )}
      </div>
    </li>
  );
}

export default function AlurKerjaPage() {
  return (
    <PageContainer>
      <PageHeader
        title="Alur Kerja"
        description="Panduan langkah demi langkah untuk diikuti operator — dari produksi, penjualan, sampai pemantauan. Boleh dicetak dan dikirim sebagai panduan ruangan."
        actions={<PrintButton />}
      />

      <div className="grid gap-5">
        {FLOWS.map((flow) => {
          const tone = TONES[flow.tone];
          return (
            <Card key={flow.title}>
              <div className={cn("h-1.5 rounded-t-2xl", tone.bar)} />
              <CardHeader className="pb-2">
                <CardTitle className="text-base text-slate-800">{flow.title}</CardTitle>
                <p className="text-xs text-slate-500">{flow.subtitle}</p>
              </CardHeader>
              <CardContent>
                <ol className="grid gap-4">
                  {flow.steps.map((s) => (
                    <StepRow key={s.n} s={s} />
                  ))}
                </ol>
                {flow.tip && (
                  <div className={cn("mt-4 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-relaxed", tone.chip)}>
                    <Lightbulb className="mt-0.5 size-3.5 shrink-0" />
                    <span>{flow.tip}</span>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-3 text-center text-sm leading-relaxed text-teal-900">
        Ingin belajar tiap menu langkah demi langkah? Buka{" "}
        <Link href="/panduan" className="font-semibold underline underline-offset-2">
          Panduan Modul
        </Link>{" "}
        — ada tujuan tiap modul, langkah pertama, penanda “cek berhasil”, dan kesalahan umum.
      </div>
    </PageContainer>
  );
}
