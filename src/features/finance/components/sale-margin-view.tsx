"use client";

import { useMemo, useState } from "react";
import { Link2 } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatCurrency } from "@/lib/utils/format";
import type { SaleMarginRow } from "@/features/finance/hpp-queries";

/**
 * Histori penjualan barang jadi → HPP snapshot → laba per item.
 * Menghubungkan HPP produk dengan penjualan nyata (temuan #8).
 */
export function SaleMarginView({ rows }: { rows: SaleMarginRow[] }) {
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => (!from || r.date >= from) && (!to || r.date <= to))
      .filter(
        (r) =>
          !needle ||
          r.number.toLowerCase().includes(needle) ||
          r.productName.toLowerCase().includes(needle) ||
          r.productCode.toLowerCase().includes(needle),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [rows, q, from, to]);

  const totals = useMemo(
    () => ({
      revenue: filtered.reduce((s, r) => s + r.revenue, 0),
      hpp: filtered.reduce((s, r) => s + r.hpp, 0),
      margin: filtered.reduce((s, r) => s + r.margin, 0),
      qty: filtered.reduce((s, r) => s + r.qty, 0),
    }),
    [filtered],
  );

  const columns: DataTableColumn<SaleMarginRow>[] = [
    { key: "date", header: "Tanggal", render: (r) => <span className="whitespace-nowrap text-slate-700">{r.date}</span> },
    { key: "number", header: "No. Trx", render: (r) => <span className="font-mono text-xs font-semibold">{r.number}</span> },
    {
      key: "product",
      header: "Produk",
      render: (r) => (
        <div className="space-y-0.5">
          <span className="font-medium text-slate-900">{r.productName}</span>
          <span className="block text-xs text-slate-400">
            {r.productCode}
            {r.colorName ? ` · ${r.colorName}` : ""}
            {r.sizeLabel ? ` · ${r.sizeLabel}` : ""}
          </span>
        </div>
      ),
    },
    { key: "qty", header: "Qty", className: "text-right tabular-nums", render: (r) => r.qty },
    {
      key: "unitPrice",
      header: "Harga Jual",
      className: "text-right tabular-nums",
      render: (r) => formatCurrency(r.unitPrice),
    },
    {
      key: "hppPerUnit",
      header: "HPP / pcs",
      className: "text-right tabular-nums",
      render: (r) => (r.hppPerUnit === null ? <span className="text-xs text-slate-400">belum ada HPP</span> : formatCurrency(r.hppPerUnit)),
    },
    {
      key: "revenue",
      header: "Omzet",
      className: "text-right tabular-nums",
      render: (r) => formatCurrency(r.revenue),
    },
    {
      key: "hpp",
      header: "HPP",
      className: "text-right tabular-nums",
      render: (r) => formatCurrency(r.hpp),
    },
    {
      key: "margin",
      header: "Laba",
      className: "text-right font-semibold tabular-nums",
      render: (r) => (
        <span className={r.margin >= 0 ? "text-emerald-700" : "text-red-600"}>
          {formatCurrency(r.margin)}
          {r.marginPct !== null ? <span className="ml-1 text-[11px] font-normal opacity-70">{r.marginPct}%</span> : null}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) =>
        r.status === "CANCELLED" ? (
          <StatusBadge tone="danger">Dibatalkan</StatusBadge>
        ) : (
          <StatusBadge tone="success">Selesai</StatusBadge>
        ),
    },
  ];

  return (
    <DataTable
      title="Histori Penjualan & Margin (HPP)"
      description={`${rows.length} baris item transaksi — HPP memakai snapshot saat penjualan, laba = omzet − HPP.`}
      columns={columns}
      rows={filtered}
      keyOf={(r) => r.id}
      searchable={{ placeholder: "Cari no. transaksi / produk…", value: q, onChange: setQ }}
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
      emptyTitle="Belum ada penjualan tercatat"
      emptyDescription="Transaksi penjualan barang jadi akan muncul di sini beserta HPP dan labanya."
      footer={
        <span className="flex items-center gap-3 text-xs text-slate-500">
          <Link2 className="size-3.5" />
          Total omzet <b className="text-slate-800">{formatCurrency(totals.revenue)}</b> · HPP{" "}
          <b className="text-slate-800">{formatCurrency(totals.hpp)}</b> · Laba{" "}
          <b className="text-emerald-700">{formatCurrency(totals.margin)}</b> · {totals.qty} pcs
        </span>
      }
    />
  );
}
