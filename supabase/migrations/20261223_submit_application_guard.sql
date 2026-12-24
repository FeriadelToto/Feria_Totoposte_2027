-- Endurece el pre-registro. No aplicar hasta que la Edge Function
-- submit-application esté desplegada y el sitio ya no llame el RPC directo.
-- Si se aplica antes, el formulario público deja de poder registrar.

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
set search_path = public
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

-- El índice único por teléfono y edición ya existe: uq_application_edition_phone.
create unique index if not exists uq_application_edition_phone
  on public.applications (edition_id, telefono_normalizado);

revoke all on function public.submit_exhibitor_application(text, text, text, text, text, uuid, boolean, text, text, text, text) from public;
revoke all on function public.submit_exhibitor_application(text, text, text, text, text, uuid, boolean, text, text, text, text) from anon;
revoke all on function public.submit_exhibitor_application(text, text, text, text, text, uuid, boolean, text, text, text, text) from authenticated;
grant execute on function public.submit_exhibitor_application(text, text, text, text, text, uuid, boolean, text, text, text, text) to service_role;
