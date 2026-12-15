import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BLOG_CATEGORIES, POSTS } from "@/content/blog";
import { requirePlatformAdmin } from "@/lib/admin/queries";
import { listAdminBlogPosts } from "@/lib/blog/admin-queries";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Blog" };
export const dynamic = "force-dynamic";

const categoryName = (slug: string) => BLOG_CATEGORIES.find((c) => c.slug === slug)?.name ?? slug;

/** Artigos do blog: os publicados pelo painel (editáveis) e os que já vêm no código (só leitura). */
export default async function AdminBlogPage() {
  await requirePlatformAdmin();
  const rows = await listAdminBlogPosts();
  return (
    <div className="flex flex-col gap-6 px-4 py-6 sm:px-6">
      <PageHeader
        eyebrow="Operação"
        title="Blog"
        description="Escreva, salve como rascunho e publique os artigos do site. Só o que está publicado aparece em /blog."
        actions={
          <Link href="/admin/blog/new" className={buttonVariants({ size: "sm" })}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Novo artigo
          </Link>
        }
      />
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Artigo</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Atualizado</TableHead>
                <TableHead className="text-right">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">Nenhum artigo criado pelo painel ainda.</TableCell>
                </TableRow>
              )}
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="max-w-[28rem] font-medium">{row.title}<span className="block text-xs font-normal text-muted-foreground">/blog/{row.slug}</span></TableCell>
                  <TableCell>{categoryName(row.category)}</TableCell>
                  <TableCell><Badge variant={row.status === "published" ? "success" : "muted"}>{row.status === "published" ? "Publicado" : "Rascunho"}</Badge></TableCell>
                  <TableCell>{formatDateTime(row.updatedAt)}</TableCell>
                  <TableCell className="text-right">
                    <Link href={`/admin/blog/${row.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Editar</Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <section aria-labelledby="no-codigo" className="flex flex-col gap-2">
        <h2 id="no-codigo" className="text-base font-semibold">Já publicados pelo código ({POSTS.length})</h2>
        <p className="text-sm text-muted-foreground">Estes vêm com o site e não são editados aqui.</p>
        <ul className="grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
          {POSTS.map((post) => (
            <li key={post.slug}><Link href={`/blog/${post.slug}`} className="underline underline-offset-4 hover:text-foreground">{post.title}</Link></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
