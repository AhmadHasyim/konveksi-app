"use client";

import { useMemo, useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { formatDate, formatCurrency } from "@/lib/utils/format";
import { createMaterialPurchase } from "@/features/produksi/actions";
import type { PurchaseRow } from "@/features/produksi/queries";
import { FormField } from "@/features/master/components/field";

interface Option {
  id: string;
  name: string;
}
interface FabricOption extends Option {
  code: string;
  unit: string;
}
interface StockOption {
  fabricId: string;
  colorId: string;
  colorName: string;
  qty: number;
}

function todayISO(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const emptyForm = {
  date: todayISO(),
  supplierId: "",
  fabricId: "",
  colorId: "",
  entityId: "",
  qty: 0,
  unitPrice: 0,
  note: "",
};

/**
 * Stok Masuk bahan (pembelian supplier) — Tahap 0 alur produksi.
 * Simpan = MaterialPurchase + FabricStock bertambah + kas keluar otomatis.
 */
export function StokMasukView({
  rows,
  suppliers,
  fabrics,
  colors,
  stocks,
  entities,
}: {
  rows: PurchaseRow[];
  suppliers: Option[];
  fabrics: FabricOption[];
  colors: Option[];
  stocks: StockOption[];
  entities: Option[];
}) {
  const [q, setQ] = useState("");
  const [supplierFilter, setSupplierFilter] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [form, setForm] = useState<typeof emptyForm | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => !supplierFilter || r.supplierName === supplierFilter)
      .filter((r) => (!from || r.date.slice(0, 10) >= from) && (!to || r.date.slice(0, 10) <= to))
      .filter(
        (r) =>
          !needle ||
          r.fabricName.toLowerCase().includes(needle) ||
          r.fabricCode.toLowerCase().includes(needle) ||
          r.colorName.toLowerCase().includes(needle) ||
          r.supplierName.toLowerCase().includes(needle) ||
          (r.note ?? "").toLowerCase().includes(needle)
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [rows, q, supplierFilter, from, to]);

  const selectedStock = useMemo(
    () =>
      form
        ? stocks.find(
            (s) => s.fabricId === form.fabricId && s.colorId === form.colorId
          ) ?? null
        : null,
    [stocks, form]
  );
  const selectedUnit = useMemo(
    () => fabrics.find((f) => f.id === form?.fabricId)?.unit ?? "YARD",
    [fabrics, form]
  );
  const total = form ? Math.round(form.qty * form.unitPrice) : 0;

  function submit() {
    if (!form) return;
    startTransition(async () => {
      const res = await createMaterialPurchase(form);
      if (res.success) {
        setFieldErrors({});
        setForm(null);
        toast.success(res.message ?? "Tersimpan.");
      } else {
        setFieldErrors(res.fieldErrors ?? {});
        toast.error(res.message);
      }
    });
  }

  const columns: DataTableColumn<PurchaseRow>[] = [
    {
      key: "date",
      header: "Tanggal",
      render: (r) => (
        <span className="whitespace-nowrap">{formatDate(r.date)}</span>
      ),
    },
    {
      key: "supplierName",
      header: "Supplier",
      render: (r) => (
        <span className="font-medium text-slate-800">{r.supplierName}</span>
      ),
    },
    {
      key: "fabricName",
      header: "Bahan",
      render: (r) => (
        <span>
          <span className="font-mono text-xs font-semibold text-teal-700">
            {r.fabricCode}
          </span>{" "}
          <span className="text-slate-800">{r.fabricName}</span>
        </span>
      ),
    },
    { key: "colorName", header: "Warna" },
    {
      key: "qty",
      header: "Jumlah",
      className: "text-right font-medium tabular-nums text-slate-900",
      render: (r) => `${r.qty} ${r.unit}`,
    },
    {
      key: "unitPrice",
      header: "Harga Satuan",
      className: "text-right tabular-nums",
      render: (r) => formatCurrency(r.unitPrice),
    },
    {
      key: "total",
      header: "Total",
      className: "text-right font-medium tabular-nums",
      render: (r) => formatCurrency(r.total),
    },
    {
      key: "note",
      header: "Catatan",
      render: (r) => r.note ?? <span className="text-slate-400">—</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <DataTable
        title="Stok Masuk Bahan"
        description={`${rows.length} transaksi pembelian — stok bahan (per warna) bertambah otomatis setelah disimpan.`}
        columns={columns}
        rows={filtered}
        keyOf={(r) => r.id}
        searchable={{
          placeholder: "Cari bahan / warna / supplier / catatan…",
          value: q,
          onChange: setQ,
        }}
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              placeholder="Semua supplier"
              options={suppliers.map((s) => ({ value: s.name, label: s.name }))}
              className="w-44"
              aria-label="Filter supplier"
            />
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
          </div>
        }
        actions={
          <Button
            onClick={() => {
              setFieldErrors({});
              setForm({ ...emptyForm, date: todayISO(), entityId: entities[0]?.id ?? "" });
            }}
          >
            <Plus className="size-4" /> Catat Stok Masuk
          </Button>
        }
        emptyTitle="Belum ada stok masuk"
        emptyDescription="Catat pembelian bahan dari supplier — stok bahan bertambah dengan histori."
      />

      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title="Catat Stok Masuk Bahan"
        description="Pembelian dari supplier — stok kain (per warna) akan bertambah setelah disimpan."
        className="max-w-xl"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setForm(null)}
              disabled={pending}
            >
              Batal
            </Button>
            <Button
              onClick={submit}
              disabled={
                pending ||
                !form?.supplierId ||
                !form?.fabricId ||
                !form?.colorId ||
                !form?.entityId
              }
            >
              {pending ? "Menyimpan…" : "Simpan"}
            </Button>
          </>
        }
      >
        {form ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Tanggal" required error={fieldErrors.date?.[0]}>
                <Input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </FormField>
              <FormField
                label="Supplier"
                required
                error={fieldErrors.supplierId?.[0]}
                hint={
                  suppliers.length === 0
                    ? "Belum ada supplier — tambahkan dulu di menu Master → Supplier."
                    : undefined
                }
              >
                <Select
                  value={form.supplierId}
                  onChange={(e) =>
                    setForm({ ...form, supplierId: e.target.value })
                  }
                  placeholder={
                    suppliers.length === 0
                      ? "Belum ada supplier"
                      : "Pilih supplier"
                  }
                  disabled={suppliers.length === 0}
                  options={suppliers.map((s) => ({
                    value: s.id,
                    label: s.name,
                  }))}
                />
              </FormField>
              <FormField
                label="Entitas Kas"
                required
                error={fieldErrors.entityId?.[0]}
                hint={
                  entities.length === 0
                    ? "Belum ada entitas — atur di menu Pengaturan / seed entitas."
                    : "Sumber kas yang keluar untuk pembelian ini."
                }
                className="sm:col-span-2"
              >
                <Select
                  value={form.entityId}
                  onChange={(e) => setForm({ ...form, entityId: e.target.value })}
                  placeholder={entities.length === 0 ? "Belum ada entitas" : "Pilih entitas"}
                  disabled={entities.length === 0}
                  options={entities.map((en) => ({ value: en.id, label: en.name }))}
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Bahan"
                required
                error={fieldErrors.fabricId?.[0]}
              >
                <Select
                  value={form.fabricId}
                  onChange={(e) =>
                    setForm({ ...form, fabricId: e.target.value, colorId: "" })
                  }
                  placeholder="Pilih bahan"
                  options={fabrics.map((f) => ({
                    value: f.id,
                    label: `${f.code} — ${f.name}`,
                  }))}
                />
              </FormField>
              <FormField
                label="Warna"
                required
                error={fieldErrors.colorId?.[0]}
                hint={
                  form.fabricId
                    ? selectedStock
                      ? `Stok saat ini: ${selectedStock.qty} ${selectedUnit}`
                      : "Belum ada stok warna ini — akan dibuat otomatis saat disimpan."
                    : "Pilih bahan dulu."
                }
              >
                <Select
                  value={form.colorId}
                  onChange={(e) =>
                    setForm({ ...form, colorId: e.target.value })
                  }
                  placeholder="Pilih warna"
                  options={colors.map((c) => ({ value: c.id, label: c.name }))}
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label={`Jumlah (${selectedUnit})`}
                required
                error={fieldErrors.qty?.[0]}
              >
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.qty}
                  onChange={(e) =>
                    setForm({ ...form, qty: Number(e.target.value) || 0 })
                  }
                />
              </FormField>
              <FormField
                label="Harga Satuan (Rp)"
                required
                error={fieldErrors.unitPrice?.[0]}
              >
                <Input
                  type="number"
                  min={0}
                  value={form.unitPrice}
                  onChange={(e) =>
                    setForm({ ...form, unitPrice: Number(e.target.value) || 0 })
                  }
                />
              </FormField>
            </div>

            <div className="flex items-center justify-between rounded-lg bg-teal-50 px-4 py-3 text-sm">
              <span className="text-teal-700">Total pembelian (otomatis)</span>
              <span className="font-semibold tabular-nums text-teal-900">
                {formatCurrency(total)}
              </span>
            </div>

            <FormField label="Catatan" error={fieldErrors.note?.[0]}>
              <Input
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="Mis. PO-123 / kain Oxford sisa"
              />
            </FormField>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
