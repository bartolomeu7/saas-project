"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

/** Som do pedido novo: para trocar, substitua o arquivo public/sounds/pedido.wav. */
const SOUND = "/sounds/pedido.wav";
const EVERY_MS = 20_000;
/** A tela de pedidos avisa o sino para conferir de novo na hora. */
export const ORDERS_SEEN_EVENT = "primeges:pedidos-vistos";

// O sino pergunta ao servidor; o menu lateral só lê o número (no celular ele monta depois, por isso o valor fica guardado).
let unseen = 0;
const listeners = new Set<() => void>();
function setUnseen(count: number) {
  unseen = count;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const useUnseenOrders = () => useSyncExternalStore(subscribe, () => unseen, () => 0);

/**
 * Sino do painel: hoje só avisa de pedido novo do catálogo online. Pergunta ao servidor a cada 20 s enquanto o catálogo
 * está ligado ou há pedido sem ver; o navegador só toca o som depois que a pessoa clicou em algo na página.
 */
export function NotificationButton() {
  const router = useRouter();
  const pathname = usePathname();
  const count = useUnseenOrders();
  const [open, setOpen] = useState(false);
  const latest = useRef<number | null>(null);
  const path = useRef(pathname);
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;

    async function check() {
      try {
        const response = await fetch("/api/catalogo/novos", { cache: "no-store" });
        if (!response.ok || stopped) return;
        const data = (await response.json()) as { enabled: boolean; count?: number; latest?: number };
        setUnseen(data.count ?? 0);
        // catálogo desligado e nada pendente: não há o que esperar (a próxima carga da página confere de novo)
        if (!data.enabled && !data.count) clearInterval(timer);
        const number = data.latest ?? 0;
        if (latest.current !== null && number > latest.current) {
          void new Audio(SOUND).play().catch(() => {});
          toast.info(`Novo pedido online #${number}`, { position: "top-center", duration: 15_000, action: { label: "Ver", onClick: () => router.push("/app/pedidos") } });
        }
        // a tela de pedidos acompanha o que outra pessoa mudou (etapa ou pedido novo)
        if (path.current === "/app/pedidos" && document.visibilityState === "visible") router.refresh();
        latest.current = Math.max(latest.current ?? 0, number);
      } catch {
        // sem rede: tenta no próximo ciclo
      }
    }

    void check();
    timer = setInterval(check, EVERY_MS);
    window.addEventListener(ORDERS_SEEN_EVENT, check);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener(ORDERS_SEEN_EVENT, check);
    };
  }, [router]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relative h-9 w-9 rounded-full text-muted-foreground hover:text-foreground"
          aria-label={count ? `Notificações: ${count} pedido(s) novo(s)` : "Notificações"}
        >
          <Bell className="!size-[18px]" strokeWidth={1.75} />
          {count > 0 && (
            <span aria-hidden="true" className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
              {count > 9 ? "9+" : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64">
        <p className="text-sm font-medium text-foreground">Notificações</p>
        {count > 0 ? (
          <Link href="/app/pedidos" onClick={() => setOpen(false)} className="mt-1 block text-sm underline underline-offset-4">
            {count === 1 ? "1 pedido novo" : `${count} pedidos novos`}
          </Link>
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">
            Nenhuma notificação por enquanto.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
