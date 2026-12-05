"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Scissors, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatCurrency } from "@/lib/utils/format";
import { deleteWageRate, saveWageRate, syncPieceRates } from "@/features/hr/wage-actions";
import { WAGE_STAGE_LABEL, type WagePreview, type WageRateRow, type WageOption } from "@/features/hr/wage-shared";
import { MONTHS, handle } from "@/features/hr/shared";
import { CurrencyInput, FormField, SegmentedChips } from "@/features/master/components/field";

const STAGE_OPTIONS = [
  { value: "CUTTING", label: "Cutting", description: "Potong kain" },
  { value: "SEWIST", label: "Penjahit", description: "Jahit" },
  { value: "BUTTONING", label: "Kancing", description: "Pasang kancing" },
] as const;

type Stage = (typeof STAGE_OPTIONS)[number]["value"];

export function WageView({
  rates,
  products,
  sizes,
  preview,
}: {
  rates: WageRateRow[];
  products: WageOption[];
  sizes: WageOption[];
  preview: WagePreview;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [syncPending, startSync] = useTransition();
  const [q, setQ] = useState("");

  const emptyRate = {
    productId: products[0]?.id ?? "",
    sizeId: sizes[0]?.id ?? "",
    stage: "CUTTING" as Stage,
    ratePerPcs: 0,
    isActive: true,
  };
  const [form, setForm] = useState<(typeof emptyRate & { id?: string }) | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const filteredRates = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rates;
    return rates.filter(
      (r) =>
        r.productName.toLowerCase().includes(needle) ||
        r.productCode.toLowerCase().includes(needle) ||
        r.sizeCode.toLowerCase().includes(needle),
    );
  }, [rates, q]);

  const previewRows = useMemo(
    () => preview.rows.filter((r) => r.totalQty > 0 || r.totalAmount > 0),
    [preview.rows],
  );

  function submitRate() {
    if (!form) return;
    startTransition(async () => {
      if (handle(await saveWageRate(form), setFieldErrors)) {
        setForm(null);
        router.refresh();
      }
    });
  }

  function sync() {
    startSync(async () => {
      const res = await syncPieceRates({ year: preview.year, month: preview.month });
      if (res.success) {
        toast.success(res.message ?? "Upah ditarik.");
        router.refresh();
      } else {
        toast.error(res.message ?? "Gagal menarik upah.");
      }
    });
  }

  const rateColumns: DataTableColumn<WageRateRow>[] = [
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
      key: "size",
      header: "Ukuran",
      render: (r) => (
        <span className="whitespace-nowrap text-slate-600">
          {r.sizeCode} — {r.sizeLabel}
        </span>
      ),
    },
    {
      key: "stage",
      header: "Tahap",
      render: (r) => <StatusBadge tone="primary" dot={false}>{WAGE_STAGE_LABEL[r.stage]}</StatusBadge>,
    },
    {
      key: "rate",
      header: "Tarif / pcs",
      className: "text-right tabular-nums",
      render: (r) => <span className="font-semibold text-slate-900">{formatCurrency(r.ratePerPcs)}</span>,
    },
    {
      key: "active",
      header: "Status",
      render: (r) => (
        <StatusBadge tone={r.isActive ? "success" : "neutral"}>{r.isActive ? "Aktif" : "Nonaktif"}</StatusBadge>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "w-24 text-right",
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Edit tarif ${r.productName} ${r.sizeCode}`}
            onClick={() => {
              setFieldErrors({});
              setForm({
                id: r.id,
                productId: r.productId,
                sizeId: r.sizeId,
                stage: r.stage,
                ratePerPcs: r.ratePerPcs,
                isActive: r.isActive,
              });
            }}
          >
            <Pencil className="size-3.5" />
          </Button>
          <ConfirmDialog
            trigger={
              <Button
                variant="ghost"
                size="sm"
                className="text-red-500 hover:text-red-600"
                aria-label={`Hapus tarif ${r.productName} ${r.sizeCode}`}
              >
                Hapus
              </Button>
            }
            description={`Tarif ${r.productName} ukuran ${r.sizeCode} tahap ${WAGE_STAGE_LABEL[r.stage]} akan dihapus.`}
            onConfirm={async () => {
              const res = await deleteWageRate(r.id);
              toast[res.success ? "success" : "error"](res.message ?? "");
              if (res.success) router.refresh();
            }}
          />
        </div>
      ),
    },
  ];

  const previewColumns: DataTableColumn<(typeof previewRows)[number]>[] = [
    {
      key: "employee",
      header: "Karyawan",
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800">{r.employeeName}</p>
          <p className="font-mono text-[11px] text-slate-400">{r.employeeCode}</p>
        </div>
      ),
    },
    {
      key: "cutting",
      header: "Cutting",
      className: "text-right tabular-nums",
      render: (r) =>
        r.cuttingQty > 0 ? (
          <div>
            <p className="font-medium text-slate-800">{formatCurrency(r.cuttingAmount)}</p>
            <p className="text-[11px] text-slate-400">{r.cuttingQty} pcs</p>
          </div>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    {
      key: "sewist",
      header: "Penjahit",
      className: "text-right tabular-nums",
      render: (r) =>
        r.sewistQty > 0 ? (
          <div>
            <p className="font-medium text-slate-800">{formatCurrency(r.sewistAmount)}</p>
            <p className="text-[11px] text-slate-400">{r.sewistQty} pcs</p>
          </div>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    {
      key: "buttoning",
      header: "Kancing",
      className: "text-right tabular-nums",
      render: (r) =>
        r.buttoningQty > 0 ? (
          <div>
            <p className="font-medium text-slate-800">{formatCurrency(r.buttoningAmount)}</p>
            <p className="text-[11px] text-slate-400">{r.buttoningQty} pcs</p>
          </div>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    {
      key: "total",
      header: "Total Upah",
      className: "text-right tabular-nums",
      render: (r) => (
        <div>
          <p className="font-semibold text-teal-700">{formatCurrency(r.totalAmount)}</p>
          <p className="text-[11px] text-slate-400">{r.totalQty} pcs</p>
        </div>
      ),
    },
    {
      key: "warning",
      header: "",
      render: (r) =>
        r.missingRateQty > 0 ? (
          <StatusBadge tone="warning">{r.missingRateQty} pcs tanpa tarif</StatusBadge>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Upah Cutting" value={formatCurrency(preview.totals.cuttingAmount)} comparison={preview.periodLabel} icon={Scissors} accent="emerald" />
        <StatCard label="Upah Penjahit" value={formatCurrency(preview.totals.sewistAmount)} comparison={preview.periodLabel} icon={Scissors} accent="blue" />
        <StatCard label="Upah Kancing" value={formatCurrency(preview.totals.buttoningAmount)} comparison={preview.periodLabel} icon={Scissors} accent="amber" />
        <StatCard label="Total Upah Borongan" value={formatCurrency(preview.totals.totalAmount)} comparison={`${previewRows.length} karyawan berproduksi`} icon={Scissors} accent="indigo" />
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-card p-4">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
            Tahun
            <Input type="number" name="year" min={2020} max={2100} defaultValue={preview.year} className="h-9 w-24" />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
            Bulan
            <select
              name="month"
              defaultValue={String(preview.month)}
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
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" onClick={sync} disabled={syncPending || preview.totals.totalAmount === 0}>
            <Wand2 className="size-4" />
            {syncPending ? "Menarik…" : "Tarik Upah ke Payroll"}
          </Button>
        </div>
      </div>

      <DataTable
        title={`Pratinjau Upah — ${preview.periodLabel}`}
        description="Upah = qty produksi × tarif per pcs. Cutting: qty potongan × tarif penuh per anggota tim."
        columns={previewColumns}
        rows={previewRows}
        keyOf={(r) => r.employeeId}
        emptyTitle="Belum ada produksi pada periode ini"
        emptyDescription="Catat cutting/pengambilan di menu Produksi, lalu atur tarif upah di bawah."
      />

      <DataTable
        title="Tarif Upah Borongan"
        description={`${rates.length} tarif — per produk + ukuran + tahap.`}
        columns={rateColumns}
        rows={filteredRates}
        keyOf={(r) => r.id}
        searchable={{ placeholder: "Cari produk / kode / ukuran…", value: q, onChange: setQ }}
        actions={
          <Button
            onClick={() => {
              if (products.length === 0 || sizes.length === 0) {
                toast.error("Lengkapi master produk dan ukuran terlebih dahulu.");
                return;
              }
              setFieldErrors({});
              setForm({ ...emptyRate });
            }}
          >
            <Plus className="size-4" /> Tambah Tarif
          </Button>
        }
        footer={
          <p className="text-xs text-slate-500">
            Karyawan tanpa tarif pada kombinasi produk/ukuran akan ditandai <b>“tanpa tarif”</b> di pratinjau.
          </p>
        }
        emptyTitle="Belum ada tarif upah"
        emptyDescription="Tambahkan tarif per pcs untuk cutting, penjahit, dan kancing."
      />

      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit Tarif Upah" : "Tambah Tarif Upah"}
        description="Tarif berlaku per produk + ukuran + tahap. Upah payroll = qty × tarif."
        className="max-w-xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setForm(null)} disabled={pending}>
              Batal
            </Button>
            <Button onClick={submitRate} disabled={pending}>
              {pending ? "Menyimpan…" : "Simpan Tarif"}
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
                placeholder="Pilih produk"
                options={products.map((p) => ({ value: p.id, label: p.label }))}
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Ukuran" required error={fieldErrors.sizeId?.[0]}>
                <Select
                  value={form.sizeId}
                  onChange={(e) => setForm({ ...form, sizeId: e.target.value })}
                  placeholder="Pilih ukuran"
                  options={sizes.map((s) => ({ value: s.id, label: s.label }))}
                />
              </FormField>
              <FormField label="Tarif per pcs" required error={fieldErrors.ratePerPcs?.[0]}>
                <CurrencyInput value={form.ratePerPcs} onChange={(ratePerPcs) => setForm({ ...form, ratePerPcs })} />
              </FormField>
            </div>
            <FormField label="Tahap" required error={fieldErrors.stage?.[0]}>
              <SegmentedChips
                value={form.stage}
                onChange={(stage) => setForm({ ...form, stage })}
                options={STAGE_OPTIONS.map((s) => ({ value: s.value, label: s.label, description: s.description }))}
              />
            </FormField>
            <FormField label="Status">
              <SegmentedChips
                value={form.isActive ? "AKTIF" : "NONAKTIF"}
                onChange={(v) => setForm({ ...form, isActive: v === "AKTIF" })}
                options={[
                  { value: "AKTIF", label: "Aktif" },
                  { value: "NONAKTIF", label: "Nonaktif" },
                ]}
              />
            </FormField>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
