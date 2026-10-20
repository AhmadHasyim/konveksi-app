# Alur Penginputan — Mulai dari Mana?

Urutan kerja memakai aplikasi **GLAMORE KEBAYA Management System** dari awal sampai barang terkirim.
Semua angka stok dihitung otomatis dari transaksi — **jangan pernah mengedit stok langsung**.

---

## Bab 1 — Setup Sekali di Awal (Admin)

> Hanya dilakukan sekali saat aplikasi mulai dipakai. Data yang sudah ada tidak perlu diinput ulang.

| No | Menu | Diisi | Kapan |
|----|------|-------|-------|
| 1 | **Master → Produk** (tab Produk / Warna / Ukuran) | daftar produk, daftar warna, daftar ukuran — lalu ukuran mana yang berlaku untuk tiap produk | sekali |
| 2 | **Master → Bahan Baku** | jenis kain/bahan (Oxford, Brokat, …) | sekali |
| 3 | **Master → Supplier** | nama supplier kain | sekali — **wajib sebelum catat stok masuk** |
| 4 | **Master → Karyawan** | data penjahit, kancing, operator cutting | sekali |
| 5 | Data tim cutting | sudah terisi sebagai data awal aplikasi (mis. FERRY/RANGGA) | — |
| 6 | **Pengaturan → User / Role** | akun operator + permission per modul | sekali |

**Checklist setup selesai** = langkah 1–4 terisi. Setelah itu operasional harian di Bab 2.

---

## Bab 2 — Operasional Harian (Urutan 6 Langkah)

### Langkah 1 — Bahan masuk gudang
**Menu: Produksi → Stok Masuk Bahan → tombol "Catat Stok Masuk"**

Isi: tanggal, supplier, bahan, warna, jumlah, harga satuan → total terhitung otomatis.
Stok bahan **naik otomatis**.

> Contoh: Kain Oxford masuk **100 roll** → stok 100 roll.
> Pembelian pertama sekaligus menjadi **stok awal**.

### Langkah 2 — Bahan keluar ke cutting
**Menu: Produksi → Pengeluaran Bahan → tombol tambah**

Isi: tanggal, tim, bahan, warna, roll/keluar, jumlah. Stok bahan **turun otomatis** dan tidak boleh minus.

> Contoh: Oxford keluar 20 roll → stok 100 − 20 = **80 roll**.

### Langkah 3 — Catat hasil cutting
**Menu: Produksi → Hasil Produksi → tombol "Catat Cutting"**

Isi: tanggal, tim cutting, produk, warna, roll kain dipakai, sisa/lebih, lalu **qty per ukuran**
(S / M / L / XL mengikuti produk).

> Contoh: Oxford 10 roll → S=100, M=150, L=150, XL=100 = **500 pcs** potongan.
> Potongan **belum** menambah stok barang jadi — masih semi jadi.
> Bahan sudah tercatat keluar di Langkah 2, jadi tidak diinput dua kali.

### Langkah 4a — Penjahit ambil barang (tahap Penjahit)
**Menu: Produksi → Hasil Produksi → tombol "Catat Pengambilan"** → tahap **Penjahit** (default)

Isi: tanggal, penjahit, produk, warna, no. surat jalan (opsional), **qty per ukuran**.

> Contoh: Budi ambil S=50, M=100, L=50 = **200 pcs**.
> Boleh mengambil lagi walaupun pengambilan sebelumnya belum disetor —
> sistem menjumlahkan sendiri: dashboard menampilkan **"Budi masih memegang 300 pcs"**.
> Barang **belum** menambah stok karena masih di tangan penjahit.

### Langkah 4b — Kancing ambil barang (tahap Kancing)
**Menu: Produksi → Hasil Produksi → tombol "Catat Pengambilan"** → ganti tahap ke **Kancing**

Isi sama, tapi pilih karyawan kancing. Saat disimpan: **stok keluar gudang otomatis**
(mutasi `PRODUCTION_OUT`) — sama seperti barang fisik yang diambil dari gudang.
Sistem menolak bila stok tidak cukup (pesan jelas, sebutkan kurang berapa).

> Ada **3 aktor produksi**: **Cutting** (Langkah 3), **Penjahit** (4a), **Kancing** (4b) —
> masing-masing dicatat terpisah, tidak dicampur.

### Langkah 5 — Setor pengembalian (selisih terhitung otomatis)
**Menu: Produksi → Hasil Produksi → tombol "Setor" pada baris yang belum disetor**
(berlaku untuk tahap Penjahit **dan** Kancing)

Isi: jumlah disetor + tanggal setor. Sistem otomatis:

- **Selisih = diberikan − disetor** (mis. 200 − 195 = **5**)
- **Stok barang jadi naik sesuai jumlah disetor**, per ukuran, lewat mutasi `PRODUCTION_IN`
  (jejak tercatat di **Stok → Mutasi Stok**)
- Untuk tahap kancing: stok sudah keluar saat ambil (4b), jadi setor = masuk kembali —
  selisih/reject tidak kembali ke stok.

> Setor hanya boleh **satu kali** per pengambilan — membatalkan kecurangan input ganda.

### Langkah 6 — Order masuk → picking → kirim
| Urutan | Menu | Yang terjadi |
|--------|------|--------------|
| a | **Order → Impor CSV/Excel** atau input manual | order masuk, status PENDING → CONFIRMED |
| b | **Picking** per order | barang disiapkan, qty **actual** dicatat di sini |
| c | **Pengiriman** + nomor resi | konfirmasi kirim → **stok barang jadi berkurang otomatis** (`SALE_SHIPMENT`) |

> Batas jam 3 sore (atau jam yang disepakati): pesanan yang sudah lewat batas & dibatalkan
> di Shopee/Tokopedia/TikTok → batalkan dulu di marketplace-nya, lalu update status di menu Order.

---

## Bab 3 — Memantau (Tanpa Input)

| Menu | Fungsi |
|------|--------|
| **Dashboard** | posisi barang: bahan, cutting, di tangan penjahit, barang jadi + grafik |
| **Produksi** (dashboard) | peta **Posisi Barang (Tracking)** — bahan, cutting, **di tangan penjahit**, **di tangan kancing**, barang jadi — plus *Stok Bahan Terendah* & grafik cutting 6 bulan |
| **Produksi → Selisih Produksi** | laporan per karyawan × tahap (penjahit/kancing): diberikan vs disetor vs selisih, filter per tahap (export CSV / cetak) |
| **Laporan** | rekap penjualan harian — export CSV / Excel / cetak PDF |
| **Stok → Mutasi Stok** | jejak semua perubahan stok (masuk/keluar) |

---

## Bab 4 — Aturan Kunci

1. **Semua perubahan stok lewat transaksi.** Tidak ada layar "edit stok" di aplikasi ini —
   setiap angka punya jejak di Mutasi Stok + Audit Log.
2. **Satu transaksi satu waktu.** Setor tidak bisa diulang; pengiriman memakai nomor resi unik.
3. **Selisih itu data, bukan kesalahan.** Selisih dari setoran selalu tercatat dan terlihat
   di laporan — jangan disesuaikan agar "cocok".
4. **Angka dashboard = hasil hitung transaksi**, bukan angka yang diketik manual.
5. Lupa input? Input dengan **tanggal kejadian aslinya** — jangan digeser ke hari ini.

---

## Bab 5 — FAQ Singkat

**Kenapa stok barang jadi masih 0?** Karena belum ada setoran (Langkah 5). Potongan & pengambilan
memang sengaja belum menambah stok.

**Di mana lihat "Budi masih memegang N pcs"?** Dashboard **Produksi** — kartu *Di Tangan Penjahit*
dan *Di Tangan Kancing* (terpisah per tahap) + tabel *Masih Di Tangan Penjahit / Kancing*;
rincian bertahap di **Selisih Produksi** (ada filter Penjahit / Kancing).

**Kenapa stok berkurang saat kancing ambil barang?** Karena barang fisik keluar gudang —
sistem mencatatnya sebagai `PRODUCTION_OUT`; saat disetor stok masuk kembali (`PRODUCTION_IN`)
sesuai jumlah disetor (reject/selisih tidak kembali).

**Supplier tidak bisa dipilih di Stok Masuk?** Belum ada data — isi dulu di **Master → Supplier**.

**Ukuran tidak muncul saat catat cutting/jahit?** Produk belum punya daftar ukuran —
lengkapi di **Master → Produk** (tab Ukuran, lalu tandai ukuran per produk).

**Salah input?** Transaksi produksi tidak diedit (jejak audit) — catat transaksi koreksi
dengan tanggal & catatan keterangan. Order masih bisa diubah selama status PENDING/CONFIRMED.
