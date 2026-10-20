export const HPP_COST_TYPES = ["MATERIAL", "LABOR", "OVERHEAD", "OTHER"] as const;

export type HppCostTypeValue = (typeof HPP_COST_TYPES)[number];

export const HPP_COST_LABEL: Record<HppCostTypeValue, string> = {
  MATERIAL: "Bahan Baku",
  LABOR: "Tenaga Kerja",
  OVERHEAD: "Overhead",
  OTHER: "Lain-lain",
};

export interface HppBreakdown {
  materialCost: number;
  laborCost: number;
  overheadCost: number;
  otherCost: number;
  totalHpp: number;
  componentCount: number;
}

/** Agregasi komponen biaya menjadi rincian HPP. Aman dipakai server & client. */
export function breakdownFrom(
  components: { type: string; total: number }[],
): HppBreakdown {
  const result: HppBreakdown = {
    materialCost: 0,
    laborCost: 0,
    overheadCost: 0,
    otherCost: 0,
    totalHpp: 0,
    componentCount: components.length,
  };

  for (const component of components) {
    if (component.type === "MATERIAL") result.materialCost += component.total;
    else if (component.type === "LABOR") result.laborCost += component.total;
    else if (component.type === "OVERHEAD") result.overheadCost += component.total;
    else result.otherCost += component.total;
    result.totalHpp += component.total;
  }

  return result;
}

/** Harga jual yang disarankan agar margin sesuai target (dibulatkan ke atas). */
export function suggestedPrice(hpp: number, marginPct: number, rounding = 1000): number {
  if (hpp <= 0) return 0;
  const safeMargin = Math.min(Math.max(marginPct, 0), 95);
  const raw = hpp / (1 - safeMargin / 100);
  return Math.ceil(raw / rounding) * rounding;
}
