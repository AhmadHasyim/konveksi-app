# ALUR PRODUKSI — Bahan Baku → Barang Jadi

Dokumen alur kerja (bukan desain baru). Tiap tahap dipetakan ke menu & data
yang **sudah ada** di KonveksiApp. Prinsip utama:

> **Semua perubahan stok terjadi lewat transaksi berhistori.**
> Tidak ada edit stok langsung. Stok = hasil turunan dari mutasi.

---

## 1. Peta Cepat

| Tahap | Kebutuhan di aplikasi | Menu yang sudah ada | Data (tabel) |
|---|---|---|---|
| 0. Stok masuk bahan | pembelian dari supplier | `/master/bahan-baku` (jenis & stok per warna) | `MaterialPurchase`, `FabricStock` |
| 1. Pengeluaran bahan | bahan keluar ke cutting | `/produksi/pengeluaran-bahan` | `MaterialUsage` + `FabricStock` berkurang |
| 2. Cutting | hasil per ukuran | `/produksi/hasil` (tab cutting) | `Cutting` + `CuttingItem` |
| 3. Pengambilan penjahit | peminjaman per penjahit | `/produksi/hasil` (tab jahit) | `Sewing` + `SewingItem` |
| 4. Pengembalian penjahit | setoran + selisih | `/produksi/hasil` (setor) | `Sewing.setorQty` (delta otomatis) |
| 5. Kancing | proses sama dgn penjahit | `/produksi/hasil` — karyawan kancing | `Sewing` (pola sama) |
| 6. Barang jadi masuk | stok naik per ukuran | otomatis dari setoran | `Stock` + `StockMovement` (PRODUCTION_IN) |
| 7. Stok keluar (jual) | potong stok saat kirim | `/order` → `/pengiriman` | `StockMovement` (SALE_SHIPMENT) |
| — Master | produk, warna, ukuran, bahan, supplier, karyawan, tim | `/master/*`, `/master/karyawan` | `Product`, `Color`, `Size`, `Fabric`, `Supplier`, `Employee`, `ProductionTeam` |

---

## 2. Diagram Alur

```
[Pembelian Bahan] ──► GUDANG BAHAN BAKU (FabricStock per kain × warna)
                              │
                              │  Pengeluaran Bahan (tanggal, tim, kain, warna, roll, qty)
                              ▼
                    ┌── CUTTING ──────────────┐
                    │ hasil per ukuran:        │
                    │ S / M / L / XL (pcs)     │   ← stok semi-jadi "di Cutting"
                    └──────────┬───────────────┘
                               │ pengambilan: penjahit, produk, ukuran, qty
                               ▼
                    ┌── PENJAHIT ─────────────┐
                    │ Budi masih memegang 300  │   ← diberikan − disetor
                    │ pengembalian: bagus +    │
                    │ reject + rusak + selisih │
                    └──────────┬───────────────┘
                               │ setoran selesai
                               ▼
                    ┌── KANCING ──────────────┐
                    │ ambil → kembali → selisih│   ← proses identik dgn penjahit
                    └──────────┬───────────────┘
                               │ PRODUCTION_IN (otomatis)
                               ▼
                    GUDANG BARANG JADI (Stock: produk × warna × ukuran)
                               │
                               │ Order → Picking → Kirim (SALE_SHIPMENT, otomatis)
                               ▼
              Shopee / TikTok / Live / Dropship / Reseller / Offline
```

---

## 3. Rincian Tiap Tahap

### Tahap 0 — Stok Masuk Bahan Baku

**Input:** tanggal, supplier, bahan, qty, harga.
**Di aplikasi:** datanya sudah disiapkan lewat **Pembelian Bahan**
(`MaterialPurchase` — tanggal, supplier, kain, warna, qty, harga, total).
Saat dicatat, **stok bahan (FabricStock) bertambah** dengan histori.
Referensi stok saat ini terlihat di `/master/bahan-baku` (stok per warna).

> *Catatan: form transaksi pembelian belum ada di UI (tabel sudah siap);
> sementara stok awal diisi saat setup master.*

### Tahap 1 — Pengeluaran Bahan (Gudang → Cutting)

**Input:** tanggal, tim, jenis bahan, warna, qty bahan keluar (roll + meter/yard).
**Di aplikasi:** `/produksi/pengeluaran-bahan` — setiap simpan menulis
`MaterialUsage` **dan otomatis mengurangi FabricStock** (transaksi, bukan edit).

> Contoh: Kain Oxford keluar 10 roll → stok 80 → 70 roll, tercatat di mutasi.

### Tahap 2 — Cutting (Bahan → Semi Jadi per Ukuran)

**Input:** tanggal, tim, produk, warna, roll terpakai, "lebih size S", hasil per ukuran.
**Di aplikasi:** `/produksi/hasil` → `Cutting` + `CuttingItem`.

> Contoh: Kain Oxford 10 roll → S=100, M=150, L=150, XL=100 → **500 pcs**
> tersimpan sebagai stok semi-jadi "di Cutting".

### Tahap 3 — Pengambilan Penjahit

**Input:** penjahit, tanggal, produk, ukuran, qty yang diambil.
**Di aplikasi:** `/produksi/hasil` → transaksi `Sewing` (penjahit = karyawan,
items per ukuran). Satu penjahit boleh mengambil berkali-kali —
transaksi lama tidak ditimpa, seluruh riwayat tetap ada.

**Status & "masih memegang" = hitungan turunan:**

```
masih dipegang (per penjahit) = Σ qty diambil  −  Σ qty disetor
```
> "Budi masih memegang 300 pcs" = 500 diambil − 200 disetor.
> Status: **belum** (belum setor) · **sebagian** (setor < diambil) ·
> **selesai** (setor ≥ diambil).

### Tahap 4 — Pengembalian (Setoran) Penjahit

**Input:** tanggal setor, jumlah disetor.
**Di aplikasi:** `Sewing.setorDate` + `Sewing.setorQty`.
**Selisih dihitung otomatis** oleh aplikasi:

```
selisih = Σ qty item yang diambil  −  qty disetor
```
> Diberikan 200 → disetor bagus 195 → selisih 5
> (rincian 3 reject + 1 rusak + 1 hilang tercakup dalam selisih —
> rincian per jenis cacat = penambahan opsional, lihat §6).

### Tahap 5 — Kancing

**Proses sama persis dengan penjahit:** pengambilan → pengembalian →
selisih. **Cara pakai saat ini:** catat sebagai transaksi `Sewing` terpisah
dengan **karyawan kancing** (data karyawan sudah ada; role KANCING sudah ada)
— alur, rumus selisih, dan kartu "masih memegang" identik.

### Tahap 6 — Barang Jadi Masuk Gudang

Setelah setoran tahap akhir selesai, sistem menulis **PRODUCTION_IN** ke
`Stock` (produk × warna × ukuran) — stok barang jadi naik **otomatis**,
tercatat di Mutasi Stok.

> Contoh: Kemeja Oxford S=100, M=150, L=140, XL=95 → **485 pcs** masuk
> Gudang Barang Jadi.

### Tahap 7 — Stok Keluar (Penjualan)

**Input:** lewat order — tanggal, marketplace, produk, ukuran, qty.
**Di aplikasi:** `/order` (data order + channel: Shopee, TikTok Shop, Live,
Dropship, Reseller, Offline) → `/picking` (ambil sesuai order) →
`/pengiriman` — **konfirmasi kirim otomatis menulis SALE_SHIPMENT dan
mengurangi stok barang jadi** sesuai qty aktual terkirim.

---

## 4. Tracking: "Barang Di Mana?"

Seluruhnya dihitung dari transaksi, tanpa hitung manual:

| Posisi | Sumber angka | Contoh |
|---|---|---|
| Gudang bahan baku | `FabricStock` (masuk − keluar) | Kain Oxford: **80 roll** |
| Sedang di Cutting | hasil cutting − yang diserahkan ke penjahit | Cutting: **500 pcs** |
| Di tangan penjahit | per karyawan: diambil − disetor | Penjahit: **1200 pcs** |
| Di tangan kancing | sama, transaksi tahap kancing | Kancing: **800 pcs** |
| Gudang barang jadi | `Stock.qty` | Kemeja Oxford: **1500 pcs** |

Halaman `/produksi` (ringkasan bulan ini) dan `/dashboard` adalah tempat
angka-angka ini ditampilkan.

---

## 5. Selisih Produksi & Audit Trail

**Selisih per penjahit** (laporan):

| Penjahit | Diberikan | Kembali | Selisih |
|---|---|---|---|
| Budi | 1000 | 990 | **10** |
| Andi | 1500 | 1498 | **2** |

Dihitung dari `Sewing` (diberikan − disetor) — tidak perlu input manual.

**Audit trail:** setiap transaksi menyimpan **tanggal, jam, user, aktivitas**
(`AuditLog` + `userId` di tiap mutasi stok):

```
08-10-2026 09:14  admin  Memberikan 500 pcs ke Budi (Sewing)
09-10-2026 16:02  admin  Menerima kembali 498 pcs dari Budi (setoran)
```

---

## 6. Catatan Penyesuaian (yang belum ada — opsional, alur tetap jalan)

1. **Form Stok Masuk bahan** (Pembelian → FabricStock naik) — tabel sudah ada, formnya belum.
2. **Nomor produksi** sebagai field transaksi cutting/pengeluaran bahan (sekarang identitas = tanggal + tim + ID).
3. **Tampilan status** (belum/sebagian/selesai) + kartu "masih memegang X pcs" — angkanya sudah bisa dihitung dari data, tinggal ditampilkan.
4. **Rincian reject vs rusak** saat setoran (sekarang satu angka: selisih).
5. **Kancing sebagai tahap terpisah** — sementara dipisah lewat karyawan; entitas sendiri bila ingin statistik per tahap terpisah penuh.
6. **Widget tracking per tahap** (bahan/cutting/penjahit/kancing/barang jadi) di dashboard produksi.
7. **Channel Tokopedia** — daftar channel sekarang: Shopee, TikTok Shop, Live, Dropship, Reseller, Offline.
