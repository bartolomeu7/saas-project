import { NextResponse } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

type Found = { contentType: string; data: string; updatedAt: string };

/**
 * Imagem de um artigo do blog guardada no banco. Artigo publicado: qualquer pessoa vê. Rascunho: só administrador logado
 * (a pré-visualização do painel). Cabeçalhos que impedem o navegador de tratar o arquivo como página ou script.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Imagem não encontrada." }, { status: 404 });

  let found: Found | null = null;
  let isPublic = true;
  try {
    const { data } = await createPublicClient().rpc("get_public_blog_image", { p_id: id }).abortSignal(AbortSignal.timeout(5_000));
    found = (data as Found | null) ?? null;
    if (!found) {
      const session = (await createSessionClient()) as any;
      const { data: draft } = await session.rpc("admin_get_blog_image", { p_id: id });
      found = (draft as Found | null) ?? null;
      isPublic = false;
    }
  } catch {
    found = null;
  }
  if (!found || !TYPES.has(found.contentType)) return NextResponse.json({ error: "Imagem não encontrada." }, { status: 404, headers: { "cache-control": "no-store" } });

  const bytes = Buffer.from(found.data, "base64");
  const etag = `"${Date.parse(found.updatedAt) || 0}-${bytes.length}"`;
  const headers = {
    "cache-control": isPublic ? "public, max-age=300, must-revalidate" : "private, no-store",
    etag,
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
    "content-disposition": "inline",
  };
  if (request.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers });
  return new NextResponse(new Uint8Array(bytes), { status: 200, headers: { ...headers, "content-type": found.contentType, "content-length": String(bytes.length) } });
}
