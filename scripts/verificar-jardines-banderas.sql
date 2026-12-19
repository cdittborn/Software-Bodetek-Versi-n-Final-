-- =============================================================================
-- JARDINES Y BANDERAS · 2. VERIFICAR (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Correr después de aplicar. Son 5 resultados (pestañas abajo).
-- =============================================================================

-- 1. Aplicado y protegido (todo debe salir true, y reglas_de_permisos = 42)
select
  (select count(*) from supabase_migrations.schema_migrations where version = '20261219120000') = 1
    as jardines_banderas_aplicado,
  (select count(*) from public.trabajo_subtipos where clave = 'jardines') = 1 as subcategoria_jardines_con_clave,
  (select count(*) from public.trabajo_subtipos where clave = 'banderas') = 1 as subcategoria_banderas_con_clave,
  (select bool_and(c.relrowsecurity) from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r'
       and (c.relname like 'jardines\_%' or c.relname like 'banderas\_%')) as tablas_protegidas,
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r'
       and (c.relname like 'jardines\_%' or c.relname like 'banderas\_%')) = 13 as trece_tablas_nuevas,
  not has_table_privilege('anon', 'public.jardines_elementos', 'SELECT')
    and not has_table_privilege('anon', 'public.banderas_elementos', 'SELECT') as sin_sesion_no_ve,
  (select count(*) from pg_policies where schemaname = 'public'
     and (tablename like 'jardines\_%' or tablename like 'banderas\_%')) as reglas_de_permisos,
  (select count(*) from public.jardines_elementos) = 2 as dos_jardines_iniciales,
  (select count(*) from public.banderas_elementos) = 0 as banderas_vacia;

-- 2. Las subcategorías: cómo estaban antes (guardado para el deshacer) y cómo están ahora
select i.seccion, i.subtipo_creado as la_creo_este_sql, i.clave_antes, i.protegida_antes,
       s.nombre, s.clave as clave_ahora, s.protegida as protegida_ahora, s.orden, c.nombre as categoria
from public.jardines_banderas_instalacion i
join public.trabajo_subtipos s on s.id = i.subtipo_id
join public.trabajo_categorias c on c.id = s.categoria_id
order by i.seccion;

-- 3. Frecuencias iniciales (meses; vacío = solo cuando se necesite)
select 'jardines' as seccion, tipo, meses from public.jardines_frecuencias
union all
select 'banderas', tipo, meses from public.banderas_frecuencias
order by 1, 2;

-- 4. Los 2 jardines iniciales (franjas de "Área verde" del frente) y su lugar en el plano
select codigo, nombre, ubicacion, plano_x, plano_y, plano_ancho, plano_alto
from public.jardines_elementos order by codigo;

-- 5. Permisos de las tablas nuevas
select tablename as tabla, policyname as regla, cmd as accion, coalesce(qual, with_check) as quien
from pg_policies
where schemaname = 'public' and (tablename like 'jardines\_%' or tablename like 'banderas\_%')
order by tabla, accion, regla;
