import type { NextRequest } from "next/server";
import { getCurrentUser, hasPermission } from "@/lib/permissions";
import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { getProduksiReport } from "@/features/produksi/report";
import { laporanProduksiXlsx } from "@/lib/server/excel";

/** GET /api/export/laporan-produksi?from=&to=&stage=&productId=&colorId= — .xlsx */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(user, P.PRODUCTION_VIEW))
    return Response.json({ error: "Forbidden" }, { status: 403 });

  const sp = req.nextUrl.searchParams;
  const filters = {
    from: sp.get("from") ?? "",
    to: sp.get("to") ?? "",
    stage: sp.get("stage") ?? "",
    productId: sp.get("productId") ?? "",
    colorId: sp.get("colorId") ?? "",
  };
  const { rows, summary } = await getProduksiReport(filters);

  const period =
    filters.from && filters.to
      ? `${filters.from}_sd_${filters.to}`
      : filters.from
        ? `dari_${filters.from}`
        : filters.to
          ? `sd_${filters.to}`
          : "semua-periode";

  const buf = await laporanProduksiXlsx(rows, summary, period.replaceAll("_", " "));
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="laporan-produksi-${period}.xlsx"`,
    },
  });
}
