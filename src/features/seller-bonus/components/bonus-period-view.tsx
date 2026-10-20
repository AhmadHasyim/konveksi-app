"use client";

import { useState } from "react";
import {
  Calculator,
  CheckCircle2,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { toast } from "@/components/ui/toast";
import { FormField } from "@/features/master/components/field";
import { formatCurrency } from "@/lib/utils/format";
import {
  approvePeriod,
  closePeriod,
  recalculateSellerBonus,
  reopenPeriod,
  returnPeriod,
  savePeriod,
  submitPeriod,
} from "../actions";
import type { PeriodSummaryRow } from "../queries";
import {
  DEFAULT_BONUS_PERCENT,
  PERIOD_STATUS_LABEL,
  PERIOD_STATUS_TONE,
  formatPercent,
  semesterRange,
} from "../shared";

interface PeriodFormState {
  id?: string;
  name: string;
  startDate: string;
  endDate: string;
  bonusPercent: number;
  note: string;
}

function defaultForm(): PeriodFormState {
  const now = new Date();
  const semester = now.getMonth() < 6 ? 1 : 2;
  const range = semesterRange(now.getFullYear(), semester);
  return {
    name: range.name,
    startDate: range.start,
    endDate: range.end,
    bonusPercent: DEFAULT_BONUS_PERCENT,
    note: "",
  };
}

export function BonusPeriodView({
  rows,
  canApprove,
}: {
  rows: PeriodSummaryRow[];
  canApprove: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<PeriodFormState>(defaultForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState<string | null>(null);

  async function run(
    key: string,
    action: () => Promise<{ success: boolean; message?: string }>,
  ) {
    setBusy(key);
    try {
      const result = await action();
      if (result.success) toast.success(result.message ?? "Berhasil.");
      else toast.error(result.message ?? "Gagal memproses.");
      return result.success;
    } finally {
      setBusy(null);
    }
  }

  function openCreate() {
    setForm(defaultForm());
    setFieldErrors({});
    setOpen(true);
  }

  function openEdit(row: PeriodSummaryRow) {
    setForm({
      id: row.id,
      name: row.name,
      startDate: row.startDate,
      endDate: row.endDate,
      bonusPercent: row.bonusPercent,
      note: row.note ?? "",
    });
    setFieldErrors({});
    setOpen(true);
  }

  async function onSave() {
    setBusy("save");
    try {
      const result = await savePeriod({
        id: form.id,
        name: form.name,
        startDate: form.startDate,
        endDate: form.endDate,
        bonusPercent: Number(form.bonusPercent),
        note: form.note,
      });
      if (result.success) {
        toast.success(result.message ?? "Periode tersimpan.");
        setOpen(false);
      } else {
        setFieldErrors(result.fieldErrors ?? {});
        toast.error(result.message);
      }
    } finally {
      setBusy(null);
    }
  }

  const columns: DataTableColumn<PeriodSummaryRow>[] = [
    {
      key: "name",
      header: "Periode",
      render: (row) => (
        <div>
          <p className="font-medium">{row.name}</p>
          <p className="text-xs text-slate-400">
            {row.startDate} – {row.endDate}
          </p>
        </div>
      ),
    },
    {
      key: "percent",
      header: "Bonus",
      className: "text-right tabular-nums",
      render: (row) => formatPercent(row.bonusPercent),
    },
    {
      key: "sellers",
      header: "Seller / Transaksi",
      className: "text-right tabular-nums whitespace-nowrap",
      render: (row) => `${row.sellerCount} / ${row.salesCount}`,
    },
    {
      key: "revenue",
      header: "Omzet",
      className: "text-right tabular-nums whitespace-nowrap",
      render: (row) => formatCurrency(row.totalRevenue),
    },
    {
      key: "bonus",
      header: "Total Bonus",
      className: "text-right whitespace-nowrap",
      render: (row) => (
        <div>
          <p className="font-semibold text-teal-700">{formatCurrency(row.totalBonus)}</p>
          <p className="text-xs text-slate-400">
            Dibayar {formatCurrency(row.paidBonus)}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <StatusBadge tone={PERIOD_STATUS_TONE[row.status]}>
          {PERIOD_STATUS_LABEL[row.status]}
        </StatusBadge>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right whitespace-nowrap",
      render: (row) => (
        <div className="flex flex-wrap items-center justify-end gap-1">
          {["ACTIVE", "PENDING_VERIFICATION"].includes(row.status) ? (
            <Button
              variant="ghost"
              size="icon-sm"
              title="Edit periode"
              onClick={() => openEdit(row)}
            >
              <Pencil aria-hidden />
            </Button>
          ) : null}

          <Button
            variant="ghost"
            size="icon-sm"
            title="Hitung ulang rekap"
            disabled={busy !== null}
            onClick={() => run(`recalc-${row.id}`, () => recalculateSellerBonus(row.id))}
          >
            <Calculator aria-hidden />
          </Button>

          {row.status === "ACTIVE" ? (
            <ConfirmDialog
              title="Ajukan verifikasi periode?"
              description="Rekap dihitung ulang lalu dikirim ke Owner. Setelah diajukan, data masih dapat dikoreksi sampai disahkan."
              confirmLabel="Ajukan"
              onConfirm={async () => { await run(`submit-${row.id}`, () => submitPeriod(row.id)); }}
              trigger={
                <Button variant="secondary" size="sm">
                  <Send aria-hidden />
                  Ajukan
                </Button>
              }
            />
          ) : null}

          {row.status === "PENDING_VERIFICATION" && canApprove ? (
            <>
              <ConfirmDialog
                title="Sahkan bonus periode ini?"
                description="Snapshot omzet, persentase, dan nominal bonus akan dibekukan. Perubahan berikutnya memerlukan proses koreksi resmi."
                confirmLabel="Sahkan"
                onConfirm={async () => { await run(`approve-${row.id}`, () => approvePeriod(row.id)); }}
                trigger={
                  <Button size="sm">
                    <CheckCircle2 aria-hidden />
                    Sahkan
                  </Button>
                }
              />
              <ConfirmDialog
                title="Kembalikan untuk perbaikan?"
                description="Status kembali ke Berjalan dan rekap menjadi draft."
                confirmLabel="Kembalikan"
                onConfirm={async () => { await run(`return-${row.id}`, () => returnPeriod(row.id)); }}
                trigger={
                  <Button variant="outline" size="sm">
                    <Undo2 aria-hidden />
                    Kembalikan
                  </Button>
                }
              />
            </>
          ) : null}

          {row.status === "APPROVED" && canApprove ? (
            <ConfirmDialog
              title="Tutup periode bonus?"
              description="Periode ditutup dan tidak dapat diubah tanpa proses buka kembali oleh Owner. Bonus yang belum dibayar berstatus Ditutup."
              confirmLabel="Tutup Periode"
              onConfirm={async () => { await run(`close-${row.id}`, () => closePeriod(row.id)); }}
              trigger={
                <Button variant="outline" size="sm">
                  <Lock aria-hidden />
                  Tutup
                </Button>
              }
            />
          ) : null}

          {["APPROVED", "CLOSED"].includes(row.status) && canApprove ? (
            <ConfirmDialog
              title="Buka kembali periode?"
              description="Snapshot akan dilepas dan rekap dikembalikan ke Menunggu Verifikasi untuk koreksi resmi. Tindakan ini dicatat di audit log."
              confirmLabel="Buka Kembali"
              onConfirm={async () => { await run(`reopen-${row.id}`, () => reopenPeriod(row.id)); }}
              trigger={
                <Button variant="ghost" size="sm">
                  <RotateCcw aria-hidden />
                  Buka
                </Button>
              }
            />
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <>
      <DataTable
        title="Periode Bonus Seller"
        description="Periode 6 bulan (semester). Persentase dapat diatur per periode; nilai yang sudah disahkan dibekukan."
        rows={rows}
        keyOf={(row) => row.id}
        columns={columns}
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus aria-hidden />
            Buat Periode
          </Button>
        }
        emptyTitle="Belum ada periode bonus"
        emptyDescription="Buat periode semester agar penjualan seller dapat dicatat dan rekap bonus dihitung."
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={form.id ? "Edit Periode Bonus" : "Buat Periode Bonus"}
        description="Gunakan rentang 6 bulan. Persentase default 0,2% (rate 0,002)."
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy !== null}>
              Batal
            </Button>
            <Button onClick={onSave} disabled={busy !== null}>
              {busy === "save" ? "Menyimpan…" : "Simpan"}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <div className="flex flex-wrap gap-2">
            {[0, 1].map((offset) => {
              const year = new Date().getFullYear() + offset;
              return [1, 2].map((semester) => {
                const range = semesterRange(year, semester as 1 | 2);
                return (
                  <Button
                    key={range.name}
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        name: range.name,
                        startDate: range.start,
                        endDate: range.end,
                      }))
                    }
                  >
                    {range.name}
                  </Button>
                );
              });
            })}
          </div>

          <FormField label="Nama Periode" required error={fieldErrors.name?.[0]}>
            <Input
              value={form.name}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, name: event.target.value }))
              }
              placeholder="Semester 1 2026"
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Tanggal Mulai" required error={fieldErrors.startDate?.[0]}>
              <Input
                type="date"
                value={form.startDate}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, startDate: event.target.value }))
                }
              />
            </FormField>
            <FormField label="Tanggal Selesai" required error={fieldErrors.endDate?.[0]}>
              <Input
                type="date"
                value={form.endDate}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, endDate: event.target.value }))
                }
              />
            </FormField>
          </div>

          <FormField
            label="Persentase Bonus"
            required
            error={fieldErrors.bonusPercent?.[0]}
            hint="Contoh: 0,2 berarti 0,2% dari total omzet (LIVE + VIDEO)."
          >
            <Input
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={form.bonusPercent}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  bonusPercent: Number(event.target.value),
                }))
              }
            />
          </FormField>

          <FormField label="Catatan" error={fieldErrors.note?.[0]}>
            <Input
              value={form.note}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, note: event.target.value }))
              }
              placeholder="Opsional — dasar kebijakan bonus"
              maxLength={255}
            />
          </FormField>
        </div>
      </Modal>
    </>
  );
}
