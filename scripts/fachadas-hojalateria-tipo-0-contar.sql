-- =============================================================================
-- FACHADAS · Hojalatería servicio/materiales · 0. CONTAR ANTES (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Cuenta las filas de todas las tablas, para comparar después de aplicar.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run. Guardar el resultado.
-- =============================================================================

select c.relname as tabla,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint as filas
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by 1;
