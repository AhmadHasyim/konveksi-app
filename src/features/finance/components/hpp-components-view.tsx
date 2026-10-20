"use client";

import { useMemo, useState, useTransition } from "react";
import { Pencil, Plus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { FormField, CurrencyInput, SegmentedChips } from "@/features/master/components/field";
import { saveHppComponent, deleteHppComponent } from "@/features/finance/actions";
import { HPP_COST_LABEL, HPP_COST_TYPES, type HppCostTypeValue } from "@/features/finance/hpp-shared";
import { formatCurrency } from "@/lib/utils/format";

export interface HppProductOption {
  id: string;
  code: string;
  name: string;
}

export interface HppComponentItem {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  name: string;
  type: string;
  unit: string;
  qty: number;
  unitCost: number;
  total: number;
  note: string | null;
}

interface FormState {
  id?: string;
  productId: string;
  name: string;
  type: HppCostTypeValue;
  unit: string;
  qty: string;
  unitCost: number;
  note: string;
}

const TYPE_TONE: Record<string, StatusTone> = {
  MATERIAL: "primary",
  LABOR: "info",
  OVERHEAD: "warning",
  OTHER: "neutral",
};

function emptyForm(productId: string): FormState {
  return {
    productId,
    name: "",
    type: "MATERIAL",
    unit: "meter",
    qty: "",
    unitCost: 0,
    note: "",
  };
}

export function HppComponentsView({
  products,
  components,
  canManage,
  initialProductId,
}: {
  products: HppProductOption[];
  components: HppComponentItem[];
  canManage: boolean;
  initialProductId?: string;
}) {
  const [q, setQ] = useState("");
  const [productFilter, setProductFilter] = useState(
    initialProductId && products.some((p) => p.id === initialProductId)
      ? initialProductId
      : "",
  );
  const [form, setForm] = useState<FormState | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return components
      .filter((c) => (productFilter ? c.productId === productFilter : true))
      .filter(
        (c) =>
          !needle ||
          c.name.toLowerCase().includes(needle) ||
          c.productName.toLowerCase().includes(needle) ||
          c.productCode.toLowerCase().includes(needle),
      );
  }, [components, productFilter, q]);

  const summary = useMemo(() => {
    return filtered.reduce(
      (acc, c) => {
        acc.total += c.total;
        if (c.type === "MATERIAL") acc.material += c.total;
        else if (c.type === "LABOR") acc.labor += c.total;
        else if (c.type === "OVERHEAD") acc.overhead += c.total;
        else acc.other += c.total;
        return acc;
      },
      { total: 0, material: 0, labor: 0, overhead: 0, other: 0 },
    );
  }, [filtered]);

  const previewTotal = form
    ? Math.round((Number(form.qty.replace(",", ".")) || 0) * form.unitCost)
    : 0;

  function openCreate() {
    setFieldErrors({});
    setForm(emptyForm(productFilter || products[0]?.id || ""));
  }

  function openEdit(row: HppComponentItem) {
    setFieldErrors({});
    setForm({
      id: row.id,
      productId: row.productId,
      name: row.name,
      type: (HPP_COST_TYPES as readonly string[]).includes(row.type)
        ? (row.type as HppCostTypeValue)
        : "MATERIAL",
      unit: row.unit,
      qty: String(row.qty),
      unitCost: row.unitCost,
      note: row.note ?? "",
    });
  }

  function submit() {
    if (!form) return;
    const qty = Number(form.qty.replace(",", "."));
    startTransition(async () => {
      const res = await saveHppComponent({
        id: form.id,
        productId: form.productId,
        name: form.name,
        type: form.type,
        unit: form.unit,
        qty,
        unitCost: form.unitCost,
        note: form.note,
      });
      if (res.success) {
        setFieldErrors({});
        setForm(null);
        toast.success(res.message ?? "Tersimpan.");
      } else {
        setFieldErrors(res.fieldErrors ?? {});
        toast.error(res.message ?? "Gagal menyimpan.");
      }
    });
  }

  const columns: DataTableColumn<HppComponentItem>[] = [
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
      key: "name",
      header: "Komponen",
      render: (r) => (
        <div className="space-y-1">
          <span className="font-medium text-slate-800">{r.name}</span>
          <StatusBadge tone={TYPE_TONE[r.type] ?? "neutral"} dot={false}>
            {HPP_COST_LABEL[r.type as HppCostTypeValue] ?? r.type}
          </StatusBadge>
        </div>
      ),
    },
    {
      key: "qty",
      header: "Qty",
      render: (r) => (
        <span className="tabular-nums text-slate-600">
          {r.qty} {r.unit}
        </span>
      ),
    },
    {
      key: "unitCost",
      header: "Harga Satuan",
      render: (r) => (
        <span className="tabular-nums text-slate-600">{formatCurrency(r.unitCost)}</span>
      ),
    },
    {
      key: "total",
      header: "Total",
      render: (r) => (
        <span className="font-semibold text-slate-900 tabular-nums">
          {formatCurrency(r.total)}
        </span>
      ),
    },
    {
      key: "note",
      header: "Catatan",
      render: (r) => <span className="text-xs text-slate-500">{r.note ?? "—"}</span>,
    },
    ...(canManage
      ? [
          {
            key: "actions",
            header: "",
            className: "w-40 text-right",
            render: (r: HppComponentItem) => (
              <div className="flex justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => openEdit(r)}>
                  <Pencil className="size-3.5" /> Edit
                </Button>
                <ConfirmDialog
                  trigger={
                    <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-600">
                      Hapus
                    </Button>
                  }
                  description={`Komponen "${r.name}" akan dihapus dan HPP ${r.productName} dihitung ulang.`}
                  onConfirm={async () => {
                    const res = await deleteHppComponent(r.id);
                    toast[res.success ? "success" : "error"](res.message ?? "");
                  }}
                />
              </div>
            ),
          } satisfies DataTableColumn<HppComponentItem>,
        ]
      : []),
  ];

  const productOptions = products.map((p) => ({
    value: p.id,
    label: `${p.name} (${p.code})`,
  }));

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="Total HPP" value={formatCurrency(summary.total)} accent="text-teal-700" />
        <SummaryCard label="Bahan Baku" value={formatCurrency(summary.material)} accent="text-blue-700" />
        <SummaryCard label="Tenaga Kerja" value={formatCurrency(summary.labor)} accent="text-indigo-700" />
        <SummaryCard
          label="Overhead + Lain"
          value={formatCurrency(summary.overhead + summary.other)}
          accent="text-amber-700"
        />
      </div>

      <DataTable
        title="Komponen Biaya"
        description="Catat kebutuhan bahan dan biaya produksi. HPP produk otomatis dihitung dari total komponen."
        columns={columns}
        rows={filtered}
        keyOf={(r) => r.id}
        searchable={{ placeholder: "Cari komponen/produk…", value: q, onChange: setQ }}
        filters={
          <div className="w-full sm:w-64">
            <Select
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              options={productOptions}
              placeholder="Semua produk"
              aria-label="Filter produk"
            />
          </div>
        }
        actions={
          canManage ? (
            <Button onClick={openCreate} disabled={products.length === 0}>
              <Plus className="size-4" /> Tambah Komponen
            </Button>
          ) : null
        }
        emptyTitle="Belum ada komponen biaya"
        emptyDescription={
          canManage
            ? "Tambahkan bahan baku, upah jahit, atau biaya overhead untuk menyusun HPP."
            : "Komponen biaya belum dicatat untuk produk ini."
        }
      />

      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit Komponen Biaya" : "Tambah Komponen Biaya"}
        description="Total komponen = qty × harga satuan. HPP produk dihitung ulang otomatis."
        className="max-w-xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setForm(null)} disabled={pending}>
              Batal
            </Button>
            <Button onClick={submit} disabled={pending || !form}>
              {pending ? "Menyimpan…" : "Simpan Komponen"}
            </Button>
          </>
        }
      >
        {form ? (
          <div className="space-y-4">
            <FormField label="Produk" required error={fieldErrors.productId?.[0]}>
              <Select
                value={form.productId}
                onChange={(e) => setForm({ ...form, productId: e.target.value })}
                options={productOptions}
                placeholder="Pilih produk"
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Nama Komponen" required error={fieldErrors.name?.[0]}>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Brokat / Upah jahit / Listrik"
                  maxLength={120}
                />
              </FormField>
              <FormField label="Satuan" required error={fieldErrors.unit?.[0]}>
                <Input
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  placeholder="meter / pcs / jam"
                  maxLength={20}
                />
              </FormField>
            </div>

            <FormField label="Jenis Biaya" required>
              <SegmentedChips
                value={form.type}
                onChange={(type) => setForm({ ...form, type })}
                options={HPP_COST_TYPES.map((type) => ({
                  value: type,
                  label: HPP_COST_LABEL[type],
                }))}
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Qty"
                required
                error={fieldErrors.qty?.[0]}
                hint="Boleh desimal, mis. 2,5 meter."
              >
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={form.qty}
                  onChange={(e) => setForm({ ...form, qty: e.target.value })}
                  placeholder="0"
                  className="text-right tabular-nums"
                />
              </FormField>
              <FormField
                label="Harga Satuan"
                required
                error={fieldErrors.unitCost?.[0]}
              >
                <CurrencyInput
                  value={form.unitCost}
                  onChange={(unitCost) => setForm({ ...form, unitCost })}
                />
              </FormField>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-teal-100 bg-teal-50/60 px-4 py-3">
              <span className="flex items-center gap-2 text-sm font-medium text-teal-800">
                <Wallet className="size-4" /> Total komponen
              </span>
              <span className="text-lg font-semibold text-teal-800 tabular-nums">
                {formatCurrency(previewTotal)}
              </span>
            </div>

            <FormField label="Catatan" error={fieldErrors.note?.[0]}>
              <Input
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="Opsional — mis. harga supplier naik"
                maxLength={255}
              />
            </FormField>
          </div>
        ) : null}
      </Modal>
    </>
  );
}

function SummaryCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-card p-4 shadow-sm">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${accent}`}>{value}</p>
    </div>
  );
}
