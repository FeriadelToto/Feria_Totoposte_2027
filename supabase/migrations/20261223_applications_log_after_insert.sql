-- El historial de una solicitud nueva no puede escribirse en BEFORE INSERT:
-- la fila de applications todavía no existe y la llave foránea
-- application_status_log_application_id_fkey revierte el pre-registro.
-- El alta del historial pasa a AFTER INSERT. La actualización sigue en
-- BEFORE UPDATE para conservar fecha_contacto y el registro del cambio.
-- No aplicar en producción hasta que Julian lo apruebe.

create or replace function public.log_application_change()
returns trigger
language plpgsql
security definer
set search_path = public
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
      application_id,
      estado_anterior,
      estado_nuevo,
      contactado,
      actor_id
    ) values (
      new.id,
      old.estado,
      new.estado,
      new.contactado,
      auth.uid()
    );
  end if;

  return new;
end;
$$;

create or replace function public.log_application_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.application_status_log (
    application_id,
    estado_anterior,
    estado_nuevo,
    contactado,
    actor_id
  ) values (
    new.id,
    null,
    new.estado,
    new.contactado,
    auth.uid()
  );

  return new;
end;
$$;

revoke all on function public.log_application_change() from public;
revoke all on function public.log_application_change() from anon;
grant execute on function public.log_application_change() to authenticated;
grant execute on function public.log_application_change() to service_role;

revoke all on function public.log_application_insert() from public;
revoke all on function public.log_application_insert() from anon;
grant execute on function public.log_application_insert() to authenticated;
grant execute on function public.log_application_insert() to service_role;

drop trigger if exists trg_applications_log on public.applications;
create trigger trg_applications_log
before update on public.applications
for each row
execute function public.log_application_change();

drop trigger if exists trg_applications_log_insert on public.applications;
create trigger trg_applications_log_insert
after insert on public.applications
for each row
execute function public.log_application_insert();
