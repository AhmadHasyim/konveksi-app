"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Boxes, Package, Scissors } from "lucide-react";
import { StatCard } from "@/components/shared/stat-card";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { MonitoringStok } from "@/features/persediaan/queries";

type Tab = "barang" | "bahan" | "jadi";

const TABS: { key: Tab; label: string; hint: string }[] = [
  { key: "barang", label: "Barang Jadi", hint: "Gudang barang jadi — berkurang saat penjualan/kirim, bertambah saat setor produksi." },
  { key: "bahan", label: "Bahan Baku", hint: "Gudang bahan (kain) — bertambah di Stok Masuk Bahan, berkurang di Pengeluaran Bahan." },
  { key: "jadi", label: "Bahan Jadi (Semi Jadi)", hint: "Potongan cutting yang belum tuntas menjadi barang jadi — masih di penjahit/kancing, reject, atau selisih." },
];

export function MonitoringView({ data }: { data: MonitoringStok }) {
  const [tab, setTab] = useState<Tab>("barang");
  const [q, setQ] = useState("");

  const hint = TABS.find((t) => t.key === tab)?.hint ?? "";

  const n = q.trim().toLowerCase();
  const filteredBarang = useMemo(
    () => data.barangJadi.filter((r) => !n || `${r.productName} ${r.productCode} ${r.colorName} ${r.sizeLabel}`.toLowerCase().includes(n)),
    [data, n],
  );
  const filteredBahan = useMemo(
    () => data.bahanBaku.filter((r) => !n || `${r.fabricName} ${r.colorName}`.toLowerCase().includes(n)),
    [data, n],
  );
  const filteredJadi = useMemo(
    () => data.bahanJadi.filter((r) => !n || `${r.productName} ${r.productCode} ${r.colorName}`.toLowerCase().includes(n)),
    [data, n],
  );

  const barangCols: DataTableColumn<(typeof data.barangJadi)[number]>[] = [
    { key: "code", header: "Kode", render: (r) => <span className="font-mono text-xs">{r.productCode}</span> },
    { key: "product", header: "Produk", render: (r) => r.productName },
    { key: "color", header: "Warna", render: (r) => r.colorName },
    { key: "size", header: "Ukuran", render: (r) => <StatusBadge tone="neutral">{r.sizeLabel}</StatusBadge> },
    {
      key: "qty",
      header: "Stok (pcs)",
      className: "text-right",
      render: (r) => (
        <span className={r.qty <= 0 ? "font-semibold text-red-500" : r.qty <= 5 ? "font-semibold text-amber-600" : "font-semibold"}>
          {r.qty}
        </span>
      ),
    },
  ];

  const bahanCols: DataTableColumn<(typeof data.bahanBaku)[number]>[] = [
    { key: "fabric", header: "Bahan / Kain", render: (r) => r.fabricName },
    { key: "color", header: "Warna", render: (r) => r.colorName },
    {
      key: "qty",
      header: "Stok",
      className: "text-right",
      render: (r) => (
        <span className={r.qty <= 0 ? "font-semibold text-red-500" : r.qty <= 5 ? "font-semibold text-amber-600" : "font-semibold"}>
          {r.qty}
        </span>
      ),
    },
  ];

  const jadiCols: DataTableColumn<(typeof data.bahanJadi)[number]>[] = [
    { key: "code", header: "Kode", render: (r) => <span className="font-mono text-xs">{r.productCode}</span> },
    { key: "product", header: "Produk", render: (r) => r.productName },
    { key: "color", header: "Warna", render: (r) => r.colorName },
    { key: "hasil", header: "Dihasilkan (cutting)", className: "text-right", render: (r) => r.dihasilkan },
    { key: "setor", header: "Disetor Jadi", className: "text-right", render: (r) => r.disetor },
    {
      key: "sisa",
      header: "Sisa (belum jadi)",
      className: "text-right",
      render: (r) => (
        <span className={r.sisa > 0 ? "font-semibold text-amber-600" : "font-semibold text-slate-400"}>{r.sisa}</span>
      ),
    },
  ];

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Barang Jadi" value={`${data.totals.barangJadiPcs} pcs`} icon={Package} accent="indigo" comparison={`${data.barangJadi.length} baris stok · gudang barang jadi`} />
        <StatCard label="Bahan Baku" value={`${data.totals.bahanBakuRoll}`} icon={Boxes} accent="emerald" comparison={`${data.bahanBaku.length} kombinasi bahan × warna`} />
        <StatCard label="Bahan Jadi (Semi)" value={`${data.totals.bahanJadiPcs} pcs`} icon={Scissors} accent="amber" comparison={`${data.bahanJadi.length} produk · belum tuntas jadi barang jadi`} />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">Monitoring Stok</CardTitle>
            <div className="flex rounded-lg border border-slate-200 p-0.5">
              {TABS.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    tab === t.key ? "bg-teal-600 text-white" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs text-slate-500">{hint}</p>
        </CardHeader>
        <CardContent className="pt-0">
          {tab === "barang" && (
            <DataTable
              title="Stok Barang Jadi"
              columns={barangCols}
              rows={filteredBarang}
              keyOf={(r) => r.key}
              searchable={{ placeholder: "Cari produk / warna / ukuran…", value: q, onChange: setQ }}
              emptyTitle="Belum ada stok barang jadi"
              emptyDescription="Stok naik otomatis saat setoran produksi (Hasil Produksi → Setor)."
            />
          )}
          {tab === "bahan" && (
            <DataTable
              title="Stok Bahan Baku"
              columns={bahanCols}
              rows={filteredBahan}
              keyOf={(r) => r.key}
              searchable={{ placeholder: "Cari bahan / warna…", value: q, onChange: setQ }}
              emptyTitle="Belum ada stok bahan baku"
              emptyDescription="Catat pembelian lewat Produksi → Stok Masuk Bahan."
            />
          )}
          {tab === "jadi" && (
            <DataTable
              title="Bahan Jadi (Semi Jadi)"
              columns={jadiCols}
              rows={filteredJadi}
              keyOf={(r) => r.key}
              searchable={{ placeholder: "Cari produk / warna…", value: q, onChange: setQ }}
              emptyTitle="Belum ada hasil cutting"
              emptyDescription="Sisa = dihasilkan − disetor. Catat cutting di Produksi → Hasil Produksi."
            />
          )}
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
            <Link href="/stok/mutasi" className="font-medium text-teal-600 hover:underline">
              Lihat Mutasi Stok →
            </Link>
            <Link href="/produksi/selisih" className="font-medium text-teal-600 hover:underline">
              Lihat Selisih Produksi →
            </Link>
            <Link href="/produksi" className="font-medium text-teal-600 hover:underline">
              Dashboard Produksi →
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
