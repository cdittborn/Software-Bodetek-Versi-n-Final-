-- Fachadas ajustes · Paso 0 · SOLO LECTURA
--
-- No crea, cambia ni borra nada: es una sola consulta SELECT.
-- Se pega completo en el editor SQL de Supabase y se ejecuta con "Run".
--
-- Fecha de corte: 3 de diciembre de 2026, 00:00 hora de Chile.
--   Lo creado ANTES del corte  -> se BORRARÍA en el paso 1 (datos de prueba).
--   Lo creado DESDE el corte   -> se MANTIENE (por ejemplo, las fotos de Pablo del 4 de diciembre).
--   Las 69 fachadas, el plano (fachadas_plano) y fachada_recintos NO se tocan.
--
-- Muestra:
--   A. Resumen por tabla: cuántas filas se borrarían y cuántas se mantienen.
--   B. ALERTAS: algo nuevo colgado de algo antiguo, o tablas de otros módulos que apuntan a Fachadas.
--      Si esta sección dice "ninguna", se puede seguir.
--   C. Detalle, fila por fila: qué es, de qué fachada, cuándo se creó, quién lo creó y la decisión.
--   D. Datos antiguos guardados en la ficha de cada fachada (foto, plano, fechas de "última...", m²).
--   E. Notas antiguas completas (de las fachadas y de las intervenciones), por si nombran empresas usuarias.
--   F. Empresa usuaria que ya tiene cada bodega/local en Recintos (arrendatario actual).
--   G. Reportes públicos de Fachadas guardados.

with
corte as (
  select timestamptz '2026-12-03 00:00:00-03' as t
),
codigos as (
  select
    f.id,
    coalesce(p.codigo, '(sin código)') || ' · ' || coalesce(p.unidad, f.nombre) as fachada,
    p.codigo,
    p.unidad
  from public.fachadas f
  left join public.fachadas_plano p on p.fachada_id = f.id
),
interv as (
  select
    i.id,
    i.fachada_id,
    i.created_at,
    i.created_by,
    i.created_at < (select t from corte) as antigua,
    i.notas,
    concat_ws(' · ',
      'estado ' || coalesce(i.estado, '?'),
      'del ' || coalesce(i.fecha_inicio::text, '?') || ' al ' || coalesce(i.fecha_termino::text, '?'),
      'ejecuta ' || nullif(i.ejecutado_por, ''),
      'proveedor ' || pr.nombre_empresa,
      'm² ' || (to_jsonb(i) ->> 'superficie_m2_snapshot'),
      'tipos: ' || (
        select string_agg(t.tipo || ' ' || t.dias || ' días', ', ' order by t.tipo)
        from public.fachada_intervencion_tipos t
        where t.intervencion_id = i.id
      )
    ) as detalle
  from public.fachada_intervenciones i
  left join public.proveedores pr on pr.id = i.proveedor_id
),
elementos as (
  -- Intervenciones
  select 'fachada_intervenciones'::text as tabla, 1 as orden_tabla, i.id::text as id, i.fachada_id,
    i.created_at, i.created_by, null::boolean as padre_antiguo, i.detalle
  from interv i

  -- Lo que cuelga de una intervención (se borra junto con ella)
  union all
  select 'fachada_intervencion_tipos', 2, t.intervencion_id::text || ' · ' || t.tipo, i.fachada_id,
    (to_jsonb(t) ->> 'created_at')::timestamptz, (to_jsonb(t) ->> 'created_by')::uuid, i.antigua,
    t.tipo || ' · ' || t.dias || ' días'
  from public.fachada_intervencion_tipos t
  join interv i on i.id = t.intervencion_id

  union all
  select 'fachada_documentos', 3, d.id::text, i.fachada_id, d.created_at, d.created_by, i.antigua,
    concat_ws(' · ', d.tipo_documento, d.categoria, d.estado, 'N° ' || d.numero, 'neto $' || d.valor_neto,
      'archivo ' || d.archivo_nombre)
  from public.fachada_documentos d
  join interv i on i.id = d.intervencion_id

  union all
  select 'fachada_cotizaciones', 4, c.id::text, i.fachada_id, c.created_at, c.created_by, i.antigua,
    concat_ws(' · ', 'N° ' || c.numero_cotizacion, 'neto $' || c.valor_neto,
      'cotización ' || c.cotizacion_nombre, 'factura ' || c.factura_nombre)
  from public.fachada_cotizaciones c
  join interv i on i.id = c.intervencion_id

  union all
  select 'fachada_cotizacion_tipos', 5, ct.cotizacion_id::text || ' · ' || ct.tipo, i.fachada_id,
    (to_jsonb(ct) ->> 'created_at')::timestamptz, (to_jsonb(ct) ->> 'created_by')::uuid, i.antigua,
    ct.tipo
  from public.fachada_cotizacion_tipos ct
  join public.fachada_cotizaciones c on c.id = ct.cotizacion_id
  join interv i on i.id = c.intervencion_id

  union all
  select 'fachada_hojalateria', 6, h.id::text, i.fachada_id, h.created_at, h.created_by, i.antigua,
    concat_ws(' · ', h.descripcion, 'neto $' || h.valor_neto,
      'cotización ' || h.cotizacion_nombre, 'factura ' || h.factura_nombre)
  from public.fachada_hojalateria h
  join interv i on i.id = h.intervencion_id

  union all
  select 'fachada_materiales', 7, m.id::text, i.fachada_id, m.created_at, m.created_by, i.antigua,
    concat_ws(' · ', m.material, 'neto $' || m.valor_neto, 'factura ' || m.factura_nombre)
  from public.fachada_materiales m
  join interv i on i.id = m.intervencion_id

  union all
  select 'fachada_media (fotos de intervención)', 8, x.id::text, i.fachada_id, x.created_at, x.created_by, i.antigua,
    concat_ws(' · ', x.tipo_archivo, x.tipo, x.nombre_archivo)
  from public.fachada_media x
  join interv i on i.id = x.intervencion_id

  -- Fotos, videos y archivos de la ficha de la fachada (no dependen de una intervención)
  union all
  select 'fachada_archivos (fotos de la ficha)', 9, a.id::text, a.fachada_id, a.created_at, a.created_by, null,
    concat_ws(' · ', a.tipo_archivo, coalesce(to_jsonb(a) ->> 'momento', 'sin momento'),
      case when a.es_portada then 'portada' end, a.nombre_archivo)
  from public.fachada_archivos a
),
decididos as (
  select
    e.*,
    case
      when e.padre_antiguo is null and e.created_at < (select t from corte) then 'BORRAR'
      when e.padre_antiguo is null then 'MANTENER'
      when e.padre_antiguo and e.created_at >= (select t from corte) then 'ALERTA: es nuevo, pero cuelga de una intervención antigua'
      when e.padre_antiguo then 'BORRAR (junto con su intervención)'
      else 'MANTENER (su intervención es nueva)'
    end as decision
  from elementos e
),
campos_ficha as (
  select f.id as fachada_id, kv.key as campo, kv.value #>> '{}' as valor, f.updated_at
  from public.fachadas f
  cross join lateral jsonb_each(to_jsonb(f)) kv
  where kv.key in ('foto_key', 'foto_nombre', 'plano_key', 'plano_nombre', 'superficie_m2', 'evaluada_en',
                   'ultima_limpieza_fecha', 'ultima_reparacion_fecha', 'ultima_pintura_fecha', 'ultima_revision_fecha')
    and jsonb_typeof(kv.value) <> 'null'
),
filas as (
  -- A. Resumen
  select 1 as orden, d.orden_tabla as sub, 'A. Resumen por tabla'::text as seccion,
    d.tabla as que, ''::text as fachada, ''::text as creado_el, ''::text as creado_por,
    count(*) filter (where d.decision like 'BORRAR%') || ' se borrarían · '
      || count(*) filter (where d.decision like 'MANTENER%') || ' se mantienen · '
      || count(*) filter (where d.decision like 'ALERTA%') || ' alertas' as decision,
    ''::text as detalle
  from decididos d
  group by d.tabla, d.orden_tabla
  union all
  select 1, 20, 'A. Resumen por tabla', 'fachadas', '', '', '',
    count(*) || ' fachadas en total (' || count(p.fachada_id) || ' del plano) · NO se borra ninguna', ''
  from public.fachadas f
  left join public.fachadas_plano p on p.fachada_id = f.id
  union all
  select 1, 21, 'A. Resumen por tabla', 'fachada_recintos', '', '', '',
    count(*) || ' filas · NO se tocan', ''
  from public.fachada_recintos

  -- B. Alertas
  union all
  select 2, 1, 'B. ALERTAS', d.tabla, c.fachada,
    to_char(d.created_at at time zone 'America/Santiago', 'YYYY-MM-DD HH24:MI'),
    coalesce(pf.nombre, '(sin nombre)'), d.decision, d.detalle
  from decididos d
  left join codigos c on c.id = d.fachada_id
  left join public.perfiles pf on pf.id = d.created_by
  where d.decision like 'ALERTA%'
  union all
  select 2, 2, 'B. ALERTAS', 'tabla de otro módulo apunta a Fachadas', '', '', '',
    'REVISAR: ' || src.relname || ' -> ' || dst.relname || ' (' || con.conname || ')',
    pg_get_constraintdef(con.oid)
  from pg_constraint con
  join pg_class src on src.oid = con.conrelid
  join pg_class dst on dst.oid = con.confrelid
  join pg_namespace n on n.oid = src.relnamespace
  where con.contype = 'f'
    and n.nspname = 'public'
    and (dst.relname like 'fachada%')
    and src.relname not like 'fachada%'
  union all
  select 2, 9, 'B. ALERTAS', 'total', '', '', '',
    case when not exists (select 1 from decididos where decision like 'ALERTA%')
          and not exists (
            select 1 from pg_constraint con
            join pg_class src on src.oid = con.conrelid
            join pg_class dst on dst.oid = con.confrelid
            join pg_namespace n on n.oid = src.relnamespace
            where con.contype = 'f' and n.nspname = 'public'
              and dst.relname like 'fachada%' and src.relname not like 'fachada%')
      then 'ninguna: se puede seguir'
      else 'HAY ALERTAS: no seguir sin revisarlas'
    end, ''

  -- C. Detalle fila por fila
  union all
  select 3, d.orden_tabla, 'C. Detalle', d.tabla, c.fachada,
    coalesce(to_char(d.created_at at time zone 'America/Santiago', 'YYYY-MM-DD HH24:MI'), '(sin fecha)'),
    coalesce(pf.nombre || ' · ' || pf.rol, '(desconocido)'),
    d.decision, d.detalle
  from decididos d
  left join codigos c on c.id = d.fachada_id
  left join public.perfiles pf on pf.id = d.created_by

  -- D. Datos antiguos guardados en la ficha
  union all
  select 4, 0, 'D. Datos en la ficha de la fachada', cf.campo, c.fachada,
    'ficha cambiada por última vez: ' || to_char(cf.updated_at at time zone 'America/Santiago', 'YYYY-MM-DD HH24:MI'),
    '',
    case when cf.updated_at < (select t from corte)
      then 'BORRAR (vaciar el campo)'
      else 'REVISAR: la ficha se cambió desde el 3 de diciembre'
    end,
    cf.valor
  from campos_ficha cf
  left join codigos c on c.id = cf.fachada_id

  -- E. Notas antiguas completas
  union all
  select 5, 1, 'E. Notas', 'nota de la fachada', c.fachada,
    to_char(f.updated_at at time zone 'America/Santiago', 'YYYY-MM-DD HH24:MI'), '',
    'SOLO MOSTRAR (decidimos después)', f.notas
  from public.fachadas f
  left join codigos c on c.id = f.id
  where nullif(trim(f.notas), '') is not null
  union all
  select 5, 2, 'E. Notas', 'nombre antiguo de la fachada', c.fachada, '', '',
    'SOLO MOSTRAR', f.nombre
  from public.fachadas f
  left join codigos c on c.id = f.id
  where nullif(trim(f.nombre), '') is not null
    and f.nombre is distinct from c.unidad
    and f.nombre is distinct from c.codigo
  union all
  select 5, 3, 'E. Notas', 'nota de una intervención', c.fachada,
    to_char(i.created_at at time zone 'America/Santiago', 'YYYY-MM-DD HH24:MI'),
    coalesce(pf.nombre, '(desconocido)'),
    case when i.antigua then 'se borraría con la intervención' else 'se mantiene' end,
    i.notas
  from interv i
  left join codigos c on c.id = i.fachada_id
  left join public.perfiles pf on pf.id = i.created_by
  where nullif(trim(i.notas), '') is not null

  -- F. Empresa usuaria en Recintos
  union all
  select 6, 0, 'F. Empresa usuaria (Recintos)', r.codigo || ' · ' || r.nombre,
    string_agg(distinct c.fachada, ', '), '', '',
    coalesce(nullif(trim(r.arrendatario_actual), ''), '(vacío)'), ''
  from public.fachada_recintos fr
  join public.recintos r on r.id = fr.recinto_id
  left join codigos c on c.id = fr.fachada_id
  group by r.id, r.codigo, r.nombre, r.arrendatario_actual

  -- G. Reportes públicos
  union all
  select 7, 0, 'G. Reportes de Fachadas', 'fachadas_reportes', '',
    to_char(rp.created_at at time zone 'America/Santiago', 'YYYY-MM-DD HH24:MI'), coalesce(pf.nombre, ''),
    case when rp.created_at < (select t from corte) then 'BORRAR' else 'MANTENER' end,
    'link activo: ' || rp.token_activo || ' · versiones: '
      || (select count(*) from public.fachadas_reporte_versiones v where v.reporte_id = rp.id)
  from public.fachadas_reportes rp
  left join public.perfiles pf on pf.id = rp.created_by
)
select seccion, que, fachada, creado_el, creado_por, decision, detalle
from filas
order by orden, sub, fachada, creado_el, que;
