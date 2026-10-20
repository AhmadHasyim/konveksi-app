import type { NextRequest } from "next/server";
import { getCurrentUser, hasPermission } from "@/lib/permissions";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { getPeriods, getRecapRows } from "@/features/seller-bonus/queries";
import { getSellerScope } from "@/features/seller-bonus/scope";
import { sellerBonusXlsx } from "@/lib/server/excel";

/** GET /api/export/seller-bonus?periodId=… — unduh .xlsx rekap bonus seller. */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(user, P.SELLER_BONUS_VIEW)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const periodId = req.nextUrl.searchParams.get("periodId");
  if (!periodId) {
    return Response.json({ error: "periodId wajib diisi" }, { status: 400 });
  }

  const periods = await getPeriods();
  const period = periods.find((row) => row.id === periodId);
  if (!period) {
    return Response.json({ error: "Periode tidak ditemukan" }, { status: 404 });
  }

  const rows = await getRecapRows({
    periodId,
    scope: getSellerScope(user),
  });
  const totalRevenue = rows.reduce((sum, row) => sum + row.totalRevenue, 0);
  const totalBonus = rows.reduce((sum, row) => sum + row.bonusAmount, 0);
  const buf = await sellerBonusXlsx(rows, period.name, { totalRevenue, totalBonus });

  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="bonus-seller-${period.name.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}.xlsx"`,
    },
  });
}
