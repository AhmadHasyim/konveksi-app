"use client";

import { useMemo, useState, useTransition } from "react";
import { PackageCheck, Package, Scissors, Hand, ChevronDown, History, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatDate } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import { createCutting, createSewing, setorSewing } from "@/features/produksi/actions";
import { FormField } from "@/features/master/components/field";

export interface HasilItem {
  code: string;
  label: string;
  qty: number;
}

/** Mutasi stok barang jadi yang terhubung ke batch (PRODUCTION_IN/OUT). */
export interface StockMoveInfo {
  id: string;
  date: string;
  type: string;
  qty: number;
  note: string | null;
  colorName: string | null;
  sizeLabel: string | null;
}

export interface HasilRow {
  id: string;
  date: string;
  kind: "CUTTING" | "SEWING";
  stage: "SEWIST" | "BUTTONING" | null; // tahap jahit: penjahit / kancing (cutting = null)
  productId: string;
  colorId: string;
  cuttingId: string | null; // batch cutting asal (relasi cutting → penjahit → kancing)
  productCode: string;
  productName: string;
  colorName: string;
  actor: string; // nama tim (cutting) / penjahit (jahit)
  qty: number; // total pcs dari item per ukuran
  roll: number | null; // cutting
  surplus: number | null; // cutting — "lebih size S"
  setorQty: number | null; // jahit — jumlah pcs disetor
  setorDate: string | null; // jahit — tanggal setor
  setorNote: string | null; // jahit — keterangan saat setor
  suratJalan: string | null; // jahit — no. surat jalan
  note: string | null;
  items: HasilItem[]; // rincian qty per ukuran
  stockMoves?: StockMoveInfo[]; // produksi berulang → mutasi stok tercatat
}

export interface CuttingOption {
  id: string;
  productId: string;
  colorId: string;
  date: string;
  teamName: string;
  colorName: string;
  qty: number;
}

export interface FabricStockOption {
  colorId: string;
  qty: number;
  fabricCode: string;
  fabricName: string;
  unit: string;
}

export interface OpsData {
  teams: { id: string; name: string }[];
  employees: { id: string; name: string }[];
  products: { id: string; code: string; name: string }[];
  cuttings: CuttingOption[];
  productSizes: { productId: string; sizeId: string; code: string; label: string; sortOrder: number }[];
  colors: { id: string; name: string }[];
  fabricStocks: FabricStockOption[];
}

type KindFilter = "all" | "CUTTING" | "SEWIST" | "BUTTONING";
type Mode = "cutting" | "sewing" | "setor" | null;
type ChipTone = keyof typeof CHIP_TONE;

interface BatchGroup {
  key: string;
  cutting: HasilRow | null;
  sewist: HasilRow[];
  buttoning: HasilRow[];
}

const TABS: { key: KindFilter; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "CUTTING", label: "Cutting" },
  { key: "SEWIST", label: "Penjahit" },
  { key: "BUTTONING", label: "Kancing" },
];

const today = () => new Date().toISOString().slice(0, 10);

const CHIP_TONE = {
  cutting: "bg-teal-50 text-teal-700 ring-teal-100",
  sewist: "bg-blue-50 text-blue-700 ring-blue-100",
  buttoning: "bg-amber-50 text-amber-700 ring-amber-100",
  remaining: "bg-amber-50 text-amber-700 ring-amber-200",
} as const;

function sizeMap(items: HasilItem[]) {
  const map = new Map<string, HasilItem>();
  for (const it of items) {
    const cur = map.get(it.code);
    if (cur) cur.qty += it.qty;
    else map.set(it.code, { ...it });
  }
  return map;
}

/** Sisa potongan = qty cutting − total yang sudah diambil penjahit (per ukuran). */
function remainingOf(group: BatchGroup): HasilItem[] {
  if (!group.cutting) return [];
  const remaining = sizeMap(group.cutting.items);
  for (const row of group.sewist) {
    for (const it of row.items) {
      const cur = remaining.get(it.code);
      if (cur) cur.qty = Math.max(0, cur.qty - it.qty);
    }
  }
  return group.cutting.items.map((it) => ({ ...it, qty: remaining.get(it.code)?.qty ?? 0 }));
}

function groupDate(group: BatchGroup): string {
  return group.cutting?.date ?? group.sewist[0]?.date ?? group.buttoning[0]?.date ?? "";
}

/** Rincian qty per ukuran sebagai chip kecil (mis. S 100 · M 150). */
function SizeChips({ items, tone, emptyText }: { items: HasilItem[]; tone: ChipTone; emptyText?: string }) {
  if (items.length === 0) return <span className="text-xs text-slate-400">{emptyText ?? "Tanpa rincian ukuran"}</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((it) => (
        <span
          key={it.code}
          className={cn(
            "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
            CHIP_TONE[tone],
          )}
        >
          <span className="font-semibold">{it.code}</span>
          <span className="tabular-nums">{it.qty}</span>
        </span>
      ))}
    </div>
  );
}

/** Kartu satu pengambilan (penjahit / kancing) + status setoran & selisih. */
function GrantCard({
  row,
  tone,
  onSetor,
}: {
  row: HasilRow;
  tone: ChipTone;
  onSetor?: (row: HasilRow) => void;
}) {
  const selisih = row.setorQty === null ? null : row.qty - row.setorQty;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-medium text-slate-800">{formatDate(row.date)}</span>
          <span className="text-slate-600">{row.actor}</span>
          {row.suratJalan ? <span className="font-mono text-xs text-slate-500">SJ {row.suratJalan}</span> : null}
        </div>
        <div className="flex items-center gap-2">
          <span className="font-semibold tabular-nums text-slate-800">{row.qty} pcs</span>
          {row.setorQty === null && onSetor ? (
            <Button size="sm" className="h-7 px-2 text-xs" onClick={() => onSetor(row)}>
              <PackageCheck className="size-3" /> Setor
            </Button>
          ) : null}
        </div>
      </div>
      <div className="mt-2">
        <SizeChips items={row.items} tone={tone} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
        {selisih === null ? (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-700">Belum disetor</span>
        ) : (
          <>
            <span>
              Disetor: <strong className="text-slate-700">{row.setorQty} pcs</strong>
            </span>
            {row.setorDate ? <span>· {formatDate(row.setorDate)}</span> : null}
            <span>
              Selisih:{" "}
              <strong className={cn(selisih > 0 ? "text-amber-600" : selisih < 0 ? "text-emerald-600" : "text-slate-500")}>
                {selisih > 0 ? `+${selisih}` : selisih}
              </strong>
            </span>
          </>
        )}
        {row.note ? <span>· {row.note}</span> : null}
        {row.setorNote ? (
          <span className="text-slate-500">
            · Setor: <strong className="font-medium text-slate-600">{row.setorNote}</strong>
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** Satu batch cutting + pengambilan penjahit/kancing yang terhubung. */
function BatchCard({
  group,
  open,
  kind,
  from,
  to,
  onToggle,
  onSetor,
  onDetail,
}: {
  group: BatchGroup;
  open: boolean;
  kind: KindFilter;
  from: string;
  to: string;
  onToggle: () => void;
  onSetor: (row: HasilRow) => void;
  onDetail: () => void;
}) {
  const base = group.cutting ?? group.sewist[0] ?? group.buttoning[0];
  if (!base) return null;

  const cutting = group.cutting;
  const remaining = remainingOf(group);
  const remainingQty = remaining.reduce((s, i) => s + i.qty, 0);
  const takenQty = group.sewist.reduce((s, r) => s + r.qty, 0);
  const inRange = (date: string) => (!from || date.slice(0, 10) >= from) && (!to || date.slice(0, 10) <= to);
  const sewist = kind === "BUTTONING" ? [] : group.sewist.filter((r) => inRange(r.date));
  const buttoning = kind === "SEWIST" ? [] : group.buttoning.filter((r) => inRange(r.date));

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-card">
      <div className="flex flex-col gap-3 bg-slate-50/60 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-teal-100 text-teal-700">
            <Scissors className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono text-xs font-semibold text-teal-700">{base.productCode}</span>
              <span className="font-semibold text-slate-900">{base.productName}</span>
              <span className="text-slate-300">•</span>
              <span className="text-sm text-slate-600">{base.colorName}</span>
              {cutting ? null : <StatusBadge tone="warning">Tanpa batch</StatusBadge>}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>{formatDate(cutting?.date ?? base.date)}</span>
              {cutting ? (
                <>
                  <span>
                    Tim: <strong className="font-medium text-slate-700">{cutting.actor}</strong>
                  </span>
                  <span>Roll: {cutting.roll ?? 0}</span>
                  {cutting.surplus ? <span>Lebih: {cutting.surplus}</span> : null}
                </>
              ) : (
                <span className="text-amber-600">Pengambilan lama belum terhubung ke batch cutting</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 self-end sm:self-auto">
          <div className="text-right text-xs">
            {cutting ? (
              <>
                <div className="text-slate-500">
                  Cutting <strong className="text-slate-800">{cutting.qty} pcs</strong>
                </div>
                <div className={cn("font-medium", remainingQty > 0 ? "text-amber-600" : "text-emerald-600")}>
                  Sisa {remainingQty} pcs
                </div>
                <div className="text-slate-400">Diambil penjahit {takenQty} pcs</div>
              </>
            ) : (
              <div className="text-slate-500">{base.qty} pcs</div>
            )}
          </div>
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-label={open ? "Tutup rincian batch" : "Buka rincian batch"}
            className="flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700"
          >
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
          </button>
        </div>
      </div>

      {open ? (
        <div className="space-y-4 border-t border-slate-200 p-3 sm:p-4">
          {cutting ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-teal-100 bg-teal-50/40 p-3">
                <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-teal-700 uppercase">
                  Potongan cutting
                </div>
                <SizeChips items={cutting.items} tone="cutting" />
              </div>
              <div
                className={cn(
                  "rounded-lg border p-3",
                  remainingQty > 0 ? "border-amber-100 bg-amber-50/40" : "border-emerald-100 bg-emerald-50/40",
                )}
              >
                <div
                  className={cn(
                    "mb-1.5 text-[11px] font-semibold tracking-wide uppercase",
                    remainingQty > 0 ? "text-amber-700" : "text-emerald-700",
                  )}
                >
                  Sisa belum diambil penjahit
                </div>
                <SizeChips
                  items={remaining.filter((i) => i.qty > 0)}
                  tone={remainingQty > 0 ? "remaining" : "cutting"}
                  emptyText="Semua potongan sudah diambil penjahit"
                />
              </div>
            </div>
          ) : null}

          {kind !== "CUTTING" ? (
            <>
              {kind !== "BUTTONING" ? (
                <section className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                      <Hand className="size-3.5" aria-hidden />
                    </span>
                    <h4 className="text-sm font-semibold text-slate-800">Penjahit</h4>
                    <span className="text-xs text-slate-400">· {sewist.length} pengambilan</span>
                  </div>
                  {sewist.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-400">
                      {group.sewist.length === 0
                        ? "Belum ada pengambilan penjahit."
                        : "Tidak ada pengambilan pada rentang tanggal ini."}
                    </p>
                  ) : (
                    <div className="space-y-2 border-l-2 border-blue-100 pl-3">
                      {sewist.map((r) => (
                        <GrantCard key={r.id} row={r} tone="sewist" onSetor={onSetor} />
                      ))}
                    </div>
                  )}
                </section>
              ) : null}

              {kind !== "SEWIST" ? (
                <section className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                      <History className="size-3.5" aria-hidden />
                    </span>
                    <h4 className="text-sm font-semibold text-slate-800">Kancing</h4>
                    <span className="text-xs text-slate-400">· {buttoning.length} pengambilan</span>
                  </div>
                  {buttoning.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-400">
                      {group.buttoning.length === 0
                        ? "Belum ada pengambilan kancing."
                        : "Tidak ada pengambilan pada rentang tanggal ini."}
                    </p>
                  ) : (
                    <div className="space-y-2 border-l-2 border-amber-100 pl-3">
                      {buttoning.map((r) => (
                        <GrantCard key={r.id} row={r} tone="buttoning" onSetor={onSetor} />
                      ))}
                    </div>
                  )}
                </section>
              ) : null}
            </>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
            {cutting?.note ? (
              <p className="text-xs text-slate-500">Catatan cutting: {cutting.note}</p>
            ) : (
              <span />
            )}
            <Button variant="ghost" size="sm" onClick={onDetail}>
              <History className="size-3.5" /> Detail batch
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function HasilView({ rows, ops }: { rows: HasilRow[]; ops: OpsData }) {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [mode, setMode] = useState<Mode>(null);
  const [detail, setDetail] = useState<HasilRow | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  // Form bersama untuk cutting & pengambilan (ukuran diisi terpisah per mode).
  const [f, setF] = useState({
    date: today(),
    stage: "SEWIST" as "SEWIST" | "BUTTONING",
    teamId: "",
    productId: "",
    colorId: "",
    sewistId: "",
    cuttingId: "",
    suratJalan: "",
    roll: "0",
    surplus: "0",
    note: "",
  });
  const [items, setItems] = useState<Record<string, string>>({});
  const [setor, setSetor] = useState({ id: "", given: 0, setorQty: "", setorDate: today(), setorNote: "" });

  /** Stok bahan untuk warna yang dipilih (guard cutting: bahan harus ada). */
  const colorStocks = useMemo(
    () => (f.colorId ? ops.fabricStocks.filter((s) => s.colorId === f.colorId) : []),
    [ops.fabricStocks, f.colorId],
  );
  const colorStockQty = colorStocks.reduce((s, x) => s + x.qty, 0);
  const selectedColorName = ops.colors.find((c) => c.id === f.colorId)?.name ?? "";
  const cuttingNoStock = mode === "cutting" && f.colorId !== "" && colorStockQty <= 0;

  /** Sisa potongan per batch & per kode ukuran (cutting − pengambilan penjahit). */
  const remainingByCutting = useMemo(() => {
    const map = new Map<string, Map<string, number>>();
    for (const r of rows) {
      if (r.kind !== "CUTTING" || !r.cuttingId) continue;
      const sizes = new Map<string, number>();
      for (const it of r.items) sizes.set(it.code, (sizes.get(it.code) ?? 0) + it.qty);
      map.set(r.cuttingId, sizes);
    }
    for (const r of rows) {
      if (r.kind !== "SEWING" || r.stage !== "SEWIST" || !r.cuttingId) continue;
      const sizes = map.get(r.cuttingId);
      if (!sizes) continue;
      for (const it of r.items) sizes.set(it.code, Math.max(0, (sizes.get(it.code) ?? 0) - it.qty));
    }
    return map;
  }, [rows]);

  const remainingTotal = (cuttingId: string) => {
    const sizes = remainingByCutting.get(cuttingId);
    return sizes ? [...sizes.values()].reduce((a, b) => a + b, 0) : 0;
  };

  const groups = useMemo(() => {
    const map = new Map<string, BatchGroup>();
    const ensure = (key: string) => {
      let group = map.get(key);
      if (!group) {
        group = { key, cutting: null, sewist: [], buttoning: [] };
        map.set(key, group);
      }
      return group;
    };

    for (const r of rows) {
      if (r.kind === "CUTTING") ensure(r.cuttingId ?? r.id).cutting = r;
    }
    for (const r of rows) {
      if (r.kind !== "SEWING") continue;
      const group = ensure(r.cuttingId ?? `LEGACY|${r.productId}|${r.colorId}`);
      if (r.stage === "BUTTONING") group.buttoning.push(r);
      else group.sewist.push(r);
    }

    for (const group of map.values()) {
      group.sewist.sort((a, b) => b.date.localeCompare(a.date));
      group.buttoning.sort((a, b) => b.date.localeCompare(a.date));
    }

    return [...map.values()].sort((a, b) => groupDate(b).localeCompare(groupDate(a)));
  }, [rows]);

  const shownGroups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const inRange = (date: string) => (!from || date.slice(0, 10) >= from) && (!to || date.slice(0, 10) <= to);

    return groups.filter((group) => {
      const all = [group.cutting, ...group.sewist, ...group.buttoning].filter(Boolean) as HasilRow[];
      const matches =
        !needle ||
        all.some((r) =>
          `${r.productName} ${r.productCode} ${r.colorName} ${r.actor} ${r.note ?? ""}`
            .toLowerCase()
            .includes(needle),
        );
      if (!matches) return false;

      if (kind === "CUTTING") return !!group.cutting && inRange(group.cutting.date);
      if (kind === "SEWIST") return group.sewist.some((r) => inRange(r.date));
      if (kind === "BUTTONING") return group.buttoning.some((r) => inRange(r.date));
      return (
        (group.cutting ? inRange(group.cutting.date) : false) ||
        group.sewist.some((r) => inRange(r.date)) ||
        group.buttoning.some((r) => inRange(r.date))
      );
    });
  }, [groups, q, kind, from, to]);

  const summary = useMemo(() => {
    let batches = 0;
    let sewist = 0;
    let buttoning = 0;
    let remaining = 0;
    for (const group of shownGroups) {
      if (group.cutting) batches += 1;
      sewist += group.sewist.length;
      buttoning += group.buttoning.length;
      remaining += remainingOf(group).reduce((s, i) => s + i.qty, 0);
    }
    return { batches, sewist, buttoning, remaining };
  }, [shownGroups]);

  const sizesForProduct = useMemo(
    () =>
      ops.productSizes
        .filter((s) => s.productId === f.productId)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [ops.productSizes, f.productId],
  );

  // Batch cutting yang cocok produk + warna. Untuk penjahit, hanya yang masih bersisa.
  const cuttingsForProduct = useMemo(() => {
    const list = ops.cuttings
      .filter((c) => c.productId === f.productId && c.colorId === f.colorId)
      .sort((a, b) => a.date.localeCompare(b.date));
    if (f.stage === "BUTTONING") return list;
    return list.filter((c) => {
      const sizes = remainingByCutting.get(c.id);
      return !sizes || [...sizes.values()].some((qty) => qty > 0);
    });
  }, [ops.cuttings, f.productId, f.colorId, f.stage, remainingByCutting]);

  const selectedRemaining = useMemo(
    () => (f.stage === "SEWIST" && f.cuttingId ? remainingByCutting.get(f.cuttingId) ?? null : null),
    [f.stage, f.cuttingId, remainingByCutting],
  );

  // Histori relasi: satu batch cutting → pengambilan penjahit & kancing.
  const history = useMemo(() => {
    const empty = { cutting: null as HasilRow | null, sewist: [] as HasilRow[], buttoning: [] as HasilRow[] };
    if (!detail) return empty;
    // Fallback produk + warna — untuk data lama yang belum punya relasi cuttingId.
    const byProductColor = {
      cutting: detail.kind === "CUTTING" ? detail : null,
      sewist: rows.filter((r) => r.kind === "SEWING" && r.stage === "SEWIST" && r.productId === detail.productId && r.colorId === detail.colorId),
      buttoning: rows.filter((r) => r.kind === "SEWING" && r.stage === "BUTTONING" && r.productId === detail.productId && r.colorId === detail.colorId),
    };
    if (!detail.cuttingId) return byProductColor;
    const exact = {
      cutting: rows.find((r) => r.kind === "CUTTING" && r.cuttingId === detail.cuttingId) ?? byProductColor.cutting,
      sewist: rows.filter((r) => r.kind === "SEWING" && r.cuttingId === detail.cuttingId && r.stage === "SEWIST"),
      buttoning: rows.filter((r) => r.kind === "SEWING" && r.cuttingId === detail.cuttingId && r.stage === "BUTTONING"),
    };
    // Batch ini belum punya pengambilan terhubung → tampilkan data lama sedianya.
    if (exact.sewist.length + exact.buttoning.length === 0) return byProductColor;
    return exact;
  }, [detail, rows]);

  const reset = () => {
    setFieldErrors({});
    setF({ date: today(), stage: "SEWIST", teamId: "", productId: "", colorId: "", sewistId: "", cuttingId: "", suratJalan: "", roll: "0", surplus: "0", note: "" });
    setItems({});
    setSetor({ id: "", given: 0, setorQty: "", setorDate: today(), setorNote: "" });
  };
  const open = (m: Exclude<Mode, null>) => {
    reset();
    setMode(m);
  };

  const toggleGroup = (key: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const startSetor = (row: HasilRow) => {
    reset();
    setSetor({ id: row.id.replace(/^S-/, ""), given: row.qty, setorQty: String(row.qty), setorDate: today(), setorNote: "" });
    setMode("setor");
  };

  const buildItems = () =>
    Object.entries(items)
      .map(([sizeId, v]) => ({ sizeId, qty: Number(v) || 0 }))
      .filter((i) => i.qty > 0);

  const submitCutting = () =>
    startTransition(async () => {
      if (f.colorId && colorStockQty <= 0) {
        toast.error("Stok bahan warna ini kosong. Catat stok masuk bahan dulu.");
        return;
      }
      const res = await createCutting({
        date: f.date,
        teamId: f.teamId,
        productId: f.productId,
        colorId: f.colorId,
        roll: Number(f.roll) || 0,
        surplus: Number(f.surplus) || 0,
        note: f.note,
        items: buildItems(),
      });
      if (res.success) {
        toast.success(res.message ?? "Tersimpan.");
        setMode(null);
        reset();
      } else {
        setFieldErrors(res.fieldErrors ?? {});
        toast.error(res.message);
      }
    });

  const submitSewing = () =>
    startTransition(async () => {
      if (f.stage === "SEWIST" && selectedRemaining) {
        const over = buildItems().some((it) => {
          const code = sizesForProduct.find((s) => s.sizeId === it.sizeId)?.code ?? "";
          return it.qty > (selectedRemaining.get(code) ?? 0);
        });
        if (over) {
          toast.error("Qty melebihi sisa potongan. Periksa angka yang ditandai merah.");
          return;
        }
      }
      const res = await createSewing({
        date: f.date,
        stage: f.stage,
        productId: f.productId,
        colorId: f.colorId,
        sewistId: f.sewistId,
        cuttingId: f.cuttingId,
        suratJalan: f.suratJalan,
        note: f.note,
        items: buildItems(),
      });
      if (res.success) {
        toast.success(res.message ?? "Tersimpan.");
        setMode(null);
        reset();
      } else {
        setFieldErrors(res.fieldErrors ?? {});
        toast.error(res.message);
      }
    });

  const submitSetor = () =>
    startTransition(async () => {
      const res = await setorSewing({
        id: setor.id,
        setorQty: Number(setor.setorQty) || 0,
        setorDate: setor.setorDate,
        setorNote: setor.setorNote,
      });
      if (res.success) {
        toast.success(res.message ?? "Tersimpan.");
        setMode(null);
        reset();
      } else {
        setFieldErrors(res.fieldErrors ?? {});
        toast.error(res.message);
      }
    });

  return (
    <>
      <Card className="overflow-hidden rounded-xl py-0">
        <CardHeader className="flex flex-col gap-4 p-5 pb-0 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base font-semibold text-foreground">Hasil Produksi</CardTitle>
            <CardDescription>
              Setiap batch cutting menampilkan potongan, sisa yang belum diambil penjahit, lalu pengambilan penjahit &
              kancing yang terhubung.
            </CardDescription>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => open("cutting")} disabled={pending}>
              <Scissors className="size-4" /> Catat Cutting
            </Button>
            <Button size="sm" onClick={() => open("sewing")} disabled={pending}>
              <Hand className="size-4" /> Catat Pengambilan
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 p-5">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-xs">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden
              />
              <Input
                type="search"
                placeholder="Cari produk / warna / tim / penjahit…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="rounded-lg border-border bg-card pr-3 pl-9"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setKind(t.key)}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                      kind === t.key ? "bg-white text-teal-700 shadow-sm" : "text-slate-500 hover:text-slate-700",
                    )}
                  >
                    {t.label}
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
            </div>
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
            <span>
              <strong className="text-slate-700">{summary.batches}</strong> batch cutting
            </span>
            <span>
              <strong className="text-slate-700">{summary.sewist}</strong> pengambilan penjahit
            </span>
            <span>
              <strong className="text-slate-700">{summary.buttoning}</strong> pengambilan kancing
            </span>
            <span>
              Sisa potongan:{" "}
              <strong className={summary.remaining > 0 ? "text-amber-600" : "text-emerald-600"}>
                {summary.remaining} pcs
              </strong>
            </span>
          </div>

          {shownGroups.length === 0 ? (
            <EmptyState
              title="Belum ada hasil produksi"
              description="Catat cutting atau pengambilan penjahit lewat tombol di kanan atas."
            />
          ) : (
            <div className="space-y-3">
              {shownGroups.map((group) => (
                <BatchCard
                  key={group.key}
                  group={group}
                  open={!collapsed.has(group.key)}
                  kind={kind}
                  from={from}
                  to={to}
                  onToggle={() => toggleGroup(group.key)}
                  onSetor={startSetor}
                  onDetail={() => setDetail(group.cutting ?? group.sewist[0] ?? group.buttoning[0] ?? null)}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Cutting / Pengambilan — bentuk sama, beda aktor + field tambahan */}
      <Modal
        open={mode === "cutting" || mode === "sewing"}
        onClose={() => setMode(null)}
        title={mode === "cutting" ? "Catat Cutting" : "Catat Pengambilan Barang"}
        description={
          mode === "cutting"
            ? "Potongan per ukuran — bahan sudah keluar lewat Pengeluaran Bahan."
            : f.stage === "BUTTONING"
              ? "Tahap kancing: barang keluar gudang saat diambil, masuk lagi saat disetor."
              : "Tahap penjahit: ambil dari sisa potongan batch — sisa per ukuran tampil otomatis."
        }
      >
        <div className="space-y-3">
          {/* Tahap — penjahit & kancing dicatat terpisah */}
          {mode === "sewing" && (
            <FormField
              label="Tahap"
              required
              hint={
                f.stage === "BUTTONING"
                  ? "Barang diambil dari gudang — stok keluar otomatis; masuk lagi saat disetor."
                  : "Barang diambil dari sisa potongan cutting — stok naik saat disetor."
              }
            >
              <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { v: "SEWIST", label: "Penjahit" },
                    { v: "BUTTONING", label: "Kancing" },
                  ] as const
                ).map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    onClick={() => setF({ ...f, stage: o.v, sewistId: "", cuttingId: "" })}
                    className={cn(
                      "flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                      f.stage === o.v ? "bg-white text-teal-700 shadow-sm" : "text-slate-500 hover:text-slate-700",
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </FormField>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Tanggal" required>
              <Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            </FormField>
            {mode === "cutting" ? (
              <FormField label="Tim Cutting" required error={fieldErrors.teamId?.[0]}>
                <Select
                  value={f.teamId}
                  onChange={(e) => setF({ ...f, teamId: e.target.value })}
                  placeholder="Pilih tim"
                  options={ops.teams.map((t) => ({ value: t.id, label: t.name }))}
                />
              </FormField>
            ) : (
              <FormField
                label={f.stage === "BUTTONING" ? "Karyawan Kancing" : "Penjahit"}
                required
                error={fieldErrors.sewistId?.[0]}
              >
                <Select
                  value={f.sewistId}
                  onChange={(e) => setF({ ...f, sewistId: e.target.value })}
                  placeholder="Pilih karyawan"
                  options={ops.employees.map((t) => ({ value: t.id, label: t.name }))}
                />
              </FormField>
            )}
            <FormField label="Produk" required error={fieldErrors.productId?.[0]}>
              <Select
                value={f.productId}
                onChange={(e) => {
                  setF({ ...f, productId: e.target.value, cuttingId: "" });
                  setItems({});
                }}
                placeholder="Pilih produk"
                options={ops.products.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))}
              />
            </FormField>
            <FormField label="Warna" required error={fieldErrors.colorId?.[0]}>
              <Select
                value={f.colorId}
                onChange={(e) => setF({ ...f, colorId: e.target.value, cuttingId: "" })}
                placeholder="Pilih warna"
                options={ops.colors.map((c) => ({ value: c.id, label: c.name }))}
              />
            </FormField>
            {mode === "cutting" ? (
              <>
                <FormField label="Roll kain dipakai">
                  <Input type="number" min={0} value={f.roll} onChange={(e) => setF({ ...f, roll: e.target.value })} />
                </FormField>
                <FormField label="Sisa / lebih (pcs)" hint="Mis. lebih size S">
                  <Input type="number" min={0} value={f.surplus} onChange={(e) => setF({ ...f, surplus: e.target.value })} />
                </FormField>
              </>
            ) : (
              <>
                <FormField
                  label="Batch Cutting"
                  required
                  error={fieldErrors.cuttingId?.[0]}
                  hint={
                    !f.productId || !f.colorId
                      ? "Pilih produk & warna dulu."
                      : cuttingsForProduct.length === 0
                        ? f.stage === "SEWIST"
                          ? "Tidak ada batch dengan sisa potongan untuk produk & warna ini."
                          : "Belum ada cutting untuk produk & warna ini — catat cutting dulu."
                        : f.stage === "SEWIST"
                          ? "Pilih batch — sisa per ukuran muncul di bawah."
                          : "Pengambilan kancing mengurangi stok gudang barang jadi."
                  }
                >
                  <Select
                    value={f.cuttingId}
                    onChange={(e) => setF({ ...f, cuttingId: e.target.value })}
                    placeholder="Pilih batch cutting"
                    options={cuttingsForProduct.map((c) => ({
                      value: c.id,
                      label: `${formatDate(c.date)} · ${c.teamName} · sisa ${remainingTotal(c.id)}/${c.qty} pcs`,
                    }))}
                  />
                </FormField>
                <FormField label="No. Surat Jalan" hint="Opsional">
                  <Input value={f.suratJalan} onChange={(e) => setF({ ...f, suratJalan: e.target.value })} placeholder="SJ-…" />
                </FormField>
              </>
            )}
          </div>

          {mode === "cutting" && f.colorId ? (
            <div
              className={cn(
                "rounded-lg border px-3 py-2",
                colorStockQty > 0 ? "border-emerald-100 bg-emerald-50/60" : "border-red-200 bg-red-50/70",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className={cn(
                    "text-[11px] font-semibold tracking-wide uppercase",
                    colorStockQty > 0 ? "text-emerald-800" : "text-red-700",
                  )}
                >
                  Stok bahan warna {selectedColorName}
                </div>
                <span
                  className={cn(
                    "text-xs font-semibold",
                    colorStockQty > 0 ? "text-emerald-700" : "text-red-700",
                  )}
                >
                  {colorStockQty > 0 ? "Tersedia" : "Kosong"}
                </span>
              </div>
              {colorStockQty > 0 ? (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {colorStocks.map((s) => (
                    <span
                      key={s.fabricCode}
                      className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-xs text-emerald-800 ring-1 ring-emerald-200 ring-inset"
                    >
                      <span className="font-semibold">{s.fabricName}</span>
                      <span className="tabular-nums">
                        {s.qty} {s.unit.toLowerCase()}
                      </span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-xs text-red-700">
                  Stok bahan warna ini kosong. Catat <span className="font-semibold">Stok Masuk Bahan</span> dulu —
                  cutting tidak bisa disimpan.
                </p>
              )}
            </div>
          ) : null}

          <FormField
            label="Qty per ukuran (pcs)"
            required
            error={fieldErrors.items?.[0]}
            hint={!f.productId ? "Pilih produk dulu — daftar ukuran mengikuti produk." : undefined}
          >
            {f.productId ? (
              sizesForProduct.length === 0 ? (
                <p className="text-sm text-amber-600">Produk ini belum punya daftar ukuran — lengkapi di Master → Produk.</p>
              ) : (
                <div className="space-y-2">
                  {selectedRemaining ? (
                    <div className="rounded-lg border border-amber-100 bg-amber-50/50 px-3 py-2">
                      <div className="text-[11px] font-semibold tracking-wide text-amber-800 uppercase">
                        Sisa potongan batch ini
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {sizesForProduct.map((s) => {
                          const rem = selectedRemaining.get(s.code) ?? 0;
                          return (
                            <span
                              key={s.sizeId}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                                rem > 0
                                  ? "bg-white text-amber-700 ring-amber-200"
                                  : "bg-slate-100 text-slate-400 ring-slate-200",
                              )}
                            >
                              <span className="font-semibold">{s.code}</span>
                              <span className="tabular-nums">{rem}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {sizesForProduct.map((s) => {
                      const rem =
                        f.stage === "SEWIST" && selectedRemaining
                          ? selectedRemaining.get(s.code) ?? 0
                          : undefined;
                      const over = rem !== undefined && (Number(items[s.sizeId]) || 0) > rem;
                      return (
                        <label key={s.sizeId} className="flex flex-col items-center gap-1 text-xs font-medium text-slate-600">
                          <span className="flex flex-col items-center leading-tight">
                            <span>{s.code}</span>
                            {rem !== undefined ? (
                              <span className={cn("text-[10px] font-normal", rem > 0 ? "text-slate-400" : "text-red-500")}>
                                sisa {rem}
                              </span>
                            ) : null}
                          </span>
                          <Input
                            type="number"
                            min={0}
                            max={rem}
                            inputMode="numeric"
                            disabled={rem === 0}
                            className={cn(
                              "text-center",
                              over && "border-red-400 focus:border-red-400 focus:ring-red-100",
                              rem === 0 && "bg-slate-50",
                            )}
                            value={items[s.sizeId] ?? ""}
                            placeholder="0"
                            onChange={(e) => setItems({ ...items, [s.sizeId]: e.target.value })}
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              )
            ) : null}
          </FormField>

          <FormField label="Catatan" hint="Opsional">
            <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Mis. batch SO-123" />
          </FormField>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setMode(null)}>
              Batal
            </Button>
            <Button
              type="button"
              onClick={mode === "cutting" ? submitCutting : submitSewing}
              disabled={pending || cuttingNoStock}
              title={cuttingNoStock ? "Stok bahan warna ini kosong" : undefined}
            >
              {pending ? "Menyimpan…" : "Simpan"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Setor — selisih dihitung otomatis, stok naik */}
      <Modal
        open={mode === "setor"}
        onClose={() => setMode(null)}
        title="Setor Pengembalian"
        description="Selisih = diberikan − disetor, dihitung otomatis. Stok barang jadi naik sesuai disetor."
      >
        <div className="space-y-3">
          <div className="rounded-lg border border-teal-100 bg-teal-50 px-3 py-2 text-sm text-teal-800">
            Diberikan: <strong>{setor.given} pcs</strong>
            {Number(setor.setorQty || 0) < setor.given && (
              <>
                {" · "}Selisih: <strong className="text-amber-600">{setor.given - (Number(setor.setorQty) || 0)} pcs</strong>
              </>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Jumlah disetor (pcs)" required error={fieldErrors.setorQty?.[0]}>
              <Input
                type="number"
                min={0}
                max={setor.given}
                value={setor.setorQty}
                onChange={(e) => setSetor({ ...setor, setorQty: e.target.value })}
              />
            </FormField>
            <FormField label="Tanggal setor" required error={fieldErrors.setorDate?.[0]}>
              <Input type="date" value={setor.setorDate} onChange={(e) => setSetor({ ...setor, setorDate: e.target.value })} />
            </FormField>
            <FormField
              label="Keterangan setor"
              hint="Opsional — mis. rincian reject/rusak atau catatan lain."
              className="sm:col-span-2"
            >
              <Input
                value={setor.setorNote}
                onChange={(e) => setSetor({ ...setor, setorNote: e.target.value })}
                placeholder="Mis. 3 reject, 1 rusak"
                maxLength={255}
              />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setMode(null)}>
              Batal
            </Button>
            <Button type="button" onClick={submitSetor} disabled={pending}>
              {pending ? "Menyimpan…" : "Simpan Setor"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Histori — relasi satu batch cutting → penjahit → kancing */}
      <Modal
        open={detail !== null}
        onClose={() => setDetail(null)}
        title="Histori Produksi"
        description={detail ? `${detail.productCode} · ${detail.productName} · ${detail.colorName}` : undefined}
        className="max-w-2xl"
      >
        {detail ? (
          <div className="space-y-5">
            <section className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-teal-100 text-teal-700">
                  <Scissors className="size-3.5" aria-hidden />
                </span>
                <h3 className="text-sm font-semibold text-slate-800">Cutting</h3>
                <span className="text-xs text-slate-400">· asal potongan</span>
              </div>
              {history.cutting ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600">
                      <span className="font-medium text-slate-800">{formatDate(history.cutting.date)}</span>
                      <span>
                        Tim: <strong className="font-medium text-slate-700">{history.cutting.actor}</strong>
                      </span>
                      <span>Roll: {history.cutting.roll}</span>
                      <span>Lebih: {history.cutting.surplus}</span>
                    </div>
                    <span className="font-semibold tabular-nums text-slate-800">{history.cutting.qty} pcs</span>
                  </div>
                  <div className="mt-2">
                    <SizeChips items={history.cutting.items} tone="cutting" />
                  </div>
                  {history.cutting.note ? (
                    <p className="mt-2 text-xs text-slate-500">Catatan: {history.cutting.note}</p>
                  ) : null}
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-400">
                  Data cutting tidak ditemukan (pengambilan lama belum terhubung ke batch).
                </p>
              )}
            </section>

            <section className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                  <Hand className="size-3.5" aria-hidden />
                </span>
                <h3 className="text-sm font-semibold text-slate-800">Penjahit</h3>
                <span className="text-xs text-slate-400">· {history.sewist.length} pengambilan</span>
              </div>
              {history.sewist.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-400">
                  Belum ada pengambilan penjahit untuk batch ini.
                </p>
              ) : (
                <div className="space-y-2">
                  {history.sewist.map((r) => (
                    <GrantCard key={r.id} row={r} tone="sewist" />
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                  <History className="size-3.5" aria-hidden />
                </span>
                <h3 className="text-sm font-semibold text-slate-800">Kancing</h3>
                <span className="text-xs text-slate-400">· {history.buttoning.length} pengambilan</span>
              </div>
              {history.buttoning.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-400">
                  Belum ada pengambilan kancing untuk batch ini.
                </p>
              ) : (
                <div className="space-y-2">
                  {history.buttoning.map((r) => (
                    <GrantCard key={r.id} row={r} tone="buttoning" />
                  ))}
                </div>
              )}
            </section>

            {detail.stockMoves && detail.stockMoves.length > 0 ? (
              <section className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <Package className="size-3.5" aria-hidden />
                  </span>
                  <h3 className="text-sm font-semibold text-slate-800">Mutasi Stok</h3>
                  <span className="text-xs text-slate-400">· efek batch ini ke gudang</span>
                </div>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {detail.stockMoves.map((m) => {
                    const isIn = m.type === "PRODUCTION_IN";
                    return (
                      <div key={m.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                        <div className="min-w-0">
                          <span className="block text-xs text-slate-500">{formatDate(m.date)}</span>
                          <span className="block truncate text-slate-700">
                            {[m.colorName, m.sizeLabel].filter(Boolean).join(" · ") || "—"}
                          </span>
                          {m.note ? <span className="block truncate text-[11px] text-slate-400">{m.note}</span> : null}
                        </div>
                        <span className={`shrink-0 font-semibold tabular-nums ${isIn ? "text-emerald-700" : "text-red-600"}`}>
                          {isIn ? "+" : "−"}
                          {m.qty} pcs
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
