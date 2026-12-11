import { isCatalogSlug } from "@/lib/catalog/order";
import { getCatalogLogo, imageResponse } from "@/lib/catalog/public";

export const dynamic = "force-dynamic";

/** Logo da empresa no catálogo público (só com o catálogo ligado). */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return imageResponse(isCatalogSlug(slug) ? await getCatalogLogo(slug) : null);
}
