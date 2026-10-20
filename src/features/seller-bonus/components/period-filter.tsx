"use client";

import { useRouter } from "next/navigation";
import { Select } from "@/components/ui/select";
import type { PeriodRow } from "../queries";
import { PERIOD_STATUS_LABEL } from "../shared";

/** Ganti periode lewat URL agar data difilter di server. */
export function PeriodFilter({
  periods,
  value,
  path,
  keep = {},
  className,
}: {
  periods: PeriodRow[];
  value: string | null;
  path: string;
  keep?: Record<string, string | undefined>;
  className?: string;
}) {
  const router = useRouter();

  return (
    <Select
      options={periods.map((period) => ({
        value: period.id,
        label: `${period.name} · ${PERIOD_STATUS_LABEL[period.status]}`,
      }))}
      value={value ?? ""}
      onChange={(event) => {
        const params = new URLSearchParams();
        for (const [key, val] of Object.entries(keep)) {
          if (val) params.set(key, val);
        }
        if (event.target.value) params.set("periodId", event.target.value);
        router.push(params.size > 0 ? `${path}?${params.toString()}` : path);
      }}
      placeholder="Pilih periode"
      className={className}
      aria-label="Pilih periode bonus"
    />
  );
}
