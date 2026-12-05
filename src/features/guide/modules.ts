/**
 * Data panduan belajar per modul — satu sumber kebenaran untuk halaman
 * /panduan. Urutan grup mengikuti sidebar agar mudah ditelusuri operator.
 * Bahasa: operator (bukan teknis). Setiap modul punya langkah, penanda
 * "cek berhasil", dan kesalahan umum.
 */

export type GuideGroupKey =
  | "OVERVIEW"
  | "OPERASIONAL"
  | "PRODUK_STOK"
  | "PRODUKSI"
  | "PENJUALAN"
  | "SELLER"
  | "ANALYTICS"
  | "KARYAWAN"
  | "FINANCIAL"
  | "SYSTEM";

export interface GuideGroup {
  key: GuideGroupKey;
  label: string;
  description: string;
}

export const GUIDE_GROUPS: GuideGroup[] = [
  { key: "OVERVIEW", label: "Dashboard", description: "Ringkasan & panduan" },
  { key: "OPERASIONAL", label: "Operasional", description: "Order → kirim → retur" },
  { key: "PRODUK_STOK", label: "Produk & Stok", description: "Master produk dan saldo stok" },
  { key: "PRODUKSI", label: "Produksi", description: "Bahan → cutting → setor" },
  { key: "PENJUALAN", label: "Penjualan", description: "Jual langsung barang jadi" },
  { key: "SELLER", label: "Seller & Bonus", description: "Live/video dan bonus 6 bulan" },
  { key: "ANALYTICS", label: "Analytics", description: "Laporan penjualan" },
  { key: "KARYAWAN", label: "Karyawan", description: "Target, presensi, payroll" },
  { key: "FINANCIAL", label: "Owner / Financial", description: "HPP, kas, laba (sensitif)" },
  { key: "SYSTEM", label: "Administrasi", description: "User, role, audit" },
];

export interface ModuleGuide {
  id: string;
  title: string;
  href: string;
  group: GuideGroupKey;
  forWhat: string;
  who: string;
  steps: string[];
  check: string;
  pitfalls?: string[];
  /** Contoh angka konkret (mempermudah operator mencocokkan input). */
  example?: string;
  /** Checklist wajib dicek SEBELUM klik Simpan — inti panduan anti-ceroboh. */
  beforeSave?: string[];
  /** Perbandingan kesalahan yang sering terjadi vs cara yang benar. */
  mistakes?: { wrong: string; right: string }[];
  /** Langkah perbaikan bila sudah terlanjur salah input. */
  ifWrong?: string[];
  related?: { label: string; href: string }[];
}

export const MODULES: ModuleGuide[] = [
  // ── OVERVIEW ────────────────────────────────────────────────────────────
  {
    id: "dashboard",
    title: "Dashboard",
    href: "/dashboard",
    group: "OVERVIEW",
    forWhat: "Ringkasan order, pengiriman, stok, dan keuntungan bisnis dalam satu layar.",
    who: "Semua (laba hanya Owner)",
    steps: [
      "Login, lalu Anda otomatis masuk ke Dashboard.",
      "Pilih periode di atas: 7 hari / 30 hari / bulan ini.",
      "Baca KPI: order masuk, omzet, laba kotor (Owner), item terjual.",
      "Cek grafik omzet harian dan daftar order terbaru untuk tindak lanjut.",
    ],
    check: "Angka berubah saat periode diganti dan cocok dengan isi Order/Penjualan.",
    pitfalls: ["Semua nol berarti belum ada transaksi pada periode itu, bukan error."],
  },
  {
    id: "alur-kerja",
    title: "Alur Kerja",
    href: "/alur-kerja",
    group: "OVERVIEW",
    forWhat: "Panduan langkah demi langkah yang bisa dicetak untuk ditempel di ruang kerja.",
    who: "Semua",
    steps: [
      "Baca kartu alur sesuai pekerjaan Anda (produksi, jual langsung, marketplace, pantauan).",
      "Klik tautan pada tiap langkah untuk langsung membuka menu terkait.",
      "Cetak lewat tombol Cetak / Simpan PDF bila ingin versi kertas.",
    ],
    check: "Anda tahu urutan langkah yang harus dikerjakan hari ini.",
    related: [{ label: "Panduan Modul", href: "/panduan" }],
  },

  // ── OPERASIONAL ─────────────────────────────────────────────────────────
  {
    id: "order",
    title: "Order & Resi",
    href: "/order",
    group: "OPERASIONAL",
    forWhat: "Order marketplace (Shopee/TikTok/Live) dari masuk sampai resi. Bukan POS.",
    who: "Admin / Sales",
    steps: [
      "Klik Tambah Order → isi tanggal, marketplace, nama & telepon pelanggan.",
      "Tambah item: pilih produk, qty, dan harga satuan (boleh banyak item).",
      "Simpan → order berstatus Pending, lalu input nomor resi (wajib unik).",
      "Lanjutkan ke Picking; pantau lewat tab status dan kotak pencarian.",
    ],
    check: "Order tampil di daftar dengan resi tersimpan dan status berjalan.",
    pitfalls: [
      "Stok belum berkurang di sini — berkurang saat pengiriman dikonfirmasi.",
      "Order yang sudah diproses tidak bisa dihapus.",
    ],
    related: [
      { label: "Picking", href: "/picking" },
      { label: "Pengiriman", href: "/pengiriman" },
    ],
  },
  {
    id: "picking",
    title: "Picking",
    href: "/picking",
    group: "OPERASIONAL",
    forWhat: "Menyiapkan barang fisik sesuai order, per produk/warna/ukuran.",
    who: "Gudang",
    steps: [
      "Buka Picking → pilih order yang sudah punya resi.",
      "Ambil barang sesuai rincian produk, warna, ukuran, dan qty.",
      "Isi Actual Qty sesuai jumlah fisik yang diambil, lalu selesaikan picking.",
    ],
    check: "Status order berubah menjadi Dipicked dan menunggu konfirmasi kirim.",
    pitfalls: ["Jangan mengisi qty melebihi pesanan; kekurangan dicatat sebagai selisih kirim."],
    related: [{ label: "Pengiriman", href: "/pengiriman" }],
  },
  {
    id: "pengiriman",
    title: "Pengiriman",
    href: "/pengiriman",
    group: "OPERASIONAL",
    forWhat: "Konfirmasi serah barang ke kurir — di sinilah stok barang jadi berkurang.",
    who: "Gudang / Admin",
    steps: [
      "Buka Pengiriman → pilih order yang sudah dipicked / siap kirim.",
      "Periksa resi dan jumlah aktual yang benar-benar dikirim.",
      "Klik Konfirmasi Kirim.",
    ],
    check: "Status order menjadi Terkirim dan stok berkurang sesuai jumlah aktual.",
    pitfalls: ["Stok baru berkurang di langkah ini, bukan saat order dibuat."],
    related: [{ label: "Retur", href: "/retur" }],
  },
  {
    id: "retur",
    title: "Retur",
    href: "/retur",
    group: "OPERASIONAL",
    forWhat: "Menerima barang kembali dari order marketplace atau transaksi penjualan.",
    who: "Admin",
    steps: [
      "Klik Tambah Retur → pilih sumber yang benar: Order marketplace atau Transaksi Penjualan.",
      "Pilih transaksi asal; cocokkan nomor order/TRX dan tanggalnya.",
      "Isi qty per item. Batas aman: Order = qty terkirim; Transaksi = sisa yang belum diretur.",
      "Centang restock HANYA untuk barang layak jual kembali.",
      "Simpan, lalu cek Mutasi Stok (RETURN_IN) bila ada restock.",
    ],
    check: "Baris retur tercatat; stok hanya bertambah untuk item ber-restock.",
    example:
      "Terjual 5 pcs, belum pernah diretur → maksimal retur 5. Sudah retur 2 → sisa maksimal 3. Barang rusak 1 pcs → isi 1 tanpa centang restock.",
    beforeSave: [
      "Barang sudah benar-benar diterima kembali secara fisik.",
      "Sumber benar (Order vs Transaksi) dan nomor transaksi cocok.",
      "Qty tidak melebihi yang terjual/terkirim.",
      "Status restock sesuai kondisi barang (rusak/kotor = jangan restock).",
    ],
    mistakes: [
      { wrong: "Mencatat barang rusak sebagai restock.", right: "Biarkan restock kosong agar stok jual tidak terkontaminasi." },
      { wrong: "Memilih order/transaksi lain yang nomornya mirip.", right: "Cocokkan nomor dan tanggal sebelum menyimpan." },
      { wrong: "Mengisi qty retur melebihi yang pernah dikirim.", right: "Sistem menolak; periksa sisa terkirim/sisa terjual." },
    ],
    ifWrong: [
      "Retur tidak bisa diedit atau dihapus. Laporkan ke Admin/Owner.",
      "Bila stok sudah masuk padahal barang tidak layak, koreksi lewat Barang Jadi → Koreksi dengan alasan jelas.",
    ],
    related: [
      { label: "Barang Jadi", href: "/stok/barang-jadi" },
      { label: "Mutasi Stok", href: "/stok/mutasi" },
    ],
  },

  // ── PRODUK & STOK ───────────────────────────────────────────────────────
  {
    id: "monitoring-stok",
    title: "Monitoring Stok",
    href: "/persediaan",
    group: "PRODUK_STOK",
    forWhat: "Tiga jenis stok dalam satu layar: barang jadi, bahan baku, dan bahan jadi (semi jadi).",
    who: "Gudang / Admin / Owner",
    steps: [
      "Pilih tab: Barang Jadi / Bahan Baku / Bahan Jadi.",
      "Atur rentang tanggal untuk melihat Masuk, Keluar, dan Saldo sampai tanggal itu.",
      "Gunakan pencarian untuk produk/warna tertentu; merah = stok 0, kuning = kritis (≤5).",
      "Bila angka terasa janggal, buka Mutasi Stok dan telusuri penyebabnya.",
    ],
    check: "Saldo s/d tanggal cocok dengan penjumlahan mutasi pada rentang yang sama.",
    example:
      "Stok awal bulan 40, masuk 30, keluar 25 → saldo s/d akhir = 45 pcs. Bila sistem menampilkan angka lain, periksa mutasi.",
    mistakes: [
      { wrong: "Menganggap angka monitoring bisa dikoreksi langsung.", right: "Semua berasal dari transaksi; koreksi hanya lewat Barang Jadi → Koreksi." },
      { wrong: "Membandingkan saldo tanpa mengatur tanggal yang sama.", right: "Samakan rentang tanggal sebelum menyimpulkan selisih." },
    ],
    pitfalls: ["Semua angka dihitung dari transaksi — tidak bisa diedit di sini."],
    related: [{ label: "Mutasi Stok", href: "/stok/mutasi" }],
  },
  {
    id: "produk",
    title: "Master Produk",
    href: "/master/produk",
    group: "PRODUK_STOK",
    forWhat: "Katalog produk, daftar warna, dan ukuran — sumber kebenaran semua modul.",
    who: "Admin",
    steps: [
      "Tab Produk → Tambah: isi kode/SKU, nama, harga jual, dan HPP.",
      "Tab Warna & Ukuran → tambah referensi yang dipakai produk.",
      "Tentukan ukuran mana saja yang berlaku untuk tiap produk.",
    ],
    check: "Produk muncul di form produksi, penjualan, dan order.",
    pitfalls: ["Produk yang sudah terpakai transaksi tidak bisa dihapus."],
    related: [{ label: "Bahan Baku", href: "/master/bahan-baku" }],
  },
  {
    id: "barang-jadi",
    title: "Barang Jadi",
    href: "/stok/barang-jadi",
    group: "PRODUK_STOK",
    forWhat: "Saldo stok per produk × warna × ukuran yang siap dijual.",
    who: "Gudang / Admin",
    steps: [
      "Cari produk/warna/ukuran, atau filter status Aman / Kritis / Habis.",
      "Hitung fisik barang dua kali sebelum memutuskan koreksi.",
      "Klik Koreksi → isi SELISIH (bukan stok akhir) dan alasan yang jelas.",
      "Simpan, lalu cek baris baru di Mutasi Stok (ADJUSTMENT_IN/OUT).",
    ],
    check: "Stok berubah sesuai selisih dan muncul sebagai ADJUSTMENT di Mutasi Stok.",
    example:
      "Stok sistem 10, hasil hitung fisik 12 → isi +2 (bukan 12). Stok sistem 10, fisik 8 → isi −2.",
    beforeSave: [
      "Fisik sudah dihitung dua kali (minimal oleh dua orang untuk angka besar).",
      "Tanda + / − sesuai arah: fisik lebih = +, fisik kurang = −.",
      "Alasan jelas: opname, salah input, barang rusak, atau selisih kirim.",
      "Koreksi tidak akan membuat stok minus.",
    ],
    mistakes: [
      { wrong: "Mengisi stok akhir (12) padahal kolom meminta selisih.", right: "Isi selisih dari stok sekarang: +2." },
      { wrong: "Mengoreksi banyak baris tanpa alasan/ tanggal opname.", right: "Satu koreksi satu alasan; sebutkan tanggal pengecekan." },
      { wrong: "Memakai koreksi untuk menutupi transaksi yang lupa diinput.", right: "Input transaksinya dulu; koreksi hanya untuk selisih fisik nyata." },
    ],
    ifWrong: [
      "Lakukan koreksi balik dengan angka kebalikan, alasan “pembatalan koreksi”.",
      "Jejak koreksi lama tetap terlihat di Mutasi Stok — tidak perlu panik.",
    ],
    related: [{ label: "Mutasi Stok", href: "/stok/mutasi" }],
  },
  {
    id: "bahan-baku",
    title: "Master Bahan Baku",
    href: "/master/bahan-baku",
    group: "PRODUK_STOK",
    forWhat: "Daftar jenis kain dan material beserta satuannya.",
    who: "Admin / Gudang",
    steps: [
      "Cari dulu di daftar — pastikan bahan belum pernah dibuat.",
      "Klik Tambah → isi kode, nama bahan, dan satuan (meter/pcs/rol).",
      "Simpan; bahan siap dipakai di Stok Masuk dan Pengeluaran Bahan.",
    ],
    check: "Bahan muncul sebagai pilihan saat mencatat pembelian bahan.",
    beforeSave: [
      "Satuan sudah benar — salah satuan membuat stok tidak sebanding (meter vs pcs).",
      "Nama dan kode belum ada di daftar (hindari data dobel).",
    ],
    mistakes: [
      { wrong: "Membuat bahan baru padahal sudah ada dengan nama mirip.", right: "Gunakan pencarian dulu; gabungkan ke satu bahan." },
      { wrong: "Memilih satuan pcs untuk kain yang dihitung meter.", right: "Cocokkan satuan dengan cara gudang menghitung bahan." },
    ],
    pitfalls: ["Saldo stok per warna tidak diisi di sini — berasal dari transaksi."],
    related: [
      { label: "Stok Masuk Bahan", href: "/produksi/stok-masuk-bahan" },
      { label: "Supplier", href: "/master/supplier" },
    ],
  },
  {
    id: "mutasi-stok",
    title: "Mutasi Stok",
    href: "/stok/mutasi",
    group: "PRODUK_STOK",
    forWhat: "Jurnal semua pergerakan barang jadi: produksi, penjualan, retur, koreksi.",
    who: "Gudang / Admin",
    steps: [
      "Buka Mutasi Stok — baris terbaru berada di atas.",
      "Cocokkan tipe mutasi dengan kejadian: PRODUCTION_IN/OUT, SALE_SHIPMENT, SALES_OUT/REVERSAL, RETURN_IN, ADJUSTMENT_IN/OUT.",
      "Telusuri produk/warna/ukuran yang angkanya janggal, dari kejadian terakhir ke belakang.",
      "Gunakan hasilnya sebagai bukti saat investigasi selisih stok.",
    ],
    check: "Setiap perubahan stok punya baris penjelasan, waktu, dan pelakunya.",
    mistakes: [
      { wrong: "Mencari tombol edit/hapus untuk membetulkan angka.", right: "Jurnal bersifat append-only; buat koreksi baru di Barang Jadi." },
      { wrong: "Menyimpulkan salah input tanpa melihat tipe mutasinya.", right: "Cek dulu tipenya — ADJUSTMENT berarti koreksi manual, bukan penjualan." },
    ],
    pitfalls: ["Jurnal bersifat append-only — tidak bisa diedit atau dihapus."],
  },
  {
    id: "supplier",
    title: "Master Supplier",
    href: "/master/supplier",
    group: "PRODUK_STOK",
    forWhat: "Daftar pemasok bahan baku dan jasa.",
    who: "Admin",
    steps: [
      "Cari dulu di daftar untuk menghindari data dobel.",
      "Klik Tambah → isi nama dan kontak supplier.",
      "Simpan; supplier siap dipilih di Stok Masuk Bahan.",
    ],
    check: "Supplier muncul di pilihan pembelian bahan.",
    beforeSave: ["Nama supplier belum ada di daftar (cek dengan pencarian)."],
    mistakes: [
      { wrong: "Membuat supplier baru padahal sudah ada dengan ejaan berbeda.", right: "Cari dulu; gunakan satu data supplier." },
      { wrong: "Memilih supplier yang mirip saat mencatat pembelian.", right: "Cocokkan nama supplier pada nota dengan pilihan di form." },
    ],
    pitfalls: ["Supplier yang sudah dipakai pembelian tidak bisa dihapus."],
    related: [{ label: "Stok Masuk Bahan", href: "/produksi/stok-masuk-bahan" }],
  },

  // ── PRODUKSI ────────────────────────────────────────────────────────────
  {
    id: "produksi",
    title: "Produksi (Dashboard)",
    href: "/produksi",
    group: "PRODUKSI",
    forWhat: "Peta posisi barang: gudang bahan → cutting → penjahit → barang jadi.",
    who: "Produksi / Owner",
    steps: [
      "Baca KPI bulan ini: cutting, di tangan penjahit, disetor, stok gudang.",
      "Ikuti kartu Alur Penginputan langkah 1–6 (bisa diklik) — jangan melompat urutan.",
      "Pantau tabel penjahit yang masih memegang barang dan stok bahan terendah.",
      "Tindak lanjuti angka mencurigakan di Selisih Produksi, bukan dengan mengetik ulang.",
    ],
    check: "Posisi barang cocok dengan Hasil Produksi dan Selisih Produksi.",
    related: [
      { label: "Hasil Produksi", href: "/produksi/hasil" },
      { label: "Selisih Produksi", href: "/produksi/selisih" },
    ],
  },
  {
    id: "pengeluaran-bahan",
    title: "Pengeluaran Bahan",
    href: "/produksi/pengeluaran-bahan",
    group: "PRODUKSI",
    forWhat: "Mencatat kain/bahan yang keluar gudang untuk produksi.",
    who: "Gudang",
    steps: [
      "Klik Tambah → pilih tanggal bahan benar-benar keluar gudang.",
      "Pilih bahan lalu WARNA yang benar — warna menentukan saldo stok.",
      "Isi qty (bilangan bulat, minimal 1) sesuai catatan tim cutting.",
      "Periksa sisa stok warna tersebut; sistem menolak bila tidak cukup.",
      "Simpan dan tunggu pesan berhasil.",
    ],
    check: "Stok bahan warna itu berkurang dan tercatat PRODUCTION_OUT di Mutasi Stok.",
    example:
      "Tim cutting memakai kain BROKAT warna NAVY 12 meter → stok NAVY berkurang 12; stok BROKAT warna lain tidak berubah.",
    beforeSave: [
      "Tanggal sesuai hari bahan keluar.",
      "Bahan DAN warna sudah dicocokkan dengan roll/kain fisik.",
      "Qty sudah dicocokkan dengan catatan tim cutting.",
      "Sisa stok warna itu masih cukup (bukan stok warna lain).",
    ],
    mistakes: [
      { wrong: "Memilih warna default karena terburu-buru.", right: "Cocokkan nama warna pada label roll dengan pilihan di form." },
      { wrong: "Mengisi angka pcs padahal satuan bahan meter.", right: "Lihat satuan di Master Bahan Baku sebelum mengetik." },
      { wrong: "Mengklik Simpan berulang karena terasa lambat.", right: "Tunggu toast; klik ganda berisiko mencatat dua kali." },
    ],
    ifWrong: [
      "Pengeluaran bahan tidak bisa diedit/dihapus. Laporkan ke Admin/Owner.",
      "Bila bahan dikembalikan ke gudang, catat kompensasinya lewat Stok Masuk Bahan dan tulis alasannya.",
      "Setelah itu cocokkan saldo di Monitoring Stok dengan fisik.",
    ],
    pitfalls: ["Sistem menolak bila stok bahan tidak cukup (tidak boleh minus)."],
    related: [{ label: "Hasil Produksi", href: "/produksi/hasil" }],
  },
  {
    id: "hasil-produksi",
    title: "Hasil Produksi",
    href: "/produksi/hasil",
    group: "PRODUKSI",
    forWhat: "Pusat input 3 aktor: cutting, penjahit, dan kancing.",
    who: "Produksi / Penjahit / Kancing",
    steps: [
      "Catat Cutting: pilih produk, WARNA, tim cutting, tanggal, roll, dan isi qty per ukuran sesuai hasil potong.",
      "Periksa total pcs cutting (jumlah semua ukuran) sebelum simpan.",
      "Catat Pengambilan tahap Penjahit: pilih batch cutting yang benar, penjahit, lalu qty per ukuran.",
      "Tahap Kancing: pengambilan mengurangi stok gudang dulu — pastikan stok warna+ukuran ada.",
      "Setor: klik Setor pada baris, isi qty disetor, tanggal, dan Keterangan setor bila ada (mis. 3 reject). Selisih = diberikan − disetor.",
      "Buka Histori pada baris untuk memastikan mutasi stok batch tercatat.",
    ],
    check: "Sisa potongan berkurang, satu baris hanya disetor sekali, dan stok barang jadi naik sesuai setoran.",
    example:
      "Cutting S=30, M=50, L=40 (total 120). Penjahit mengambil S=20, M=30, L=20 (70). Setor 68 → selisih 2 pcs; stok barang jadi naik 68 pcs.",
    beforeSave: [
      "Produk, WARNA, dan ukuran cocok dengan fisik barang.",
      "Qty per ukuran sudah dihitung ulang (totalnya masuk akal).",
      "Batch cutting yang dipilih benar — cocokkan tanggal dan nama tim.",
      "Khusus kancing: stok gudang warna+ukuran tersebut mencukupi.",
      "Klik Simpan/Setor satu kali, lalu tunggu pesan berhasil.",
    ],
    mistakes: [
      { wrong: "Qty masuk ke kolom ukuran yang tertukar (S↔M).", right: "Cocokkan label ukuran pada fisik potongan sebelum mengetik." },
      { wrong: "Memilih batch cutting lain yang mirip (produk sama, tanggal beda).", right: "Cocokkan tanggal dan nama tim pada batch." },
      { wrong: "Mengisi setor lebih besar dari yang diberikan agar “bulat”.", right: "Isi sesuai fisik; sistem menolak setor melebihi jumlah diberikan." },
      { wrong: "Mengklik Setor dua kali karena ragu.", right: "Satu baris hanya bisa disetor sekali — cek statusnya sudah berubah." },
    ],
    ifWrong: [
      "Cutting/pengambilan/setoran tidak bisa diedit. Segera laporkan ke Admin/Owner.",
      "Koreksi stok barang jadi lewat Barang Jadi → Koreksi, dengan alasan yang menyebut nomor batch/tanggal.",
      "Pastikan Mutasi Stok menampilkan koreksi tersebut agar jejaknya lengkap.",
    ],
    related: [{ label: "Selisih Produksi", href: "/produksi/selisih" }],
  },
  {
    id: "stok-masuk-bahan",
    title: "Stok Masuk Bahan",
    href: "/produksi/stok-masuk-bahan",
    group: "PRODUKSI",
    forWhat: "Mencatat pembelian bahan dari supplier.",
    who: "Gudang / Admin",
    steps: [
      "Klik Tambah → pilih tanggal terima, supplier, bahan, dan warna.",
      "Pilih Entitas Kas — pembelian tunai otomatis dicatat sebagai kas keluar.",
      "Isi qty sesuai nota/surat jalan (desimal boleh, mis. 12,5 meter).",
      "Isi harga SATUAN; total dihitung server (qty × harga).",
      "Simpan, lalu cek saldo bahan di Monitoring Stok dan mutasi kas di menu Kas.",
    ],
    check: "Stok bahan warna itu bertambah, riwayat pembelian tersimpan, dan kas keluar muncul di menu Kas.",
    example:
      "Beli 12,5 meter @ Rp85.000 → total Rp1.062.500. Isi qty 12,5 dan harga satuan 85.000 (bukan total).",
    beforeSave: [
      "Supplier benar — bukan supplier lain yang namanya mirip.",
      "Warna sesuai label roll/kain.",
      "Qty cocok dengan nota, bukan perkiraan.",
      "Harga yang diisi adalah harga per satuan, bukan total nota.",
    ],
    mistakes: [
      { wrong: "Mengisi harga total di kolom harga satuan.", right: "Isi harga per meter/pcs; total muncul otomatis." },
      { wrong: "Memilih warna HITAM padahal kain NAVY.", right: "Baca label warna pada kain sebelum memilih." },
      { wrong: "Mencatat dua kali karena mengira gagal.", right: "Tunggu toast; cek Mutasi Stok sebelum input ulang." },
    ],
    ifWrong: [
      "Pembelian yang salah tidak bisa diedit/dihapus. Laporkan ke Admin/Owner.",
      "Koreksi saldo bahan mengikuti kebijakan internal; pastikan angka fisik di gudang menjadi acuan.",
    ],
    pitfalls: ["Bila supplier belum ada, tambahkan dulu di Master → Supplier."],
    related: [
      { label: "Supplier", href: "/master/supplier" },
      { label: "Pengeluaran Bahan", href: "/produksi/pengeluaran-bahan" },
    ],
  },
  {
    id: "selisih-produksi",
    title: "Selisih Produksi",
    href: "/produksi/selisih",
    group: "PRODUKSI",
    forWhat: "Rekap diberikan vs disetor per aktor, plus selisih potongan per ukuran.",
    who: "Produksi / Owner",
    steps: [
      "Pilih tab: Semua / Cutting / Penjahit / Kancing.",
      "Atur rentang tanggal yang sama untuk semua aktor yang dibandingkan.",
      "Baca Diberikan, Kembali, dan Selisih; mulai dari selisih terbesar.",
      "Cek tabel selisih per ukuran (cutting − dijahit) untuk menemukan ukuran bermasalah.",
      "Ekspor CSV atau cetak sebagai bukti pemeriksaan.",
    ],
    check: "Total selisih konsisten dengan sisa potongan dan status setor di Hasil Produksi.",
    mistakes: [
      { wrong: "Menyimpulkan kerugian padahal barang belum disetor.", right: "Cocokkan dulu dengan status setor di Hasil Produksi." },
      { wrong: "Membandingkan penjahit pada periode tanggal berbeda.", right: "Gunakan rentang tanggal yang sama." },
      { wrong: "Menegur operator hanya dari angka selisih.", right: "Periksa dulu batch, ukuran, dan riwayat mutasi stoknya." },
    ],
  },

  {
    id: "laporan-produksi",
    title: "Laporan Produksi",
    href: "/laporan/produksi",
    group: "PRODUKSI",
    forWhat: "Rekap hasil cutting, penjahit, dan kancing — termasuk setoran, selisih, dan keterangan setor.",
    who: "Produksi / Owner",
    steps: [
      "Atur filter tanggal, tahap, produk, dan warna, lalu klik Terapkan.",
      "Baca KPI: cutting, penjahit disetor, kancing disetor, dan total selisih.",
      "Telusuri tabel: qty dipotong/diambil, disetor, selisih, dan keterangan.",
      "Ekspor Excel/CSV atau cetak sebagai laporan periode.",
    ],
    check: "Total disetor dan selisih cocok dengan Hasil Produksi serta Selisih Produksi.",
    pitfalls: ["Keterangan setor hanya terisi bila diisi saat menyetor di Hasil Produksi."],
    related: [
      { label: "Hasil Produksi", href: "/produksi/hasil" },
      { label: "Selisih Produksi", href: "/produksi/selisih" },
    ],
  },

  // ── PENJUALAN ───────────────────────────────────────────────────────────
  {
    id: "transaksi-penjualan",
    title: "Transaksi Penjualan",
    href: "/penjualan/transaksi",
    group: "PENJUALAN",
    forWhat: "Penjualan langsung (toko/reseller/offline) — stok berkurang saat disimpan.",
    who: "Admin / Penjualan",
    steps: [
      "Klik Transaksi Baru → isi tanggal (tanggal barang benar-benar terjual) dan channel bila diketahui.",
      "Tambah item: pilih produk → WARNA → UKURAN, lalu qty.",
      "Isi harga SATUAN (harga per pcs), bukan total. Baris Nilai dihitung otomatis.",
      "Untuk banyak item, klik Tambah Item. Produk+warna+ukuran yang sama akan digabung otomatis.",
      "Periksa total rupiah di bawah tabel, lalu Simpan → nomor TRX-YYYYMMDD-001 terbentuk.",
      "Salah input? Klik Batalkan pada barisnya — stok kembali dan riwayat tetap ada.",
    ],
    check: "TRX muncul di riwayat, kolom Nilai terisi, dan stok berkurang tepat pada warna & ukuran yang dipilih.",
    example:
      "Item 1: EKSIS · Babyblue · S ×3 @Rp150.000 = Rp450.000. Item 2: EKSIS · Hitam · M ×2 @Rp160.000 = Rp320.000. Total transaksi Rp770.000 — yang diketik di harga satuan adalah 150.000 dan 160.000.",
    beforeSave: [
      "Tanggal sesuai hari penjualan — laporan harian, target, dan laba mengikuti tanggal ini.",
      "Warna dan ukuran sudah dicocokkan dengan fisik barang (bukan yang mirip).",
      "Harga yang diisi adalah harga per pcs, bukan total baris.",
      "Qty sudah dihitung ulang.",
      "Total rupiah wajar dibanding perkiraan Anda (cek sekali lagi sebelum Simpan).",
    ],
    mistakes: [
      { wrong: "Mengisi total Rp770.000 di kolom harga satuan.", right: "Isi harga per pcs: 150.000 / 160.000." },
      { wrong: "Memilih warna/ukuran mirip (Babyblue vs Silver, S vs M).", right: "Cocokkan nama & contoh warna; cek stok di Monitoring Stok." },
      { wrong: "Tanggal terisi kemarin/besok karena lupa.", right: "Periksa tanggal sebelum simpan — laporan mengikuti tanggal itu." },
      { wrong: "Mengulang transaksi baru sebagai “penutup” kesalahan.", right: "Gunakan Batalkan agar omzet tidak dobel dan stok kembali rapi." },
      { wrong: "Mengklik Simpan berulang karena ragu.", right: "Tunggu toast & nomor TRX; klik ganda berisiko transaksi dobel." },
    ],
    ifWrong: [
      "Klik Batalkan pada baris transaksi — stok otomatis kembali (mutasi SALES_REVERSAL).",
      "Jangan membuat transaksi baru sebagai penutup kesalahan; itu membuat omzet dobel.",
      "Bila sudah terlanjur dibatalkan padahal data benar, buat transaksi baru dengan data yang sama.",
    ],
    related: [
      { label: "Mutasi Stok", href: "/stok/mutasi" },
      { label: "Retur", href: "/retur" },
    ],
  },

  // ── SELLER & BONUS ──────────────────────────────────────────────────────
  {
    id: "seller-dashboard",
    title: "Dashboard Seller",
    href: "/seller/dashboard",
    group: "SELLER",
    forWhat: "Performa LIVE & VIDEO per seller; bonus dihitung dari total omzet keduanya.",
    who: "Owner / Admin / Sales",
    steps: [
      "Pilih periode yang berlaku.",
      "Bandingkan omzet LIVE dan VIDEO tiap seller.",
      "Tindak lanjuti seller dengan performa rendah.",
    ],
    check: "Omzet cocok dengan input di Penjualan Seller.",
    related: [{ label: "Penjualan Seller", href: "/seller/penjualan" }],
  },
  {
    id: "seller-penjualan",
    title: "Penjualan Seller",
    href: "/seller/penjualan",
    group: "SELLER",
    forWhat: "Mencatat omzet LIVE dan VIDEO per produk — sumber perhitungan bonus.",
    who: "Sales / Admin",
    steps: [
      "Klik Tambah → pilih seller, tanggal, sumber (LIVE/VIDEO), dan produk.",
      "Isi qty/omzet sesuai laporan sesi.",
      "Simpan; data langsung masuk Dashboard Seller.",
    ],
    check: "Entri muncul di rekap dan total omzet seller bertambah.",
    pitfalls: ["Bonus hanya dihitung dari data yang diinput di sini."],
  },
  {
    id: "seller-bonus",
    title: "Rekap Bonus Seller",
    href: "/seller/bonus",
    group: "SELLER",
    forWhat: "Verifikasi dan pembayaran bonus periode 6 bulan.",
    who: "Owner",
    steps: [
      "Pilih periode bonus.",
      "Periksa nilai bonus per seller hasil perhitungan omzet.",
      "Sahkan (snapshot dibekukan), lalu tandai dibayar setelah transfer.",
    ],
    check: "Nilai yang disahkan tidak berubah walau data omzet diubah.",
    pitfalls: ["Hanya Owner yang dapat mengesahkan, membayar, dan menutup bonus."],
    related: [{ label: "Periode & Pengaturan Bonus", href: "/seller/periode" }],
  },
  {
    id: "seller-periode",
    title: "Periode & Pengaturan Bonus",
    href: "/seller/periode",
    group: "SELLER",
    forWhat: "Mengatur periode 6 bulan dan persentase bonus.",
    who: "Owner",
    steps: [
      "Tentukan periode dan persentase bonus.",
      "Simpan; perhitungan bonus mengikuti pengaturan ini.",
      "Tutup periode bila bonus sudah selesai dibayarkan.",
    ],
    check: "Rekap Bonus memakai periode dan persentase yang benar.",
  },

  // ── ANALYTICS ───────────────────────────────────────────────────────────
  {
    id: "analitik-penjualan",
    title: "Penjualan (Analitik)",
    href: "/penjualan",
    group: "ANALYTICS",
    forWhat: "KPI penjualan, kontribusi per channel, tren omzet, dan distribusi status order.",
    who: "Admin / Owner",
    steps: [
      "Pilih rentang periode.",
      "Baca KPI dan kontribusi channel.",
      "Gunakan tren untuk memutuskan channel yang perlu didorong.",
    ],
    check: "Total omzet cocok dengan Laporan Penjualan pada periode yang sama.",
  },
  {
    id: "produk-terlaris",
    title: "Produk Terlaris",
    href: "/laporan/produk-terlaris",
    group: "ANALYTICS",
    forWhat: "Peringkat produk berdasarkan qty dan omzet terjual.",
    who: "Admin / Owner",
    steps: [
      "Pilih periode.",
      "Baca peringkat qty dan omzet.",
      "Pakai untuk merencanakan produksi produk berikutnya.",
    ],
    check: "Data mencakup order terkirim/selesai dan transaksi penjualan barang jadi.",
  },
  {
    id: "laporan-penjualan",
    title: "Laporan Penjualan",
    href: "/laporan",
    group: "ANALYTICS",
    forWhat: "Rekap harian penjualan terealisasi (order terkirim/selesai + transaksi penjualan).",
    who: "Admin / Owner",
    steps: [
      "Pilih rentang: 7 hari / 30 hari / bulan ini / semua.",
      "Baca rekap per tanggal beserta TOTAL.",
      "Ekspor Excel/CSV atau cetak PDF lewat tombol kanan atas.",
    ],
    check: "Angka harian bila dijumlahkan sama dengan TOTAL di bagian bawah.",
    pitfalls: ["Order yang belum Terkirim/Selesai tidak dihitung."],
    related: [{ label: "Laporan Keuangan", href: "/owner/laporan-keuangan" }],
  },

  // ── KARYAWAN ────────────────────────────────────────────────────────────
  {
    id: "karyawan",
    title: "Master Karyawan",
    href: "/master/karyawan",
    group: "KARYAWAN",
    forWhat: "Data karyawan, posisi, dan nominal gaji — dasar form produksi dan payroll.",
    who: "HR / Admin",
    steps: [
      "Klik Tambah → isi nama, posisi, tim, dan gaji pokok.",
      "Simpan; karyawan siap dipilih di form produksi dan payroll.",
    ],
    check: "Nama karyawan muncul di pilihan tim/penjahit.",
    related: [{ label: "Payroll", href: "/hr/payroll" }],
  },
  {
    id: "live-seller",
    title: "Live Seller",
    href: "/hr/live-seller",
    group: "KARYAWAN",
    forWhat: "Omzet channel LIVE bulan berjalan, target, dan presensi host live.",
    who: "HR / Owner",
    steps: [
      "Pilih bulan berjalan.",
      "Baca omzet LIVE, target yang berlaku, dan presensi host.",
      "Cocokkan dengan input Penjualan Seller bila ada selisih.",
    ],
    check: "Omzet LIVE cocok dengan Penjualan Seller periode yang sama.",
  },
  {
    id: "target-bonus",
    title: "Target & Bonus",
    href: "/hr/target",
    group: "KARYAWAN",
    forWhat: "Target pcs & omzet bulanan beserta komisi dan up-target.",
    who: "HR / Owner",
    steps: [
      "Tentukan target pcs dan omzet bulanan.",
      "Atur komisi dan up-target.",
      "Pantau capaian — dihitung dari order non-batal dan transaksi penjualan.",
    ],
    check: "Persentase capaian naik mengikuti transaksi baru.",
  },
  {
    id: "payroll",
    title: "Payroll",
    href: "/hr/payroll",
    group: "KARYAWAN",
    forWhat: "Slip gaji bulanan: pokok, tunjangan, lembur, bonus, upah borongan, dan potongan.",
    who: "HR / Owner",
    steps: [
      "Pilih bulan penggajian.",
      "Periksa slip tiap karyawan (total dihitung ulang di server).",
      "Lengkapi Upah Borongan lewat menu Tarif & Upah Borongan bila belum ditarik.",
      "Proses pembayaran sesuai kebijakan internal.",
    ],
    check: "Total gaji konsisten dengan data karyawan, presensi, dan upah produksi.",
    related: [{ label: "Tarif & Upah Borongan", href: "/hr/upah" }],
  },
  {
    id: "upah-borongan",
    title: "Tarif & Upah Borongan",
    href: "/hr/upah",
    group: "KARYAWAN",
    forWhat: "Tarif upah per pcs per produk + ukuran + tahap, lalu tarik otomatis ke payroll.",
    who: "HR / Owner",
    steps: [
      "Tambah tarif: pilih produk, ukuran, tahap (Cutting/Penjahit/Kancing), dan tarif per pcs.",
      "Cek pratinjau upah: qty produksi × tarif per karyawan pada bulan terpilih.",
      "Lengkapi tarif bila ada baris bertanda “pcs tanpa tarif”.",
      "Klik Tarik Upah ke Payroll — slip baru dibuat DRAFT, slip lama diperbarui.",
    ],
    check: "Komponen Upah Borongan di Payroll sama dengan total pratinjau periode itu.",
    example:
      "Cutting 1.000 pcs × Rp500 = Rp500.000 untuk SETIAP anggota tim cutting (tidak dibagi). Penjahit 1.000 pcs × Rp1.500 = Rp1.500.000.",
    pitfalls: [
      "Upah dihitung dari qty pengambilan/potongan per ukuran, bukan dari setoran.",
      "Tarif yang nonaktif tidak dipakai dalam perhitungan.",
    ],
    related: [{ label: "Payroll", href: "/hr/payroll" }],
  },

  // ── OWNER / FINANCIAL ───────────────────────────────────────────────────
  {
    id: "hpp-produk",
    title: "Daftar HPP Produk",
    href: "/owner/hpp/produk",
    group: "FINANCIAL",
    forWhat: "HPP seluruh model pakaian yang dihitung dari komponen biaya. SENSITIF.",
    who: "Owner",
    steps: [
      "Buka daftar HPP per produk.",
      "Bandingkan HPP dengan harga jual.",
      "Lengkapi komponen biaya bila HPP terlihat tidak wajar.",
    ],
    check: "HPP berubah setelah komponen biaya diperbarui.",
    related: [{ label: "Komponen Biaya", href: "/owner/hpp/komponen" }],
  },
  {
    id: "hpp-komponen",
    title: "Komponen Biaya",
    href: "/owner/hpp/komponen",
    group: "FINANCIAL",
    forWhat: "Mencatat kebutuhan bahan dan biaya produksi per model — dasar HPP.",
    who: "Owner",
    steps: [
      "Pilih produk.",
      "Tambah komponen: nama, jenis (bahan/tenaga/overhead/lain), qty, dan biaya satuan.",
      "Simpan; total HPP dihitung otomatis (qty × biaya).",
    ],
    check: "HPP produk berubah otomatis dan tersimpan di riwayat.",
    related: [{ label: "Riwayat HPP", href: "/owner/hpp/riwayat" }],
  },
  {
    id: "hpp-simulasi",
    title: "Simulasi Harga Jual",
    href: "/owner/hpp/simulasi",
    group: "FINANCIAL",
    forWhat: "Menghitung harga jual dari target keuntungan. SENSITIF.",
    who: "Owner",
    steps: [
      "Pilih produk (HPP terbaca otomatis).",
      "Masukkan target margin/keuntungan.",
      "Baca harga jual yang disarankan.",
    ],
    check: "Harga saran naik saat target keuntungan dinaikkan.",
  },
  {
    id: "hpp-riwayat",
    title: "Riwayat HPP",
    href: "/owner/hpp/riwayat",
    group: "FINANCIAL",
    forWhat: "Snapshot perubahan HPP dari waktu ke waktu + histori penjualan dengan HPP & laba per transaksi.",
    who: "Owner",
    steps: [
      "Atur rentang tanggal untuk menyaring.",
      "Baca tabel riwayat HPP (perubahan biaya).",
      "Baca tabel margin penjualan: harga jual, HPP saat itu, dan laba per baris.",
    ],
    check: "Laba = harga jual − HPP snapshot; total cocok dengan Keuntungan.",
    related: [{ label: "Keuntungan", href: "/owner/keuntungan" }],
  },
  {
    id: "hpp-bulanan",
    title: "HPP Bulanan",
    href: "/owner/hpp/bulanan",
    group: "FINANCIAL",
    forWhat: "Snapshot HPP tiap bulan + komparasi HPP bulan ini vs bulan sebelumnya. SENSITIF.",
    who: "Owner",
    steps: [
      "Pilih tahun & bulan yang ingin ditutup, lalu klik Tampilkan.",
      "Klik Tutup HPP [bulan] untuk menyimpan snapshot seluruh produk aktif.",
      "Baca komparasi: HPP bulan ini, bulan lalu, selisih nominal & %.",
      "Telusuri Histori Snapshot HPP; filter periode atau cari produk.",
    ],
    check: "Nilai HPP tiap bulan tidak berubah walau komponen biaya diubah setelah penutupan.",
    pitfalls: ["Snapshot hanya terbentuk setelah tombol Tutup HPP diklik."],
    related: [{ label: "Riwayat HPP", href: "/owner/hpp/riwayat" }],
  },
  {
    id: "keuntungan",
    title: "Keuntungan",
    href: "/owner/keuntungan",
    group: "FINANCIAL",
    forWhat: "Pendapatan order terkirim dikurangi HPP. SENSITIF.",
    who: "Owner",
    steps: [
      "Pilih periode.",
      "Baca pendapatan, HPP, dan laba kotor.",
      "Bandingkan antar periode untuk melihat tren.",
    ],
    check: "Laba kotor = pendapatan − HPP.",
  },
  {
    id: "kas",
    title: "Kas",
    href: "/owner/kas",
    group: "FINANCIAL",
    forWhat: "Arus kas masuk/keluar per entitas — sumber saldo kas di Laporan Keuangan.",
    who: "Owner",
    steps: [
      "Klik Catat transaksi → pilih tanggal, jenis (masuk/keluar), kategori, entitas, dan nominal.",
      "Isi keterangan (mis. tarik saldo Shopee) dan no. kwitansi bila ada.",
      "Pantau kartu Masuk/Keluar/Saldo; filter kategori, entitas, tanggal, & jenis bila perlu.",
      "Salah catat? Klik Ubah atau Hapus. Baris bertanda Otomatis berasal dari transaksi lain dan tidak bisa diubah di sini.",
      "Ekspor Excel/CSV atau cetak lewat tombol kanan atas.",
    ],
    check: "Saldo di Laporan Keuangan ikut berubah sesuai transaksi kas.",
    pitfalls: [
      "Nominal selalu positif — arah ditentukan jenis masuk/keluar.",
      "Transaksi Otomatis (mis. pembelian bahan) diubah dari menu sumbernya.",
    ],
    related: [{ label: "Laporan Keuangan", href: "/owner/laporan-keuangan" }],
  },
  {
    id: "margin",
    title: "Margin",
    href: "/owner/margin",
    group: "FINANCIAL",
    forWhat: "Margin per produk dan per marketplace. SENSITIF.",
    who: "Owner",
    steps: [
      "Pilih periode.",
      "Baca margin per produk dan per channel.",
      "Fokus pada produk/channel dengan margin tertinggi.",
    ],
    check: "Persentase margin konsisten dengan angka Keuntungan.",
  },
  {
    id: "laporan-keuangan",
    title: "Laporan Keuangan",
    href: "/owner/laporan-keuangan",
    group: "FINANCIAL",
    forWhat: "Ringkasan owner: pendapatan, HPP, laba kotor, margin, dan arus kas.",
    who: "Owner",
    steps: [
      "Pilih periode.",
      "Baca KPI utama dan komposisi omzet per marketplace.",
      "Periksa arus kas (masuk/keluar/saldo) dari menu Kas.",
      "Ekspor Excel/CSV atau cetak PDF.",
    ],
    check: "Angka pendapatan dan laba sama dengan Keuntungan/Margin periode itu.",
    related: [{ label: "Kas", href: "/owner/kas" }],
  },

  // ── ADMINISTRASI ────────────────────────────────────────────────────────
  {
    id: "user",
    title: "User",
    href: "/pengaturan/user",
    group: "SYSTEM",
    forWhat: "Mengelola akun pengguna dan role-nya.",
    who: "Admin",
    steps: [
      "Klik Tambah → isi username, password, dan pilih role (boleh lebih dari satu).",
      "Simpan; password disimpan dalam bentuk hash.",
      "Minta user login ulang setelah role diubah.",
    ],
    check: "User bisa login dan menu yang tampil sesuai role.",
    pitfalls: ["User terhapus otomatis tidak bisa login."],
    related: [{ label: "Role & Permission", href: "/pengaturan/role" }],
  },
  {
    id: "role",
    title: "Role & Permission",
    href: "/pengaturan/role",
    group: "SYSTEM",
    forWhat: "Mengatur hak akses per role (7 role bawaan).",
    who: "Admin",
    steps: [
      "Pilih role.",
      "Centang permission per modul pada grid yang tersedia.",
      "Simpan, lalu minta user terkait login ulang.",
    ],
    check: "Menu dan aksi mengikuti permission baru setelah login ulang.",
    pitfalls: ["Role yang sedang dipakai user tidak bisa dihapus."],
  },
  {
    id: "audit-log",
    title: "Audit Log",
    href: "/pengaturan/audit-log",
    group: "SYSTEM",
    forWhat: "Jejak semua aksi penting: siapa, apa, dan kapan.",
    who: "Admin / Owner",
    steps: [
      "Buka Audit Log.",
      "Saring dengan rentang tanggal, modul, atau aksi.",
      "Gunakan saat menelusuri perubahan data yang tidak wajar.",
    ],
    check: "Aksi baru muncul berurutan dari yang terbaru.",
    pitfalls: ["Audit log hanya bisa dibaca — tidak bisa diubah atau dihapus."],
  },
];
