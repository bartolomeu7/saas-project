-- Volta da 20261218000000_blog_posts (apaga os artigos e as imagens publicados pelo painel; os do código não mudam).
drop function if exists public.admin_delete_blog_image(uuid, smallint);
drop function if exists public.admin_update_blog_image_text(uuid, smallint, text, text);
drop function if exists public.admin_save_blog_image(uuid, smallint, text, text, text, text);
drop function if exists public.admin_save_blog_post(uuid, text, text, text, text, text, text, text[], text, text);
drop function if exists public.admin_get_blog_image(uuid);
drop function if exists public.admin_get_blog_post(uuid);
drop function if exists public.admin_list_blog_posts();
drop function if exists public.get_public_blog_image(uuid);
drop function if exists public.get_public_blog_posts();
drop table if exists public.blog_post_images;
drop table if exists public.blog_posts;
