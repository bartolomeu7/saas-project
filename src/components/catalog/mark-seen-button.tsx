"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ORDERS_SEEN_EVENT } from "@/components/app/notification-button";
import { markCatalogOrdersSeenAction } from "@/lib/catalog/staff-actions";

export function MarkSeenButton({ orderId, children }: { orderId: string | null; children: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await markCatalogOrdersSeenAction(orderId);
          if (result.error) toast.error(result.error);
          else window.dispatchEvent(new Event(ORDERS_SEEN_EVENT));
        })
      }
    >
      {children}
    </Button>
  );
}
