begin;

alter view public.vw_indicadores_eventos_adversos
  set (security_invoker = true);
alter view public.vw_indicadores_satisfacao
  set (security_invoker = true);

revoke all on table public.vw_indicadores_eventos_adversos
  from anon, public;
revoke all on table public.vw_indicadores_satisfacao
  from anon, public;

grant select on table public.vw_indicadores_eventos_adversos
  to authenticated;
grant select on table public.vw_indicadores_satisfacao
  to authenticated;

commit;
