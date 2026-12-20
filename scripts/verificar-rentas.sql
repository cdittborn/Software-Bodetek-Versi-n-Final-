-- =============================================================================
-- RENTAS · VERIFICAR LA ESTRUCTURA (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Revisa tablas, permisos y reglas de Rentas (todo debe salir true).
-- La carga de datos del Excel y el acceso de lectoras se revisan con los SQL que se entregan aparte.
-- =============================================================================

select
  (select count(*) from supabase_migrations.schema_migrations where version = '20261220120000') = 1 as rentas_aplicado,
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'rentas\_%') = 11 as once_tablas_nuevas,
  (select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'rentas\_%') as tablas_protegidas,
  not has_table_privilege('anon', 'public.rentas_contratos', 'SELECT') as sin_sesion_no_ve,
  not has_table_privilege('authenticated', 'public.rentas_lectores', 'SELECT') as app_no_lee_lectores,
  not has_table_privilege('authenticated', 'public.rentas_historial', 'UPDATE') as historial_no_se_cambia,
  (select count(*) from pg_policies where schemaname = 'public' and tablename like 'rentas\_%') = 32 as reglas_de_permisos_ok,
  not exists (select 1 from public.modulo_permisos where modulo = 'rentas' and rol <> 'admin' and (puede_ver or puede_editar))
    as modulo_solo_gerente;
