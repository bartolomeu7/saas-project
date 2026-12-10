"use client";

import { useEffect } from "react";
import { toast } from "sonner";

/** Mostra o aviso deixado por uma Server Action (ver lib/flash.ts) e apaga o cookie. */
export function FlashToast() {
  useEffect(() => {
    // shortcut: confere o cookie 2x por segundo; vale para redirect, para a mesma tela e para botão que some.
    const timer = setInterval(() => {
      const raw = document.cookie.match(/(?:^|; )pg_flash=([^;]*)/)?.[1];
      if (!raw) return;
      document.cookie = "pg_flash=; Max-Age=0; path=/";
      toast.dismiss();
      toast.success(decodeURIComponent(raw));
    }, 500);
    return () => clearInterval(timer);
  }, []);
  return null;
}
