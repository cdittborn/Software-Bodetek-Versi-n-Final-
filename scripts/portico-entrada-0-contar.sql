-- =============================================================================
-- PÓRTICO DE ENTRADA · 0. CONTAR ANTES (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Correr ANTES de aplicar, para tener la foto de cómo está todo.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run. Son 4 resultados (pestañas abajo).
-- Guarda (o copia) los resultados 2 y 4: sirven para comparar después.
-- =============================================================================

-- 1. Estado general y qué hará el SQL de aplicar con la subcategoría
select
  (select count(*) from supabase_migrations.schema_migrations where version = '20261218120000') = 1
    as portico_ya_aplicado,
  to_regclass('public.portico_intervenciones') is not null as tablas_portico_existen,
  (select count(*) from public.trabajo_subtipos where clave = 'portico_entrada') as subcategorias_con_clave_portico,
  (select count(*) from public.trabajo_subtipos s
     where s.categoria_id = (select id from public.trabajo_categorias where clave = 'imagen')
       and lower(btrim(s.nombre)) like 'p_rtico%') as subcategorias_portico_en_imagen,
  case (select count(*) from public.trabajo_subtipos s
          where s.categoria_id = (select id from public.trabajo_categorias where clave = 'imagen')
            and lower(btrim(s.nombre)) like 'p_rtico%')
    when 0 then 'La CREARÁ al final de Imagen (hoy no existe)'
    when 1 then 'Usará la que ya existe: solo le pone la clave portico_entrada'
    else 'ERROR: hay más de una; el SQL se detendrá sin cambiar nada'
  end as que_hara_con_la_subcategoria,
  (select count(*) from public.proveedores) as proveedores;

-- 2. CÓMO ESTÁ HOY la fila de la subcategoría del pórtico (todas sus columnas).
--    El deshacer la deja exactamente así. Si sale vacío, el SQL de aplicar la creará.
--    (Busca en todas las categorías, por si quedó en otra.)
select s.*, c.nombre as categoria, c.clave as clave_categoria
from public.trabajo_subtipos s
join public.trabajo_categorias c on c.id = s.categoria_id
where lower(btrim(s.nombre)) like '%rtico%';

-- 3. Subcategorías de Imagen (para ver en qué lugar queda el pórtico)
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
