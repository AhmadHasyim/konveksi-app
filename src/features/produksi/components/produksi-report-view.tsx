"use client";

import { useMemo } from "react";
import { Scissors, Shirt, History, Scale, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { ExportButtons } from "@/components/shared/export-buttons";
import { Button, buttonStyles } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/utils/format";
import type {
  ProduksiReportOptions,
  ProduksiReportRow,
  ProduksiReportSummary,
} from "@/features/produksi/report";

const STAGE_LABEL: Record<string, string> = {
  CUTTING: "Cutting",
  SEWIST: "Penjahit",
  BUTTONING: "Kancing",
};

const STAGE_TONE: Record<string, "primary" | "info" | "warning"> = {
  CUTTING: "primary",
  SEWIST: "info",
  BUTTONING: "warning",
};

export function ProduksiReportView({
  rows,
  summary,
  options,
  query,
}: {
  rows: ProduksiReportRow[];
  summary: ProduksiReportSummary;
  options: ProduksiReportOptions;
  query: { from: string; to: string; stage: string; productId: string; colorId: string };
}) {
  const qs = useMemo(() => {
    const p = new URLSearchParams();
    if (query.from) p.set("from", query.from);
    if (query.to) p.set("to", query.to);
    if (query.stage) p.set("stage", query.stage);
    if (query.productId) p.set("productId", query.productId);
    if (query.colorId) p.set("colorId", query.colorId);
    return p.toString();
  }, [query]);

  const exportRows = useMemo(
    () =>
      rows.map((r) => [
        r.date.slice(0, 10),
        STAGE_LABEL[r.stage] ?? r.stage,
        r.actor,
        r.productCode,
        r.productName,
        r.colorName,
        r.qty,
        r.setor ?? "",
        r.delta ?? "",
        r.keterangan ?? "",
      ]),
    [rows],
  );

  const columns: DataTableColumn<ProduksiReportRow>[] = [
    {
      key: "date",
      header: "Tanggal",
      render: (r) => <span className="whitespace-nowrap">{formatDate(r.date)}</span>,
    },
    {
      key: "stage",
      header: "Tahap",
      render: (r) => (
        <StatusBadge tone={STAGE_TONE[r.stage] ?? "neutral"} dot={false}>
          {STAGE_LABEL[r.stage] ?? r.stage}
        </StatusBadge>
      ),
    },
    { key: "actor", header: "Aktor", render: (r) => <span className="font-medium text-slate-800">{r.actor}</span> },
    {
      key: "product",
      header: "Produk",
      render: (r) => (
        <div className="space-y-0.5">
          <span className="block font-medium text-slate-800">{r.productName}</span>
          <span className="block font-mono text-[11px] text-slate-400">{r.productCode}</span>
        </div>
      ),
    },
    { key: "color", header: "Warna", render: (r) => <span className="text-slate-600">{r.colorName}</span> },
    {
      key: "qty",
      header: "Dipotong / Diambil",
      className: "text-right tabular-nums",
      render: (r) => `${r.qty} pcs`,
    },
    {
      key: "setor",
      header: "Disetor",
      className: "text-right tabular-nums",
      render: (r) =>
        r.setor === null ? <span className="text-slate-400">—</span> : `${r.setor} pcs`,
    },
    {
      key: "delta",
      header: "Selisih",
      className: "text-right tabular-nums",
      render: (r) => {
        if (r.delta === null) return <span className="text-slate-400">—</span>;
        if (r.delta === 0) return <span className="text-slate-500">0</span>;
        return (
          <span className={r.delta > 0 ? "font-semibold text-amber-600" : "font-semibold text-emerald-600"}>
            {r.delta > 0 ? `+${r.delta}` : r.delta}
          </span>
        );
      },
    },
    {
      key: "keterangan",
      header: "Keterangan",
      render: (r) =>
        r.keterangan ? (
          <span className="text-xs text-slate-600">{r.keterangan}</span>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Cutting"
          value={`${summary.cuttingPcs} pcs`}
          comparison="total potongan pada filter"
          icon={Scissors}
          accent="emerald"
        />
        <StatCard
          label="Penjahit disetor"
          value={`${summary.sewistSetor} pcs`}
          comparison={`diambil ${summary.sewistGiven} pcs · selisih ${summary.sewistSelisih}`}
          icon={Shirt}
          accent="blue"
        />
        <StatCard
          label="Kancing disetor"
          value={`${summary.buttoningSetor} pcs`}
          comparison={`diambil ${summary.buttoningGiven} pcs · selisih ${summary.buttoningSelisih}`}
          icon={History}
          accent="amber"
        />
        <StatCard
          label="Total selisih"
          value={`${summary.sewistSelisih + summary.buttoningSelisih} pcs`}
          comparison={`total disetor ${summary.totalSetor} pcs`}
          icon={Scale}
          accent="indigo"
        />
      </div>

      <DataTable
        title="Laporan Hasil Produksi"
        description={`${rows.length} baris — cutting, penjahit, dan kancing. Keterangan setor ikut ditampilkan.`}
        columns={columns}
        rows={rows}
        keyOf={(r) => r.id}
        filters={
          <form method="get" className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
              Dari
              <Input type="date" name="from" defaultValue={query.from} className="h-9 w-36" />
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
              Sampai
              <Input type="date" name="to" defaultValue={query.to} className="h-9 w-36" />
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
              Tahap
              <select
                name="stage"
                defaultValue={query.stage}
                className="h-9 w-36 rounded-lg border border-slate-200 bg-card px-3 text-sm text-slate-900 outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
              >
                <option value="">Semua tahap</option>
                <option value="CUTTING">Cutting</option>
                <option value="SEWIST">Penjahit</option>
                <option value="BUTTONING">Kancing</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
              Produk
              <select
                name="productId"
                defaultValue={query.productId}
                className="h-9 w-44 rounded-lg border border-slate-200 bg-card px-3 text-sm text-slate-900 outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
              >
                <option value="">Semua produk</option>
                {options.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
              Warna
              <select
                name="colorId"
                defaultValue={query.colorId}
                className="h-9 w-36 rounded-lg border border-slate-200 bg-card px-3 text-sm text-slate-900 outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
              >
                <option value="">Semua warna</option>
                {options.colors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" size="sm" className="h-9">
              Terapkan
            </Button>
            <Link href="/laporan/produksi" className={buttonStyles("ghost", "sm")}>
              Reset
            </Link>
          </form>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/laporan" className={buttonStyles("ghost", "sm")}>
              <ArrowLeft aria-hidden /> Laporan penjualan
            </Link>
            <ExportButtons
              filename="laporan-produksi"
              headers={[
                "Tanggal",
                "Tahap",
                "Aktor",
                "Kode",
                "Produk",
                "Warna",
                "Dipotong/Diambil",
                "Disetor",
                "Selisih",
                "Keterangan",
              ]}
              rows={exportRows}
              excelHref={`/api/export/laporan-produksi${qs ? `?${qs}` : ""}`}
            />
          </div>
        }
        emptyTitle="Belum ada data produksi"
        emptyDescription="Ubah filter tanggal/tahap, atau catat cutting & setoran di menu Produksi → Hasil Produksi."
      />
    </div>
  );
}
