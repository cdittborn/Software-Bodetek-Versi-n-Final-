-- =============================================================================
-- FACHADAS · Verificar las 4 hojalaterías marcadas y las reglas de remuneración (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Muestra en UNA tabla:
--   - las 4 facturas y su estado (deben decir "materiales"),
--   - cuántos documentos de hojalatería quedan sin indicar,
--   - TODAS las reglas de fachada_remuneraciones y fachada_remuneracion_horas
--     ("Visibilidad fachadas" debe decir RESTRICTIVE; las de ver/crear/cambiar/borrar, solo admin y pablo).
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- =============================================================================

with objetivo(numero, codigo, valor) as (
  values ('2151', 'F-18', 680000), ('2083', 'F-21', 228000), ('2112', 'F-34', 560000), ('93742', 'F-34', 143550)
)
select 0 as orden, 'factura' as que,
  'N° ' || o.numero || ' · ' || o.codigo || ' · $' || o.valor as detalle,
  coalesce(string_agg(coalesce(d.hojalateria_tipo, 'sin indicar'), ', '), 'NO ENCONTRADA') as estado,
  null::text as condicion
from objetivo o
left join (
  public.fachada_documentos d
  join public.fachada_intervenciones i on i.id = d.intervencion_id
  join public.fachadas_plano pl on pl.fachada_id = i.fachada_id
) on d.categoria = 'hojalateria' and d.tipo_documento = 'factura' and trim(d.numero) = o.numero
     and d.valor_neto = o.valor and pl.codigo = o.codigo
group by o.numero, o.codigo, o.valor
union all
select 1, 'hojalatería sin indicar (quedan)', 'documentos',
  (select count(*) from public.fachada_documentos where categoria = 'hojalateria' and hojalateria_tipo is null)::text, null
union all
select 2, 'regla ' || p.tablename, p.policyname || ' · ' || p.cmd, p.permissive, p.qual
from pg_policies p
where p.schemaname = 'public' and p.tablename in ('fachada_remuneraciones', 'fachada_remuneracion_horas')
order by 1, 2, 3;
