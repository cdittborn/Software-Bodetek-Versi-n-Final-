-- =============================================================================
-- PÓRTICO DE ENTRADA · REVISAR REGISTRO (SOLO LECTURA)
-- =============================================================================
-- No cambia nada: solo lee (no tiene insert, update, delete, create, drop ni alter).
-- Responde: ¿quedó anotada la versión 20261218120000 en supabase_migrations.schema_migrations?
-- ¿Siguen existiendo las tablas del pórtico? ¿Cómo está la subcategoría?
-- Funciona aunque las tablas del pórtico ya no existan.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run. Es UN solo resultado.
-- =============================================================================

select orden, que, resultado
from (
  -- 1. El registro que busca el deshacer
  select 1 as orden, 'registro 20261218120000 en schema_migrations' as que,
    coalesce((select string_agg('SÍ (version=' || version || ', name=' || coalesce(name, '—') || ')', '; ')
              from supabase_migrations.schema_migrations where version = '20261218120000'),
             'NO está') as resultado
  union all
  -- 2. Por si quedó anotado con otra versión o nombre parecido
  select 2, 'otros registros con "portico" en el nombre',
    coalesce((select string_agg(version || ' ' || coalesce(name, '—'), '; ' order by version)
              from supabase_migrations.schema_migrations
              where coalesce(name, '') ilike '%portico%' and version <> '20261218120000'),
             'ninguno')
  union all
  -- 3. Las últimas 5 versiones anotadas (para ver qué se aplicó al final)
  select 3, 'últimas 5 versiones anotadas',
    (select string_agg(version || ' ' || coalesce(name, '—'), '; ' order by version desc)
     from (select version, name from supabase_migrations.schema_migrations order by version desc limit 5) u)
  union all
  -- 4. Tablas y función del pórtico
  select 4, 'tablas del pórtico que existen (de 6)',
    (select count(*)::text || ': ' || coalesce(string_agg(t, ', '), '—')
     from unnest(array['portico_instalacion', 'portico_ficha', 'portico_frecuencias',
                       'portico_intervenciones', 'portico_documentos', 'portico_fotos']) t
     where to_regclass('public.' || t) is not null)
  union all
  select 5, 'función ve_portico()',
    case when to_regprocedure('public.ve_portico()') is not null then 'existe' else 'NO existe' end
  union all
  -- 5. Lo guardado para el deshacer (solo si la tabla existe)
  select 6, 'portico_instalacion (lo que usa el deshacer)',
    case when to_regclass('public.portico_instalacion') is null then 'la tabla NO existe'
         else (xpath('/row/r/text()', query_to_xml(
           'select coalesce(string_agg(''subtipo_id='' || subtipo_id || '', creada_por_el_sql='' || subtipo_creado
                    || '', clave_antes='' || coalesce(clave_antes, ''(vacía)'') || '', protegida_antes='' || protegida_antes,
                    ''; ''), ''0 filas'') as r from public.portico_instalacion', false, true, '')))[1]::text
    end
  union all
  -- 6. Datos guardados en el pórtico (si los hay, el deshacer se detendría)
  select 7, 'trabajos / documentos / fotos guardados',
    case when to_regclass('public.portico_intervenciones') is null then 'tablas NO existen'
         else (xpath('/row/r/text()', query_to_xml(
           'select (select count(*) from public.portico_intervenciones) || '' / ''
                || (select count(*) from public.portico_documentos) || '' / ''
                || (select count(*) from public.portico_fotos) as r', false, true, '')))[1]::text
    end
  union all
  -- 7. La subcategoría
  select 8, 'subcategorías con clave portico_entrada',
    (select count(*)::text from public.trabajo_subtipos where clave = 'portico_entrada')
  union all
  select 9, 'subcategoría Pórtico en Imagen (nombre · clave · protegida)',
    coalesce((select string_agg(s.nombre || ' · ' || coalesce(s.clave, '(vacía)') || ' · ' || s.protegida, '; ')
              from public.trabajo_subtipos s
              join public.trabajo_categorias c on c.id = s.categoria_id
              where c.clave = 'imagen' and s.nombre ilike '%rtico%'),
             'no hay')
) x
order by orden;
