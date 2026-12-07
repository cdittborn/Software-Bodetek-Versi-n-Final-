-- =============================================================================
-- FACHADAS AJUSTES · Orientación y andén · SQL para el editor de Supabase
-- =============================================================================
-- Qué hace (aditivo):
--   1. Agrega a cada fachada el campo "Orientación" (Norte / Sur / Oriente / Poniente), vacío.
--   2. Agrega el campo "Da a un andén" (sí/no).
--   3. Marca "Da a un andén" en las 7 fachadas que el plano dice que miran hacia los andenes
--      (F-04, F-08, F-11, F-14, F-15, F-16 y F-20).
--
-- Qué NO hace: no borra nada, no agrega ni quita filas, no toca fotos, intervenciones,
-- documentos ni Recintos. Los m² reales y la empresa usuaria NO necesitan SQL
-- (usan campos que ya existen).
--
-- Cómo funciona:
--   a. Revisa que se pueda aplicar (si ya se aplicó o falta algo, se detiene).
--   b. Cuenta las filas de TODAS las tablas.
--   c. Aplica los cambios.
--   d. Verifica: 7 fachadas marcadas "da a un andén" (justo las del plano), 0 orientaciones escritas.
--   e. Vuelve a contar: ninguna tabla puede cambiar su número de filas.
--   Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Al final muestra una tabla con el conteo antes y después de cada tabla.
--
-- Para revisar después: scripts/verificar-fachadas-orientacion.sql (solo lectura).
-- Para deshacer: scripts/deshacer-fachadas-orientacion-editor-supabase.sql
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ----- a. Revisiones previas -----
do $$
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261207120000') then
    raise exception '20261207120000 ya está aplicada. No hice nada.';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fachadas'
      and column_name in ('orientacion', 'da_a_anden')
  ) then
    raise exception 'Las columnas orientacion o da_a_anden ya existen. No hice nada.';
  end if;
  if to_regclass('public.fachadas_plano') is null then
    raise exception 'Falta la tabla fachadas_plano (paso 1 de Fachadas real). No hice nada.';
  end if;
  if (select count(*) from public.fachadas_plano) <> 69 then
    raise exception 'Se esperaban 69 fachadas en fachadas_plano. No hice nada.';
  end if;
  if (select count(*) from public.fachadas_plano where hacia = 'andenes') <> 7 then
    raise exception 'Se esperaban 7 fachadas del plano hacia los andenes. No hice nada.';
  end if;
end $$;

-- ----- b. Conteo antes -----
-- (Por si este archivo ya se corrió antes en la misma sesión.)
drop table if exists pg_temp.fo_conteos;
drop table if exists pg_temp.fo_resumen;
create temp table fo_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;

insert into fo_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

-- ----- c. Cambios -----
-- ----- INICIO de supabase/migrations/20261207120000_fachadas_orientacion.sql -----
-- Fachadas · orientación y andén (Imagen › Fachadas).
-- ADITIVA. No borra filas ni cambia el número de filas de ninguna tabla:
--   1. Columna nueva fachadas.orientacion: norte, sur, oriente o poniente (vacía = sin dato).
--   2. Columna nueva fachadas.da_a_anden: sí/no (por defecto no).
--   3. Se marcan como "da a un andén" las 7 fachadas que el plano dice que miran hacia los andenes
--      (fachadas_plano.hacia = 'andenes'). Las orientaciones quedan vacías: las llena Pablo.
-- Quién edita: los mismos que hoy editan fachadas (RLS de public.fachadas, sin cambios).
-- No aplicar en producción sin OK explícito.

alter table public.fachadas
  add column orientacion text,
  add column da_a_anden boolean not null default false;

alter table public.fachadas
  add constraint fachadas_orientacion_check
    check (orientacion is null or orientacion in ('norte', 'sur', 'oriente', 'poniente'));

comment on column public.fachadas.orientacion is
  'Hacia qué punto cardinal mira la fachada: norte, sur, oriente o poniente. Null = sin dato.';
comment on column public.fachadas.da_a_anden is
  'La fachada da a un andén. Al crear la columna se marcaron las del plano con hacia = andenes.';

update public.fachadas f
set da_a_anden = true
from public.fachadas_plano p
where p.fachada_id = f.id
  and p.hacia = 'andenes';
-- ----- FIN de supabase/migrations/20261207120000_fachadas_orientacion.sql -----

-- ----- d. Verificación -----
do $$
declare
  marcadas text;
begin
  select string_agg(p.codigo, ', ' order by p.codigo) into marcadas
  from public.fachadas f
  join public.fachadas_plano p on p.fachada_id = f.id
  where f.da_a_anden;
  if marcadas is distinct from 'F-04, F-08, F-11, F-14, F-15, F-16, F-20' then
    raise exception 'Las fachadas marcadas "da a un andén" son: % (se esperaban F-04, F-08, F-11, F-14, F-15, F-16, F-20). Cancelado, no cambió nada.', coalesce(marcadas, 'ninguna');
  end if;
  if (select count(*) from public.fachadas where da_a_anden) <> 7 then
    raise exception 'Quedó marcada una fachada que no es del plano. Cancelado, no cambió nada.';
  end if;
  if exists (select 1 from public.fachadas where orientacion is not null) then
    raise exception 'La columna orientacion no quedó vacía. Cancelado, no cambió nada.';
  end if;
end $$;

-- ----- e. Conteo después: ninguna tabla cambia -----
update fo_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint;

do $$
declare
  cambiadas text;
begin
  select string_agg(tabla || ' (' || antes || ' → ' || despues || ')', ', ')
  into cambiadas
  from fo_conteos
  where antes is distinct from despues;
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261207120000', 'fachadas_orientacion', array['-- supabase/migrations/20261207120000_fachadas_orientacion.sql']);

-- Resumen (se ve abajo al terminar).
create temp table fo_resumen on commit preserve rows as
select tabla, antes, despues,
  case when antes = despues then 'igual' else 'CAMBIÓ' end as resultado
from fo_conteos
union all
select 'fachadas marcadas "da a un andén"', 0, (select count(*) from public.fachadas where da_a_anden), 'nuevo: 7 esperadas';

COMMIT;

notify pgrst, 'reload schema';

select * from fo_resumen order by tabla;
