import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { requirePlatformAdmin } from "@/lib/admin/queries";
import { getAdminBlogPost } from "@/lib/blog/admin-queries";
import { PostEditor } from "../post-editor";

export const metadata = { title: "Editar artigo" };
export const dynamic = "force-dynamic";

export default async function EditBlogPostPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePlatformAdmin();
  const post = await getAdminBlogPost((await params).id);
  if (!post) notFound();
  return (
    <div className="flex flex-col gap-6 px-4 py-6 sm:px-6">
      <PageHeader eyebrow="Blog" title="Editar artigo" description={post.status === "published" ? "Publicado: as alterações aparecem no site ao salvar." : "Rascunho: só você vê, pela pré-visualização."} />
      <PostEditor post={post} />
    </div>
  );
}
