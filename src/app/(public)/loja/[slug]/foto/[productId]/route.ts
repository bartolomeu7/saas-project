import { isUuid } from "@/lib/booking/validate";
import { isCatalogSlug } from "@/lib/catalog/order";
import { getCatalogPhoto, imageResponse } from "@/lib/catalog/public";

export const dynamic = "force-dynamic";

/** Foto de um produto visível no catálogo. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; productId: string }> }) {
  const { slug, productId } = await params;
  return imageResponse(isCatalogSlug(slug) && isUuid(productId) ? await getCatalogPhoto(slug, productId) : null);
}
