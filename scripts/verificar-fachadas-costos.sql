-- =============================================================================
-- FACHADAS · Verificar los costos (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Muestra si el SQL de costos está aplicado, cuántas filas hay en lo nuevo,
-- si los permisos están puestos, y si algún reparto no cuadra con el neto de su factura.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run. Son 3 resultados (pestañas abajo).
-- =============================================================================

-- 1. Estado general
select
  (select count(*) from supabase_migrations.schema_migrations where version = '20261211120000') = 1
    as sql_aplicado,
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fachada_intervenciones' and column_name = 'm2_trabajados'
  ) as columna_m2_trabajados_existe,
  to_regclass('public.fachada_documento_repartos') is not null as tabla_repartos_existe,
  to_regclass('public.fachada_remuneraciones') is not null as tabla_remuneraciones_existe,
  to_regclass('public.fachada_remuneracion_horas') is not null as tabla_horas_existe,
  (select count(*) from public.fachada_intervenciones) as intervenciones,
  (select count(*) from public.fachada_documentos) as documentos;

-- 2. Permisos (deben ser 5 reglas por tabla; remuneración y horas solo admin y pablo)
select tablename as tabla, policyname as regla, cmd as accion, coalesce(qual, with_check) as quien
from pg_policies
where schemaname = 'public'
  and tablename in ('fachada_documento_repartos', 'fachada_remuneraciones', 'fachada_remuneracion_horas')
order by tablename, cmd, policyname;

-- 3. Repartos que no cuadran con el neto de su factura (debería salir vacío)
select d.numero as factura_n, d.valor_neto as neto_factura, sum(r.monto_neto) as repartido,
  d.valor_neto - sum(r.monto_neto) as diferencia
from public.fachada_documento_repartos r
join public.fachada_documentos d on d.id = r.documento_id
group by d.id, d.numero, d.valor_neto
having sum(r.monto_neto) <> d.valor_neto;
