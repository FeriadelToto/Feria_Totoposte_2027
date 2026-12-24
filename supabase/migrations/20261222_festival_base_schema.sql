-- Esquema público del Festival del Totoposte, tomado de la base en uso.
-- Va antes de 20261223_admin_lockdown.sql, 20261223_submit_application_guard.sql
-- y 20261223_applications_log_after_insert.sql. Esos tres archivos no se modifican.
--
-- No aplicar este archivo en el proyecto actual: las tablas ya existen.
-- Sirve para dejar el esquema completo en git y para levantar una base vacía.
-- En una base vacía, después de este archivo se pueden volver a ejecutar los
-- tres de 20261223: están escritos para poder repetirse.

create sequence if not exists public.application_folio_seq
  as bigint
  start with 1
  increment by 1
  minvalue 1
  no maxvalue
  cache 1;

create table if not exists public.admin_users (
  user_id uuid not null,
  nombre text not null,
  email text not null,
  rol text not null default 'editor',
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  constraint admin_users_pkey primary key (user_id),
  constraint admin_users_email_key unique (email),
  constraint admin_users_rol_check check (rol = any (array['superadmin'::text, 'editor'::text])),
  constraint admin_users_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

create table if not exists public.categories (
  id uuid not null default gen_random_uuid(),
  nombre text not null,
  descripcion text not null default '',
  activa boolean not null default true,
  orden integer not null default 0,
  created_at timestamptz not null default now(),
  constraint categories_pkey primary key (id),
  constraint categories_nombre_key unique (nombre),
  constraint categories_nombre_len check (char_length(trim(both from nombre)) >= 2 and char_length(trim(both from nombre)) <= 80)
);

create table if not exists public.editions (
  id uuid not null default gen_random_uuid(),
  nombre text not null,
  slug text not null,
  anio integer not null,
  fecha_inicio date,
  fecha_fin date,
  ubicacion text,
  descripcion text not null default '',
  estado text not null default 'planeacion',
  convocatoria_abierta boolean not null default false,
  es_actual boolean not null default false,
  cupo_maximo integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint editions_pkey primary key (id),
  constraint editions_slug_key unique (slug),
  constraint editions_anio_check check (anio >= 2020 and anio <= 2100),
  constraint editions_check check (fecha_fin is null or fecha_inicio is null or fecha_fin >= fecha_inicio),
  constraint editions_cupo_maximo_check check (cupo_maximo is null or cupo_maximo > 0),
  constraint editions_estado_check check (estado = any (array['planeacion'::text, 'proxima'::text, 'en_curso'::text, 'finalizada'::text])),
  constraint editions_no_call_when_finished check (estado <> 'finalizada' or convocatoria_abierta = false),
  constraint editions_nombre_len check (char_length(trim(both from nombre)) >= 3 and char_length(trim(both from nombre)) <= 120),
  constraint editions_tres_dias check (fecha_inicio is null or fecha_fin is null or fecha_fin = (fecha_inicio + 2))
);

create unique index if not exists idx_single_current_edition
  on public.editions (es_actual)
  where es_actual = true;

create table if not exists public.edition_days (
  id uuid not null default gen_random_uuid(),
  edition_id uuid not null,
  numero smallint not null,
  fecha date,
  titulo text not null,
  resumen text not null default '',
  publicado boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint edition_days_pkey primary key (id),
  constraint edition_days_edition_id_numero_key unique (edition_id, numero),
  constraint edition_days_numero_check check (numero >= 1 and numero <= 3),
  constraint edition_days_resumen_check check (char_length(resumen) <= 4000),
  constraint edition_days_titulo_check check (char_length(trim(both from titulo)) >= 1 and char_length(trim(both from titulo)) <= 80),
  constraint edition_days_edition_id_fkey foreign key (edition_id) references public.editions(id) on delete cascade
);

create index if not exists idx_edition_days_publicados
  on public.edition_days (edition_id, numero)
  where publicado = true;

create table if not exists public.exhibitors (
  id uuid not null default gen_random_uuid(),
  nombre text not null,
  negocio text not null,
  telefono text not null,
  correo text,
  municipio text,
  categoria_id uuid not null,
  descripcion_producto text,
  redes_sociales text,
  observaciones text,
  acepto_privacidad boolean not null,
  fecha_registro timestamptz not null default now(),
  usuario text,
  constraint exhibitors_pkey primary key (id),
  constraint exhibitors_acepto_privacidad_check check (acepto_privacidad = true),
  constraint exhibitors_categoria_id_fkey foreign key (categoria_id) references public.categories(id) on delete restrict,
  constraint exhibitors_correo_check check (correo ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
  constraint exhibitors_desc_len check (char_length(trim(both from descripcion_producto)) >= 10 and char_length(trim(both from descripcion_producto)) <= 2000),
  constraint exhibitors_descripcion_producto_check check (char_length(trim(both from descripcion_producto)) >= 10),
  constraint exhibitors_municipio_check check (char_length(trim(both from municipio)) >= 2),
  constraint exhibitors_municipio_len check (char_length(trim(both from municipio)) >= 2 and char_length(trim(both from municipio)) <= 120),
  constraint exhibitors_negocio_check check (char_length(trim(both from negocio)) >= 2),
  constraint exhibitors_negocio_len check (char_length(trim(both from negocio)) >= 2 and char_length(trim(both from negocio)) <= 160),
  constraint exhibitors_nombre_check check (char_length(trim(both from nombre)) >= 3),
  constraint exhibitors_nombre_len check (char_length(trim(both from nombre)) >= 3 and char_length(trim(both from nombre)) <= 120),
  constraint exhibitors_obs_len check (observaciones is null or char_length(observaciones) <= 1000),
  constraint exhibitors_redes_len check (redes_sociales is null or char_length(redes_sociales) <= 500),
  constraint exhibitors_tel_len check (char_length(regexp_replace(telefono, '[^0-9]', '', 'g')) >= 10 and char_length(regexp_replace(telefono, '[^0-9]', '', 'g')) <= 15),
  constraint exhibitors_telefono_check check (char_length(regexp_replace(telefono, '[^0-9]', '', 'g')) >= 10),
  constraint exhibitors_usuario_len check (usuario is null or (char_length(trim(both from usuario)) >= 2 and char_length(trim(both from usuario)) <= 80))
);

create index if not exists idx_exhibitors_categoria on public.exhibitors (categoria_id);

create table if not exists public.applications (
  id uuid not null default gen_random_uuid(),
  folio text not null,
  exhibitor_id uuid not null,
  edition_id uuid not null,
  estado text not null default 'pendiente',
  contactado boolean not null default false,
  fecha_contacto timestamptz,
  comentarios_administrativos text,
  correo_normalizado text,
  telefono_normalizado text not null,
  fecha_solicitud timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  requiere_luz boolean not null default false,
  requiere_gas boolean not null default false,
  medidas_stand text,
  notas_montaje text,
  pago_estado text not null default 'pendiente',
  llego boolean not null default false,
  hora_llegada timestamptz,
  constraint applications_pkey primary key (id),
  constraint applications_folio_key unique (folio),
  constraint applications_comments_len check (comentarios_administrativos is null or char_length(comentarios_administrativos) <= 4000),
  constraint applications_edition_id_fkey foreign key (edition_id) references public.editions(id) on delete restrict,
  constraint applications_estado_check check (estado = any (array['pendiente'::text, 'en_revision'::text, 'aprobada'::text, 'rechazada'::text])),
  constraint applications_exhibitor_id_fkey foreign key (exhibitor_id) references public.exhibitors(id) on delete cascade,
  constraint applications_medidas_stand_check check (medidas_stand is null or char_length(medidas_stand) <= 120),
  constraint applications_notas_montaje_check check (notas_montaje is null or char_length(notas_montaje) <= 1000),
  constraint applications_pago_estado_check check (pago_estado = any (array['pendiente'::text, 'sena'::text, 'liquidado'::text, 'cancelado'::text])),
  constraint applications_phone_norm_len check (char_length(telefono_normalizado) = 10),
  constraint uq_application_edition_email unique (edition_id, correo_normalizado),
  constraint uq_application_edition_phone unique (edition_id, telefono_normalizado)
);

create index if not exists idx_applications_edition_estado on public.applications (edition_id, estado);
create index if not exists idx_applications_exhibitor on public.applications (exhibitor_id);
create index if not exists idx_applications_fecha on public.applications (fecha_solicitud desc);
create index if not exists idx_applications_llegada on public.applications (llego);
create index if not exists idx_applications_pago on public.applications (pago_estado);

create table if not exists public.application_status_log (
  id uuid not null default gen_random_uuid(),
  application_id uuid not null,
  estado_anterior text,
  estado_nuevo text not null,
  contactado boolean,
  actor_id uuid,
  created_at timestamptz not null default now(),
  constraint application_status_log_pkey primary key (id),
  constraint application_status_log_application_id_fkey foreign key (application_id) references public.applications(id) on delete cascade
);

create index if not exists idx_status_log_application
  on public.application_status_log (application_id, created_at desc);

create table if not exists public.gallery_media (
  id uuid not null default gen_random_uuid(),
  edition_id uuid,
  titulo text not null,
  categoria_galeria text not null,
  storage_path text not null,
  alt_text text not null,
  publicada boolean not null default true,
  orden integer not null default 0,
  created_at timestamptz not null default now(),
  constraint gallery_media_pkey primary key (id),
  constraint gallery_media_categoria_galeria_check check (categoria_galeria = any (array['archivo_2026'::text, 'gastronomia'::text, 'expositores'::text, 'cultura'::text])),
  constraint gallery_media_edition_id_fkey foreign key (edition_id) references public.editions(id) on delete set null,
  constraint gallery_path_len check (char_length(storage_path) >= 1 and char_length(storage_path) <= 500),
  constraint gallery_path_unique unique (storage_path),
  constraint gallery_titulo_len check (char_length(trim(both from titulo)) >= 1 and char_length(trim(both from titulo)) <= 160)
);

create index if not exists idx_gallery_edition on public.gallery_media (edition_id);
create index if not exists idx_gallery_publicada_orden on public.gallery_media (publicada, orden);

create table if not exists public.site_content (
  id uuid not null default gen_random_uuid(),
  clave text not null,
  seccion text not null,
  etiqueta text not null,
  contenido text not null,
  ultima_actualizacion timestamptz not null default now(),
  constraint site_content_pkey primary key (id),
  constraint site_content_clave_key unique (clave),
  constraint site_content_len check (char_length(contenido) <= 8000)
);

create table if not exists public.users (
  id uuid not null default gen_random_uuid(),
  name text not null,
  phone text not null,
  business text not null,
  username text not null,
  social_networks text not null,
  modality text not null,
  privacy_accepted boolean not null default false,
  created_at timestamptz not null default now(),
  constraint users_pkey primary key (id),
  constraint users_business_len check (char_length(trim(both from business)) >= 2),
  constraint users_modality_len check (char_length(trim(both from modality)) >= 2),
  constraint users_name_len check (char_length(trim(both from name)) >= 3),
  constraint users_phone_len check (char_length(regexp_replace(phone, '[^0-9]', '', 'g')) >= 10),
  constraint users_privacy_required check (privacy_accepted = true),
  constraint users_social_len check (char_length(trim(both from social_networks)) >= 2 and char_length(trim(both from social_networks)) <= 500),
  constraint users_username_len check (char_length(trim(both from username)) >= 2 and char_length(trim(both from username)) <= 80)
);

create or replace function public.guard_editions()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if tg_op = 'DELETE' then
    if old.es_actual then
      raise exception 'EDICION_ACTUAL_REQUERIDA: No se puede borrar la edición marcada como actual.';
    end if;
    return old;
  end if;

  if new.estado = 'finalizada' then
    new.convocatoria_abierta = false;
  end if;

  if tg_op = 'UPDATE' and old.es_actual and not new.es_actual then
    if not exists (
      select 1 from public.editions where es_actual = true and id <> new.id
    ) then
      raise exception 'EDICION_ACTUAL_REQUERIDA: Debe quedar una edición actual.';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.guard_last_superadmin()
returns trigger
language plpgsql
set search_path to 'public'
as $$
declare
  v_remaining integer;
begin
  if tg_op = 'DELETE' then
    if old.rol = 'superadmin' and old.activo then
      select count(*) into v_remaining
      from public.admin_users
      where rol = 'superadmin' and activo = true and user_id <> old.user_id;
      if v_remaining = 0 then
        raise exception 'ULTIMO_SUPERADMIN: No se puede quitar al último superadmin activo.';
      end if;
    end if;
    return old;
  end if;

  new.email = lower(trim(new.email));

  if tg_op = 'UPDATE'
     and old.rol = 'superadmin' and old.activo
     and (new.rol <> 'superadmin' or new.activo = false) then
    select count(*) into v_remaining
    from public.admin_users
    where rol = 'superadmin' and activo = true and user_id <> old.user_id;
    if v_remaining = 0 then
      raise exception 'ULTIMO_SUPERADMIN: No se puede quitar al último superadmin activo.';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
      and activo = true
  );
$$;

create or replace function public.log_application_change()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if tg_op = 'INSERT' then
    raise exception 'log_application_change solo registra actualizaciones.';
  end if;

  if new.contactado and not old.contactado and new.fecha_contacto is null then
    new.fecha_contacto = now();
  elsif not new.contactado then
    new.fecha_contacto = null;
  end if;

  if new.estado is distinct from old.estado or new.contactado is distinct from old.contactado then
    insert into public.application_status_log (
      application_id, estado_anterior, estado_nuevo, contactado, actor_id
    ) values (
      new.id, old.estado, new.estado, new.contactado, auth.uid()
    );
  end if;

  return new;
end;
$$;

create or replace function public.log_application_insert()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  insert into public.application_status_log (
    application_id, estado_anterior, estado_nuevo, contactado, actor_id
  ) values (
    new.id, null, new.estado, new.contactado, auth.uid()
  );
  return new;
end;
$$;

create or replace function public.normalize_phone(p_telefono text)
returns text
language sql
immutable
set search_path to 'public'
as $$
  select right(regexp_replace(coalesce(p_telefono, ''), '[^0-9]', '', 'g'), 10);
$$;

create or replace function public.submit_exhibitor_application(
  p_nombre text,
  p_negocio text,
  p_telefono text,
  p_redes_sociales text,
  p_usuario text default null,
  p_categoria_id uuid default null,
  p_acepto_privacidad boolean default false,
  p_correo text default null,
  p_municipio text default null,
  p_descripcion_producto text default null,
  p_observaciones text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_edition record;
  v_correo_norm text;
  v_tel_digits text;
  v_exhibitor_id uuid;
  v_folio text;
  v_fecha timestamptz;
  v_ocupados integer;
  v_usuario text;
  v_categoria_nombre text;
  v_observaciones text;
begin
  if p_acepto_privacidad is distinct from true then
    raise exception 'PRIVACIDAD_REQUERIDA: Debes aceptar el aviso de privacidad para continuar.';
  end if;

  select id, nombre, anio, convocatoria_abierta, cupo_maximo
    into v_edition
  from public.editions
  where es_actual = true
  for update;

  if not found or v_edition.convocatoria_abierta is distinct from true then
    raise exception 'CONVOCATORIA_CERRADA: La convocatoria de expositores no se encuentra abierta en este momento.';
  end if;

  select nombre into v_categoria_nombre
  from public.categories
  where id = p_categoria_id and activa = true;

  if not found then
    raise exception 'CATEGORIA_INVALIDA: La modalidad seleccionada no está disponible.';
  end if;

  v_tel_digits := regexp_replace(coalesce(p_telefono, ''), '[^0-9]', '', 'g');
  v_correo_norm := nullif(lower(trim(coalesce(p_correo, ''))), '');
  v_usuario := nullif(trim(coalesce(p_usuario, '')), '');
  v_observaciones := nullif(trim(coalesce(p_observaciones, '')), '');

  if char_length(trim(coalesce(p_nombre, ''))) not between 3 and 120
     or char_length(trim(coalesce(p_negocio, ''))) not between 2 and 120
     or (v_usuario is not null and char_length(v_usuario) not between 2 and 80)
     or char_length(trim(coalesce(p_redes_sociales, ''))) not between 2 and 100
     or char_length(v_tel_digits) <> 10 then
    raise exception 'DATOS_INVALIDOS: Revisa nombre, teléfono, negocio y redes.';
  end if;

  if v_categoria_nombre ilike 'Otros%' and (v_observaciones is null or char_length(v_observaciones) not between 3 and 200) then
    raise exception 'DATOS_INVALIDOS: Escribe cuál es tu modalidad.';
  end if;

  if v_observaciones is not null and char_length(v_observaciones) > 200 then
    raise exception 'DATOS_INVALIDOS: La modalidad escrita es demasiado larga.';
  end if;

  if v_edition.cupo_maximo is not null then
    select count(*) into v_ocupados
    from public.applications
    where edition_id = v_edition.id and estado <> 'rechazada';
    if v_ocupados >= v_edition.cupo_maximo then
      raise exception 'CUPO_LLENO: La edición actual ya no tiene lugares disponibles.';
    end if;
  end if;

  insert into public.exhibitors (
    nombre, negocio, telefono, correo, municipio, categoria_id,
    descripcion_producto, redes_sociales, observaciones, acepto_privacidad, usuario
  ) values (
    trim(p_nombre), trim(p_negocio), v_tel_digits, v_correo_norm,
    nullif(trim(coalesce(p_municipio, '')), ''), p_categoria_id,
    nullif(trim(coalesce(p_descripcion_producto, '')), ''),
    trim(p_redes_sociales), v_observaciones, true, v_usuario
  ) returning id into v_exhibitor_id;

  v_folio := 'FTE-' || v_edition.anio || '-' || lpad(nextval('public.application_folio_seq')::text, 4, '0');

  insert into public.applications (folio, exhibitor_id, edition_id, estado, correo_normalizado, telefono_normalizado)
  values (
    v_folio,
    v_exhibitor_id,
    v_edition.id,
    'pendiente',
    coalesce(v_correo_norm, 'sin-correo-' || v_exhibitor_id::text),
    v_tel_digits
  )
  returning fecha_solicitud into v_fecha;

  return jsonb_build_object(
    'folio', v_folio,
    'edicion', v_edition.nombre,
    'estado', 'pendiente',
    'fecha_solicitud', v_fecha
  );
exception
  when unique_violation then
    raise exception 'REGISTRO_DUPLICADO: Ya existe una solicitud con este teléfono para la edición actual.';
end;
$$;

create or replace function public.sync_edition_days()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  insert into public.edition_days (edition_id, numero, fecha, titulo)
  select new.id, n, case when new.fecha_inicio is null then null else new.fecha_inicio + (n - 1) end,
         'Día ' || n
  from generate_series(1, 3) as n
  on conflict (edition_id, numero) do update
    set fecha = excluded.fecha;

  return new;
end;
$$;

create or replace function public.touch_site_content()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  new.ultima_actualizacion = now();
  return new;
end;
$$;

drop trigger if exists trg_admin_users_guard on public.admin_users;
create trigger trg_admin_users_guard
before insert or delete or update on public.admin_users
for each row execute function public.guard_last_superadmin();

drop trigger if exists trg_applications_log on public.applications;
create trigger trg_applications_log
before update on public.applications
for each row execute function public.log_application_change();

drop trigger if exists trg_applications_log_insert on public.applications;
create trigger trg_applications_log_insert
after insert on public.applications
for each row execute function public.log_application_insert();

drop trigger if exists trg_applications_updated_at on public.applications;
create trigger trg_applications_updated_at
before update on public.applications
for each row execute function public.handle_updated_at();

drop trigger if exists trg_edition_days_updated_at on public.edition_days;
create trigger trg_edition_days_updated_at
before update on public.edition_days
for each row execute function public.handle_updated_at();

drop trigger if exists trg_editions_guard on public.editions;
create trigger trg_editions_guard
before delete or update on public.editions
for each row execute function public.guard_editions();

drop trigger if exists trg_editions_sync_days on public.editions;
create trigger trg_editions_sync_days
after insert or update of fecha_inicio, fecha_fin on public.editions
for each row execute function public.sync_edition_days();

drop trigger if exists trg_editions_updated_at on public.editions;
create trigger trg_editions_updated_at
before update on public.editions
for each row execute function public.handle_updated_at();

drop trigger if exists trg_site_content_touch on public.site_content;
create trigger trg_site_content_touch
before update on public.site_content
for each row execute function public.touch_site_content();

create or replace view public.admin_applications_view
with (security_invoker = true) as
select
  a.id as application_id,
  a.folio,
  a.estado,
  a.contactado,
  a.fecha_contacto,
  a.comentarios_administrativos,
  a.fecha_solicitud,
  a.updated_at,
  e.id as exhibitor_id,
  e.nombre,
  e.negocio,
  e.telefono,
  e.correo,
  e.municipio,
  e.descripcion_producto,
  e.redes_sociales,
  e.observaciones,
  e.usuario,
  c.id as categoria_id,
  c.nombre as categoria_nombre,
  ed.id as edition_id,
  ed.nombre as edicion_nombre,
  ed.anio as edicion_anio
from public.applications a
join public.exhibitors e on e.id = a.exhibitor_id
join public.categories c on c.id = e.categoria_id
join public.editions ed on ed.id = a.edition_id;

alter table public.admin_users enable row level security;
alter table public.application_status_log enable row level security;
alter table public.applications enable row level security;
alter table public.categories enable row level security;
alter table public.edition_days enable row level security;
alter table public.editions enable row level security;
alter table public.exhibitors enable row level security;
alter table public.gallery_media enable row level security;
alter table public.site_content enable row level security;
alter table public.users enable row level security;

drop policy if exists "Admin lee su fila o un admin lee todas" on public.admin_users;
create policy "Admin lee su fila o un admin lee todas"
  on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "Solo admins leen historial de solicitudes" on public.application_status_log;
create policy "Solo admins leen historial de solicitudes"
  on public.application_status_log for select to authenticated
  using (public.is_admin());

drop policy if exists "Solo admins acceden a solicitudes" on public.applications;
create policy "Solo admins acceden a solicitudes"
  on public.applications for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admins gestionan categorias" on public.categories;
create policy "Admins gestionan categorias"
  on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Publico lee categorias activas" on public.categories;
create policy "Publico lee categorias activas"
  on public.categories for select to anon, authenticated
  using (activa = true);

drop policy if exists "Admins gestionan dias" on public.edition_days;
create policy "Admins gestionan dias"
  on public.edition_days for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Publico lee dias publicados" on public.edition_days;
create policy "Publico lee dias publicados"
  on public.edition_days for select to anon, authenticated
  using (publicado = true);

drop policy if exists "Admins gestionan ediciones" on public.editions;
create policy "Admins gestionan ediciones"
  on public.editions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Publico lee ediciones" on public.editions;
create policy "Publico lee ediciones"
  on public.editions for select to anon, authenticated
  using (true);

drop policy if exists "Solo admins acceden a expositores" on public.exhibitors;
create policy "Solo admins acceden a expositores"
  on public.exhibitors for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admins gestionan galeria" on public.gallery_media;
create policy "Admins gestionan galeria"
  on public.gallery_media for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Publico lee galeria publicada" on public.gallery_media;
create policy "Publico lee galeria publicada"
  on public.gallery_media for select to anon, authenticated
  using (publicada = true);

drop policy if exists "Admins gestionan contenido del sitio" on public.site_content;
create policy "Admins gestionan contenido del sitio"
  on public.site_content for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Publico lee contenido del sitio" on public.site_content;
create policy "Publico lee contenido del sitio"
  on public.site_content for select to anon, authenticated
  using (true);

drop policy if exists "Solo admins leen users" on public.users;
create policy "Solo admins leen users"
  on public.users for select to authenticated
  using (public.is_admin());

revoke all on table public.admin_applications_view from anon, authenticated;
grant select on table public.admin_applications_view to authenticated;

revoke all on table public.applications from anon, authenticated;
grant select on table public.applications to authenticated;

revoke all on table public.users from anon, authenticated;
grant select on table public.users to authenticated;

revoke all on table public.exhibitors from anon, authenticated;
grant select on table public.exhibitors to authenticated;

revoke all on table public.application_status_log from anon, authenticated;
grant select on table public.application_status_log to authenticated;

revoke all on table public.admin_users from anon, authenticated;
grant select on table public.admin_users to authenticated;

revoke all on table public.editions from anon;
grant select on table public.editions to anon;
revoke truncate, references, trigger on table public.editions from authenticated;
grant select, insert, update, delete on table public.editions to authenticated;

revoke all on table public.edition_days from anon;
grant select on table public.edition_days to anon;
revoke truncate, references, trigger on table public.edition_days from authenticated;
grant select, insert, update, delete on table public.edition_days to authenticated;

revoke all on table public.categories from anon;
grant select on table public.categories to anon;
revoke truncate, references, trigger on table public.categories from authenticated;
grant select, insert, update, delete on table public.categories to authenticated;

revoke all on table public.site_content from anon;
grant select on table public.site_content to anon;
revoke truncate, references, trigger on table public.site_content from authenticated;
grant select, insert, update, delete on table public.site_content to authenticated;

revoke all on table public.gallery_media from anon;
grant select on table public.gallery_media to anon;
revoke truncate, references, trigger on table public.gallery_media from authenticated;
grant select, insert, update, delete on table public.gallery_media to authenticated;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

revoke all on function public.log_application_change() from public, anon;
grant execute on function public.log_application_change() to authenticated, service_role;

revoke all on function public.log_application_insert() from public, anon;
grant execute on function public.log_application_insert() to authenticated, service_role;

revoke all on function public.sync_edition_days() from public, anon;
grant execute on function public.sync_edition_days() to authenticated, service_role;

revoke all on function public.submit_exhibitor_application(text, text, text, text, text, uuid, boolean, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_exhibitor_application(text, text, text, text, text, uuid, boolean, text, text, text, text) to service_role;

revoke all on sequence public.application_folio_seq from public, anon, authenticated;
grant usage, select on sequence public.application_folio_seq to service_role;
