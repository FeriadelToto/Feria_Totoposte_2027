-- Cierra el panel: solo admin_users.activo puede leer datos personales
-- y escribir. La landing conserva lectura pública de lo que ya muestra.
-- admin_users.user_id es el id de auth.users.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
      and activo = true
  );
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.is_admin() from anon;
grant execute on function public.is_admin() to authenticated;

alter table public.applications enable row level security;
alter table public.users enable row level security;
alter table public.exhibitors enable row level security;
alter table public.editions enable row level security;
alter table public.edition_days enable row level security;
alter table public.categories enable row level security;
alter table public.site_content enable row level security;
alter table public.admin_users enable row level security;
alter table public.application_status_log enable row level security;

-- Datos personales: nada para anon. Lectura y escritura solo si is_admin().
drop policy if exists "Solo admins acceden a solicitudes" on public.applications;
create policy "Solo admins acceden a solicitudes"
  on public.applications
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "users_admin_select" on public.users;
drop policy if exists "Solo admins leen users" on public.users;
create policy "Solo admins leen users"
  on public.users
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Solo admins acceden a expositores" on public.exhibitors;
create policy "Solo admins acceden a expositores"
  on public.exhibitors
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Solo admins leen historial de solicitudes" on public.application_status_log;
create policy "Solo admins leen historial de solicitudes"
  on public.application_status_log
  for select
  to authenticated
  using (public.is_admin());

-- Escritura de la landing: solo admin. La lectura pública se conserva.
drop policy if exists "Admins gestionan ediciones" on public.editions;
create policy "Admins gestionan ediciones"
  on public.editions
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Publico lee ediciones" on public.editions;
create policy "Publico lee ediciones"
  on public.editions
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins gestionan dias" on public.edition_days;
create policy "Admins gestionan dias"
  on public.edition_days
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Publico lee dias publicados" on public.edition_days;
create policy "Publico lee dias publicados"
  on public.edition_days
  for select
  to anon, authenticated
  using (publicado = true);

drop policy if exists "Admins gestionan categorias" on public.categories;
create policy "Admins gestionan categorias"
  on public.categories
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Publico lee categorias activas" on public.categories;
create policy "Publico lee categorias activas"
  on public.categories
  for select
  to anon, authenticated
  using (activa = true);

drop policy if exists "Admins gestionan contenido del sitio" on public.site_content;
create policy "Admins gestionan contenido del sitio"
  on public.site_content
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Publico lee contenido del sitio" on public.site_content;
create policy "Publico lee contenido del sitio"
  on public.site_content
  for select
  to anon, authenticated
  using (true);

-- Nadie se vuelve admin desde la API. El alta es manual o con service_role.
drop policy if exists "Admins ven su propio perfil" on public.admin_users;
drop policy if exists "Superadmins gestionan administradores" on public.admin_users;
drop policy if exists "Admin lee su fila o un admin lee todas" on public.admin_users;
create policy "Admin lee su fila o un admin lee todas"
  on public.admin_users
  for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

alter view public.admin_applications_view set (security_invoker = true);

revoke all on table public.admin_applications_view from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.admin_applications_view from authenticated;
grant select on table public.admin_applications_view to authenticated;

revoke all on table public.applications from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.applications from authenticated;
grant select on table public.applications to authenticated;

revoke all on table public.users from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.users from authenticated;
grant select on table public.users to authenticated;

revoke all on table public.exhibitors from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.exhibitors from authenticated;
grant select on table public.exhibitors to authenticated;

revoke all on table public.application_status_log from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.application_status_log from authenticated;
grant select on table public.application_status_log to authenticated;

revoke all on table public.admin_users from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.admin_users from authenticated;
grant select on table public.admin_users to authenticated;

-- TRUNCATE no pasa por RLS. Un usuario con sesión, aunque no sea admin,
-- no debe poder vaciar estas tablas. El panel solo hace SELECT y UPDATE.
revoke insert, update, delete, truncate, references, trigger
  on table public.editions from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.edition_days from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.categories from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.site_content from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.gallery_media from anon;

revoke truncate, references, trigger on table public.editions from authenticated;
revoke truncate, references, trigger on table public.edition_days from authenticated;
revoke truncate, references, trigger on table public.categories from authenticated;
revoke truncate, references, trigger on table public.site_content from authenticated;
revoke truncate, references, trigger on table public.gallery_media from authenticated;

grant select on table public.editions to anon, authenticated;
grant select on table public.edition_days to anon, authenticated;
grant select on table public.categories to anon, authenticated;
grant select on table public.site_content to anon, authenticated;
grant select on table public.gallery_media to anon, authenticated;
grant update on table public.editions to authenticated;
grant update on table public.edition_days to authenticated;
