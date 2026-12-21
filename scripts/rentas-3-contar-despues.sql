-- =============================================================================
-- RENTAS · 5. CONTAR DESPUÉS (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Correr al final. Son 2 resultados (pestañas abajo).
-- =============================================================================

-- 1. El permiso del módulo Rentas ahora (compáralo con el resultado 2 del paso 0):
--    solo el Gerente General (admin) con puede_ver y puede_editar = true; el resto en false.
select * from public.modulo_permisos where modulo = 'rentas' order by rol;

-- 2. Filas de cada tabla. Compara con el resultado 4 del paso 0: todas las tablas deben tener las mismas
--    filas, salvo las tablas nuevas rentas_* y modulo_permisos (+1 solo si antes no tenía la fila del
--    Gerente General en Rentas).
select c.relname as tabla,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint as filas,
  c.relname like 'rentas\_%' as tabla_nueva
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by 1;
