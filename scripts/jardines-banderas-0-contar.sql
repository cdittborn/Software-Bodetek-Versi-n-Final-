-- =============================================================================
-- JARDINES Y BANDERAS · 0. CONTAR ANTES (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Correr ANTES de aplicar, para tener la foto de cómo está todo.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run. Son 4 resultados (pestañas abajo).
-- Guarda (o copia) los resultados 2 y 4: sirven para comparar después.
-- =============================================================================

-- 1. Estado general y qué hará el SQL de aplicar con cada subcategoría
select
  (select count(*) from supabase_migrations.schema_migrations where version = '20261219120000') = 1
    as jardines_banderas_ya_aplicado,
  to_regclass('public.jardines_elementos') is not null as tablas_jardines_existen,
  to_regclass('public.banderas_elementos') is not null as tablas_banderas_existen,
  (select count(*) from public.trabajo_subtipos where clave in ('jardines', 'banderas')) as subcategorias_con_clave_nueva,
  case (select count(*) from public.trabajo_subtipos s
          where s.categoria_id = (select id from public.trabajo_categorias where clave = 'imagen')
            and lower(btrim(s.nombre)) like 'jard_n%')
    when 0 then 'Jardines: la CREARÁ al final de Imagen (hoy no existe)'
    when 1 then 'Jardines: usará la que ya existe (solo le pone la clave)'
    else 'ERROR: hay más de una "Jardín…" en Imagen; el SQL se detendrá sin cambiar nada'
  end as que_hara_con_jardines,
  case (select count(*) from public.trabajo_subtipos s
          where s.categoria_id = (select id from public.trabajo_categorias where clave = 'imagen')
            and lower(btrim(s.nombre)) like 'bandera%')
    when 0 then 'Banderas: la CREARÁ al final de Imagen (hoy no existe)'
    when 1 then 'Banderas: usará la que ya existe (solo le pone la clave)'
    else 'ERROR: hay más de una "Bandera…" en Imagen; el SQL se detendrá sin cambiar nada'
  end as que_hara_con_banderas,
  (select count(*) from public.proveedores) as proveedores;

-- 2. CÓMO ESTÁN HOY las filas de las subcategorías de jardines y banderas (todas sus columnas).
--    El deshacer las deja exactamente así. Si sale vacío, el SQL de aplicar las creará.
--    (Busca en todas las categorías, por si quedaron en otra.)
select s.*, c.nombre as categoria, c.clave as clave_categoria
from public.trabajo_subtipos s
join public.trabajo_categorias c on c.id = s.categoria_id
where lower(s.nombre) like '%jard%' or lower(s.nombre) like '%bandera%';

-- 3. Subcategorías de Imagen (para ver en qué lugar quedan)
select s.orden, s.nombre, s.clave, s.protegida
from public.trabajo_subtipos s
where s.categoria_id = (select id from public.trabajo_categorias where clave = 'imagen')
order by s.orden nulls last, s.nombre;

-- 4. Filas de cada tabla (para comparar con el paso 3 "contar después")
select c.relname as tabla,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint as filas
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by 1;
