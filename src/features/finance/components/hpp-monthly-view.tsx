"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Calculator, History, Lock, TrendingDown, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { ExportButtons } from "@/components/shared/export-buttons";
import { formatCurrency, formatDateTime } from "@/lib/utils/format";
import { closeHppPeriod } from "@/features/finance/actions";
import { MONTHS } from "@/features/hr/shared";
import type { HppComparison, HppComparisonRow, HppSnapshotRow } from "@/features/finance/hpp-queries";

export function HppMonthlyView({
  comparison,
  snapshots,
}: {
  comparison: HppComparison;
  snapshots: HppSnapshotRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState("");
  const [periodFilter, setPeriodFilter] = useState("");

  const periodOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of snapshots) {
      const key = `${s.periodYear}-${String(s.periodMonth).padStart(2, "0")}`;
      map.set(key, `${MONTHS[s.periodMonth - 1]} ${s.periodYear}`);
    }
    return [...map.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([value, label]) => ({ value, label }));
  }, [snapshots]);

  const filteredSnapshots = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return snapshots
      .filter((s) => {
        if (!periodFilter) return true;
        return `${s.periodYear}-${String(s.periodMonth).padStart(2, "0")}` === periodFilter;
      })
      .filter(
        (s) =>
          !needle ||
          s.productName.toLowerCase().includes(needle) ||
          s.productCode.toLowerCase().includes(needle),
      );
  }, [snapshots, periodFilter, q]);

  function close() {
    startTransition(async () => {
      const res = await closeHppPeriod({ year: comparison.year, month: comparison.month });
      if (res.success) {
        toast.success(res.message ?? "Snapshot tersimpan.");
        router.refresh();
      } else {
        toast.error(res.message ?? "Gagal menutup HPP.");
      }
    });
  }

  const comparisonExport = useMemo(
    () =>
      comparison.rows.map((r) => [
        r.productCode,
        r.productName,
        r.currentHpp ?? "",
        r.previousHpp ?? "",
        r.change ?? "",
        r.changePct === null ? "" : `${r.changePct}%`,
        r.basePrice ?? "",
      ]),
    [comparison.rows],
  );

  const comparisonColumns: DataTableColumn<HppComparisonRow>[] = [
    {
      key: "product",
      header: "Produk",
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800">{r.productName}</p>
          <p className="font-mono text-[11px] text-slate-400">{r.productCode}</p>
        </div>
      ),
    },
    {
      key: "current",
      header: `HPP ${comparison.periodLabel}`,
      className: "text-right tabular-nums",
      render: (r) =>
        r.currentHpp === null ? (
          <StatusBadge tone="warning">Belum ditutup</StatusBadge>
        ) : (
          <span className="font-semibold text-slate-900">{formatCurrency(r.currentHpp)}</span>
        ),
    },
    {
      key: "previous",
      header: `HPP ${comparison.previousLabel}`,
      className: "text-right tabular-nums",
      render: (r) =>
        r.previousHpp === null ? (
          <span className="text-slate-400">—</span>
        ) : (
          <span className="text-slate-600">{formatCurrency(r.previousHpp)}</span>
        ),
    },
    {
      key: "change",
      header: "Perubahan",
      className: "text-right tabular-nums",
      render: (r) => {
        if (r.change === null) return <span className="text-slate-400">—</span>;
        if (r.change === 0) return <span className="text-xs text-slate-400">Tetap</span>;
        const up = r.change > 0;
        return (
          <div className={up ? "text-red-600" : "text-emerald-600"}>
            <p className="text-xs font-semibold">
              {up ? "+" : ""}
              {formatCurrency(r.change)}
            </p>
            <p className="text-[11px]">
              {up ? "+" : ""}
              {r.changePct ?? 0}%
            </p>
          </div>
        );
      },
    },
    {
      key: "basePrice",
      header: "Harga Jual",
      className: "text-right tabular-nums",
      render: (r) =>
        r.basePrice === null ? (
          <span className="text-slate-400">—</span>
        ) : (
          <span className="text-slate-600">{formatCurrency(r.basePrice)}</span>
        ),
    },
  ];

  const snapshotColumns: DataTableColumn<HppSnapshotRow>[] = [
    {
      key: "period",
      header: "Periode",
      render: (r) => (
        <span className="whitespace-nowrap font-medium text-slate-800">
          {MONTHS[r.periodMonth - 1]} {r.periodYear}
        </span>
      ),
    },
    {
      key: "product",
      header: "Produk",
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800">{r.productName}</p>
          <p className="font-mono text-[11px] text-slate-400">{r.productCode}</p>
        </div>
      ),
    },
    { key: "material", header: "Bahan", className: "text-right tabular-nums", render: (r) => formatCurrency(r.materialCost) },
    { key: "labor", header: "Tenaga", className: "text-right tabular-nums", render: (r) => formatCurrency(r.laborCost) },
    {
      key: "overhead",
      header: "Overhead + Lain",
      className: "text-right tabular-nums",
      render: (r) => formatCurrency(r.overheadCost + r.otherCost),
    },
    {
      key: "total",
      header: "Total HPP",
      className: "text-right tabular-nums",
      render: (r) => <span className="font-semibold text-slate-900">{formatCurrency(r.totalHpp)}</span>,
    },
    {
      key: "closedAt",
      header: "Ditutup",
      render: (r) => (
        <div className="whitespace-nowrap text-[11px] text-slate-500">
          <p>{formatDateTime(r.closedAt)}</p>
          {r.closedBy ? <p className="text-slate-400">oleh {r.closedBy}</p> : null}
        </div>
      ),
    },
    {
      key: "note",
      header: "Catatan",
      render: (r) => <span className="text-xs text-slate-500">{r.note ?? "—"}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={`Total HPP ${comparison.periodLabel}`}
          value={formatCurrency(comparison.totals.current)}
          comparison={`${comparison.rows.filter((r) => r.currentHpp !== null).length} produk`}
          icon={Calculator}
          accent="indigo"
        />
        <StatCard
          label={`Total HPP ${comparison.previousLabel}`}
          value={formatCurrency(comparison.totals.previous)}
          comparison="bulan sebelumnya"
          icon={History}
          accent="blue"
        />
        <StatCard
          label="Perubahan Total"
          value={formatCurrency(comparison.totals.change)}
          comparison={comparison.totals.change >= 0 ? "HPP naik" : "HPP turun"}
          icon={comparison.totals.change >= 0 ? TrendingUp : TrendingDown}
          accent={comparison.totals.change >= 0 ? "amber" : "emerald"}
        />
        <StatCard
          label="Snapshot Tersimpan"
          value={`${snapshots.length} baris`}
          comparison="seluruh periode"
          icon={Lock}
          accent="emerald"
        />
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-card p-4">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
            Tahun
            <Input type="number" name="year" min={2020} max={2100} defaultValue={comparison.year} className="h-9 w-24" />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
            Bulan
            <select
              name="month"
              defaultValue={String(comparison.month)}
              className="h-9 w-36 rounded-lg border border-slate-200 bg-card px-3 text-sm text-slate-900 outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
            >
              {MONTHS.map((m, i) => (
                <option key={m} value={String(i + 1)}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" size="sm" variant="outline" className="h-9">
            Tampilkan
          </Button>
        </form>
        <div className="ml-auto">
          <Button size="sm" onClick={close} disabled={pending}>
            <Lock className="size-4" />
            {pending ? "Menyimpan…" : `Tutup HPP ${comparison.periodLabel}`}
          </Button>
        </div>
      </div>

      <DataTable
        title={`Komparasi HPP — ${comparison.periodLabel} vs ${comparison.previousLabel}`}
        description="Membandingkan snapshot HPP setiap produk pada dua bulan. Tutup HPP dulu bila bulan ini belum tersimpan."
        columns={comparisonColumns}
        rows={comparison.rows}
        keyOf={(r) => r.productId}
        actions={
          <ExportButtons
            filename={`komparasi-hpp-${comparison.year}-${comparison.month}`}
            headers={[
              "Kode",
              "Produk",
              `HPP ${comparison.periodLabel}`,
              `HPP ${comparison.previousLabel}`,
              "Perubahan",
              "Perubahan %",
              "Harga Jual",
            ]}
            rows={comparisonExport}
          />
        }
        emptyTitle="Belum ada snapshot HPP"
        emptyDescription={`Klik “Tutup HPP ${comparison.periodLabel}” untuk menyimpan snapshot bulan ini.`}
      />

      <DataTable
        title="Histori Snapshot HPP"
        description={`${snapshots.length} snapshot tersimpan — nilai HPP tiap bulan tidak berubah oleh perubahan harga setelahnya.`}
        columns={snapshotColumns}
        rows={filteredSnapshots}
        keyOf={(r) => r.id}
        searchable={{ placeholder: "Cari produk…", value: q, onChange: setQ }}
        filters={
          <div className="w-full sm:w-56">
            <select
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-card px-3 text-sm text-slate-900 outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
              aria-label="Filter periode"
            >
              <option value="">Semua periode</option>
              {periodOptions.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        }
        emptyTitle="Belum ada snapshot"
        emptyDescription="Snapshot muncul setelah HPP bulanan ditutup."
      />
    </div>
  );
}
