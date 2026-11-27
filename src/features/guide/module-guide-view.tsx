"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Factory,
  LayoutDashboard,
  Package,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Users,
  Video,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  GUIDE_GROUPS,
  MODULES,
  type GuideGroupKey,
  type ModuleGuide,
} from "@/features/guide/modules";

const LEARNED_KEY = "konveksi-guide-learned-v1";
const LEARNED_EVENT = "konveksi-guide-learned-change";

/** localStorage sebagai external store — aman untuk SSR (snapshot server kosong). */
function subscribeLearned(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(LEARNED_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(LEARNED_EVENT, cb);
  };
}
function getLearnedSnapshot(): string {
  try {
    return localStorage.getItem(LEARNED_KEY) ?? "";
  } catch {
    return "";
  }
}
function getLearnedServerSnapshot(): string {
  return "";
}
function writeLearned(ids: Set<string>) {
  try {
    if (ids.size === 0) localStorage.removeItem(LEARNED_KEY);
    else localStorage.setItem(LEARNED_KEY, JSON.stringify([...ids]));
    window.dispatchEvent(new Event(LEARNED_EVENT));
  } catch {
    // abaikan — localStorage bisa diblokir
  }
}

const GROUP_ICON: Record<GuideGroupKey, LucideIcon> = {
  OVERVIEW: LayoutDashboard,
  OPERASIONAL: ClipboardList,
  PRODUK_STOK: Package,
  PRODUKSI: Factory,
  PENJUALAN: ShoppingCart,
  SELLER: Video,
  ANALYTICS: BarChart3,
  KARYAWAN: Users,
  FINANCIAL: Receipt,
  SYSTEM: Settings,
};

const GROUP_TONE: Record<GuideGroupKey, { bar: string; chip: string; icon: string }> = {
  OVERVIEW: { bar: "bg-teal-600", chip: "border-teal-200 bg-teal-50 text-teal-700", icon: "bg-teal-100 text-teal-700" },
  OPERASIONAL: { bar: "bg-blue-600", chip: "border-blue-200 bg-blue-50 text-blue-700", icon: "bg-blue-100 text-blue-700" },
  PRODUK_STOK: { bar: "bg-emerald-600", chip: "border-emerald-200 bg-emerald-50 text-emerald-700", icon: "bg-emerald-100 text-emerald-700" },
  PRODUKSI: { bar: "bg-amber-500", chip: "border-amber-200 bg-amber-50 text-amber-700", icon: "bg-amber-100 text-amber-700" },
  PENJUALAN: { bar: "bg-cyan-600", chip: "border-cyan-200 bg-cyan-50 text-cyan-700", icon: "bg-cyan-100 text-cyan-700" },
  SELLER: { bar: "bg-rose-500", chip: "border-rose-200 bg-rose-50 text-rose-700", icon: "bg-rose-100 text-rose-700" },
  ANALYTICS: { bar: "bg-indigo-600", chip: "border-indigo-200 bg-indigo-50 text-indigo-700", icon: "bg-indigo-100 text-indigo-700" },
  KARYAWAN: { bar: "bg-violet-600", chip: "border-violet-200 bg-violet-50 text-violet-700", icon: "bg-violet-100 text-violet-700" },
  FINANCIAL: { bar: "bg-orange-500", chip: "border-orange-200 bg-orange-50 text-orange-700", icon: "bg-orange-100 text-orange-700" },
  SYSTEM: { bar: "bg-slate-600", chip: "border-slate-200 bg-slate-50 text-slate-700", icon: "bg-slate-100 text-slate-700" },
};

type GroupFilter = GuideGroupKey | "ALL";

export function ModuleGuideView() {
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<GroupFilter>("ALL");
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());

  const learnedRaw = useSyncExternalStore(
    subscribeLearned,
    getLearnedSnapshot,
    getLearnedServerSnapshot,
  );
  const learned = useMemo(() => {
    try {
      const parsed = JSON.parse(learnedRaw || "[]") as unknown;
      return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
    } catch {
      return new Set<string>();
    }
  }, [learnedRaw]);

  const toggleOpen = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleLearned = (id: string) => {
    const next = new Set(learned);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    writeLearned(next);
  };

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return MODULES.filter((m) => group === "ALL" || m.group === group).filter((m) => {
      if (!needle) return true;
      const haystack = [m.title, m.forWhat, m.who, m.check, ...m.steps, ...(m.pitfalls ?? [])]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [q, group]);

  const sections = useMemo(
    () =>
      GUIDE_GROUPS.map((g) => ({
        ...g,
        modules: filtered.filter((m) => m.group === g.key),
      })).filter((g) => g.modules.length > 0),
    [filtered],
  );

  const total = MODULES.length;
  const done = learned.size;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Toolbar: cari + filter grup + progres */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari modul, langkah, atau istilah…"
                className="pl-9"
                aria-label="Cari modul"
              />
            </span>
            <span className="text-xs text-slate-500">
              <strong className="text-slate-700">{done}</strong> / {total} modul dipelajari
            </span>
            {done > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => writeLearned(new Set())}
              >
                <RotateCcw className="mr-1 size-3.5" aria-hidden />
                Reset progres
              </Button>
            ) : null}
          </div>

          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-teal-500 transition-all"
              style={{ width: `${pct}%` }}
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            />
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500">
            Modul bertanda{" "}
            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800">
              Anti-ceroboh
            </span>{" "}
            memuat checklist sebelum simpan, perbandingan ceroboh vs benar, dan cara memperbaiki bila
            terlanjur salah — terutama Produksi, Penjualan, dan Pencatatan Stok.
          </p>

          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 print:flex-wrap print:overflow-visible">
            <button
              type="button"
              onClick={() => setGroup("ALL")}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                group === "ALL"
                  ? "border-slate-800 bg-slate-800 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
              )}
            >
              Semua ({MODULES.length})
            </button>
            {GUIDE_GROUPS.map((g) => {
              const count = MODULES.filter((m) => m.group === g.key).length;
              if (count === 0) return null;
              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => setGroup(g.key)}
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    group === g.key
                      ? GROUP_TONE[g.key].chip
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
                  )}
                  title={g.description}
                >
                  {g.label} ({count})
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {sections.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-500">
            Tidak ada modul yang cocok dengan “{q}”. Coba kata kunci lain.
          </CardContent>
        </Card>
      ) : null}

      {sections.map((section) => {
        const Icon = GROUP_ICON[section.key];
        const tone = GROUP_TONE[section.key];
        return (
          <section key={section.key} className="space-y-2.5">
            <div className="flex items-center gap-2 pt-2">
              <span className={cn("flex size-7 items-center justify-center rounded-lg", tone.icon)}>
                <Icon className="size-4" aria-hidden />
              </span>
              <h2 className="text-sm font-bold tracking-wide text-slate-800 uppercase">{section.label}</h2>
              <span className="text-xs text-slate-400">· {section.description}</span>
              <span className="ml-auto text-xs text-slate-400">{section.modules.length} modul</span>
            </div>

            <div className="grid gap-2.5">
              {section.modules.map((m) => (
                <ModuleCard
                  key={m.id}
                  module={m}
                  open={openIds.has(m.id)}
                  learned={learned.has(m.id)}
                  onToggle={() => toggleOpen(m.id)}
                  onLearn={() => toggleLearned(m.id)}
                />
              ))}
            </div>
          </section>
        );
      })}

      <p className="pb-2 text-center text-xs text-slate-400">
        Progres “sudah dipelajari” disimpan di browser ini saja. Panduan langkah cepat ada di menu{" "}
        <Link href="/alur-kerja" className="font-medium text-teal-700 hover:underline">
          Alur Kerja
        </Link>
        .
      </p>
    </div>
  );
}

function ModuleCard({
  module: m,
  open,
  learned,
  onToggle,
  onLearn,
}: {
  module: ModuleGuide;
  open: boolean;
  learned: boolean;
  onToggle: () => void;
  onLearn: () => void;
}) {
  const tone = GROUP_TONE[m.group];
  const detailed = Boolean(m.beforeSave?.length || m.mistakes?.length || m.ifWrong?.length);
  return (
    <Card className={cn("overflow-hidden", learned && "border-emerald-200")}>
      <div className={cn("h-1", learned ? "bg-emerald-500" : tone.bar)} />
      <CardContent className="p-0">
        <div className="flex items-start gap-3 p-3.5">
          <button
            type="button"
            onClick={onLearn}
            aria-pressed={learned}
            title={learned ? "Tandai belum dipelajari" : "Tandai sudah dipelajari"}
            className={cn(
              "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
              learned
                ? "border-emerald-500 bg-emerald-500 text-white"
                : "border-slate-300 bg-white text-transparent hover:border-emerald-400",
            )}
          >
            <CheckCircle2 className="size-3.5" aria-hidden />
          </button>

          <button type="button" onClick={onToggle} className="min-w-0 flex-1 text-left">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-900">{m.title}</span>
              <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium", tone.chip)}>
                {m.who}
              </span>
              {detailed ? (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  Anti-ceroboh
                </span>
              ) : null}
              {learned ? (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  Sudah dipelajari
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-[13px] leading-relaxed text-slate-600">{m.forWhat}</p>
          </button>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href={m.href}
              className="hidden rounded-md border border-teal-200 bg-teal-50 px-2 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-100 sm:inline-block"
            >
              Buka modul →
            </Link>
            <button
              type="button"
              onClick={onToggle}
              aria-label={open ? "Tutup langkah" : "Buka langkah"}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
            </button>
          </div>
        </div>

        <div className={cn("border-t border-slate-100 px-3.5 pt-3 pb-3.5", open ? "block" : "hidden print:block")}>
          <ol className="grid gap-2">
            {m.steps.map((s, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[11px] font-bold text-white">
                  {i + 1}
                </span>
                <span className="text-[13px] leading-relaxed text-slate-700">{s}</span>
              </li>
            ))}
          </ol>

          {m.example ? (
            <div className="mt-2.5 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-[13px] text-sky-900">
              <strong className="font-semibold">Contoh:</strong> {m.example}
            </div>
          ) : null}

          {m.beforeSave?.length ? (
            <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[13px] text-emerald-900">
              <strong className="inline-flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="size-3.5" aria-hidden />
                Sebelum klik Simpan
              </strong>
              <ul className="mt-1.5 space-y-1">
                {m.beforeSave.map((b, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-0.5 flex size-3.5 shrink-0 items-center justify-center rounded border border-emerald-400 bg-white text-[9px] font-bold text-emerald-600">
                      ✓
                    </span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {m.mistakes?.length ? (
            <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[13px] text-amber-900">
              <strong className="font-semibold">Ceroboh vs Benar</strong>
              <ul className="mt-1.5 space-y-2">
                {m.mistakes.map((x, i) => (
                  <li key={i} className="space-y-0.5">
                    <span className="flex gap-1.5">
                      <XCircle className="mt-0.5 size-3.5 shrink-0 text-red-500" aria-hidden />
                      <span>{x.wrong}</span>
                    </span>
                    <span className="flex gap-1.5 text-emerald-800">
                      <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" aria-hidden />
                      <span>{x.right}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {m.ifWrong?.length ? (
            <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-[13px] text-rose-900">
              <strong className="font-semibold">Kalau terlanjur salah</strong>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4">
                {m.ifWrong.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </div>
          ) : null}

          <div className="mt-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[13px] text-emerald-800">
            <strong className="font-semibold">Cek berhasil:</strong> {m.check}
          </div>

          {m.pitfalls?.length ? (
            <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[13px] text-amber-800">
              <strong className="font-semibold">Sering keliru:</strong>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {m.pitfalls.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Link
              href={m.href}
              className="inline-block rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-100"
            >
              Buka {m.title} →
            </Link>
            {m.related?.map((r) => (
              <Link
                key={r.href}
                href={r.href}
                className="inline-block rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-slate-300"
              >
                {r.label}
              </Link>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
