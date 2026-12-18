-- =============================================================================
-- PÓRTICO DE ENTRADA · 3. CONTAR DESPUÉS (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Correr después de aplicar y verificar. Son 2 resultados (pestañas abajo).
-- Compara el resultado 2 con el resultado 4 del paso 0: todas las tablas deben tener las mismas filas,
-- salvo las tablas nuevas portico_* (y trabajo_subtipos +1 solo si el SQL creó la subcategoría).
-- =============================================================================

-- 1. La fila de la subcategoría del pórtico ahora (compárala con el resultado 2 del paso 0:
--    solo deben cambiar "clave" y "protegida")
select s.*, c.nombre as categoria
from public.trabajo_subtipos s
join public.trabajo_categorias c on c.id = s.categoria_id
where lower(btrim(s.nombre)) like '%rtico%';

-- 2. Filas de cada tabla
select c.relname as tabla,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint as filas,
  c.relname like 'portico\_%' as tabla_nueva_del_portico
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by 1;
