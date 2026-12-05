// Tipe & konstanta upah borongan — aman diimpor Client Component (tanpa Prisma).

export type WageStageKey = "CUTTING" | "SEWIST" | "BUTTONING";

export const WAGE_STAGE_LABEL: Record<WageStageKey, string> = {
  CUTTING: "Cutting",
  SEWIST: "Penjahit",
  BUTTONING: "Kancing",
};

export interface WageRateRow {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  sizeId: string;
  sizeCode: string;
  sizeLabel: string;
  stage: WageStageKey;
  ratePerPcs: number;
  isActive: boolean;
}

export interface WageOption {
  id: string;
  label: string;
}

export interface WagePreviewRow {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  position: string;
  baseSalary: number;
  transportAllowance: number;
  cuttingQty: number;
  cuttingAmount: number;
  sewistQty: number;
  sewistAmount: number;
  buttoningQty: number;
  buttoningAmount: number;
  totalQty: number;
  totalAmount: number;
  missingRateQty: number;
}

export interface WagePreview {
  year: number;
  month: number;
  periodLabel: string;
  rows: WagePreviewRow[];
  totals: { cuttingAmount: number; sewistAmount: number; buttoningAmount: number; totalAmount: number };
}
