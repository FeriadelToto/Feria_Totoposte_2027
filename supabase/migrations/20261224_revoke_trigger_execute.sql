-- El Security Advisor marca funciones SECURITY DEFINER ejecutables por
-- authenticated. is_admin() se queda ejecutable: el panel la llama y solo
-- responde si la sesión actual es un admin activo.
-- log_application_change, log_application_insert y sync_edition_days solo
-- las usan los triggers. Un usuario con sesión no debe poder llamarlas
-- por /rest/v1/rpc.
-- No aplicar en producción hasta que Julian lo apruebe.

revoke all on function public.log_application_change() from public, anon, authenticated;
revoke all on function public.log_application_insert() from public, anon, authenticated;
revoke all on function public.sync_edition_days() from public, anon, authenticated;

grant execute on function public.log_application_change() to service_role;
grant execute on function public.log_application_insert() to service_role;
grant execute on function public.sync_edition_days() to service_role;
