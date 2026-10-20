"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Save, SlidersHorizontal } from "lucide-react";
import { Button, buttonStyles } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { StatusBadge } from "@/components/shared/status-badge";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { CurrencyInput, FormField } from "@/features/master/components/field";
import { updateHpp } from "@/features/finance/actions";
import { formatCurrency } from "@/lib/utils/format";

export interface HppListRow {
  id: string;
  code: string;
  name: string;
  basePrice: number;
  hpp: number | null;
  hasComponents: boolean;
  componentCount: number;
  materialCost: number;
  laborCost: number;
  overheadCost: number;
  otherCost: number;
}

export function HppListView({
  rows,
  canManage,
}: {
  rows: HppListRow[];
  canManage: boolean;
}) {
  const [q, setQ] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [manualRow, setManualRow] = useState<HppListRow | null>(null);
  const [manualValue, setManualValue] = useState(0);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => (onlyMissing ? r.hpp === null : true))
      .filter(
        (r) =>
          !needle ||
          r.name.toLowerCase().includes(needle) ||
          r.code.toLowerCase().includes(needle),
      );
  }, [rows, q, onlyMissing]);

  const missing = rows.filter((r) => r.hpp === null).length;

  const columns: DataTableColumn<HppListRow>[] = [
    {
      key: "name",
      header: "Produk",
      render: (r) => (
        <div className="space-y-0.5">
          <span className="font-semibold text-slate-900">{r.name}</span>
          <span className="block text-xs text-slate-400">{r.code}</span>
        </div>
      ),
    },
    {
      key: "components",
      header: "Komponen",
      render: (r) =>
        r.hasComponents ? (
          <span className="text-slate-600">{r.componentCount} item</span>
        ) : (
          <StatusBadge tone="neutral">HPP manual</StatusBadge>
        ),
    },
    {
      key: "material",
      header: "Bahan Baku",
      render: (r) => (
        <span className="tabular-nums text-slate-600">
          {r.hasComponents ? formatCurrency(r.materialCost) : "—"}
        </span>
      ),
    },
    {
      key: "production",
      header: "Biaya Produksi",
      render: (r) => (
        <span className="tabular-nums text-slate-600">
          {r.hasComponents
            ? formatCurrency(r.laborCost + r.overheadCost + r.otherCost)
            : "—"}
        </span>
      ),
    },
    {
      key: "hpp",
      header: "HPP",
      render: (r) =>
        r.hpp === null ? (
          <StatusBadge tone="warning">belum diisi</StatusBadge>
        ) : (
          <span className="font-semibold text-slate-900 tabular-nums">
            {formatCurrency(r.hpp)}
          </span>
        ),
    },
    {
      key: "basePrice",
      header: "Harga Jual",
      render: (r) => (
        <span className="tabular-nums text-slate-600">{formatCurrency(r.basePrice)}</span>
      ),
    },
    {
      key: "margin",
      header: "Margin/Unit",
      render: (r) => {
        if (r.hpp === null) return <span className="text-slate-400">—</span>;
        const margin = r.basePrice - r.hpp;
        return (
          <span
            className={`font-medium tabular-nums ${margin >= 0 ? "text-emerald-600" : "text-red-600"}`}
          >
            {formatCurrency(margin)}
          </span>
        );
      },
    },
    {
      key: "actions",
      header: "",
      className: "w-44 text-right",
      render: (r) => (
        <div className="flex justify-end gap-1">
          {!r.hasComponents && canManage ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setManualRow(r);
                setManualValue(r.hpp ?? 0);
              }}
            >
              <Save className="size-3.5" /> HPP manual
            </Button>
          ) : null}
          <Link
            href={`/owner/hpp/komponen?product=${r.id}`}
            className={buttonStyles("outline", "sm")}
          >
            <SlidersHorizontal className="size-3.5" /> Komponen
          </Link>
        </div>
      ),
    },
  ];

  function saveManual() {
    if (!manualRow) return;
    startTransition(async () => {
      const res = await updateHpp({ productId: manualRow.id, hpp: manualValue });
      toast[res.success ? "success" : "error"](res.message ?? "");
      if (res.success) {
        setManualRow(null);
        router.refresh();
      }
    });
  }

  return (
    <>
      <DataTable
        title="Daftar HPP Produk"
        description={
          missing > 0
            ? `${missing} produk belum punya HPP — lengkapi komponen biaya agar margin akurat.`
            : "Semua produk aktif sudah punya HPP."
        }
        columns={columns}
        rows={filtered}
        keyOf={(r) => r.id}
        searchable={{ placeholder: "Cari produk…", value: q, onChange: setQ }}
        filters={
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setOnlyMissing(false)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${!onlyMissing ? "bg-white text-teal-700 shadow-sm" : "text-slate-500"}`}
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() => setOnlyMissing(true)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${onlyMissing ? "bg-white text-teal-700 shadow-sm" : "text-slate-500"}`}
            >
              Belum ada HPP
            </button>
          </div>
        }
        emptyTitle="Tidak ada produk"
        emptyDescription="Produk aktif akan tampil di sini."
      />

      <Modal
        open={manualRow !== null}
        onClose={() => setManualRow(null)}
        title="Atur HPP Manual"
        description={
          manualRow
            ? `HPP ${manualRow.name} diisi langsung tanpa komponen. Gunakan Komponen Biaya agar rincian biaya tercatat.`
            : undefined
        }
        className="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setManualRow(null)} disabled={pending}>
              Batal
            </Button>
            <Button onClick={saveManual} disabled={pending}>
              {pending ? "Menyimpan…" : "Simpan HPP"}
            </Button>
          </>
        }
      >
        <FormField label="HPP per unit" hint="Kosongkan dengan nilai 0 bila belum ditentukan.">
          <CurrencyInput value={manualValue} onChange={setManualValue} />
        </FormField>
      </Modal>
    </>
  );
}
