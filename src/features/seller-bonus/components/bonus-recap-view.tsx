"use client";

import { useMemo, useState } from "react";
import { Banknote, Calculator, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { ExportButtons } from "@/components/shared/export-buttons";
import { toast } from "@/components/ui/toast";
import { formatCurrency } from "@/lib/utils/format";
import { handle } from "@/features/hr/shared";
import { paySellerBonus, recalculateSellerBonus } from "../actions";
import type { RecapRow, SaleRow } from "../queries";import {
  BONUS_FORMULA_LABEL,
  BONUS_STATUS_LABEL,
  BONUS_STATUS_TONE,
  SOURCE_LABEL,
  formatPercent,
} from "../shared";

export function BonusRecapView({
  rows,
  sales,
  selectedPeriodId,
  canApprove,
  canManage,
}: {
  rows: RecapRow[];
  sales: SaleRow[];
  selectedPeriodId: string | null;
  canApprove: boolean;
  canManage: boolean;
}) {
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState<RecapRow | null>(null);
  const [payTarget, setPayTarget] = useState<RecapRow | null>(null);
  const [paymentNote, setPaymentNote] = useState("");
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      `${row.sellerName} ${row.sellerCode}`.toLowerCase().includes(needle),
    );
  }, [rows, query]);

  const detailSales = useMemo(
    () => (detail ? sales.filter((sale) => sale.sellerId === detail.sellerId) : []),
    [detail, sales],
  );

  async function onRecalculate() {
    if (!selectedPeriodId) return;
    setBusy(true);
    try {
      const result = await recalculateSellerBonus(selectedPeriodId);
      if (result.success) toast.success(result.message ?? "Rekap dihitung ulang.");
      else toast.error(result.message);
    } finally {
      setBusy(false);
    }
  }

  async function onPay() {
    if (!payTarget) return;
    setBusy(true);
    try {
      const result = await paySellerBonus({
        recapId: payTarget.id,
        paymentNote,
      });
      if (handle(result, () => undefined)) {
        setPayTarget(null);
        setPaymentNote("");
      }
    } finally {
      setBusy(false);
    }
  }

  const columns: DataTableColumn<RecapRow>[] = [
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
      key: "revenue",
      header: "Omzet",
      className: "text-right tabular-nums whitespace-nowrap",
      render: (row) => (
        <div>
          <p className="font-semibold">{formatCurrency(row.totalRevenue)}</p>
          <p className="text-xs text-slate-400">
            LIVE {formatCurrency(row.revenueLive)} · VIDEO {formatCurrency(row.revenueVideo)}
          </p>
        </div>
      ),
    },
    {
      key: "qty",
      header: "Qty",
      className: "text-right tabular-nums whitespace-nowrap",
      render: (row) => (
        <div>
          <p>{row.totalQty.toLocaleString("id-ID")} pcs</p>
          <p className="text-xs text-slate-400">
            {row.totalQtyLive} live · {row.totalQtyVideo} video
          </p>
        </div>
      ),
    },
    {
      key: "percent",
      header: "Bonus %",
      className: "text-right tabular-nums",
      render: (row) => formatPercent(row.bonusPercent),
    },
    {
      key: "bonus",
      header: "Nominal Bonus",
      className: "text-right whitespace-nowrap",
      render: (row) => (
        <div>
          <p className="font-semibold text-teal-700">{formatCurrency(row.bonusAmount)}</p>
          {row.snapshotBonus !== null ? (
            <p className="text-xs text-slate-400">
              Disahkan {formatCurrency(row.snapshotBonus)}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <div className="space-y-1">
          <StatusBadge tone={BONUS_STATUS_TONE[row.status]}>
            {BONUS_STATUS_LABEL[row.status]}
          </StatusBadge>
          {row.paidAt ? (
            <p className="text-[11px] text-slate-400">
              {new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(row.paidAt)}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right whitespace-nowrap",
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDetail(row)}
            title="Lihat detail perhitungan"
          >
            <Eye aria-hidden />
            Detail
          </Button>
          {canApprove && row.status === "APPROVED" ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setPayTarget(row);
                setPaymentNote("");
              }}
            >
              <Banknote aria-hidden />
              Bayar
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const exportRows = filtered.map((row) => [
    row.sellerName,
    row.revenueLive,
    row.revenueVideo,
    row.totalRevenue,
    row.bonusPercent,
    row.bonusAmount,
    BONUS_STATUS_LABEL[row.status],
  ]);

  return (
    <>
      <DataTable
        title="Rekap Bonus Seller"
        description={`${BONUS_FORMULA_LABEL}. Nilai yang sudah disahkan dibekukan sebagai snapshot.`}
        rows={filtered}
        keyOf={(row) => row.id}
        columns={columns}
        searchable={{
          placeholder: "Cari seller…",
          value: query,
          onChange: setQuery,
        }}
        actions={
          <>
            {selectedPeriodId ? (
              <ExportButtons
                filename="rekap-bonus-seller"
                headers={[
                  "Seller",
                  "Omzet LIVE",
                  "Omzet VIDEO",
                  "Total Omzet",
                  "Bonus %",
                  "Nominal Bonus",
                  "Status",
                ]}
                rows={exportRows}
                excelHref={`/api/export/seller-bonus?periodId=${selectedPeriodId}`}
              />
            ) : null}
            {canManage && selectedPeriodId ? (
              <Button
                variant="outline"
                size="sm"
                onClick={onRecalculate}
                disabled={busy}
              >
                <Calculator aria-hidden />
                Hitung Ulang
              </Button>
            ) : null}
          </>
        }
        emptyTitle="Belum ada rekap bonus"
        emptyDescription="Rekap dibuat otomatis setelah penjualan seller dicatat pada periode ini."
      />

      <Modal
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail ? `Detail Bonus · ${detail.sellerName}` : "Detail Bonus"}
        description={detail ? `${detail.periodName} · ${BONUS_STATUS_LABEL[detail.status]}` : undefined}
        className="max-w-3xl"
        footer={
          <Button variant="outline" onClick={() => setDetail(null)}>
            Tutup
          </Button>
        }
      >
        {detail ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-teal-100 bg-teal-50/60 p-4 text-sm">
              <p className="font-medium text-teal-900">{BONUS_FORMULA_LABEL}</p>
              <p className="mt-1 text-teal-800">
                ({formatCurrency(detail.revenueLive)} +{" "}
                {formatCurrency(detail.revenueVideo)}) ×{" "}
                {formatPercent(detail.bonusPercent)} ={" "}
                <b>{formatCurrency(detail.bonusAmount)}</b>
              </p>
              {detail.snapshotBonus !== null ? (
                <p className="mt-2 text-xs text-teal-700">
                  Snapshot disahkan: omzet {formatCurrency(detail.snapshotRevenue ?? 0)} ×{" "}
                  {formatPercent(detail.snapshotPercent ?? 0)} ={" "}
                  {formatCurrency(detail.snapshotBonus)}
                  {detail.approvedBy ? ` · oleh ${detail.approvedBy}` : ""}
                </p>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Qty LIVE / VIDEO</p>
                <p className="mt-1 font-semibold">
                  {detail.totalQtyLive} / {detail.totalQtyVideo} pcs
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Omzet LIVE / VIDEO</p>
                <p className="mt-1 font-semibold">
                  {formatCurrency(detail.revenueLive)} / {formatCurrency(detail.revenueVideo)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Status Pembayaran</p>
                <p className="mt-1 font-semibold">
                  {detail.status === "PAID"
                    ? "Dibayar"
                    : detail.status === "APPROVED"
                      ? "Belum dibayar"
                      : BONUS_STATUS_LABEL[detail.status]}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-2 text-sm font-semibold text-slate-800">
                Sumber Angka ({detailSales.length} transaksi)
              </p>
              {detailSales.length === 0 ? (
                <p className="text-sm text-slate-500">Tidak ada transaksi.</p>
              ) : (
                <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3 py-2 font-medium">Tanggal</th>
                        <th className="px-3 py-2 font-medium">Produk</th>
                        <th className="px-3 py-2 font-medium">Sumber</th>
                        <th className="px-3 py-2 text-right font-medium">Qty</th>
                        <th className="px-3 py-2 text-right font-medium">Omzet</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailSales.map((sale) => (
                        <tr key={sale.id}>
                          <td className="px-3 py-2 whitespace-nowrap">{sale.date}</td>
                          <td className="px-3 py-2">{sale.productName}</td>
                          <td className="px-3 py-2">{SOURCE_LABEL[sale.source]}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{sale.qty}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatCurrency(sale.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={payTarget !== null}
        onClose={() => setPayTarget(null)}
        title={payTarget ? `Tandai Bonus Dibayar · ${payTarget.sellerName}` : "Pembayaran Bonus"}
        description={
          payTarget
            ? `Nominal ${formatCurrency(payTarget.bonusAmount)} untuk ${payTarget.periodName}.`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setPayTarget(null)} disabled={busy}>
              Batal
            </Button>
            <Button onClick={onPay} disabled={busy}>
              {busy ? "Memproses…" : "Tandai Dibayar"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Setelah ditandai dibayar, nilai bonus tetap beku. Koreksi memerlukan proses
            buka periode oleh Owner.
          </p>
          <Input
            value={paymentNote}
            onChange={(event) => setPaymentNote(event.target.value)}
            placeholder="Catatan pembayaran (opsional) — no. transfer / tanggal"
            maxLength={255}
          />
        </div>
      </Modal>
    </>
  );
}
