"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { FormField } from "@/features/master/components/field";
import { createReturn, createSaleReturn } from "@/features/retur/actions";
import { CHANNEL_LABEL } from "@/features/order/components/status";

export interface ReturnRow {
  id: string;
  source: "ORDER" | "SALE";
  refId: string;
  date: string;
  refNumber: string;
  channel: string | null;
  operator: string | null;
  note: string | null;
  items: { product: string; qty: number; restock: boolean }[];
  totalQty: number;
  restockQty: number;
}
export interface EligibleOrder {
  id: string;
  orderNumber: string;
  channel: string;
  items: { orderItemId: string; product: string; shippedQty: number }[];
}
export interface EligibleSale {
  id: string;
  number: string;
  channel: string | null;
  date: string;
  items: { saleTransactionItemId: string; product: string; soldQty: number; returnedQty: number }[];
}

type SourceKind = "ORDER" | "SALE";

const emptyForm = {
  source: "ORDER" as SourceKind,
  refId: "",
  date: "",
  note: "",
  items: [] as { refItemId: string; qty: number; restock: boolean }[],
};

export function ReturView({
  rows,
  eligible,
  eligibleSales,
  canManage,
}: {
  rows: ReturnRow[];
  eligible: EligibleOrder[];
  eligibleSales: EligibleSale[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [form, setForm] = useState<(typeof emptyForm) | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => (!from || r.date.slice(0, 10) >= from) && (!to || r.date.slice(0, 10) <= to))
      .filter((r) => !needle || r.refNumber.toLowerCase().includes(needle))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [rows, q, from, to]);

  const hasAnySource = eligible.length > 0 || eligibleSales.length > 0;

  function openCreate() {
    setFieldErrors({});
    setForm({ ...emptyForm, date: new Date().toISOString().slice(0, 10) });
  }

  function pickSource(kind: SourceKind) {
    setForm((f) => (f ? { ...f, source: kind, refId: "", items: [] } : f));
  }

  function pickRef(refId: string) {
    if (!form) return;
    if (form.source === "ORDER") {
      const o = eligible.find((x) => x.id === refId);
      setForm({
        ...form,
        refId,
        items: o ? o.items.map((i) => ({ refItemId: i.orderItemId, qty: 0, restock: false })) : [],
      });
    } else {
      const s = eligibleSales.find((x) => x.id === refId);
      setForm({
        ...form,
        refId,
        items: s ? s.items.map((i) => ({ refItemId: i.saleTransactionItemId, qty: 0, restock: false })) : [],
      });
    }
  }

  async function submit() {
    if (!form) return;
    startTransition(async () => {
      const items = form.items.filter((i) => i.qty > 0);
      if (items.length === 0) {
        toast.error("Isi minimal 1 item dengan qty > 0.");
        return;
      }
      const res =
        form.source === "ORDER"
          ? await createReturn({
              orderId: form.refId,
              date: form.date,
              note: form.note,
              items: items.map((i) => ({ orderItemId: i.refItemId, qty: i.qty, restock: i.restock })),
            })
          : await createSaleReturn({
              saleTransactionId: form.refId,
              date: form.date,
              note: form.note,
              items: items.map((i) => ({ saleTransactionItemId: i.refItemId, qty: i.qty, restock: i.restock })),
            });
      if (res.success) {
        toast.success(res.message ?? "Retur diterima.");
        setForm(null);
      } else {
        setFieldErrors(res.fieldErrors ?? {});
        toast.error(res.message ?? "Gagal.");
      }
    });
  }

  const columns: DataTableColumn<ReturnRow>[] = [
    {
      key: "date",
      header: "Tanggal",
      render: (r) => (
        <div className="space-y-0.5">
          <span className="font-semibold text-slate-900">{r.date.slice(0, 10)}</span>
          <span className="block text-xs text-slate-400">{r.operator ?? "—"}</span>
        </div>
      ),
    },
    {
      key: "refNumber",
      header: "Sumber",
      render: (r) => (
        <div className="space-y-0.5">
          <span
            className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
              r.source === "SALE" ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200" : "bg-teal-50 text-teal-700 ring-1 ring-teal-200"
            }`}
          >
            {r.source === "SALE" ? "Transaksi" : "Order"}
          </span>
          <button
            type="button"
            className="block font-medium text-teal-700 hover:underline"
            onClick={() => router.push(r.source === "SALE" ? "/penjualan/transaksi" : `/order/${r.refId}`)}
          >
            {r.refNumber}
          </button>
        </div>
      ),
    },
    { key: "channel", header: "Marketplace", render: (r) => <Badge variant="neutral">{r.channel ? CHANNEL_LABEL[r.channel] ?? r.channel : "—"}</Badge> },
    {
      key: "items",
      header: "Item Retur",
      render: (r) => (
        <div className="space-y-0.5 text-xs">
          {r.items.map((i, idx) => (
            <div key={idx} className="text-slate-600">
              {i.product} · <b>{i.qty}</b>
              {i.restock ? <span className="ml-1 text-emerald-600">(restock)</span> : <span className="ml-1 text-slate-400">(tidak layak)</span>}
            </div>
          ))}
        </div>
      ),
    },
    {
      key: "total",
      header: "Qty",
      render: (r) => (
        <span className="text-slate-600">
          {r.totalQty} pcs
          {r.restockQty > 0 ? <span className="block text-xs text-emerald-600">+{r.restockQty} ke stok</span> : null}
        </span>
      ),
    },
    { key: "note", header: "Catatan", render: (r) => <span className="text-slate-500">{r.note ?? "—"}</span> },
  ];

  const activeOrder = form?.source === "ORDER" ? eligible.find((o) => o.id === form.refId) : undefined;
  const activeSale = form?.source === "SALE" ? eligibleSales.find((s) => s.id === form.refId) : undefined;

  return (
    <div className="space-y-4">
      <DataTable
        title="Penerimaan Retur"
        description={`${rows.length} retur tercatat.`}
        columns={columns}
        rows={filtered}
        keyOf={(r) => r.id}
        searchable={{ placeholder: "Cari no. order…", value: q, onChange: setQ }}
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
        actions={
          canManage ? (
            <Button onClick={openCreate} disabled={!hasAnySource}>
              <Plus className="size-4" /> Terima Retur
            </Button>
          ) : null
        }
        emptyTitle="Belum ada retur"
        emptyDescription={
          !hasAnySource
            ? "Belum ada order terkirim / transaksi penjualan yang bisa diretur."
            : "Retur akan muncul di sini setelah penerimaan barang."
        }
      />

      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title="Terima Retur"
        description="Pilih sumber (order terkirim atau transaksi penjualan), isi qty retur per item, tandai restock bila layak jual."
        className="max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setForm(null)} disabled={pending}>
              Batal
            </Button>
            <Button onClick={submit} disabled={pending || !form?.refId}>
              {pending ? "Menyimpan…" : "Simpan Retur"}
            </Button>
          </>
        }
      >
        {form ? (
          <div className="space-y-4">
            <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  ["ORDER", "Order Marketplace", eligible.length],
                  ["SALE", "Transaksi Penjualan", eligibleSales.length],
                ] as const
              ).map(([kind, label, count]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => pickSource(kind)}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    form.source === kind ? "bg-white text-teal-700 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {label} <span className="text-[11px] opacity-70">({count})</span>
                </button>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label={form.source === "ORDER" ? "Order" : "Transaksi Penjualan"} required error={fieldErrors.orderId?.[0]}>
                {form.source === "ORDER" ? (
                  <Select
                    value={form.refId}
                    onChange={(e) => pickRef(e.target.value)}
                    placeholder="Pilih order terkirim…"
                    options={eligible.map((o) => ({
                      value: o.id,
                      label: `${o.orderNumber} (${CHANNEL_LABEL[o.channel] ?? o.channel})`,
                    }))}
                  />
                ) : (
                  <Select
                    value={form.refId}
                    onChange={(e) => pickRef(e.target.value)}
                    placeholder="Pilih transaksi penjualan…"
                    options={eligibleSales.map((s) => ({
                      value: s.id,
                      label: `${s.number}${s.channel ? ` (${CHANNEL_LABEL[s.channel] ?? s.channel})` : ""}`,
                    }))}
                  />
                )}
              </FormField>
              <FormField label="Tanggal Terima" required>
                <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </FormField>
            </div>

            {activeOrder || activeSale ? (
              <div className="space-y-2">
                {(activeOrder?.items ?? []).map((it) => {
                  const row = form.items.find((x) => x.refItemId === it.orderItemId)!;
                  const max = it.shippedQty;
                  return (
                    <div key={it.orderItemId} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3">
                      <div className="min-w-40 flex-1 text-sm text-slate-800">{it.product}</div>
                      <span className="text-xs text-slate-400">terkirim {max}</span>
                      <Input
                        type="number"
                        min={0}
                        max={max}
                        className="h-8 w-20 text-right"
                        value={row.qty}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            items: form.items.map((x) =>
                              x.refItemId === it.orderItemId
                                ? { ...x, qty: Math.max(0, Math.min(max, Number(e.target.value) || 0)) }
                                : x,
                            ),
                          })
                        }
                      />
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                        <input
                          type="checkbox"
                          className="size-4 accent-teal-600"
                          checked={row.restock}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              items: form.items.map((x) =>
                                x.refItemId === it.orderItemId ? { ...x, restock: e.target.checked } : x,
                              ),
                            })
                          }
                        />
                        Layak jual (restock)
                      </label>
                    </div>
                  );
                })}
                {(activeSale?.items ?? []).map((it) => {
                  const row = form.items.find((x) => x.refItemId === it.saleTransactionItemId)!;
                  const max = it.soldQty - it.returnedQty;
                  return (
                    <div key={it.saleTransactionItemId} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3">
                      <div className="min-w-40 flex-1 text-sm text-slate-800">{it.product}</div>
                      <span className="text-xs text-slate-400">terjual {it.soldQty} · sisa {max}</span>
                      <Input
                        type="number"
                        min={0}
                        max={max}
                        className="h-8 w-20 text-right"
                        value={row.qty}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            items: form.items.map((x) =>
                              x.refItemId === it.saleTransactionItemId
                                ? { ...x, qty: Math.max(0, Math.min(max, Number(e.target.value) || 0)) }
                                : x,
                            ),
                          })
                        }
                      />
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                        <input
                          type="checkbox"
                          className="size-4 accent-teal-600"
                          checked={row.restock}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              items: form.items.map((x) =>
                                x.refItemId === it.saleTransactionItemId ? { ...x, restock: e.target.checked } : x,
                              ),
                            })
                          }
                        />
                        Layak jual (restock)
                      </label>
                    </div>
                  );
                })}
                <p className="text-xs text-slate-500">
                  Item dengan restock dicentang akan menambah stok barang jadi (mutasi RETURN_IN). Item tanpa restock
                  dicatat sebagai retur tanpa stok masuk.
                </p>
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">
                {form.source === "ORDER" ? "Pilih order terlebih dahulu." : "Pilih transaksi penjualan terlebih dahulu."}
              </p>
            )}

            <FormField label="Catatan">
              <Input
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="mis. rusak di jalan, salah kirim…"
                maxLength={500}
              />
            </FormField>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
