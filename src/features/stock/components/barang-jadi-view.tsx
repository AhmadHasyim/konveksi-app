"use client";

import { useMemo, useState, useTransition } from "react";
import { Settings2 } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { FormField } from "@/features/master/components/field";
import { adjustStock } from "@/features/stock/actions";
import { cn } from "@/lib/utils";

export interface StockRow {
  id: string;
  productCode: string;
  productName: string;
  productActive: boolean;
  colorName: string | null;
  colorHex: string | null;
  sizeCode: string | null;
  sizeLabel: string | null;
  qty: number;
  updatedAt: string;
}

const CRITIS = 5; // ≤ 5 pcs dianggap kritis

export function BarangJadiView({ rows, canManage = false }: { rows: StockRow[]; canManage?: boolean }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | "ready" | "low" | "out">("all");
  const [adjustRow, setAdjustRow] = useState<StockRow | null>(null);
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();

  const closeAdjust = () => {
    setAdjustRow(null);
    setDelta("");
    setReason("");
  };

  const submitAdjust = () => {
    if (!adjustRow) return;
    const n = Number(delta.replace(/[^\d-]/g, ""));
    if (!Number.isInteger(n) || n === 0) {
      toast.error("Isi selisih bulat, boleh positif/negatif, tidak boleh 0.");
      return;
    }
    if (reason.trim().length < 3) {
      toast.error("Alasan koreksi minimal 3 karakter.");
      return;
    }
    startTransition(async () => {
      const res = await adjustStock({ stockId: adjustRow.id, delta: n, reason: reason.trim() });
      if (res.success) {
        toast.success(`Stok diperbarui menjadi ${res.data.qty} pcs.`);
        closeAdjust();
      } else {
        toast.error(res.message);
      }
    });
  };

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) =>
        status === "low"
          ? r.qty > 0 && r.qty <= CRITIS
          : status === "out"
            ? r.qty === 0
            : status === "ready"
              ? r.qty > CRITIS
              : true,
      )
      .filter(
        (r) =>
          !needle ||
          r.productName.toLowerCase().includes(needle) ||
          r.productCode.toLowerCase().includes(needle) ||
          (r.colorName ?? "").toLowerCase().includes(needle),
      )
      .sort((a, b) => a.productName.localeCompare(b.productName, "id"));
  }, [rows, q, status]);

  const columns: DataTableColumn<StockRow>[] = [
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
      key: "color",
      header: "Warna",
      render: (r) =>
        r.colorName ? (
          <span className="inline-flex items-center gap-2 text-slate-700">
            <span
              className="size-3.5 rounded-full border border-slate-200"
              style={{ backgroundColor: r.colorHex ?? "#e2e8f0" }}
              aria-hidden
            />
            {r.colorName}
          </span>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    {
      key: "size",
      header: "Ukuran",
      render: (r) => (r.sizeCode ? <span className="text-slate-700">{r.sizeCode}</span> : <span className="text-slate-400">—</span>),
    },
    {
      key: "qty",
      header: "Stok",
      render: (r) => (
        <span
          className={cn(
            "font-semibold tabular-nums",
            r.qty === 0 ? "text-red-600" : r.qty <= CRITIS ? "text-amber-600" : "text-slate-800",
          )}
        >
          {r.qty} pcs
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) =>
        r.qty === 0 ? (
          <StatusBadge tone="danger">Habis</StatusBadge>
        ) : r.qty <= CRITIS ? (
          <StatusBadge tone="warning">Kritis</StatusBadge>
        ) : (
          <StatusBadge tone="success">Aman</StatusBadge>
        ),
    },
    { key: "updatedAt", header: "Diperbarui", render: (r) => <span className="text-xs text-slate-400">{r.updatedAt.slice(0, 10)}</span> },
    ...(canManage
      ? [
          {
            key: "aksi",
            header: "Aksi",
            render: (r: StockRow) => (
              <Button variant="outline" size="sm" onClick={() => setAdjustRow(r)} title="Koreksi stok">
                <Settings2 className="mr-1 size-3.5" aria-hidden />
                Koreksi
              </Button>
            ),
          } satisfies DataTableColumn<StockRow>,
        ]
      : []),
  ];

  return (
    <>
    <DataTable
      title="Stok Barang Jadi"
      description={`${rows.length} baris stok — kritis ≤ ${CRITIS} pcs.`}
      columns={columns}
      rows={filtered}
      keyOf={(r) => r.id}
      searchable={{ placeholder: "Cari produk / warna…", value: q, onChange: setQ }}
      filters={
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ["all", "Semua"],
              ["ready", "Aman"],
              ["low", "Kritis"],
              ["out", "Habis"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStatus(k)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                status === k ? "bg-white text-teal-700 shadow-sm" : "text-slate-500 hover:text-slate-700",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      }
      emptyTitle="Belum ada baris stok"
      emptyDescription="Stok tercipta otomatis dari hasil produksi / retur restock, atau koreksi manual lewat tombol Koreksi."
    />

      <Modal
        open={adjustRow !== null}
        onClose={closeAdjust}
        title="Koreksi Stok"
        description={
          adjustRow
            ? `${adjustRow.productCode} · ${adjustRow.productName}${adjustRow.sizeLabel ? ` · ${adjustRow.sizeLabel}` : ""}`
            : undefined
        }
        className="max-w-md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={closeAdjust} disabled={pending}>
              Batal
            </Button>
            <Button onClick={submitAdjust} disabled={pending}>
              {pending ? "Menyimpan…" : "Simpan Koreksi"}
            </Button>
          </div>
        }
      >
        {adjustRow ? (
          <div className="space-y-4">
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
              Stok saat ini: <strong className="text-slate-800">{adjustRow.qty} pcs</strong>
            </div>
            <FormField label="Selisih koreksi" required hint="Angka positif = nambah stok, negatif = kurang stok.">
              <Input
                inputMode="numeric"
                value={delta}
                onChange={(e) => setDelta(e.target.value)}
                placeholder="mis. 3 atau -2"
                disabled={pending}
              />
            </FormField>
            <FormField label="Alasan" required hint="Tercatat di mutasi stok & audit log.">
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="mis. opname akhir bulan"
                maxLength={200}
                disabled={pending}
              />
            </FormField>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
