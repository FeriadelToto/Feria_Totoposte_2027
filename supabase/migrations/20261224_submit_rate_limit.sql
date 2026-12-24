-- Conteo de intentos de pre-registro por IP hasheada.
-- anon y authenticated no pueden leer ni escribir esta tabla.
-- La Edge Function llama consume_submit_attempt con la llave de servicio.
-- No aplicar en producción hasta que Julian lo apruebe, y no desplegar
-- submit-application antes de aplicar esta migración y definir RATE_LIMIT_SALT.

create table if not exists public.submit_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now(),
  constraint submit_attempts_ip_hash_check check (ip_hash ~ '^[0-9a-f]{64}$')
);

create index if not exists submit_attempts_ip_created_idx
  on public.submit_attempts (ip_hash, created_at desc);

create index if not exists submit_attempts_created_idx
  on public.submit_attempts (created_at);

alter table public.submit_attempts enable row level security;

revoke all on table public.submit_attempts from public, anon, authenticated;

create or replace function public.consume_submit_attempt(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recent integer;
  v_day integer;
begin
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_ip_hash, 0));

  delete from public.submit_attempts
  where created_at < now() - interval '1 day';

  select count(*) into v_recent
  from public.submit_attempts
  where ip_hash = p_ip_hash
    and created_at >= now() - interval '10 minutes';

  select count(*) into v_day
  from public.submit_attempts
  where ip_hash = p_ip_hash
    and created_at >= now() - interval '1 day';

  if v_recent >= 5 or v_day >= 20 then
    return false;
  end if;

  insert into public.submit_attempts (ip_hash) values (p_ip_hash);
  return true;
end;
$$;

revoke all on function public.consume_submit_attempt(text) from public, anon, authenticated;
grant execute on function public.consume_submit_attempt(text) to service_role;
