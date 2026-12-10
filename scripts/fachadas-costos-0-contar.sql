-- =============================================================================
-- FACHADAS · Costos · 0. CONTAR ANTES (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Correr ANTES de aplicar, para tener la foto de cómo está todo.
-- Muestra:
--   1. Cuántas filas tienen hoy las tablas de Fachadas y si el SQL de costos ya está aplicado.
--   2. Documentos por tipo (cotización, factura, boleta) y categoría (mano de obra, materiales, hojalatería).
--   3. Posibles facturas repetidas: mismo N° y proveedor en varias intervenciones
--      (por ejemplo, una factura de pinturas dividida a mano entre 3 fachadas). Solo para revisar con Pablo;
--      el SQL de costos NO las cambia.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run. Son 3 resultados (pestañas abajo).
-- =============================================================================

-- 1. Conteos
select
  (select count(*) from supabase_migrations.schema_migrations where version = '20261211120000') = 1
    as costos_ya_aplicado,
  (select count(*) from supabase_migrations.schema_migrations where version = '20261210120000') = 1
    as nota_documentos_aplicada,
  (select count(*) from public.fachadas) as fachadas,
  (select count(*) from public.fachada_intervenciones) as intervenciones,
  (select count(*) from public.fachada_documentos) as documentos,
  (select count(*) from public.fachada_documentos where nota is not null) as documentos_con_nota,
  (select coalesce(sum(valor_neto), 0) from public.fachada_documentos where tipo_documento in ('factura', 'boleta'))
    as suma_neta_facturas_y_boletas;

-- 2. Documentos por tipo y categoría
select tipo_documento, categoria, count(*) as documentos, sum(valor_neto) as suma_neta
from public.fachada_documentos
group by tipo_documento, categoria
order by tipo_documento, categoria;

-- 3. Posibles facturas repetidas (mismo N° y proveedor en más de una intervención)
with facturas as (
  select d.id, d.intervencion_id, d.proveedor_id, d.numero, d.valor_neto,
    regexp_replace(regexp_replace(lower(btrim(d.numero)), '^n[°º.]?\s*', ''), '[\s.\-]', '', 'g') as numero_normal
  from public.fachada_documentos d
  where d.tipo_documento in ('factura', 'boleta') and nullif(btrim(d.numero), '') is not null
)
select
  f.numero_normal as factura_n,
  p.nombre_empresa as proveedor,
  count(*) as veces_subida,
  count(distinct f.intervencion_id) as intervenciones,
  string_agg(distinct coalesce(fp.codigo, '?'), ', ') as fachadas,
  string_agg(f.valor_neto::text, ' + ' order by f.valor_neto desc) as montos,
  sum(f.valor_neto) as suma
from facturas f
left join public.proveedores p on p.id = f.proveedor_id
join public.fachada_intervenciones i on i.id = f.intervencion_id
left join public.fachadas_plano fp on fp.fachada_id = i.fachada_id
group by f.numero_normal, f.proveedor_id, p.nombre_empresa
having count(distinct f.intervencion_id) > 1
order by suma desc;
