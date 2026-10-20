"use client";

import { useMemo, useState } from "react";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatCurrency } from "@/lib/utils/format";
import type { DashboardRow } from "../queries";
import { BONUS_STATUS_LABEL, BONUS_STATUS_TONE, formatPercent } from "../shared";

export function SellerDashboardView({ rows }: { rows: DashboardRow[] }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      `${row.sellerName} ${row.sellerCode}`.toLowerCase().includes(needle),
    );
  }, [rows, query]);

  const columns: DataTableColumn<DashboardRow>[] = [
    {
      key: "seller",
      header: "Seller",
      render: (row) => (
        <div>
          <p className="font-medium">{row.sellerName}</p>
          <p className="text-xs text-slate-400">{row.sellerCode}</p>
        </div>
      ),
    },
    {
      key: "live",
      header: "LIVE",
      className: "text-right tabular-nums whitespace-nowrap",
      render: (row) => (
        <div>
          <p className="font-medium">{formatCurrency(row.revenueLive)}</p>
          <p className="text-xs text-slate-400">{row.qtyLive.toLocaleString("id-ID")} pcs</p>
        </div>
      ),
    },
    {
      key: "video",
      header: "VIDEO",
      className: "text-right tabular-nums whitespace-nowrap",
      render: (row) => (
        <div>
          <p className="font-medium">{formatCurrency(row.revenueVideo)}</p>
          <p className="text-xs text-slate-400">{row.qtyVideo.toLocaleString("id-ID")} pcs</p>
        </div>
      ),
    },
    {
      key: "total",
      header: "Total",
      className: "text-right tabular-nums whitespace-nowrap",
      render: (row) => (
        <div>
          <p className="font-semibold">{formatCurrency(row.totalRevenue)}</p>
          <p className="text-xs text-slate-400">{row.totalQty.toLocaleString("id-ID")} pcs</p>
        </div>
      ),
    },
    {
      key: "composition",
      header: "Komposisi Omzet",
      render: (row) => {
        const total = row.totalRevenue || 1;
        const livePct = (row.revenueLive / total) * 100;
        return (
          <div className="w-44 space-y-1">
            <div className="flex h-2 overflow-hidden rounded-full bg-slate-100">
              <span
                className="bg-rose-400"
                style={{ width: `${Math.max(livePct, 0)}%` }}
                title="LIVE"
              />
              <span
                className="bg-blue-400"
                style={{ width: `${Math.max(100 - livePct, 0)}%` }}
                title="VIDEO"
              />
            </div>
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>LIVE {Math.round(livePct)}%</span>
              <span>VIDEO {Math.round(100 - livePct)}%</span>
            </div>
          </div>
        );
      },
    },
    {
      key: "bonus",
      header: "Estimasi Bonus",
      className: "text-right whitespace-nowrap",
      render: (row) => (
        <div>
          <p className="font-semibold text-teal-700">{formatCurrency(row.bonusAmount)}</p>
          <p className="text-xs text-slate-400">{formatPercent(row.bonusPercent)}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) =>
        row.bonusStatus ? (
          <StatusBadge tone={BONUS_STATUS_TONE[row.bonusStatus]}>
            {BONUS_STATUS_LABEL[row.bonusStatus]}
          </StatusBadge>
        ) : (
          <span className="text-xs text-slate-400">Belum ada rekap</span>
        ),
    },
  ];

  return (
    <DataTable
      title="Performa Seller"
      description="Omzet LIVE + VIDEO dijumlahkan untuk bonus. Qty tetap dipisah per sumber."
      rows={filtered}
      keyOf={(row) => row.sellerId}
      columns={columns}
      searchable={{
        placeholder: "Cari seller…",
        value: query,
        onChange: setQuery,
      }}
      emptyTitle="Belum ada penjualan pada periode ini"
      emptyDescription="Catat penjualan seller LIVE/VIDEO untuk melihat performa dan estimasi bonus."
    />
  );
}
