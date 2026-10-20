import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Factory,
  PackageCheck,
  PackagePlus,
  Ruler,
  Scale,
  Scissors,
  Shirt,
  TriangleAlert,
} from "lucide-react";
import { PERMISSION_CODES } from "@/lib/constants/permissions";
import { requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/db/prisma";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/shared/stat-card";
import { getTrackingSummary, getPenjahitHoldings } from "@/features/produksi/queries";

export const metadata: Metadata = { title: "Produksi" };

/**
 * Dashboard Produksi — posisi barang per tahap (Tahap 0–6 alur
 * bahan baku → barang jadi) + jalan cepat ke sub-modul.
 * Semua angka turunan dari transaksi (bukan input langsung).
 */
export default async function ProduksiPage() {
  await requirePermission(PERMISSION_CODES.PRODUCTION_VIEW);

  const [summary, holdings, timAktif] = await Promise.all([
    getTrackingSummary(),
    getPenjahitHoldings(),
    prisma.productionTeam.count({ where: { isActive: true } }),
  ]);

  const maxSeries = Math.max(1, ...summary.cuttingSeries.map((s) => s.pcs));

  const submodules = [
    {
      href: "/produksi/pengeluaran-bahan",
      title: "Pengeluaran Bahan",
      desc: "Bahan keluar gudang ke cutting.",
      icon: PackagePlus,
    },
    {
      href: "/produksi/hasil",
      title: "Hasil Produksi",
      desc: "Cutting, jahit, dan setor tim.",
      icon: Shirt,
    },
    {
      href: "/produksi/stok-masuk-bahan",
      title: "Stok Masuk Bahan",
      desc: "Pembelian bahan dari supplier.",
      icon: Factory,
    },
    {
      href: "/produksi/selisih",
      title: "Selisih Produksi",
      desc: "Diberikan vs kembali per penjahit.",
      icon: Scale,
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Produksi"
        description={`Posisi barang per tahap + ringkasan bulan ini — ${timAktif} tim aktif.`}
      />

      {/* Alur penginputan — jawaban "mulai dari mana": urut 1→6 */}
      <Card className="border-teal-100 bg-teal-50/40">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-teal-800">
            Alur Penginputan — mulai dari langkah 1, urut ke bawah
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="flex flex-wrap items-stretch gap-2">
            {[
              { n: 1, title: "Master Data", desc: "produk, bahan, karyawan (sekali saja)", href: "/master/produk" },
              { n: 2, title: "Stok Masuk Bahan", desc: "bahan masuk dari supplier", href: "/produksi/stok-masuk-bahan" },
              { n: 3, title: "Pengeluaran Bahan", desc: "bahan keluar ke cutting", href: "/produksi/pengeluaran-bahan" },
              { n: 4, title: "Catat Cutting", desc: "potongan per ukuran", href: "/produksi/hasil" },
              { n: 5, title: "Ambil + Setor", desc: "penjahit/kancing, stok naik saat setor", href: "/produksi/hasil" },
              { n: 6, title: "Pantau", desc: "monitoring stok + selisih", href: "/persediaan" },
            ].map((s, i) => (
              <li key={s.n} className="flex items-center gap-2">
                <Link
                  href={s.href}
                  className="group flex items-center gap-2 rounded-lg border border-teal-200 bg-white px-2.5 py-1.5 transition-colors hover:border-teal-400 hover:bg-teal-50"
                >
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white">
                    {s.n}
                  </span>
                  <span className="leading-tight">
                    <span className="block text-xs font-semibold text-slate-800">{s.title}</span>
                    <span className="block text-[11px] text-slate-500">{s.desc}</span>
                  </span>
                </Link>
                {i < 5 && <ArrowRight className="size-3.5 shrink-0 text-teal-400" />}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      {/* KPI bulan ini */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Cutting Bulan Ini"
          value={`${summary.cuttingMonthPcs} pcs`}
          icon={Scissors}
          accent="emerald"
          comparison="hasil cutting periode berjalan"
        />
        <StatCard
          label="Di Tangan Penjahit"
          value={`${summary.heldSewist} pcs`}
          icon={Shirt}
          accent="amber"
          comparison={`${holdings.filter((h) => h.stage === "SEWIST").length} penjahit masih memegang barang`}
        />
        <StatCard
          label="Disetor Bulan Ini"
          value={`${summary.monthUsagePcs} pcs`}
          icon={Ruler}
          accent="blue"
          comparison="setoran jahit selesai"
        />
        <StatCard
          label="Gudang Barang Jadi"
          value={`${summary.finishedGoodsPcs} pcs`}
          icon={PackageCheck}
          accent="indigo"
          comparison="seluruh stok tersedia"
        />
      </div>

      {/* Posisi barang — alur Tahap 0→6 */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TriangleAlert className="size-4 text-teal-600" /> Posisi Barang (Tracking)
          </CardTitle>
          <CardDescription>
            Bahan baku → cutting → penjahit → kancing → barang jadi. Semua turunan transaksi.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <PositionBox
            label="Gudang Bahan Baku"
            value={`${summary.fabricActive} jenis kain`}
            hint={summary.fabricEmpty > 0 ? `${summary.fabricEmpty} bahan belum punya stok` : "semua bahan punya stok"}
            warn={summary.fabricEmpty > 0}
            href="/produksi/stok-masuk-bahan"
          />
          <PositionBox
            label="Sedang Diproses (Cutting)"
            value={`${summary.cuttingMonthPcs} pcs`}
            hint="hasil cutting bulan ini"
            href="/produksi/hasil"
          />
          <PositionBox
            label="Di Tangan Penjahit"
            value={`${summary.heldSewist} pcs`}
            hint={`${holdings.filter((h) => h.stage === "SEWIST").length} orang — rincian di bawah`}
            warn={summary.heldSewist > 0}
            href="/produksi/selisih"
          />
          <PositionBox
            label="Di Tangan Kancing"
            value={`${summary.heldButtoning} pcs`}
            hint={
              summary.heldButtoning > 0
                ? `${holdings.filter((h) => h.stage === "BUTTONING").length} orang — rincian di bawah`
                : "stok keluar gudang saat diambil, masuk saat disetor"
            }
            warn={summary.heldButtoning > 0}
            href="/produksi/selisih"
          />
          <PositionBox
            label="Gudang Barang Jadi"
            value={`${summary.finishedGoodsPcs} pcs`}
            hint="stok siap jual"
            href="/stok/barang-jadi"
          />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Masih memegang per penjahit */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Masih Di Tangan Penjahit / Kancing</CardTitle>
            <CardDescription>Diambil − disetor, per tahap, terbesar lebih dulu.</CardDescription>
          </CardHeader>
          <CardContent>
            {holdings.length === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)]">
                Tidak ada barang tertahan — semua setoran sudah cocok.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {holdings.slice(0, 8).map((h) => (
                  <li
                    key={`${h.sewistId}|${h.stage}`}
                    className="flex items-center justify-between gap-2 py-2.5 text-sm"
                  >
                    <span className="font-medium text-slate-800">{h.sewistName}</span>
                    <span
                      className={
                        h.stage === "BUTTONING"
                          ? "rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700"
                          : "rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700"
                      }
                    >
                      {h.stage === "BUTTONING" ? "kancing" : "penjahit"}
                    </span>
                    <span className="tabular-nums text-slate-600">
                      {h.setor} / {h.given} disetor
                    </span>
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                      sisa {h.held}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Stok bahan terendah */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Stok Bahan Terendah</CardTitle>
            <CardDescription>5 terbawah per kain × warna — waspadai yang menipis.</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.lowStock.length === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)]">Belum ada data stok bahan.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {summary.lowStock.map((s) => (
                  <li key={`${s.name}-${s.colorName}`} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="text-slate-800">
                      {s.name} <span className="text-slate-400">· {s.colorName}</span>
                    </span>
                    <span
                      className={`tabular-nums font-semibold ${s.qty <= 0 ? "text-red-600" : "text-slate-700"}`}
                    >
                      {s.qty} {s.unit}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Grafik produksi 6 bulan */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Grafik Produksi — Hasil Cutting (6 Bulan)</CardTitle>
          <CardDescription>Total pcs per bulan, dihitung dari transaksi cutting.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex h-40 items-end gap-3">
            {summary.cuttingSeries.map((s) => (
              <div key={s.month} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="text-xs tabular-nums text-slate-500">{s.pcs || ""}</span>
                <div
                  className="w-full rounded-t bg-teal-500/85 transition-all"
                  style={{ height: `${Math.max(3, Math.round((s.pcs / maxSeries) * 100))}%` }}
                  title={`${s.pcs} pcs`}
                />
                <span className="text-[11px] text-slate-400">{s.month.slice(5)}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Sub-modul */}
      <div className="grid gap-4 sm:grid-cols-2">
        {submodules.map((m) => (
          <Link key={m.href} href={m.href}>
            <Card className="group transition-colors hover:border-teal-300">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
                    <m.icon className="size-4" />
                  </span>
                  {m.title}
                  <ArrowRight className="ml-auto size-4 text-slate-300 transition-transform group-hover:translate-x-1 group-hover:text-teal-500" />
                </CardTitle>
                <CardDescription className="pl-11">{m.desc}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </PageContainer>
  );
}

function PositionBox({
  label,
  value,
  hint,
  warn,
  href,
}: {
  label: string;
  value: string;
  hint: string;
  warn?: boolean;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 transition-colors hover:border-teal-300"
    >
      <div className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">{label}</div>
      <div className={`mt-1 text-xl font-semibold tabular-nums ${warn ? "text-amber-600" : "text-slate-900"}`}>
        {value}
      </div>
      <div className="mt-1 text-xs text-slate-400">{hint}</div>
    </Link>
  );
}
