"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Filter rentang tanggal transaksi. Nilai `from`/`to` berformat YYYY-MM-DD
 * dan dibandingkan langsung dengan tanggal baris (string) agar bebas timezone.
 */
export function DateRangeFilter({
  from,
  to,
  onFromChange,
  onToChange,
  onClear,
}: {
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  onClear?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        type="date"
        value={from}
        onChange={(e) => onFromChange(e.target.value)}
        className="h-8 w-auto text-xs"
        title="Dari tanggal"
        aria-label="Dari tanggal"
      />
      <span className="text-xs text-slate-400">s/d</span>
      <Input
        type="date"
        value={to}
        onChange={(e) => onToChange(e.target.value)}
        className="h-8 w-auto text-xs"
        title="Sampai tanggal"
        aria-label="Sampai tanggal"
      />
      {(from || to) && onClear ? (
        <Button variant="ghost" size="sm" onClick={onClear}>
          Reset tanggal
        </Button>
      ) : null}
    </div>
  );
}
