"use client";

import { useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImageIcon, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { removeProductPhotoAction, saveProductPhotoAction } from "@/lib/products/photo-actions";
import type { ActionResult } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";

const MAX_SIDE = 900;

/** Foto de celular tem vários MB: reduz no próprio aparelho para um JPEG pequeno antes de enviar. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff"; // PNG transparente não vira fundo preto
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("canvas"))), "image/jpeg", 0.82));
}

export function ProductPhotoCard({ productId, src }: { productId: string; src: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();

  function finish(result: ActionResult) {
    if (result.error) toast.error(result.error);
    else toast.success(result.success ?? "Pronto.");
    router.refresh();
  }

  function pick(file: File | undefined) {
    if (!file) return;
    start(async () => {
      try {
        const data = new FormData();
        data.set("photo", new File([await shrink(file)], "foto.jpg", { type: "image/jpeg" }));
        finish(await saveProductPhotoAction(productId, data));
      } catch {
        toast.error("Não foi possível ler essa imagem. Use PNG, JPG ou WEBP.");
      } finally {
        if (input.current) input.current.value = "";
      }
    });
  }

  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <h2 className="mb-4 text-sm font-semibold text-foreground">Foto no catálogo online</h2>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="Foto do produto" className="h-full w-full object-cover" />
          ) : (
            <ImageIcon className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-label="Arquivo da foto" onChange={(event) => pick(event.target.files?.[0])} />
          <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => input.current?.click()}>
            {pending ? "Enviando..." : src ? "Trocar foto" : "Enviar foto"}
          </Button>
          {src ? (
            <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => start(async () => finish(await removeProductPhotoAction(productId)))}>
              <Trash2 aria-hidden="true" />
              Remover
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
