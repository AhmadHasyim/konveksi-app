import { PERMISSION_CODES as P } from "@/lib/constants/permissions";
import { hasAnyPermission } from "@/lib/permissions";
import type { SessionUser } from "@/types/auth";
import type { SellerScope } from "./queries";

/**
 * Seller hanya melihat data miliknya (employeeId di session).
 * Admin/Owner yang punya izin kelola melihat seluruh seller.
 */
export function getSellerScope(user: SessionUser): SellerScope {
  const all = hasAnyPermission(user, [
    P.SELLER_SALE_MANAGE,
    P.SELLER_BONUS_MANAGE,
    P.SELLER_BONUS_APPROVE,
  ]);
  return { all, employeeId: user.employeeId };
}
