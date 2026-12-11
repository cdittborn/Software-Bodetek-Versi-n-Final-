-- =============================================================================
-- FACHADAS · Marcar 4 hojalaterías como materiales · CONTAR ANTES (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Muestra en UNA tabla:
--   - las filas de todas las tablas (para comparar después),
--   - las 4 facturas que se marcarán (deben aparecer las 4, una vez cada una, "sin indicar"),
--   - si la regla "Visibilidad fachadas" de las remuneraciones es RESTRICTIVE o PERMISSIVE.
-- Requiere 2c-hojalateria-aplicar.sql ya aplicado (si no, la columna de estado sale como error).
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run. Guardar el resultado.
-- =============================================================================

with objetivo(numero, codigo, valor) as (
  values ('2151', 'F-18', 680000), ('2083', 'F-21', 228000), ('2112', 'F-34', 560000), ('93742', 'F-34', 143550)
)
select 0 as orden, 'factura a marcar' as que,
  'N° ' || o.numero || ' · ' || o.codigo || ' · $' || o.valor as detalle,
  count(d.id)::text as encontradas,
  coalesce(string_agg(coalesce(d.hojalateria_tipo, 'sin indicar'), ', '), '—') as estado_actual
from objetivo o
left join (
  public.fachada_documentos d
  join public.fachada_intervenciones i on i.id = d.intervencion_id
  join public.fachadas_plano pl on pl.fachada_id = i.fachada_id
) on d.categoria = 'hojalateria' and d.tipo_documento = 'factura' and trim(d.numero) = o.numero
     and d.valor_neto = o.valor and pl.codigo = o.codigo
group by o.numero, o.codigo, o.valor
union all
select 1, 'regla Visibilidad fachadas', p.tablename, p.cmd, p.permissive
from pg_policies p
where p.schemaname = 'public' and p.policyname = 'Visibilidad fachadas'
  and p.tablename in ('fachada_remuneraciones', 'fachada_remuneracion_horas')
union all
select 2, 'tabla', c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text,
  'filas'
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by 1, 2, 3;
