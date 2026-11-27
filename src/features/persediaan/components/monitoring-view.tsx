"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Boxes, Package, Scissors } from "lucide-react";
import { StatCard } from "@/components/shared/stat-card";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { MonitoringStok, StockFlow } from "@/features/persediaan/queries";

type Tab = "barang" | "bahan" | "jadi";

const TABS: { key: Tab; label: string; hint: string }[] = [
  { key: "barang", label: "Barang Jadi", hint: "Gudang barang jadi — berkurang saat penjualan/kirim, bertambah saat setor produksi." },
  { key: "bahan", label: "Bahan Baku", hint: "Gudang bahan (kain) — bertambah di Stok Masuk Bahan, berkurang di Pengeluaran Bahan." },
  { key: "jadi", label: "Bahan Jadi (Semi Jadi)", hint: "Potongan cutting yang belum tuntas menjadi barang jadi — masih di penjahit/kancing, reject, atau selisih." },
];

/** Stat pergerakan pada rentang tanggal: masuk, keluar, dan saldo akhir s/d `to`. */
function flowStats(flows: StockFlow[], current: number, from: string, to: string) {
  let masuk = 0;
  let keluar = 0;
  let afterTo = 0;
  for (const f of flows) {
    if (from && f.date < from) continue;
    if (to && f.date > to) {
      afterTo += f.dir === "in" ? f.qty : -f.qty;
      continue;
    }
    if (f.dir === "in") masuk += f.qty;
    else keluar += f.qty;
  }
  const saldoAkhir = to ? current - afterTo : current;
  return { masuk, keluar, saldoAkhir };
}

export function MonitoringView({ data }: { data: MonitoringStok }) {
  const [tab, setTab] = useState<Tab>("barang");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const ranged = Boolean(from || to);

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

  // Kolom pergerakan pada rentang tanggal terpilih.
  const dateFilter = (
    <DateRangeFilter
      from={from}
      to={to}
      onFromChange={setFrom}
      onToChange={setTo}
      onClear={() => {
        setFrom("");
        setTo("");
      }}
    />
  );

  const barangRangeCols: DataTableColumn<(typeof data.barangJadi)[number]>[] = ranged
    ? [
        {
          key: "masuk",
          header: "Masuk (periode)",
          className: "text-right tabular-nums",
          render: (r) => {
            const s = flowStats(r.flows, r.qty, from, to);
            return <span className="text-emerald-700">+{s.masuk}</span>;
          },
        },
        {
          key: "keluar",
          header: "Keluar (periode)",
          className: "text-right tabular-nums",
          render: (r) => {
            const s = flowStats(r.flows, r.qty, from, to);
            return <span className="text-red-600">−{s.keluar}</span>;
          },
        },
        {
          key: "saldo",
          header: to ? `Saldo s/d ${to}` : "Saldo",
          className: "text-right font-semibold tabular-nums",
          render: (r) => flowStats(r.flows, r.qty, from, to).saldoAkhir,
        },
      ]
    : [];

  const bahanRangeCols: DataTableColumn<(typeof data.bahanBaku)[number]>[] = ranged
    ? [
        {
          key: "masuk",
          header: "Masuk (periode)",
          className: "text-right tabular-nums",
          render: (r) => {
            const s = flowStats(r.flows, r.qty, from, to);
            return <span className="text-emerald-700">+{s.masuk}</span>;
          },
        },
        {
          key: "keluar",
          header: "Keluar (periode)",
          className: "text-right tabular-nums",
          render: (r) => {
            const s = flowStats(r.flows, r.qty, from, to);
            return <span className="text-red-600">−{s.keluar}</span>;
          },
        },
        {
          key: "saldo",
          header: to ? `Saldo s/d ${to}` : "Saldo",
          className: "text-right font-semibold tabular-nums",
          render: (r) => flowStats(r.flows, r.qty, from, to).saldoAkhir,
        },
      ]
    : [];

  const jadiRangeCols: DataTableColumn<(typeof data.bahanJadi)[number]>[] = ranged
    ? [
        {
          key: "masuk",
          header: "Cutting (periode)",
          className: "text-right tabular-nums",
          render: (r) => flowStats(r.flows, r.sisa, from, to).masuk,
        },
        {
          key: "keluar",
          header: "Disetor (periode)",
          className: "text-right tabular-nums",
          render: (r) => flowStats(r.flows, r.sisa, from, to).keluar,
        },
      ]
    : [];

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
              columns={[...barangCols, ...barangRangeCols]}
              rows={filteredBarang}
              keyOf={(r) => r.key}
              searchable={{ placeholder: "Cari produk / warna / ukuran…", value: q, onChange: setQ }}
              filters={dateFilter}
              emptyTitle="Belum ada stok barang jadi"
              emptyDescription="Stok naik otomatis saat setoran produksi (Hasil Produksi → Setor)."
            />
          )}
          {tab === "bahan" && (
            <DataTable
              title="Stok Bahan Baku"
              columns={[...bahanCols, ...bahanRangeCols]}
              rows={filteredBahan}
              keyOf={(r) => r.key}
              searchable={{ placeholder: "Cari bahan / warna…", value: q, onChange: setQ }}
              filters={dateFilter}
              emptyTitle="Belum ada stok bahan baku"
              emptyDescription="Catat pembelian lewat Produksi → Stok Masuk Bahan."
            />
          )}
          {tab === "jadi" && (
            <DataTable
              title="Bahan Jadi (Semi Jadi)"
              columns={[...jadiCols, ...jadiRangeCols]}
              rows={filteredJadi}
              keyOf={(r) => r.key}
              searchable={{ placeholder: "Cari produk / warna…", value: q, onChange: setQ }}
              filters={dateFilter}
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
