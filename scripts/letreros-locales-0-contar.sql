-- =============================================================================
-- LETREROS DE LOCALES · 0. CONTAR ANTES (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Correr ANTES de aplicar, para tener la foto de cómo está todo.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run. Son 4 resultados (pestañas abajo).
-- =============================================================================

-- 1. Estado general
select
  (select count(*) from supabase_migrations.schema_migrations where version = '20261216120000') = 1 as letreros_ya_aplicado,
  to_regclass('public.letrero_registros') is not null as tabla_registros_existe,
  (select count(*) from public.recintos) as recintos_total,
  (select count(*) from public.recintos where tipo = 'local') as locales,
  (select count(*) from public.recintos where tipo = 'bodega') as bodegas,
  (select count(*) from public.recintos where tipo is distinct from 'local' and tipo is distinct from 'bodega')
    as otros_tipos_quedan_fuera;

-- 2. El subtipo "Letreros de locales" (debe salir 1 fila, en Imagen, con clave vacía)
select s.id, s.nombre, s.clave, s.protegida, c.nombre as categoria, c.clave as clave_categoria
from public.trabajo_subtipos s
join public.trabajo_categorias c on c.id = s.categoria_id
where lower(btrim(s.nombre)) like '%letrero%';

-- 3. Recintos por tipo
select coalesce(tipo, '(sin tipo)') as tipo, count(*) as recintos,
       count(*) filter (where nullif(btrim(arrendatario_actual), '') is not null) as con_arrendatario
from public.recintos
group by 1
order by 1;

-- 4. Recintos CON arrendatario que quedan FUERA de Letreros (no son Local ni Bodega).
--    Para que Cristóbal decida si se agregan (habría que cambiarles el tipo en Recintos).
select codigo, nombre, coalesce(tipo, '(sin tipo)') as tipo, arrendatario_actual
from public.recintos
where (tipo is distinct from 'local' and tipo is distinct from 'bodega')
  and nullif(btrim(arrendatario_actual), '') is not null
order by codigo;
