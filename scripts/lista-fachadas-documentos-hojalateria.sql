-- =============================================================================
-- FACHADAS · LISTA de documentos de hojalatería que ya existen (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Sirve ANTES o DESPUÉS de aplicar el SQL nuevo.
-- Para que Pablo diga cuáles son MATERIALES (planchas de zinc, zincalum, PV4…) y cuáles SERVICIO.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
--   Arriba a la derecha del resultado: "Export" → CSV, para pasárselo a Pablo.
-- =============================================================================

select
  p.codigo as fachada,
  i.fecha_inicio as intervencion_desde,
  coalesce(pr.nombre_empresa, '(sin proveedor)') as proveedor,
  case d.tipo_documento when 'cotizacion' then 'Cotización' when 'factura' then 'Factura' else 'Boleta' end as tipo,
  coalesce(nullif(trim(d.numero), ''), 's/N°') as numero,
  d.fecha,
  d.valor_neto as monto_neto,
  d.archivo_nombre as archivo,
  '' as es_materiales_si_o_no
from public.fachada_documentos d
join public.fachada_intervenciones i on i.id = d.intervencion_id
left join public.fachadas_plano p on p.fachada_id = i.fachada_id
left join public.proveedores pr on pr.id = d.proveedor_id
where d.categoria = 'hojalateria'
order by p.codigo, i.fecha_inicio, d.fecha nulls last, d.numero;
