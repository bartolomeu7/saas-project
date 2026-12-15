-- Blog do site (/blog): artigos publicados pelos administradores no painel (/admin/blog).
-- Os 6 artigos que já vêm no código continuam no código; aqui ficam os novos. Só rascunho/publicado: não há exclusão.
-- Tudo passa por funções (nada de acesso direto às tabelas): o público só enxerga o que está publicado.

create table public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 90),
  category text not null check (category in ('estoque', 'caixa', 'orcamentos', 'agenda', 'gestao')),
  title text not null check (char_length(title) between 10 and 140),
  meta_title text not null check (char_length(meta_title) between 5 and 60),
  summary text not null check (char_length(summary) between 20 and 160),
  description text not null check (char_length(description) between 80 and 170),
  highlights text[] not null default '{}' check (cardinality(highlights) <= 6),
  body_md text not null check (char_length(body_md) between 200 and 40000),
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'draft' or published_at is not null)
);
create index blog_posts_published_idx on public.blog_posts (published_at desc) where status = 'published';

-- Até 3 imagens por artigo (posição 1 = destaque), guardadas no banco como a logo da empresa.
create table public.blog_post_images (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.blog_posts (id) on delete cascade,
  position smallint not null check (position between 1 and 3),
  content_type text not null check (content_type in ('image/png', 'image/jpeg', 'image/webp')),
  data_base64 text not null check (char_length(data_base64) <= 1500000),
  alt text not null check (char_length(alt) between 5 and 200),
  caption text check (char_length(caption) <= 200),
  updated_at timestamptz not null default now(),
  unique (post_id, position)
);

alter table public.blog_posts enable row level security;
alter table public.blog_post_images enable row level security;
revoke all on public.blog_posts, public.blog_post_images from public, anon, authenticated;
grant all on public.blog_posts, public.blog_post_images to service_role;

-- ---------------------------------------------------------------- leitura pública (só publicados)
-- shortcut: devolve todos os publicados de uma vez (com o texto); paginar se passar de algumas centenas de artigos.
create function public.get_public_blog_posts()
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', p.slug, 'category', p.category, 'title', p.title, 'metaTitle', p.meta_title, 'summary', p.summary,
    'description', p.description, 'highlights', to_jsonb(p.highlights), 'bodyMd', p.body_md,
    'publishedAt', to_char(p.published_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'),
    'updatedAt', to_char(p.updated_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'),
    'images', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'alt', i.alt, 'caption', i.caption) order by i.position), '[]'::jsonb)
               from public.blog_post_images i where i.post_id = p.id)
  ) order by p.published_at desc), '[]'::jsonb)
  from public.blog_posts p where p.status = 'published';
$$;

create function public.get_public_blog_image(p_id uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('contentType', i.content_type, 'data', i.data_base64, 'updatedAt', i.updated_at)
  from public.blog_post_images i join public.blog_posts p on p.id = i.post_id
  where i.id = p_id and p.status = 'published';
$$;

revoke all on function public.get_public_blog_posts(), public.get_public_blog_image(uuid) from public;
grant execute on function public.get_public_blog_posts(), public.get_public_blog_image(uuid) to anon, authenticated;

-- ---------------------------------------------------------------- painel do administrador
create function public.admin_list_blog_posts()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not authorized'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'slug', p.slug, 'title', p.title, 'category', p.category, 'status', p.status,
    'publishedAt', p.published_at, 'updatedAt', p.updated_at) order by p.updated_at desc), '[]'::jsonb)
    from public.blog_posts p);
end $$;

create function public.admin_get_blog_post(p_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not authorized'; end if;
  return (select jsonb_build_object(
    'id', p.id, 'slug', p.slug, 'category', p.category, 'title', p.title, 'metaTitle', p.meta_title, 'summary', p.summary,
    'description', p.description, 'highlights', to_jsonb(p.highlights), 'bodyMd', p.body_md, 'status', p.status,
    'publishedAt', p.published_at, 'updatedAt', p.updated_at,
    'images', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'position', i.position, 'alt', i.alt, 'caption', i.caption) order by i.position), '[]'::jsonb)
               from public.blog_post_images i where i.post_id = p.id))
    from public.blog_posts p where p.id = p_id);
end $$;

-- Imagem de um rascunho (a pré-visualização do painel).
create function public.admin_get_blog_image(p_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not authorized'; end if;
  return (select jsonb_build_object('contentType', i.content_type, 'data', i.data_base64, 'updatedAt', i.updated_at)
          from public.blog_post_images i where i.id = p_id);
end $$;

-- Cria (p_id nulo) ou atualiza o artigo. A primeira vez que vira "published" grava a data de publicação.
create function public.admin_save_blog_post(
  p_id uuid, p_slug text, p_category text, p_title text, p_meta_title text, p_summary text,
  p_description text, p_highlights text[], p_body_md text, p_status text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_old public.blog_posts;
  v_published timestamptz;
begin
  if not public.is_platform_admin() then raise exception 'not authorized'; end if;
  if p_status not in ('draft', 'published') then raise exception using errcode = 'P0001', message = 'Situação inválida.'; end if;

  if v_id is not null then
    select * into v_old from public.blog_posts where id = v_id for update;
    if not found then raise exception using errcode = 'P0001', message = 'Artigo não encontrado.'; end if;
  end if;
  v_published := case when p_status = 'published' then coalesce(v_old.published_at, now()) else v_old.published_at end;

  begin
    if v_id is null then
      insert into public.blog_posts (slug, category, title, meta_title, summary, description, highlights, body_md, status, published_at, created_by)
      values (p_slug, p_category, p_title, p_meta_title, p_summary, p_description, coalesce(p_highlights, '{}'), p_body_md, p_status, v_published, public.current_profile_user_id())
      returning id into v_id;
    else
      update public.blog_posts set slug = p_slug, category = p_category, title = p_title, meta_title = p_meta_title, summary = p_summary,
        description = p_description, highlights = coalesce(p_highlights, '{}'), body_md = p_body_md, status = p_status,
        published_at = v_published, updated_at = now()
      where id = v_id;
    end if;
  exception
    when unique_violation then raise exception using errcode = 'P0001', message = 'Já existe um artigo com este endereço (slug).';
    when check_violation then raise exception using errcode = 'P0001', message = 'Confira os tamanhos dos campos (título, resumo, descrição e texto).';
  end;

  perform public.write_platform_audit_log('platform.blog.saved', 'blog_post', v_id, null, null,
    jsonb_build_object('slug', p_slug, 'status', p_status, 'created', p_id is null));
  return v_id;
end $$;

-- Grava (ou troca) a imagem de uma posição. O servidor já conferiu o tipo pelos primeiros bytes e o tamanho.
create function public.admin_save_blog_image(
  p_post_id uuid, p_position smallint, p_content_type text, p_data_base64 text, p_alt text, p_caption text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.is_platform_admin() then raise exception 'not authorized'; end if;
  if not exists (select 1 from public.blog_posts where id = p_post_id) then raise exception using errcode = 'P0001', message = 'Artigo não encontrado.'; end if;
  begin
    insert into public.blog_post_images (post_id, position, content_type, data_base64, alt, caption)
    values (p_post_id, p_position, p_content_type, p_data_base64, p_alt, nullif(p_caption, ''))
    on conflict (post_id, position) do update set content_type = excluded.content_type, data_base64 = excluded.data_base64,
      alt = excluded.alt, caption = excluded.caption, updated_at = now()
    returning id into v_id;
  exception when check_violation then raise exception using errcode = 'P0001', message = 'Imagem inválida (tipo, tamanho ou texto alternativo).';
  end;
  perform public.write_platform_audit_log('platform.blog.image_saved', 'blog_post', p_post_id, null, null, jsonb_build_object('position', p_position));
  return v_id;
end $$;

-- Só muda o texto alternativo e a legenda, mantendo a imagem.
create function public.admin_update_blog_image_text(p_post_id uuid, p_position smallint, p_alt text, p_caption text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not authorized'; end if;
  begin
    update public.blog_post_images set alt = p_alt, caption = nullif(p_caption, ''), updated_at = now()
    where post_id = p_post_id and position = p_position;
  exception when check_violation then raise exception using errcode = 'P0001', message = 'Texto alternativo inválido (5 a 200 letras).';
  end;
end $$;

create function public.admin_delete_blog_image(p_post_id uuid, p_position smallint)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not authorized'; end if;
  delete from public.blog_post_images where post_id = p_post_id and position = p_position;
  perform public.write_platform_audit_log('platform.blog.image_removed', 'blog_post', p_post_id, null, null, jsonb_build_object('position', p_position));
end $$;

revoke all on function
  public.admin_list_blog_posts(), public.admin_get_blog_post(uuid), public.admin_get_blog_image(uuid),
  public.admin_save_blog_post(uuid, text, text, text, text, text, text, text[], text, text),
  public.admin_save_blog_image(uuid, smallint, text, text, text, text),
  public.admin_update_blog_image_text(uuid, smallint, text, text),
  public.admin_delete_blog_image(uuid, smallint)
from public, anon;
grant execute on function
  public.admin_list_blog_posts(), public.admin_get_blog_post(uuid), public.admin_get_blog_image(uuid),
  public.admin_save_blog_post(uuid, text, text, text, text, text, text, text[], text, text),
  public.admin_save_blog_image(uuid, smallint, text, text, text, text),
  public.admin_update_blog_image_text(uuid, smallint, text, text),
  public.admin_delete_blog_image(uuid, smallint)
to authenticated;
