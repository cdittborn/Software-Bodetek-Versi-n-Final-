-- =============================================================================
-- RENTAS · 0. CONTAR ANTES (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Correr ANTES de aplicar, para tener la foto de cómo está todo.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run. Son 4 resultados (pestañas abajo).
-- Guarda (o copia) los resultados 2 y 4: sirven para comparar después.
-- =============================================================================

-- 1. Estado general (todo debe salir false, salvo funciones_de_permisos y recintos_existe = true)
select
  (select count(*) from supabase_migrations.schema_migrations where version = '20261220120000') = 1 as rentas_ya_aplicado,
  to_regclass('public.rentas_contratos') is not null as tablas_rentas_ya_existen,
  to_regprocedure('public.mi_rol()') is not null as funciones_de_permisos,
  to_regclass('public.recintos') is not null as recintos_existe,
  (select count(*) from public.recintos) as recintos_filas,
  (select count(*) from public.perfiles) as usuarios;

-- 2. CÓMO ESTÁ HOY el permiso del módulo Rentas (el deshacer lo deja exactamente así)
select * from public.modulo_permisos where modulo = 'rentas' order by rol;

-- 3. Quién es quién (rol de cada usuario). Después de aplicar, Rentas la ve solo el Gerente General
--    (rol admin) y tú (Constanza, solo ver).
select p.nombre, p.rol, u.email
from public.perfiles p
left join auth.users u on u.id = p.id
order by p.rol, p.nombre;

-- 4. Filas de cada tabla (para comparar con el paso 5 "contar después")
select c.relname as tabla,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint as filas
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by 1;
