"use client";

import { useMemo, useState, useTransition } from "react";
import { Plus, ShoppingCart, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { formatCurrency, formatDate } from "@/lib/utils/format";
import { FormField } from "@/features/master/components/field";
import { CurrencyInput } from "@/features/master/components/field";
import type { SaleRow } from "@/features/penjualan/queries";
import { cancelSaleTransaction, createSaleTransaction } from "@/features/penjualan/actions";

export interface SaleOps {
  products: { id: string; label: string; basePrice: number; sizes: { id: string; label: string }[] }[];
  colors: { id: string; label: string; hex: string | null }[];
}

const PRODUCT_ACCENTS = ["#0d9488", "#7c3aed", "#d97706", "#2563eb", "#db2777", "#059669", "#dc2626", "#4f46e5"];
const FALLBACK_ACCENT = "#94a3b8";

function accentFor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PRODUCT_ACCENTS[h % PRODUCT_ACCENTS.length];
}

/** Warna dengan transparansi (hex 8 digit: #RRGGBBAA). */
const tint = (hex: string, alpha = "12") => `${hex}${alpha}`;

const CHANNEL_LABELS: Record<string, string> = {
  SHOPEE: "Shopee",
  TIKTOK: "TikTok",
  LIVE: "Live",
  DROPSHIP: "Dropship",
  RESELLER: "Reseller",
  OFFLINE: "Offline",
};

const CHANNEL_OPTIONS = Object.entries(CHANNEL_LABELS).map(([value, label]) => ({ value, label }));

type StatusFilter = "all" | "COMPLETED" | "CANCELLED";
type SizeQty = { sizeId: string; qty: string };
type VariantDraft = { colorId: string; sizes: SizeQty[] };
type ItemDraft = { productId: string; unitPrice: string; variants: VariantDraft[] };

const TABS: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "COMPLETED", label: "Aktif" },
  { key: "CANCELLED", label: "Dibatalkan" },
];

const today = () => new Date().toISOString().slice(0, 10);
const emptyItem = (): ItemDraft => ({ productId: "", unitPrice: "", variants: [{ colorId: "", sizes: [] }] });

export function TransaksiView({
  rows,
  ops,
  canCreate,
  canCancel,
}: {
  rows: SaleRow[];
  ops: SaleOps;
  canCreate: boolean;
  canCancel: boolean;
}) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [productId, setProductId] = useState("");
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const [f, setF] = useState({ date: today(), channel: "", note: "" });
  const [items, setItems] = useState<ItemDraft[]>([emptyItem()]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (status !== "all" && r.status !== status) return false;
      if (from && r.date < from) return false;
      if (to && r.date > to) return false;
      if (productId && !r.items.some((i) => i.productId === productId)) return false;
      if (needle) {
        const hay = `${r.number} ${r.userName ?? ""} ${r.items
          .map((i) => `${i.productName} ${i.colorName ?? ""} ${i.sizeLabel ?? ""}`)
          .join(" ")}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    }).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [rows, q, status, from, to, productId]);

  const totals = useMemo(
    () => ({
      qty: filtered.filter((r) => r.status !== "CANCELLED").reduce((s, r) => s + r.totalQty, 0),
      trx: filtered.length,
      batal: filtered.filter((r) => r.status === "CANCELLED").length,
    }),
    [filtered],
  );

  function resetForm() {
    setF({ date: today(), channel: "", note: "" });
    setItems([emptyItem()]);
    setFieldErrors({});
  }

  function sizesForProduct(pid: string) {
    const prod = ops.products.find((p) => p.id === pid);
    return (prod?.sizes.length ? prod.sizes : [{ id: "", label: "Jumlah" }]).map((s) => ({ sizeId: s.id, qty: "" }));
  }

  function setProduct(idx: number, pid: string) {
    const basePrice = ops.products.find((p) => p.id === pid)?.basePrice ?? 0;
    setItems((cur) =>
      cur.map((it, i) =>
        i === idx
          ? {
              productId: pid,
              unitPrice: basePrice ? String(basePrice) : "",
              variants: [{ colorId: "", sizes: sizesForProduct(pid) }],
            }
          : it,
      ),
    );
  }

  function setVariant(itemIdx: number, variantIdx: number, patch: Partial<VariantDraft>) {
    setItems((cur) =>
      cur.map((it, i) =>
        i === itemIdx
          ? { ...it, variants: it.variants.map((v, vi) => (vi === variantIdx ? { ...v, ...patch } : v)) }
          : it,
      ),
    );
  }

  function setQty(itemIdx: number, variantIdx: number, sizeId: string, qty: string) {
    setItems((cur) =>
      cur.map((it, i) =>
        i === itemIdx
          ? {
              ...it,
              variants: it.variants.map((v, vi) =>
                vi === variantIdx
                  ? { ...v, sizes: v.sizes.map((s) => (s.sizeId === sizeId ? { ...s, qty } : s)) }
                  : v,
              ),
            }
          : it,
      ),
    );
  }

  function addVariant(itemIdx: number) {
    setItems((cur) =>
      cur.map((it, i) =>
        i === itemIdx
          ? {
              ...it,
              variants: [
                ...it.variants,
                { colorId: "", sizes: sizesForProduct(it.productId) },
              ],
            }
          : it,
      ),
    );
  }

  function removeVariant(itemIdx: number, variantIdx: number) {
    setItems((cur) =>
      cur.map((it, i) =>
        i === itemIdx ? { ...it, variants: it.variants.filter((_, vi) => vi !== variantIdx) } : it,
      ),
    );
  }

  function variantQty(v: VariantDraft) {
    return v.sizes.reduce((s, x) => s + (Number(x.qty) || 0), 0);
  }

  function totalQty() {
    return items.reduce((s, it) => s + it.variants.reduce((vs, v) => vs + variantQty(v), 0), 0);
  }

  function totalAmount() {
    return items.reduce((s, it) => s + (Number(it.unitPrice) || 0) * it.variants.reduce((vs, v) => vs + variantQty(v), 0), 0);
  }

  async function submit() {
    setFieldErrors({});
    const payloadItems = items.flatMap((it) =>
      it.variants.flatMap((v) =>
        v.sizes
          .filter((s) => Number(s.qty) > 0)
          .map((s) => ({
            productId: it.productId,
            colorId: v.colorId,
            sizeId: s.sizeId,
            qty: Number(s.qty),
            unitPrice: Number(it.unitPrice) || 0,
          })),
      ),
    );
    const payload = {
      date: f.date,
      channel: f.channel,
      note: f.note,
      items: payloadItems.filter((it) => it.productId),
    };
    if (!payload.items.length) {
      toast.error("Minimal satu produk dengan jumlah > 0");
      return;
    }
    startTransition(async () => {
      const res = await createSaleTransaction(payload);
      if (res.success) {
        toast.success(`Transaksi ${res.data.number} tersimpan — stok berkurang ${res.data.totalQty} pcs.`);
        setOpen(false);
        resetForm();
      } else {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        toast.error(res.message ?? "Gagal menyimpan transaksi");
      }
    });
  }

  async function cancelRow(row: SaleRow) {
    startTransition(async () => {
      const res = await cancelSaleTransaction({ id: row.id });
      if (res.success) {
        toast.success(`${row.number} dibatalkan — ${row.totalQty} pcs dikembalikan ke stok (transaksi pembalik).`);
      } else {
        toast.error(res.message ?? "Gagal membatalkan transaksi");
      }
    });
  }

  const productOptions = ops.products.map((p) => ({ value: p.id, label: p.label }));
  const colorOptions = ops.colors.map((c) => ({ value: c.id, label: c.label }));

  const columns: DataTableColumn<SaleRow>[] = [
    { key: "number", header: "No. Transaksi", render: (r) => <span className="font-mono text-xs font-semibold">{r.number}</span> },
    { key: "date", header: "Tanggal", render: (r) => formatDate(r.date) },
    {
      key: "channel",
      header: "Channel",
      render: (r) =>
        r.channel ? (
          <StatusBadge tone="info">{CHANNEL_LABELS[r.channel] ?? r.channel}</StatusBadge>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      key: "items",
      header: "Detail Produk",
      render: (r) => {
        const first = r.items[0];
        const rest = r.items.length - 1;
        if (!first) return <span className="text-xs text-slate-400">—</span>;
        return (
          <div className="min-w-52">
            <div className="text-xs">
              <span className="font-medium">{first.productName}</span>{" "}
              <span className="text-slate-500">
                {[first.colorName, first.sizeLabel].filter(Boolean).join(" · ")}
              </span>{" "}
              <span className="font-semibold">×{first.qty}</span>
            </div>
            {rest > 0 && <div className="text-[11px] text-slate-400">+{rest} item lainnya</div>}
          </div>
        );
      },
    },
    { key: "qty", header: "Total pcs", render: (r) => <span className="font-semibold">{r.totalQty}</span>, className: "text-right" },
    { key: "amount", header: "Nilai", render: (r) => <span className="tabular-nums">{formatCurrency(r.totalAmount)}</span>, className: "text-right" },
    { key: "user", header: "Admin", render: (r) => r.userName ?? <span className="text-slate-400">—</span> },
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
    {
      key: "aksi",
      header: "Aksi",
      render: (r) =>
        canCancel && r.status === "COMPLETED" ? (
          <ConfirmDialog
            trigger={
              <Button variant="outline" size="sm" title="Batalkan transaksi — stok dikembalikan">
                <Undo2 className="size-3.5" />
                Batalkan
              </Button>
            }
            title={`Batalkan ${r.number}?`}
            description={`Stok ${r.totalQty} pcs akan dikembalikan ke gudang lewat transaksi pembalik. Riwayat transaksi tetap tersimpan dengan status Dibatalkan.`}
            confirmLabel="Batalkan transaksi"
            onConfirm={() => cancelRow(r)}
          />
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
  ];

  return (
    <div className="grid gap-4">
      <DataTable
        title="Riwayat Penjualan Barang Jadi"
        description={`${totals.trx} transaksi · ${totals.qty} pcs aktif${totals.batal ? ` · ${totals.batal} dibatalkan` : ""}`}
        columns={columns}
        rows={filtered}
        keyOf={(r) => r.id}
        searchable={{ placeholder: "Cari no. transaksi / produk / admin…", value: q, onChange: setQ }}
        emptyTitle="Belum ada transaksi penjualan"
        emptyDescription="Klik “Transaksi Baru” untuk input penjualan pertama — stok gudang otomatis berkurang."
        actions={
          canCreate ? (
            <Button
              onClick={() => {
                resetForm();
                setOpen(true);
              }}
            >
              <ShoppingCart className="size-4" />
              Transaksi Baru
            </Button>
          ) : null
        }
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-slate-200 p-0.5">
              {TABS.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setStatus(t.key)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    status === t.key ? "bg-teal-600 text-white" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <Input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="h-9 w-auto text-xs"
              title="Dari tanggal"
            />
            <span className="text-xs text-slate-400">s/d</span>
            <Input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="h-9 w-auto text-xs"
              title="Sampai tanggal"
            />
            <div className="w-52">
              <Select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                placeholder="Semua produk"
                options={productOptions}
                className="h-9 text-xs"
              />
            </div>
            {(from || to || productId) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFrom("");
                  setTo("");
                  setProductId("");
                }}
              >
                Reset filter
              </Button>
            )}
          </div>
        }
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Transaksi Penjualan Baru"
        description="Pilih produk sekali, lalu tambah warna dan isi jumlah per ukuran. Tiap produk & warna punya aksen berbeda agar mudah dibedakan. Simpan = stok gudang barang jadi otomatis berkurang."
        className="max-w-4xl"
        footer={
          <div className="flex w-full items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              Total {totalQty()} pcs · {items.filter((it) => it.productId).length} produk ·{" "}
              <b className="text-slate-800">{formatCurrency(totalAmount())}</b>
            </span>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button onClick={submit} disabled={pending}>
                {pending ? "Menyimpan…" : "Simpan Transaksi"}
              </Button>
            </div>
          </div>
        }
      >
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Tanggal penjualan" required error={fieldErrors.date?.[0]}>
              <Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            </FormField>
            <FormField label="Channel (opsional)" error={fieldErrors.channel?.[0]}>
              <Select
                value={f.channel}
                onChange={(e) => setF({ ...f, channel: e.target.value })}
                placeholder="— pilih channel —"
                options={CHANNEL_OPTIONS}
              />
            </FormField>
            <FormField label="Catatan (opsional)" hint="Mis. nama pelanggan / marketplace">
              <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Opsional" maxLength={255} />
            </FormField>
          </div>

          <div className="grid gap-3">
            {items.map((it, idx) => {
              const prod = ops.products.find((p) => p.id === it.productId);
              const accent = it.productId ? accentFor(it.productId) : FALLBACK_ACCENT;
              return (
                <div
                  key={idx}
                  className="rounded-xl border border-l-4 border-slate-200 p-3 shadow-sm transition-colors"
                  style={{ borderLeftColor: accent, backgroundColor: it.productId ? tint(accent, "08") : "#f8fafc" }}
                >
                  <div className="mb-3 flex items-end justify-between gap-3">
                    <div className="flex flex-1 items-end gap-2">
                      <span
                        className="mb-2 hidden size-2.5 shrink-0 rounded-full sm:block"
                        style={{ backgroundColor: accent }}
                        aria-hidden
                      />
                      <div className="flex-1">
                        <FormField label={`Produk ${idx + 1}`} required>
                          <Select
                            value={it.productId}
                            onChange={(e) => setProduct(idx, e.target.value)}
                            placeholder="— pilih produk —"
                            options={productOptions}
                          />
                        </FormField>
                      </div>
                      <div className="w-40 shrink-0">
                        <FormField label="Harga satuan" hint="Snapshot harga jual">
                          <CurrencyInput
                            value={Number(it.unitPrice) || 0}
                            onChange={(v) =>
                              setItems((cur) => cur.map((x, i) => (i === idx ? { ...x, unitPrice: String(v) } : x)))
                            }
                          />
                        </FormField>
                      </div>
                    </div>
                    {items.length > 1 && (
                      <button
                        onClick={() => setItems((cur) => cur.filter((_, i) => i !== idx))}
                        className="mb-2 text-xs font-medium text-red-500 hover:text-red-600"
                      >
                        Hapus produk
                      </button>
                    )}
                  </div>

                  {it.productId ? (
                    <div className="grid gap-2">
                      {it.variants.map((v, vi) => {
                        const vColor = ops.colors.find((c) => c.id === v.colorId);
                        const vHex = vColor?.hex ?? accent;
                        return (
                        <div
                          key={vi}
                          className="rounded-lg border border-l-4 border-slate-200 p-3"
                          style={{ borderLeftColor: vHex, backgroundColor: v.colorId ? tint(vHex, "06") : "#ffffff" }}
                        >
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <span
                                className="size-5 shrink-0 rounded-full ring-1 ring-slate-200"
                                style={{ backgroundColor: vHex }}
                                title={vColor?.label ?? "Tanpa warna"}
                                aria-hidden
                              />
                              <div className="w-48">
                                <Select
                                  value={v.colorId}
                                  onChange={(e) => setVariant(idx, vi, { colorId: e.target.value })}
                                  placeholder="— tanpa warna —"
                                  options={colorOptions}
                                  className="h-9 text-xs"
                                />
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-xs font-medium" style={{ color: v.colorId ? vHex : "#64748b" }}>
                                {variantQty(v)} pcs
                              </span>
                              {it.variants.length > 1 && (
                                <button
                                  onClick={() => removeVariant(idx, vi)}
                                  className="text-xs font-medium text-red-500 hover:text-red-600"
                                >
                                  Hapus warna
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                            {v.sizes.map((s) => {
                              const sizeLabel = prod?.sizes.length
                                ? prod.sizes.find((x) => x.id === s.sizeId)?.label ?? s.sizeId
                                : "Jumlah";
                              return (
                                <label key={s.sizeId || "no-size"} className="grid gap-1">
                                  <span
                                    className="text-[11px] font-medium"
                                    style={{ color: Number(s.qty) > 0 ? vHex : "#64748b" }}
                                  >
                                    {sizeLabel}
                                  </span>
                                  <Input
                                    type="number"
                                    min={0}
                                    value={s.qty}
                                    onChange={(e) => setQty(idx, vi, s.sizeId, e.target.value)}
                                    placeholder="0"
                                    className="h-9 text-center text-sm transition-colors"
                                    style={
                                      Number(s.qty) > 0
                                        ? { borderColor: vHex, backgroundColor: tint(vHex, "12") }
                                        : undefined
                                    }
                                  />
                                </label>
                              );
                            })}
                          </div>
                        </div>
                        );
                      })}
                      <div>
                        <Button variant="outline" size="sm" onClick={() => addVariant(idx)}>
                          <Plus className="size-3.5" />
                          Tambah Warna
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">Pilih produk dulu untuk mengisi warna, ukuran, dan jumlah.</p>
                  )}
                </div>
              );
            })}

            <div className="flex items-center justify-between">
              <Button variant="outline" size="sm" onClick={() => setItems((cur) => [...cur, emptyItem()])}>
                <Plus className="size-3.5" />
                Tambah Produk
              </Button>
              {fieldErrors.items?.[0] && <span className="text-xs font-medium text-red-500">{fieldErrors.items[0]}</span>}
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-lg bg-teal-50 px-3 py-2 text-xs text-teal-800">
            <Trash2 className="mt-0.5 size-3.5 shrink-0" />
            Transaksi yang sudah disimpan tidak bisa dihapus — bila salah, gunakan tombol{" "}
            <span className="font-semibold">Batalkan</span> pada barisnya; stok otomatis dikembalikan lewat transaksi
            pembalik dan riwayat tetap tercatat.
          </div>
        </div>
      </Modal>
    </div>
  );
}
