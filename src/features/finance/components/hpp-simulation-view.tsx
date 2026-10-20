"use client";

import { useMemo, useState } from "react";
import { Calculator, Percent, Tag, TrendingUp } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FormField } from "@/features/master/components/field";
import { suggestedPrice } from "@/features/finance/hpp-shared";
import { formatCurrency } from "@/lib/utils/format";

export interface HppSimulationProduct {
  id: string;
  code: string;
  name: string;
  basePrice: number;
  hpp: number | null;
}

const MARGIN_PRESETS = [20, 30, 40, 50];

export function HppSimulationView({ products }: { products: HppSimulationProduct[] }) {
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [marginPct, setMarginPct] = useState(30);
  const [rounding, setRounding] = useState(1000);

  const product = useMemo(
    () => products.find((p) => p.id === productId) ?? null,
    [products, productId],
  );

  const hpp = product?.hpp ?? 0;
  const recommended = suggestedPrice(hpp, marginPct, rounding);
  const profit = recommended - hpp;
  const actualMargin = recommended > 0 ? Math.round((profit / recommended) * 1000) / 10 : 0;
  const currentMargin =
    product && product.basePrice > 0 && product.hpp !== null
      ? Math.round(((product.basePrice - product.hpp) / product.basePrice) * 1000) / 10
      : null;
  const priceGap = product ? recommended - product.basePrice : 0;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-card p-5 shadow-sm">
        <FormField label="Produk" required>
          <Select
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            options={products.map((p) => ({
              value: p.id,
              label: `${p.name} (${p.code})`,
            }))}
            placeholder="Pilih produk"
          />
        </FormField>

        <FormField
          label="Target Keuntungan (margin)"
          hint="Persentase laba terhadap harga jual."
        >
          <div className="flex items-center gap-2">
            <Input
              type="number"
              inputMode="numeric"
              min="0"
              max="95"
              value={marginPct}
              onChange={(e) =>
                setMarginPct(Math.min(95, Math.max(0, Number(e.target.value) || 0)))
              }
              className="w-24 text-right tabular-nums"
            />
            <span className="text-sm text-slate-500">%</span>
          </div>
        </FormField>

        <div className="flex flex-wrap gap-2">
          {MARGIN_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setMarginPct(preset)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                marginPct === preset
                  ? "border-teal-500 bg-teal-50 text-teal-700"
                  : "border-slate-200 text-slate-600 hover:border-teal-300"
              }`}
            >
              {preset}%
            </button>
          ))}
        </div>

        <FormField label="Pembulatan Harga" hint="Harga disarankan dibulatkan ke atas.">
          <Select
            value={String(rounding)}
            onChange={(e) => setRounding(Number(e.target.value))}
            options={[
              { value: "1", label: "Tanpa pembulatan" },
              { value: "100", label: "Ke atas Rp 100" },
              { value: "500", label: "Ke atas Rp 500" },
              { value: "1000", label: "Ke atas Rp 1.000" },
              { value: "5000", label: "Ke atas Rp 5.000" },
            ]}
          />
        </FormField>

        <div className="rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-500">
          Rumus: harga jual = HPP ÷ (1 − target margin). HPP diambil dari komponen biaya
          produk (atau HPP manual bila belum ada komponen).
        </div>
      </div>

      <div className="space-y-4">
        {!product ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
            Belum ada produk aktif untuk disimulasikan.
          </div>
        ) : product.hpp === null ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
            <p className="font-semibold">HPP {product.name} belum tersedia</p>
            <p className="mt-1 text-amber-700">
              Isi komponen biaya terlebih dahulu agar simulasi harga jual bisa dihitung.
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-5">
              <p className="text-xs font-medium tracking-wide text-teal-700 uppercase">
                Harga Jual Disarankan
              </p>
              <p className="mt-1 text-3xl font-semibold tracking-tight text-teal-800 tabular-nums">
                {formatCurrency(recommended)}
              </p>
              <p className="mt-1 text-xs text-teal-700">
                {product.name} · margin {actualMargin}% · laba {formatCurrency(profit)}/pcs
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <MetricCard
                icon={Calculator}
                label="HPP / unit"
                value={formatCurrency(hpp)}
                hint={`${product.code} — biaya pokok`}
              />
              <MetricCard
                icon={Percent}
                label="Target margin"
                value={`${marginPct}%`}
                hint={`Laba ${formatCurrency(profit)} per pcs`}
              />
              <MetricCard
                icon={Tag}
                label="Harga jual saat ini"
                value={formatCurrency(product.basePrice)}
                hint={
                  currentMargin === null
                    ? "HPP belum diisi"
                    : `Margin saat ini ${currentMargin}%`
                }
              />
              <MetricCard
                icon={TrendingUp}
                label="Selisih rekomendasi"
                value={`${priceGap >= 0 ? "+" : ""}${formatCurrency(priceGap)}`}
                hint={
                  priceGap === 0
                    ? "Harga saat ini sudah sesuai target"
                    : priceGap > 0
                      ? "Harga perlu dinaikkan"
                      : "Harga masih di atas target"
                }
                tone={priceGap > 0 ? "text-amber-600" : "text-emerald-600"}
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-card p-4 text-sm shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-500">Harga jual disarankan</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(recommended)}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 py-2">
                <span className="text-slate-500">HPP</span>
                <span className="text-slate-700 tabular-nums">− {formatCurrency(hpp)}</span>
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="font-medium text-slate-700">Laba kotor / unit</span>
                <span className="font-semibold text-emerald-600 tabular-nums">
                  {formatCurrency(profit)}
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = "text-slate-900",
}: {
  icon: typeof Calculator;
  label: string;
  value: string;
  hint: string;
  tone?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
        <Icon className="size-3.5" /> {label}
      </div>
      <p className={`mt-1.5 text-xl font-semibold tabular-nums ${tone}`}>{value}</p>
      <p className="mt-0.5 text-xs text-slate-400">{hint}</p>
    </div>
  );
}
