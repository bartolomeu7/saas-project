import { PageHeader } from "@/components/app/page-header";
import { requirePlatformAdmin } from "@/lib/admin/queries";
import { PostEditor } from "../post-editor";

export const metadata = { title: "Novo artigo" };

export default async function NewBlogPostPage() {
  await requirePlatformAdmin();
  return (
    <div className="flex flex-col gap-6 px-4 py-6 sm:px-6">
      <PageHeader eyebrow="Blog" title="Novo artigo" description="Preencha, envie as imagens e salve como rascunho. Publique quando estiver pronto." />
      <PostEditor />
    </div>
  );
}
