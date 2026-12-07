-- =============================================================================
-- FACHADAS FASE 2 · Pintura usada, frecuencia de hojalatería y proveedor de hojalatería
-- SQL para el editor de Supabase
-- =============================================================================
-- Qué hace (aditivo):
--   1. Agrega a cada fachada el campo "cada cuántos meses toca hojalatería" (vacío).
--   2. Agrega a la tabla de materiales los campos de la pintura usada: marca o calidad, color,
--      unidad (galón, tineta…), cantidad y precio por unidad (vacíos).
--   3. Deja una sola fila de hojalatería por intervención (para guardar su proveedor).
--
-- Qué NO hace: no borra nada, no agrega ni quita filas, no cambia ningún dato que ya exista.
-- Los dos proveedores por intervención y los montos de los documentos no necesitan SQL:
-- usan campos que ya existen.
--
-- Cómo funciona:
--   a. Revisa que se pueda aplicar (si ya se aplicó o algo no calza, se detiene).
--   b. Cuenta las filas de TODAS las tablas y toma una huella de las tablas que se tocan.
--   c. Aplica los cambios.
--   d. Verifica: columnas nuevas vacías, reglas creadas, índice creado y datos que ya
--      existían idénticos.
--   e. Vuelve a contar: ninguna tabla puede cambiar su número de filas.
--   Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Al final muestra una tabla con el conteo antes y después de cada tabla.
--
-- Para revisar después: scripts/verificar-fachadas-fase2.sql (solo lectura).
-- Para deshacer: scripts/deshacer-fachadas-fase2-editor-supabase.sql
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ----- a. Revisiones previas -----
do $$
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261208120000') then
    raise exception '20261208120000 ya está aplicada. No hice nada.';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and ((table_name = 'fachadas' and column_name = 'frecuencia_hojalateria_meses')
        or (table_name = 'fachada_materiales'
            and column_name in ('marca', 'color', 'unidad', 'cantidad', 'precio_unitario')))
  ) then
    raise exception 'Alguna columna nueva ya existe. No hice nada.';
  end if;
  if to_regclass('public.fachada_hojalateria_intervencion_unica') is not null then
    raise exception 'El índice fachada_hojalateria_intervencion_unica ya existe. No hice nada.';
  end if;
  if exists (
    select 1 from public.fachada_hojalateria group by intervencion_id having count(*) > 1
  ) then
    raise exception 'Hay intervenciones con más de una fila de hojalatería: hay que revisarlas antes. No hice nada.';
  end if;
  if (select count(*) from public.fachadas_plano) <> 69 then
    raise exception 'Se esperaban 69 fachadas en fachadas_plano. No hice nada.';
  end if;
end $$;

-- ----- b. Conteo antes y huella de lo que ya existe -----
-- (Por si este archivo ya se corrió antes en la misma sesión.)
drop table if exists pg_temp.f2_conteos;
drop table if exists pg_temp.f2_huellas;
drop table if exists pg_temp.f2_resumen;
create temp table f2_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;

insert into f2_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

-- Huella de las filas de las 3 tablas que se tocan, sin las columnas nuevas.
create temp table f2_huellas on commit drop as
select 'fachadas' as tabla, md5(coalesce(string_agg(to_jsonb(t)::text, '|' order by t.id), '')) as antes, null::text as despues
  from public.fachadas t
union all
select 'fachada_materiales', md5(coalesce(string_agg(to_jsonb(t)::text, '|' order by t.id), '')), null
  from public.fachada_materiales t
union all
select 'fachada_hojalateria', md5(coalesce(string_agg(to_jsonb(t)::text, '|' order by t.id), '')), null
  from public.fachada_hojalateria t;

-- ----- c. Cambios -----
-- ----- INICIO de supabase/migrations/20261208120000_fachadas_fase2.sql -----
-- Fachadas fase 2 (Imagen › Fachadas): pintura usada, frecuencia de hojalatería y proveedor de hojalatería.
-- ADITIVA. No borra filas ni cambia el número de filas de ninguna tabla; no cambia datos existentes.
--   1. Columna nueva fachadas.frecuencia_hojalateria_meses: cada cuántos meses toca hojalatería.
--      Vacía = sin frecuencia (no se calcula "próxima hojalatería" hasta que alguien la escriba).
--   2. Columnas nuevas en fachada_materiales para la "pintura usada" (solo informativa, no suma al costo):
--      marca (marca o calidad), color, unidad (galón, tineta…), cantidad y precio_unitario.
--   3. Una sola fila de fachada_hojalateria por intervención: ahí se guarda el proveedor del bloque
--      "Hojalatería" (el del bloque "Limpieza / reparación / pintura" ya va en fachada_intervenciones.proveedor_id).
-- Quién edita: los mismos que hoy (RLS de cada tabla, sin cambios).
-- No aplicar en producción sin OK explícito.

-- ========== 1. Frecuencia de hojalatería ==========
alter table public.fachadas
  add column frecuencia_hojalateria_meses integer;

alter table public.fachadas
  add constraint fachadas_frecuencia_hojalateria_meses_check
    check (frecuencia_hojalateria_meses is null or frecuencia_hojalateria_meses > 0);

comment on column public.fachadas.frecuencia_hojalateria_meses is
  'Cada cuántos meses toca hojalatería. Null = sin frecuencia: no se calcula la próxima.';

-- ========== 2. Pintura usada ==========
alter table public.fachada_materiales
  add column marca text,
  add column color text,
  add column unidad text,
  add column cantidad numeric(12, 2),
  add column precio_unitario integer;

alter table public.fachada_materiales
  add constraint fachada_materiales_cantidad_check
    check (cantidad is null or cantidad > 0),
  add constraint fachada_materiales_precio_unitario_check
    check (precio_unitario is null or precio_unitario >= 0);

comment on column public.fachada_materiales.marca is 'Pintura usada: marca o calidad.';
comment on column public.fachada_materiales.color is 'Pintura usada: color.';
comment on column public.fachada_materiales.unidad is 'Pintura usada: unidad de compra (galón, tineta, litro…).';
comment on column public.fachada_materiales.cantidad is 'Pintura usada: cuántas unidades.';
comment on column public.fachada_materiales.precio_unitario is
  'Pintura usada: precio por unidad en pesos. Total = cantidad × precio_unitario. Solo informativo: '
  'el costo real viene de las facturas y boletas (fachada_documentos), por eso valor_neto queda en 0.';

-- ========== 3. Una fila de hojalatería por intervención ==========
create unique index fachada_hojalateria_intervencion_unica
  on public.fachada_hojalateria (intervencion_id);

comment on index public.fachada_hojalateria_intervencion_unica is
  'Una fila por intervención: guarda el proveedor del bloque Hojalatería.';
-- ----- FIN de supabase/migrations/20261208120000_fachadas_fase2.sql -----

-- ----- d. Verificación -----
update f2_huellas h set despues = x.huella
from (
  select 'fachadas' as tabla,
    md5(coalesce(string_agg((to_jsonb(t) - 'frecuencia_hojalateria_meses')::text, '|' order by t.id), '')) as huella
    from public.fachadas t
  union all
  select 'fachada_materiales',
    md5(coalesce(string_agg((to_jsonb(t) - array['marca', 'color', 'unidad', 'cantidad', 'precio_unitario'])::text, '|' order by t.id), ''))
    from public.fachada_materiales t
  union all
  select 'fachada_hojalateria', md5(coalesce(string_agg(to_jsonb(t)::text, '|' order by t.id), ''))
    from public.fachada_hojalateria t
) x
where x.tabla = h.tabla;

do $$
declare
  n int;
  cambiadas text;
begin
  select count(*) into n from information_schema.columns
  where table_schema = 'public'
    and ((table_name = 'fachadas' and column_name = 'frecuencia_hojalateria_meses')
      or (table_name = 'fachada_materiales'
          and column_name in ('marca', 'color', 'unidad', 'cantidad', 'precio_unitario')));
  if n <> 6 then
    raise exception 'Se esperaban 6 columnas nuevas y hay %. Cancelado, no cambió nada.', n;
  end if;
  if exists (select 1 from public.fachadas where frecuencia_hojalateria_meses is not null)
     or exists (select 1 from public.fachada_materiales
                where marca is not null or color is not null or unidad is not null
                   or cantidad is not null or precio_unitario is not null) then
    raise exception 'Las columnas nuevas no quedaron vacías. Cancelado, no cambió nada.';
  end if;
  select count(*) into n from pg_constraint
  where conname in ('fachadas_frecuencia_hojalateria_meses_check', 'fachada_materiales_cantidad_check',
                    'fachada_materiales_precio_unitario_check');
  if n <> 3 then
    raise exception 'Faltan reglas (se esperaban 3 y hay %). Cancelado, no cambió nada.', n;
  end if;
  if to_regclass('public.fachada_hojalateria_intervencion_unica') is null then
    raise exception 'No quedó creado el índice de hojalatería. Cancelado, no cambió nada.';
  end if;
  select string_agg(tabla, ', ' order by tabla) into cambiadas
  from f2_huellas where antes is distinct from despues;
  if cambiadas is not null then
    raise exception 'Cambiaron datos que ya existían en: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

-- ----- e. Conteo después: ninguna tabla cambia -----
update f2_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint;

do $$
declare
  cambiadas text;
begin
  select string_agg(tabla || ' (' || antes || ' → ' || despues || ')', ', ')
  into cambiadas
  from f2_conteos
  where antes is distinct from despues;
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261208120000', 'fachadas_fase2', array['-- supabase/migrations/20261208120000_fachadas_fase2.sql']);

-- Resumen (se ve abajo al terminar).
create temp table f2_resumen on commit preserve rows as
select tabla, antes, despues,
  case when antes = despues then 'igual' else 'CAMBIÓ' end as resultado
from f2_conteos
union all
select 'datos existentes de fachadas, materiales y hojalatería', null, null, 'idénticos'
union all
select 'columnas nuevas (vacías)', 0, 6, 'nuevas';

COMMIT;

notify pgrst, 'reload schema';

select * from f2_resumen order by resultado = 'igual', tabla;
