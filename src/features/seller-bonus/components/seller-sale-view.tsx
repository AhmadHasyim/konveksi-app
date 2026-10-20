"use client";

import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { FormField, CurrencyInput, SegmentedChips } from "@/features/master/components/field";
import { handle } from "@/features/hr/shared";
import { formatCurrency } from "@/lib/utils/format";
import { deleteSellerSale, saveSellerSale } from "../actions";
import type {
  PeriodRow,
  ProductOption,
  SaleRow,
  SellerOption,
} from "../queries";
import {
  SELLER_SALE_SOURCES,
  SOURCE_LABEL,
  type SellerSaleSourceValue,
} from "../shared";

const PAGE_SIZE = 25;

interface SaleFormState {
  id?: string;
  date: string;
  sellerId: string;
  productId: string;
  source: SellerSaleSourceValue;
  qty: string;
  revenue: number;
  note: string;
  externalRef: string;
}

function todayInput(): string {
  return new Date().toISOString().slice(0, 10);
}

export function SellerSaleView({
  rows,
  periods,
  sellers,
  products,
  selectedPeriod,
  canManage,
  canZeroRevenue,
}: {
  rows: SaleRow[];
  periods: PeriodRow[];
  sellers: SellerOption[];
  products: ProductOption[];
  selectedPeriod: PeriodRow | null;
  canManage: boolean;
  canZeroRevenue: boolean;
}) {
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"" | SellerSaleSourceValue>("");
  const [sellerFilter, setSellerFilter] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [form, setForm] = useState<SaleFormState>({
    date: todayInput(),
    sellerId: "",
    productId: "",
    source: "LIVE",
    qty: "1",
    revenue: 0,
    note: "",
    externalRef: "",
  });

  const selectedProduct = products.find((p) => p.id === form.productId);
  const qtyNumber = Number(form.qty || 0);
  const pricePerPcs = qtyNumber > 0 ? Math.round(form.revenue / qtyNumber) : 0;

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (sourceFilter && row.source !== sourceFilter) return false;
      if (sellerFilter && row.sellerId !== sellerFilter) return false;
      if (!needle) return true;
      return [row.sellerName, row.productName, row.productCode, row.note ?? "", row.externalRef ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [rows, query, sourceFilter, sellerFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function openCreate() {
    const fallbackDate =
      selectedPeriod &&
      todayInput() >= selectedPeriod.startDate &&
      todayInput() <= selectedPeriod.endDate
        ? todayInput()
        : selectedPeriod?.startDate ?? todayInput();
    setForm({
      date: fallbackDate,
      sellerId: sellers[0]?.id ?? "",
      productId: "",
      source: "LIVE",
      qty: "1",
      revenue: 0,
      note: "",
      externalRef: "",
    });
    setFieldErrors({});
    setOpen(true);
  }

  function openEdit(row: SaleRow) {
    setForm({
      id: row.id,
      date: row.date,
      sellerId: row.sellerId,
      productId: row.productId,
      source: row.source,
      qty: String(row.qty),
      revenue: row.revenue,
      note: row.note ?? "",
      externalRef: row.externalRef ?? "",
    });
    setFieldErrors({});
    setOpen(true);
  }

  async function onSubmit() {
    setBusy(true);
    try {
      const result = await saveSellerSale({
        id: form.id,
        date: form.date,
        sellerId: form.sellerId,
        productId: form.productId,
        source: form.source,
        qty: Number(form.qty || 0),
        revenue: form.revenue,
        note: form.note,
        externalRef: form.externalRef,
      });
      if (handle(result, setFieldErrors)) setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(row: SaleRow) {
    const result = await deleteSellerSale(row.id);
    handle(result, setFieldErrors);
  }

  const columns: DataTableColumn<SaleRow>[] = [
    {
      key: "date",
      header: "Tanggal",
      render: (row) => (
        <div className="space-y-0.5">
          <p className="font-medium whitespace-nowrap">
            {new Intl.DateTimeFormat("id-ID", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              timeZone: "UTC",
            }).format(new Date(`${row.date}T00:00:00.000Z`))}
          </p>
          <p className="text-xs text-slate-400">{row.periodName}</p>
        </div>
      ),
    },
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
      key: "product",
      header: "Produk",
      render: (row) => (
        <div>
          <p className="font-medium">{row.productName}</p>
          <p className="text-xs text-slate-400">{row.productCode}</p>
        </div>
      ),
    },
    {
      key: "source",
      header: "Sumber",
      render: (row) => (
        <StatusBadge tone={row.source === "LIVE" ? "danger" : "info"} dot={false}>
          {SOURCE_LABEL[row.source]}
        </StatusBadge>
      ),
    },
    {
      key: "qty",
      header: "Qty",
      className: "text-right tabular-nums",
      render: (row) => row.qty.toLocaleString("id-ID"),
    },
    {
      key: "revenue",
      header: "Omzet",
      className: "text-right tabular-nums whitespace-nowrap",
      render: (row) => <span className="font-semibold">{formatCurrency(row.revenue)}</span>,
    },
    {
      key: "price",
      header: "Harga/pcs",
      className: "text-right tabular-nums whitespace-nowrap",
      render: (row) => (
        <div>
          <p>{formatCurrency(row.pricePerPcs)}</p>
          <p className="text-xs text-slate-400">
            Katalog {formatCurrency(row.basePrice)}
          </p>
        </div>
      ),
    },
    {
      key: "note",
      header: "Catatan",
      render: (row) => (
        <div className="max-w-44">
          <span className="line-clamp-2 text-xs text-slate-500">{row.note || "-"}</span>
          {row.externalRef ? (
            <span className="mt-0.5 block truncate text-[10px] text-slate-400">
              Ref: {row.externalRef}
            </span>
          ) : null}
        </div>
      ),
    },
  ];

  if (canManage) {
    columns.push({
      key: "actions",
      header: "",
      className: "text-right whitespace-nowrap",
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            title="Edit penjualan"
            onClick={() => openEdit(row)}
          >
            <Pencil aria-hidden />
          </Button>
          <ConfirmDialog
            title="Hapus penjualan seller?"
            description="Rekap bonus akan dihitung ulang otomatis. Tindakan ini dicatat di audit log."
            onConfirm={() => onDelete(row)}
            trigger={
              <Button variant="ghost" size="icon-sm" title="Hapus penjualan">
                <Trash2 className="text-red-500" aria-hidden />
              </Button>
            }
          />
        </div>
      ),
    });
  }

  return (
    <>
      <DataTable
        title="Daftar Penjualan Seller"
        description="Satu baris = satu produk dalam satu sesi. Omzet adalah nilai aktual, bukan harga katalog × qty."
        rows={pageRows}
        keyOf={(row) => row.id}
        columns={columns}
        searchable={{
          placeholder: "Cari seller, produk, catatan…",
          value: query,
          onChange: (value) => {
            setQuery(value);
            setPage(1);
          },
        }}
        filters={
          <>
            <Select
              options={[
                { value: "", label: "Semua sumber" },
                ...SELLER_SALE_SOURCES.map((source) => ({
                  value: source,
                  label: SOURCE_LABEL[source],
                })),
              ]}
              value={sourceFilter}
              onChange={(event) => {
                setSourceFilter(event.target.value as "" | SellerSaleSourceValue);
                setPage(1);
              }}
              className="h-9 w-36"
              aria-label="Filter sumber penjualan"
            />
            {sellers.length > 1 ? (
              <Select
                options={[
                  { value: "", label: "Semua seller" },
                  ...sellers.map((seller) => ({
                    value: seller.id,
                    label: seller.name,
                  })),
                ]}
                value={sellerFilter}
                onChange={(event) => {
                  setSellerFilter(event.target.value);
                  setPage(1);
                }}
                className="h-9 w-44"
                aria-label="Filter seller"
              />
            ) : null}
          </>
        }
        actions={
          canManage ? (
            <Button size="sm" onClick={openCreate} disabled={!selectedPeriod}>
              <Plus aria-hidden />
              Catat Penjualan
            </Button>
          ) : null
        }
        emptyTitle="Belum ada penjualan seller"
        emptyDescription={
          selectedPeriod
            ? "Catat penjualan LIVE/VIDEO agar rekap bonus dihitung otomatis."
            : "Buat periode bonus terlebih dahulu sebelum mencatat penjualan."
        }
        footer={
          <div className="flex w-full flex-col gap-2 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Menampilkan {pageRows.length} dari {filtered.length} transaksi
              {periods.length === 0 ? " · belum ada periode bonus" : ""}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft aria-hidden />
                Sebelumnya
              </Button>
              <span className="tabular-nums">
                {safePage} / {pageCount}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={safePage >= pageCount}
                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              >
                Berikutnya
                <ChevronRight aria-hidden />
              </Button>
            </div>
          </div>
        }
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={form.id ? "Edit Penjualan Seller" : "Catat Penjualan Seller"}
        description="Penjualan ini hanya untuk rekap performa & bonus; stok tidak dikurangi."
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Batal
            </Button>
            <Button onClick={onSubmit} disabled={busy}>
              {busy ? "Menyimpan…" : "Simpan"}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Tanggal" required error={fieldErrors.date?.[0]}>
            <Input
              type="date"
              value={form.date}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, date: event.target.value }))
              }
            />
          </FormField>

          <FormField label="Seller" required error={fieldErrors.sellerId?.[0]}>
            <Select
              options={sellers.map((seller) => ({
                value: seller.id,
                label: `${seller.name} · ${seller.code}`,
              }))}
              value={form.sellerId}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, sellerId: event.target.value }))
              }
              placeholder="Pilih seller"
            />
          </FormField>

          <div className="sm:col-span-2">
            <FormField label="Sumber" required error={fieldErrors.source?.[0]}>
              <SegmentedChips
                value={form.source}
                onChange={(source) => setForm((prev) => ({ ...prev, source }))}
                options={[
                  { value: "LIVE", label: "LIVE", description: "Live streaming" },
                  { value: "VIDEO", label: "VIDEO", description: "Konten video" },
                ]}
              />
            </FormField>
          </div>

          <div className="sm:col-span-2">
            <FormField label="Produk" required error={fieldErrors.productId?.[0]}>
              <Select
                options={products.map((product) => ({
                  value: product.id,
                  label: `${product.name} · ${product.code}`,
                }))}
                value={form.productId}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, productId: event.target.value }))
                }
                placeholder="Pilih produk"
              />
            </FormField>
          </div>

          <FormField
            label="Qty"
            required
            error={fieldErrors.qty?.[0]}
            hint="Qty dalam pcs, dipisah per sumber."
          >
            <Input
              type="number"
              min={1}
              inputMode="numeric"
              value={form.qty}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, qty: event.target.value }))
              }
            />
          </FormField>

          <FormField
            label="Omzet"
            required
            error={fieldErrors.revenue?.[0]}
            hint={
              canZeroRevenue
                ? "Omzet aktual; 0 diizinkan karena Anda memiliki izin owner."
                : "Omzet aktual (harga jual × qty, boleh setelah diskon)."
            }
          >
            <CurrencyInput
              value={form.revenue}
              onChange={(revenue) => setForm((prev) => ({ ...prev, revenue }))}
            />
          </FormField>

          <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600">
            {selectedProduct ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Harga katalog: <b>{formatCurrency(selectedProduct.basePrice)}</b>
                </span>
                <span>
                  Harga aktual/pcs: <b>{formatCurrency(pricePerPcs)}</b>
                  {selectedProduct.basePrice > 0 && pricePerPcs > 0 ? (
                    <span
                      className={
                        pricePerPcs < selectedProduct.basePrice
                          ? "ml-1 text-amber-600"
                          : "ml-1 text-emerald-600"
                      }
                    >
                      ({pricePerPcs < selectedProduct.basePrice ? "di bawah" : "di atas"}{" "}
                      katalog)
                    </span>
                  ) : null}
                </span>
              </div>
            ) : (
              "Pilih produk untuk melihat perbandingan harga katalog."
            )}
          </div>

          <div className="sm:col-span-2">
            <FormField label="Catatan" error={fieldErrors.note?.[0]} hint="Opsional — sesi, nama pembeli, atau info diskon.">
              <Input
                value={form.note}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, note: event.target.value }))
                }
                placeholder="Contoh: sesi malam, repeat order"
                maxLength={255}
              />
            </FormField>
          </div>

          <div className="sm:col-span-2">
            <FormField
              label="Referensi Transaksi"
              error={fieldErrors.externalRef?.[0]}
              hint="Opsional — isi nomor order/transaksi bila data diimpor, agar omzet tidak tercatat dua kali."
            >
              <Input
                value={form.externalRef}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, externalRef: event.target.value }))
                }
                placeholder="Contoh: INV-2026-000123"
                maxLength={120}
              />
            </FormField>
          </div>
        </div>
      </Modal>
    </>
  );
}
