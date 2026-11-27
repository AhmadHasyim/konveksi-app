"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { ExportButtons } from "@/components/shared/export-buttons";
import { formatDate } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import type { Holding, SelisihRow, SizeSelisihRow, SelisihStage } from "@/features/produksi/queries";

type StageFilter = "all" | SelisihStage;

const STAGE_TABS: { key: StageFilter; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "CUTTING", label: "Cutting" },
  { key: "SEWIST", label: "Penjahit" },
  { key: "BUTTONING", label: "Kancing" },
];

const stageLabel = (s: SelisihStage) =>
  s === "CUTTING" ? "Cutting" : s === "BUTTONING" ? "Kancing" : "Penjahit";

function StageBadge({ stage }: { stage: SelisihStage }) {
  return (
    <span
      className={
        stage === "BUTTONING"
          ? "rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700"
          : stage === "CUTTING"
            ? "rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700"
            : "rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700"
      }
    >
      {stageLabel(stage)}
    </span>
  );
}

/**
 * Laporan Selisih Produksi — per karyawan × tahap (penjahit/kancing):
 * Diberikan/Kembali/Selisih + rincian per transaksi. Export CSV / cetak PDF.
 */
export function SelisihView({
  perSewist,
  rows,
  perSize,
}: {
  perSewist: Holding[];
  rows: SelisihRow[];
  perSize: SizeSelisihRow[];
  totalGiven?: number;
  totalSetor?: number;
  totalSelisih?: number;
}) {
  const [q, setQ] = useState("");
  const [stage, setStage] = useState<StageFilter>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sizeQ, setSizeQ] = useState("");

  const byStage = useMemo(
    () => (stage === "all" ? null : stage),
    [stage],
  );
  const sumPer = useMemo(
    () => perSewist.filter((h) => !byStage || h.stage === byStage),
    [perSewist, byStage],
  );
  const sumGiven = sumPer.reduce((a, h) => a + h.given, 0);
  const sumSetor = sumPer.reduce((a, h) => a + h.setor, 0);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!byStage || r.stage === byStage) &&
        (!from || r.date.slice(0, 10) >= from) &&
        (!to || r.date.slice(0, 10) <= to) &&
        (!needle ||
          r.sewistName.toLowerCase().includes(needle) ||
          r.productName.toLowerCase().includes(needle) ||
          r.colorName.toLowerCase().includes(needle) ||
          (r.suratJalan ?? "").toLowerCase().includes(needle)),
    ).sort((a, b) => b.date.localeCompare(a.date));
  }, [rows, q, byStage, from, to]);

  const sewistColumns: DataTableColumn<Holding>[] = [
    {
      key: "sewistName",
      header: "Karyawan",
      render: (h) => <span className="font-medium text-slate-900">{h.sewistName}</span>,
    },
    { key: "stage", header: "Tahap", render: (h) => <StageBadge stage={h.stage} /> },
    { key: "given", header: "Diberikan", className: "text-right tabular-nums", render: (h) => `${h.given} pcs` },
    { key: "setor", header: "Kembali", className: "text-right tabular-nums", render: (h) => `${h.setor} pcs` },
    {
      key: "held",
      header: "Selisih",
      className: "text-right font-semibold tabular-nums",
      render: (h) =>
        h.held > 0 ? (
          <span className="text-amber-600">{h.held}</span>
        ) : (
          <span className="text-emerald-600">0</span>
        ),
    },
    {
      key: "held",
      header: "Status",
      render: (h) =>
        h.held > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
            <AlertTriangle className="size-3" /> Ada selisih
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="size-3" /> Cocok
          </span>
        ),
    },
  ];

  const detailColumns: DataTableColumn<SelisihRow>[] = [
    {
      key: "date",
      header: "Tanggal",
      render: (r) => <span className="whitespace-nowrap">{formatDate(r.date)}</span>,
    },
    { key: "sewistName", header: "Karyawan", render: (r) => <span className="font-medium text-slate-800">{r.sewistName}</span> },
    { key: "stage", header: "Tahap", render: (r) => <StageBadge stage={r.stage} /> },
    {
      key: "productName",
      header: "Produk",
      render: (r) => (
        <span>
          {r.productName} <span className="text-slate-400">· {r.colorName}</span>
        </span>
      ),
    },
    { key: "suratJalan", header: "Surat Jalan", render: (r) => r.suratJalan ?? <span className="text-slate-400">—</span> },
    { key: "given", header: "Diberikan", className: "text-right tabular-nums", render: (r) => r.given },
    {
      key: "setor",
      header: "Disetor",
      className: "text-right tabular-nums",
      render: (r) => r.setor ?? <span className="text-slate-400">—</span>,
    },
    {
      key: "delta",
      header: "Selisih",
      className: "text-right font-medium tabular-nums",
      render: (r) =>
        r.delta == null ? (
          <span className="text-amber-600">Belum disetor</span>
        ) : r.delta > 0 ? (
          <span className="text-amber-600">{r.delta}</span>
        ) : (
          <span className="text-emerald-600">{r.delta}</span>
        ),
    },
  ];

  const csvRows = filtered.map((r) => [
    formatDate(r.date),
    r.suratJalan ?? "",
    r.sewistName,
    stageLabel(r.stage),
    `${r.productName} (${r.colorName})`,
    r.given,
    r.setor ?? "",
    r.delta ?? "belum disetor",
  ]);

  const sizeFiltered = useMemo(() => {
    const needle = sizeQ.trim().toLowerCase();
    return perSize.filter(
      (r) =>
        !needle ||
        r.productName.toLowerCase().includes(needle) ||
        r.colorName.toLowerCase().includes(needle) ||
        r.sizeLabel.toLowerCase().includes(needle),
    );
  }, [perSize, sizeQ]);

  const sizeColumns: DataTableColumn<SizeSelisihRow>[] = [
    { key: "product", header: "Produk", render: (r) => <span className="font-medium text-slate-900">{r.productName}</span> },
    { key: "color", header: "Warna", render: (r) => <span className="text-slate-600">{r.colorName}</span> },
    { key: "size", header: "Ukuran", render: (r) => <span className="font-semibold text-slate-800">{r.sizeLabel}</span> },
    { key: "cutting", header: "Dipotong (cutting)", className: "text-right tabular-nums", render: (r) => r.cutting },
    { key: "dijahit", header: "Diambil Jahit", className: "text-right tabular-nums", render: (r) => r.dijahit },
    {
      key: "selisih",
      header: "Selisih",
      className: "text-right font-semibold tabular-nums",
      render: (r) =>
        r.selisih > 0 ? (
          <span className="text-amber-600">{r.selisih}</span>
        ) : r.selisih === 0 ? (
          <span className="text-emerald-600">0</span>
        ) : (
          <span className="text-red-600">{r.selisih}</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Summary label="Total Diberikan" value={`${sumGiven} pcs`} tone="text-slate-900" />
        <Summary label="Total Kembali" value={`${sumSetor} pcs`} tone="text-slate-900" />
        <Summary
          label="Total Selisih"
          value={`${sumGiven - sumSetor} pcs`}
          tone={sumGiven - sumSetor > 0 ? "text-amber-600" : "text-emerald-600"}
        />
      </div>

      <DataTable
        title="Selisih per Karyawan (Penjahit / Kancing)"
        description="Diberikan − Kembali = Selisih, terpisah per tahap. Angka > 0 perlu dicek."
        columns={sewistColumns}
        rows={sumPer}
        keyOf={(h) => h.sewistId}
        filters={
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
            {STAGE_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setStage(t.key)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  stage === t.key ? "bg-white text-teal-700 shadow-sm" : "text-slate-500 hover:text-slate-700",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
        emptyTitle="Belum ada transaksi jahit"
        emptyDescription="Catat pengambilan & setoran penjahit/kancing di menu Hasil Produksi."
      />

      <DataTable
        title="Rincian Transaksi"
        description={`${rows.length} transaksi — urut tanggal terbaru.`}
        columns={detailColumns}
        rows={filtered}
        keyOf={(r) => r.sewingId}
        searchable={{
          placeholder: "Cari penjahit / produk / surat jalan…",
          value: q,
          onChange: setQ,
        }}
        filters={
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
        }
        actions={
          <ExportButtons
            filename="selisih-produksi"
            headers={["Tanggal", "Surat Jalan", "Karyawan", "Tahap", "Produk", "Diberikan", "Disetor", "Selisih"]}
            rows={csvRows}
          />
        }
        emptyTitle="Tidak ada transaksi"
        emptyDescription="Ubah kata kunci pencarian."
      />

      <DataTable
        title="Selisih per Ukuran (Cutting vs Jahit)"
        description="Potongan per ukuran vs yang diambil penjahit — selisih > 0 berarti belum semua potongan diambil."
        columns={sizeColumns}
        rows={sizeFiltered}
        keyOf={(r) => r.key}
        searchable={{
          placeholder: "Cari produk / warna / ukuran…",
          value: sizeQ,
          onChange: setSizeQ,
        }}
        emptyTitle="Belum ada data cutting"
        emptyDescription="Batch cutting akan muncul di sini beserta selisih per ukuran."
      />
    </div>
  );
}

function Summary({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${tone}`}>{value}</div>
    </div>
  );
}
