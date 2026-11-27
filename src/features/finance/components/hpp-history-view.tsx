"use client";

import { useMemo, useState } from "react";
import { History } from "lucide-react";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/shared/status-badge";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { formatCurrency, formatDateTime } from "@/lib/utils/format";

export interface HppHistoryItem {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  materialCost: number;
  laborCost: number;
  overheadCost: number;
  otherCost: number;
  totalHpp: number;
  basePrice: number;
  note: string | null;
  userName: string | null;
  createdAt: string;
  previousTotal: number | null;
  change: number | null;
}

export function HppHistoryView({ rows }: { rows: HppHistoryItem[] }) {
  const [q, setQ] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const productOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of rows) map.set(row.productId, `${row.productName} (${row.productCode})`);
    return [...map.entries()].map(([value, label]) => ({ value, label }));
  }, [rows]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const day = (iso: string) => iso.slice(0, 10);
    return rows
      .filter((r) => (productFilter ? r.productId === productFilter : true))
      .filter((r) => (!from || day(r.createdAt) >= from) && (!to || day(r.createdAt) <= to))
      .filter(
        (r) =>
          !needle ||
          r.productName.toLowerCase().includes(needle) ||
          r.productCode.toLowerCase().includes(needle) ||
          (r.note ?? "").toLowerCase().includes(needle),
      );
  }, [rows, productFilter, q, from, to]);

  const columns: DataTableColumn<HppHistoryItem>[] = [
    {
      key: "createdAt",
      header: "Waktu",
      render: (r) => (
        <span className="text-xs whitespace-nowrap text-slate-600">
          {formatDateTime(r.createdAt)}
        </span>
      ),
    },
    {
      key: "product",
      header: "Produk",
      render: (r) => (
        <div className="space-y-0.5">
          <span className="font-semibold text-slate-900">{r.productName}</span>
          <span className="block text-xs text-slate-400">{r.productCode}</span>
        </div>
      ),
    },
    {
      key: "material",
      header: "Bahan Baku",
      render: (r) => <span className="tabular-nums text-slate-600">{formatCurrency(r.materialCost)}</span>,
    },
    {
      key: "labor",
      header: "Tenaga Kerja",
      render: (r) => <span className="tabular-nums text-slate-600">{formatCurrency(r.laborCost)}</span>,
    },
    {
      key: "overhead",
      header: "Overhead",
      render: (r) => (
        <span className="tabular-nums text-slate-600">
          {formatCurrency(r.overheadCost + r.otherCost)}
        </span>
      ),
    },
    {
      key: "total",
      header: "Total HPP",
      render: (r) => (
        <span className="font-semibold text-slate-900 tabular-nums">
          {formatCurrency(r.totalHpp)}
        </span>
      ),
    },
    {
      key: "change",
      header: "Perubahan",
      render: (r) => {
        if (r.change === null) return <StatusBadge tone="neutral">Snapshot awal</StatusBadge>;
        if (r.change === 0) return <span className="text-xs text-slate-400">Tetap</span>;
        const up = r.change > 0;
        return (
          <span
            className={`text-xs font-semibold tabular-nums ${up ? "text-red-600" : "text-emerald-600"}`}
          >
            {up ? "+" : ""}
            {formatCurrency(r.change)}
          </span>
        );
      },
    },
    {
      key: "basePrice",
      header: "Harga Jual",
      render: (r) => (
        <span className="tabular-nums text-slate-600">{formatCurrency(r.basePrice)}</span>
      ),
    },
    {
      key: "note",
      header: "Catatan",
      render: (r) => (
        <div className="max-w-52 space-y-0.5">
          <span className="block text-xs text-slate-600">{r.note ?? "—"}</span>
          {r.userName ? <span className="block text-[11px] text-slate-400">oleh {r.userName}</span> : null}
        </div>
      ),
    },
  ];

  return (
    <DataTable
      title="Riwayat HPP"
      description={`${rows.length} snapshot perubahan HPP. Setiap perubahan komponen biaya otomatis tercatat.`}
      columns={columns}
      rows={filtered}
      keyOf={(r) => r.id}
      searchable={{ placeholder: "Cari produk/catatan…", value: q, onChange: setQ }}
      filters={
        <>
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
          <div className="w-full sm:w-64">
            <Select
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              options={productOptions}
              placeholder="Semua produk"
              aria-label="Filter produk"
            />
          </div>
        </>
      }
      emptyTitle="Belum ada riwayat HPP"
      emptyDescription="Riwayat muncul setelah komponen biaya atau HPP produk disimpan."
      footer={
        <span className="flex items-center gap-1.5 text-xs text-slate-500">
          <History className="size-3.5" /> Menampilkan maksimal 300 snapshot terbaru.
        </span>
      }
    />
  );
}
