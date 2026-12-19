-- =============================================================================
-- JARDINES Y BANDERAS · 3. CONTAR DESPUÉS (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Correr después de aplicar y verificar. Son 2 resultados (pestañas abajo).
-- Compara el resultado 2 con el resultado 4 del paso 0: todas las tablas deben tener las mismas filas,
-- salvo las tablas nuevas jardines_* y banderas_* (y trabajo_subtipos +1 o +2 solo si el SQL creó
-- las subcategorías).
-- =============================================================================

-- 1. Las filas de las subcategorías ahora (compáralas con el resultado 2 del paso 0:
--    en las que ya existían solo deben cambiar "clave" y "protegida")
select s.*, c.nombre as categoria
from public.trabajo_subtipos s
join public.trabajo_categorias c on c.id = s.categoria_id
where lower(s.nombre) like '%jard%' or lower(s.nombre) like '%bandera%';

-- 2. Filas de cada tabla
select c.relname as tabla,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint as filas,
  (c.relname like 'jardines\_%' or c.relname like 'banderas\_%') as tabla_nueva
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by 1;
