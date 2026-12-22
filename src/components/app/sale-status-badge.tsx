import { Badge, type BadgeProps } from "@/components/ui/badge";
import { saleStatusLabel } from "@/types/sale";
import type { SaleStatus } from "@/types/sale";

const VARIANTS: Record<SaleStatus, BadgeProps["variant"]> = {
  draft: "muted",
  completed: "success",
  cancelled: "danger",
  courtesy: "info",
};

export function SaleStatusBadge({ status, masculine = false }: { status: SaleStatus; masculine?: boolean }) {
  return <Badge variant={VARIANTS[status]}>{saleStatusLabel(status, masculine)}</Badge>;
}
