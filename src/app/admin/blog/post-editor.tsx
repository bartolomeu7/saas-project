"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { BLOG_CATEGORIES } from "@/content/blog";
import { saveBlogPostAction } from "@/lib/admin/blog-actions";
import { slugify } from "@/lib/blog/markdown";
import type { AdminBlogPost } from "@/lib/blog/admin-queries";

const SLOT_LABELS = ["1 · Destaque (aparece no card e no topo)", "2 · No texto", "3 · No texto"];

const HELP = `## Subtítulo (aparece no índice)
### Sub-subtítulo
Parágrafo normal, com **negrito** e [link para o site](/recursos).
- item de lista
1. item numerado
> Modelo de mensagem (ganha botão Copiar)
| Coluna A | Coluna B |
| --- | --- |
| 1 | 2 |
![descrição](img:2)   (coloca a imagem 2 aqui)
Termine com "## Perguntas frequentes" e "### Pergunta?" + resposta.`;

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Criar ou editar um artigo do blog. Salvar rascunho não mostra nada no site; Publicar sim. */
export function PostEditor({ post }: { post?: AdminBlogPost }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [slug, setSlug] = useState(post?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(post));
  const published = post?.status === "published";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const formData = new FormData(event.currentTarget);
    formData.set("status", submitter?.value === "published" ? "published" : "draft");
    if (post) formData.set("id", post.id);
    startTransition(async () => {
      const result = await saveBlogPostAction(formData);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success ?? "Salvo.");
      if (result.id && !post) router.replace(`/admin/blog/${result.id}`);
      else router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex max-w-4xl flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Dados do artigo</CardTitle>
          <CardDescription>O título, o resumo e a descrição aparecem no card, na aba do navegador e no Google.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field label="Título do artigo" hint="10 a 140 letras. É o título grande da página.">
            <Input
              name="title"
              required
              defaultValue={post?.title}
              onChange={(e) => !slugTouched && setSlug(slugify(e.target.value))}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Endereço (slug)" hint={`Fica /blog/${slug || "endereco-do-artigo"}. Só letras minúsculas, números e hífen.`}>
              <Input name="slug" required value={slug} onChange={(e) => { setSlug(e.target.value); setSlugTouched(true); }} />
            </Field>
            <Field label="Categoria">
              <NativeSelect name="category" required defaultValue={post?.category ?? ""}>
                <option value="" disabled>Escolha…</option>
                {BLOG_CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </NativeSelect>
            </Field>
          </div>
          <Field label="Título da aba do navegador" hint="5 a 60 letras. O site acrescenta “| Prime Ges”.">
            <Input name="metaTitle" required defaultValue={post?.metaTitle} />
          </Field>
          <Field label="Resumo do card" hint="20 a 160 letras. Aparece no card e logo abaixo do título.">
            <Textarea name="summary" required rows={2} defaultValue={post?.summary} />
          </Field>
          <Field label="Descrição para o Google" hint="80 a 170 letras.">
            <Textarea name="description" required rows={2} defaultValue={post?.description} />
          </Field>
          <Field label="Resumo rápido (opcional)" hint="Um item por linha, até 6. Aparece no topo do artigo.">
            <Textarea name="highlights" rows={4} defaultValue={post?.highlights.join("\n")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Texto</CardTitle>
          <CardDescription>Entre 200 e 40.000 letras (artigos de 6.000 a 9.000 costumam ficar bons). Formato simples, sem HTML.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Textarea name="bodyMd" required rows={24} defaultValue={post?.bodyMd} className="font-mono text-sm" />
          <details className="rounded-md border border-border p-3 text-sm">
            <summary className="cursor-pointer font-medium">Como formatar</summary>
            <pre className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">{HELP}</pre>
          </details>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Imagens</CardTitle>
          <CardDescription>Até 3 por artigo (PNG, JPG ou WEBP, até 1 MB, proporção 16:9, por exemplo 1200 × 675). Para publicar, a imagem 1 é obrigatória. O texto alternativo descreve a imagem para quem não enxerga.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          {[1, 2, 3].map((position) => {
            const current = post?.images.find((image) => image.position === position);
            return (
              <fieldset key={position} className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-[200px_minmax(0,1fr)]">
                <legend className="px-1 text-sm font-medium">Imagem {SLOT_LABELS[position - 1]}</legend>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {current ? <img src={`/blog/img/${current.id}`} alt={current.alt} className="aspect-video w-full rounded-md border border-border object-cover" /> : <div className="flex aspect-video items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">Sem imagem</div>}
                <div className="flex flex-col gap-3">
                  <Field label={current ? "Trocar imagem" : "Enviar imagem"}>
                    <Input type="file" name={`image${position}`} accept="image/png,image/jpeg,image/webp" />
                  </Field>
                  <Field label="Texto alternativo">
                    <Input name={`alt${position}`} defaultValue={current?.alt} maxLength={200} />
                  </Field>
                  <Field label="Legenda (opcional)">
                    <Input name={`caption${position}`} defaultValue={current?.caption ?? ""} maxLength={200} />
                  </Field>
                  {current && (
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                      <input type="checkbox" name={`remove${position}`} /> Remover esta imagem
                    </label>
                  )}
                </div>
              </fieldset>
            );
          })}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" name="status" value="published" disabled={pending}>
          {published ? "Salvar e manter publicado" : "Publicar"}
        </Button>
        <Button type="submit" name="status" value="draft" variant="outline" disabled={pending}>
          {published ? "Voltar para rascunho" : "Salvar rascunho"}
        </Button>
        {post && (
          <Link href={`/blog/previa/${post.id}`} target="_blank" className={buttonVariants({ variant: "ghost" })}>
            Pré-visualizar
          </Link>
        )}
        <Link href="/admin/blog" className={buttonVariants({ variant: "ghost" })}>Voltar à lista</Link>
        {pending && <span className="text-sm text-muted-foreground">Salvando…</span>}
      </div>
    </form>
  );
}
