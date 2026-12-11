"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ORDERS_SEEN_EVENT } from "@/components/app/notification-button";
import type { OrderStatus } from "@/lib/catalog/order";
import { advanceCatalogOrderAction } from "@/lib/catalog/staff-actions";

export function OrderStatusButton({ orderId, from, children }: { orderId: string | null; from: OrderStatus; children: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant={orderId && from !== "novo" ? "default" : "outline"}
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await advanceCatalogOrderAction(orderId, from);
          if (result.error) toast.error(result.error);
          else window.dispatchEvent(new Event(ORDERS_SEEN_EVENT));
        })
      }
    >
      {children}
    </Button>
  );
}
