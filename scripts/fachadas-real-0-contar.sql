-- Fachadas real · Paso 0 · SOLO LECTURA
--
-- No crea, cambia ni borra nada: es una sola consulta SELECT.
-- Se pega completo en el editor SQL de Supabase y se ejecuta con "Run".
--
-- Muestra:
--   A. Cuántas filas tiene cada tabla de la base (para comparar después).
--   B. Cuántas fachadas hay y cuántas vienen del plano.
--   C. Qué columnas del plan ya existen (por si algo ya se aplicó).
--   D. Qué tipos de trabajo acepta hoy la base.
--   E. Qué migraciones de Fachadas están registradas.
--   F. La ficha de la F-21 (Local 1 – Rio Cristal).
--   G. Todo sobre su intervención de prueba: fechas, tipos, costos y quién la creó.
--   H. Sus fotos y videos.

with
conteos as (
  select
    t.table_name::text as tabla,
    (xpath(
      '/row/n/text()',
      query_to_xml(format('select count(*) as n from public.%I', t.table_name), false, true, '')
    ))[1]::text as n
  from information_schema.tables t
  where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
),
f21 as (
  select f.*
  from public.fachadas f
  where f.id = '95c58c33-5034-4403-977b-6bd04efb4310'
     or to_jsonb(f) ->> 'svg_id' = 's1-local-1-f1'
),
f21_int as (
  select
    i.*,
    p.nombre as creado_por_nombre,
    p.rol as creado_por_rol,
    pr.nombre_empresa as proveedor_nombre
  from public.fachada_intervenciones i
  join f21 on f21.id = i.fachada_id
  left join public.perfiles p on p.id = i.created_by
  left join public.proveedores pr on pr.id = i.proveedor_id
),
filas as (
  -- A. Conteo de todas las tablas
  select 1 as orden, 0 as sub, 'A. Filas por tabla'::text as seccion, tabla as dato, n as valor
  from conteos

  -- B. Fachadas
  union all
  select 2, 1, 'B. Fachadas', 'total de fachadas', count(*)::text from public.fachadas
  union all
  select 2, 2, 'B. Fachadas', 'que vienen del plano (con svg_id)',
    count(*) filter (where to_jsonb(f) ->> 'svg_id' is not null)::text
  from public.fachadas f
  union all
  select 2, 3, 'B. Fachadas', 'marcadas como evaluadas (evaluada_en)',
    count(*) filter (where to_jsonb(f) ->> 'evaluada_en' is not null)::text
  from public.fachadas f
  union all
  select 2, 4, 'B. Fachadas', 'con m² medidos (superficie_m2)',
    count(*) filter (where f.superficie_m2 is not null)::text
  from public.fachadas f
  union all
  select 2, 5, 'B. Fachadas', 'con al menos una intervención',
    count(distinct i.fachada_id)::text
  from public.fachada_intervenciones i
  union all
  select 2, 6, 'B. Fachadas', 'con fotos o videos',
    count(distinct a.fachada_id)::text
  from public.fachada_archivos a
  union all
  select 2, 7, 'B. Fachadas', 'nombres de las que NO vienen del plano',
    coalesce(string_agg(f.nombre, ' | ' order by f.nombre), '(ninguna)')
  from public.fachadas f
  where to_jsonb(f) ->> 'svg_id' is null

  -- C. Columnas del plan que ya existen
  union all
  select 3, 0, 'C. Columnas existentes', c.table_name || '.' || c.column_name, c.data_type
  from information_schema.columns c
  where c.table_schema = 'public'
    and (
      (c.table_name = 'fachadas'
        and c.column_name in ('svg_id', 'evaluada_en', 'unidad_label', 'ubicacion', 'orden',
                              'codigo', 'hacia', 'superficie_m2_estimada'))
      or (c.table_name = 'fachada_intervenciones'
        and c.column_name in ('costo_mano_obra', 'costo_materiales'))
      or (c.table_name = 'fachada_archivos' and c.column_name = 'momento')
    )

  -- D. Tipos de trabajo que acepta la base
  union all
  select 4, 0, 'D. Regla de tipos de trabajo', conname::text, pg_get_constraintdef(oid)
  from pg_constraint
  where conname = 'fachada_intervencion_tipos_tipo_check'

  -- E. Migraciones de Fachadas registradas
  union all
  select 5, 0, 'E. Migraciones de Fachadas', m.version::text, m.name::text
  from supabase_migrations.schema_migrations m
  where m.name ilike '%fachada%'

  -- F. La F-21
  union all
  select 6, 0, 'F. Fachada F-21 (Local 1)', 'ficha completa',
    (to_jsonb(f21) - 'created_by')::text
  from f21

  -- G. Su intervención de prueba
  union all
  select 7, 1, 'G. Intervención de la F-21', 'datos',
    jsonb_build_object(
      'id', i.id,
      'estado', i.estado,
      'fecha_inicio', i.fecha_inicio,
      'fecha_termino', i.fecha_termino,
      'ejecutado_por', i.ejecutado_por,
      'proveedor', i.proveedor_nombre,
      'requiere_hojalateria', i.requiere_hojalateria,
      'sin_materiales', i.sin_materiales,
      'notas', i.notas,
      'maestros_asignados', to_jsonb(i) ->> 'maestros_asignados',
      'medidas_snapshot', jsonb_build_object(
        'alto', i.alto_m_snapshot, 'ancho', i.ancho_m_snapshot, 'm2', i.superficie_m2_snapshot),
      'creada_el', i.created_at,
      'creada_por', coalesce(i.creado_por_nombre, '(sin nombre)') || ' · rol ' || coalesce(i.creado_por_rol, '?')
    )::text
  from f21_int i
  union all
  select 7, 2, 'G. Intervención de la F-21', 'tipos y días',
    coalesce(string_agg(t.tipo || ' · ' || t.dias || ' días', ' | '), '(sin tipos)')
  from f21_int i
  left join public.fachada_intervencion_tipos t on t.intervencion_id = i.id
  union all
  select 7, 3, 'G. Intervención de la F-21', 'documentos (cotización/factura/boleta)',
    count(d.id) || ' documento(s), neto total $' || coalesce(sum(d.valor_neto), 0)
      || coalesce(' · ' || string_agg(d.tipo_documento || ' ' || d.categoria || ' ' || d.estado || ' $' || d.valor_neto, ' | '), '')
  from f21_int i
  left join public.fachada_documentos d on d.intervencion_id = i.id
  union all
  select 7, 4, 'G. Intervención de la F-21', 'materiales',
    count(m.*) || ' fila(s), neto total $' || coalesce(sum((to_jsonb(m) ->> 'valor_neto')::numeric), 0)
  from f21_int i
  left join public.fachada_materiales m on m.intervencion_id = i.id
  union all
  select 7, 5, 'G. Intervención de la F-21', 'hojalatería',
    count(h.*) || ' fila(s), neto total $' || coalesce(sum((to_jsonb(h) ->> 'valor_neto')::numeric), 0)
  from f21_int i
  left join public.fachada_hojalateria h on h.intervencion_id = i.id
  union all
  select 7, 6, 'G. Intervención de la F-21', 'cotizaciones antiguas',
    count(c.*) || ' fila(s), neto total $' || coalesce(sum((to_jsonb(c) ->> 'valor_neto')::numeric), 0)
  from f21_int i
  left join public.fachada_cotizaciones c on c.intervencion_id = i.id
  union all
  select 7, 7, 'G. Intervención de la F-21', 'fotos o videos de la intervención',
    count(x.*)::text
  from f21_int i
  left join public.fachada_media x on x.intervencion_id = i.id

  -- H. Fotos y videos de la F-21
  union all
  select 8, 0, 'H. Fotos y videos de la F-21',
    coalesce(to_jsonb(a) ->> 'momento', 'sin momento') || case when a.es_portada then ' · portada' else '' end,
    count(*)::text
  from public.fachada_archivos a
  join f21 on f21.id = a.fachada_id
  group by 1, 2, 3, 4
)
select seccion, dato, valor
from filas
order by orden, sub, dato;
