"use client";

import { useMemo, useState, useTransition } from "react";
import { Banknote, ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { ExportButtons } from "@/components/shared/export-buttons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { CurrencyInput, FormField } from "@/features/master/components/field";
import { createCashTx, deleteCashTx, updateCashTx } from "@/features/finance/cash/actions";
import type { CashEntity, CashRow } from "@/features/finance/cash/queries";
import { formatCurrency, formatDate } from "@/lib/utils/format";

type CashCategory = "SALES" | "WITHDRAWAL" | "MATERIAL" | "PAYROLL" | "OPERATIONAL" | "OTHER";

const CATEGORY_LABEL: Record<string, string> = {
  SALES: "Penjualan",
  WITHDRAWAL: "Tarik saldo",
  MATERIAL: "Bahan baku",
  PAYROLL: "Gaji",
  OPERATIONAL: "Operasional",
  OTHER: "Lainnya",
};

const CATEGORY_OPTIONS = Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ value, label }));

const TYPE_OPTIONS = [
  { value: "IN", label: "Kas masuk" },
  { value: "OUT", label: "Kas keluar" },
];

const today = () => new Date().toISOString().slice(0, 10);

export function CashView({
  rows,
  entities,
  canManage = false,
}: {
  rows: CashRow[];
  entities: CashEntity[];
  canManage?: boolean;
}) {
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [typeF, setTypeF] = useState<"all" | "IN" | "OUT">("all");
  const [categoryF, setCategoryF] = useState("");
  const [entityF, setEntityF] = useState("");

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [fDate, setFDate] = useState(today());
  const [fType, setFType] = useState<"IN" | "OUT">("IN");
  const [fCat, setFCat] = useState("OTHER");
  const [fAmount, setFAmount] = useState(0);
  const [fDesc, setFDesc] = useState("");
  const [fReceipt, setFReceipt] = useState("");
  const [fEntity, setFEntity] = useState(entities[0]?.id ?? "");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => (typeF === "all" ? true : r.type === typeF))
      .filter((r) => (categoryF ? r.category === categoryF : true))
      .filter((r) => (entityF ? r.entityId === entityF : true))
      .filter((r) => (from ? r.date >= from : true))
      .filter((r) => (to ? r.date <= to : true))
      .filter(
        (r) =>
          !needle ||
          r.description.toLowerCase().includes(needle) ||
          r.entityName.toLowerCase().includes(needle) ||
          (r.receiptNo ?? "").toLowerCase().includes(needle) ||
          (CATEGORY_LABEL[r.category] ?? r.category).toLowerCase().includes(needle),
      );
  }, [rows, q, from, to, typeF, categoryF, entityF]);

  const totals = useMemo(() => {
    let inn = 0;
    let out = 0;
    for (const r of filtered) {
      if (r.type === "IN") inn += r.amount;
      else out += r.amount;
    }
    return { inn, out, balance: inn - out };
  }, [filtered]);

  const resetForm = () => {
    setEditId(null);
    setFDate(today());
    setFType("IN");
    setFCat("OTHER");
    setFAmount(0);
    setFDesc("");
    setFReceipt("");
    setFEntity(entities[0]?.id ?? "");
  };

  const openCreate = () => {
    resetForm();
    setOpen(true);
  };

  const openEdit = (row: CashRow) => {
    setEditId(row.id);
    setFDate(row.date);
    setFType(row.type);
    setFCat(row.category);
    setFAmount(row.amount);
    setFDesc(row.description);
    setFReceipt(row.receiptNo ?? "");
    setFEntity(row.entityId);
    setOpen(true);
  };

  const submit = () => {
    if (fAmount <= 0) {
      toast.error("Nominal harus lebih dari 0.");
      return;
    }
    if (fDesc.trim().length < 3) {
      toast.error("Keterangan minimal 3 karakter.");
      return;
    }
    if (!fEntity) {
      toast.error("Pilih entitas usaha dulu.");
      return;
    }
    startTransition(async () => {
      const payload = {
        date: fDate,
        type: fType,
        category: fCat as CashCategory,
        amount: fAmount,
        description: fDesc.trim(),
        receiptNo: fReceipt.trim(),
        entityId: fEntity,
      };
      const res = editId
        ? await updateCashTx({ id: editId, ...payload })
        : await createCashTx(payload);
      if (res.success) {
        toast.success(res.message ?? "Tersimpan.");
        setOpen(false);
        resetForm();
      } else {
        toast.error(res.message);
      }
    });
  };

  const remove = (row: CashRow) => {
    if (!window.confirm(`Hapus transaksi "${row.description}" (${formatCurrency(row.amount)})?`)) return;
    startTransition(async () => {
      const res = await deleteCashTx(row.id);
      if (res.success) toast.success(res.message ?? "Terhapus.");
      else toast.error(res.message);
    });
  };

  const columns: DataTableColumn<CashRow>[] = [
    {
      key: "date",
      header: "Tanggal",
      render: (r) => <span className="whitespace-nowrap text-sm text-slate-700">{formatDate(r.date)}</span>,
    },
    {
      key: "type",
      header: "Jenis",
      render: (r) =>
        r.type === "IN" ? (
          <StatusBadge tone="success">Masuk</StatusBadge>
        ) : (
          <StatusBadge tone="danger">Keluar</StatusBadge>
        ),
    },
    {
      key: "category",
      header: "Kategori",
      render: (r) => <span className="text-slate-700">{CATEGORY_LABEL[r.category] ?? r.category}</span>,
    },
    {
      key: "description",
      header: "Keterangan",
      render: (r) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="block truncate font-medium text-slate-800">{r.description}</span>
            {r.source === "AUTO" ? (
              <StatusBadge tone="info" dot={false}>
                Otomatis
              </StatusBadge>
            ) : null}
          </div>
          {r.receiptNo ? (
            <span className="block text-xs text-slate-400">Kwitansi: {r.receiptNo}</span>
          ) : null}
        </div>
      ),
    },
    { key: "entity", header: "Entitas", render: (r) => <span className="text-slate-600">{r.entityName}</span> },
    {
      key: "amount",
      header: "Nominal",
      render: (r) => (
        <span
          className={`block text-right font-semibold tabular-nums ${r.type === "IN" ? "text-emerald-700" : "text-red-600"}`}
        >
          {r.type === "IN" ? "+" : "−"}
          {formatCurrency(r.amount)}
        </span>
      ),
    },
    ...(canManage
      ? [
          {
            key: "aksi",
            header: "Aksi",
            render: (r: CashRow) => (
              <div className="flex justify-end gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openEdit(r)}
                  disabled={pending || r.source === "AUTO"}
                  title={r.source === "AUTO" ? "Entri otomatis — koreksi lewat pembelian" : undefined}
                >
                  Ubah
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-red-500 hover:text-red-600"
                  onClick={() => remove(r)}
                  disabled={pending}
                >
                  Hapus
                </Button>
              </div>
            ),
          } satisfies DataTableColumn<CashRow>,
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Kas masuk"
          value={formatCurrency(totals.inn)}
          comparison={`${filtered.filter((r) => r.type === "IN").length} transaksi`}
          icon={ArrowDownLeft}
          accent="emerald"
        />
        <StatCard
          label="Kas keluar"
          value={formatCurrency(totals.out)}
          comparison={`${filtered.filter((r) => r.type === "OUT").length} transaksi`}
          icon={ArrowUpRight}
          accent="amber"
        />
        <StatCard
          label="Saldo periode"
          value={formatCurrency(totals.balance)}
          comparison={`${filtered.length} baris ditampilkan`}
          icon={Wallet}
          accent="blue"
        />
      </div>

      <DataTable
        title="Transaksi Kas"
        description="Arus kas manual per entitas — tarik saldo marketplace, beli bahan, gaji, operasional."
        columns={columns}
        rows={filtered}
        keyOf={(r) => r.id}
        searchable={{ placeholder: "Cari keterangan / kwitansi…", value: q, onChange: setQ }}
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  ["all", "Semua"],
                  ["IN", "Masuk"],
                  ["OUT", "Keluar"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTypeF(k)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    typeF === k ? "bg-white text-teal-700 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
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
            <Select
              value={categoryF}
              onChange={(e) => setCategoryF(e.target.value)}
              options={CATEGORY_OPTIONS}
              placeholder="Semua kategori"
              className="w-40"
              aria-label="Filter kategori"
            />
            <Select
              value={entityF}
              onChange={(e) => setEntityF(e.target.value)}
              options={entities.map((en) => ({ value: en.id, label: en.name }))}
              placeholder="Semua entitas"
              className="w-44"
              aria-label="Filter entitas"
            />
            <ExportButtons
              filename="transaksi-kas"
              headers={["Tanggal", "Jenis", "Kategori", "Keterangan", "Entitas", "Nominal"]}
              rows={filtered.map((r) => [
                r.date,
                r.type === "IN" ? "Masuk" : "Keluar",
                CATEGORY_LABEL[r.category] ?? r.category,
                r.description,
                r.entityName,
                r.amount,
              ])}
            />
            {canManage ? (
              <Button size="sm" onClick={openCreate}>
                <Banknote className="mr-1.5 size-3.5" aria-hidden />
                Catat transaksi
              </Button>
            ) : null}
          </div>
        }
        emptyTitle="Belum ada transaksi kas"
        emptyDescription="Catat kas masuk (penjualan/tarik saldo) dan kas keluar (bahan, gaji, operasional) lewat tombol Catat transaksi."
      />

      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          resetForm();
        }}
        title={editId ? "Ubah Transaksi Kas" : "Catat Transaksi Kas"}
        description="Nominal selalu positif — arah ditentukan jenis masuk/keluar."
        className="max-w-lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setOpen(false);
                resetForm();
              }}
              disabled={pending}
            >
              Batal
            </Button>
            <Button onClick={submit} disabled={pending}>
              {pending ? "Menyimpan…" : "Simpan"}
            </Button>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Tanggal" required>
            <Input type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} disabled={pending} />
          </FormField>
          <FormField label="Jenis" required>
            <Select
              options={TYPE_OPTIONS}
              value={fType}
              onChange={(e) => setFType(e.target.value as "IN" | "OUT")}
              disabled={pending}
            />
          </FormField>
          <FormField label="Kategori" required>
            <Select
              options={CATEGORY_OPTIONS}
              value={fCat}
              onChange={(e) => setFCat(e.target.value)}
              disabled={pending}
            />
          </FormField>
          <FormField label="Entitas" required>
            <Select
              options={entities.map((en) => ({ value: en.id, label: en.name }))}
              value={fEntity}
              onChange={(e) => setFEntity(e.target.value)}
              placeholder="Pilih entitas…"
              disabled={pending}
            />
          </FormField>
          <FormField label="Nominal" required className="sm:col-span-2">
            <CurrencyInput value={fAmount} onChange={setFAmount} disabled={pending} />
          </FormField>
          <FormField label="Keterangan" required className="sm:col-span-2">
            <Input
              value={fDesc}
              onChange={(e) => setFDesc(e.target.value)}
              placeholder="mis. tarik saldo Shopee"
              maxLength={200}
              disabled={pending}
            />
          </FormField>
          <FormField label="No. kwitansi" className="sm:col-span-2">
            <Input
              value={fReceipt}
              onChange={(e) => setFReceipt(e.target.value)}
              placeholder="opsional"
              maxLength={50}
              disabled={pending}
            />
          </FormField>
        </div>
      </Modal>
    </div>
  );
}
