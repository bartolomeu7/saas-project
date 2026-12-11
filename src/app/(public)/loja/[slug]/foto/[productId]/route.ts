import { NextResponse } from "next/server";
import { isUuid } from "@/lib/booking/validate";
import { isCatalogSlug } from "@/lib/catalog/order";
import { getCatalogPhoto } from "@/lib/catalog/public";

export const dynamic = "force-dynamic";

/** Foto de um produto visível no catálogo. O endereço muda quando a foto muda (?v=), por isso pode ficar em cache. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; productId: string }> }) {
  const { slug, productId } = await params;
  const photo = isCatalogSlug(slug) && isUuid(productId) ? await getCatalogPhoto(slug, productId) : null;
  if (!photo) return new NextResponse(null, { status: 404, headers: { "cache-control": "no-store" } });

  return new NextResponse(new Uint8Array(photo.bytes), {
    headers: {
      "content-type": photo.contentType,
      "cache-control": "public, max-age=3600",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}
