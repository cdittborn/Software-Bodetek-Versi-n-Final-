-- =============================================================================
-- FACHADAS · Hojalatería: servicio o materiales · SQL para el editor de Supabase
-- =============================================================================
-- Qué hace (aditivo): agrega a los documentos el campo "Hojalatería: servicio o materiales",
--   VACÍO. Vacío = servicio (como se cuenta hoy). Después, desde la app, Pablo indica cuáles
--   documentos de hojalatería son materiales (planchas de zinc, zincalum, PV4…).
--
-- Qué NO hace: no borra nada, no agrega ni quita filas, no cambia ningún dato que ya exista
-- (documentos, montos, archivos, intervenciones, repartos). No marca ningún documento.
-- No toca Lluvias ni otros módulos.
--
-- Cómo funciona:
--   a. Revisa que se pueda aplicar (si ya se aplicó, se detiene).
--   b. Cuenta las filas de TODAS las tablas y toma una "huella" de todos los documentos.
--   c. Agrega la columna.
--   d. Verifica: la columna existe y está vacía, y los documentos quedaron idénticos.
--   e. Vuelve a contar: ninguna tabla puede cambiar su número de filas.
--   Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Al final muestra una tabla con el conteo antes y después de cada tabla.
--
-- Para revisar después: 2-verificar (solo lectura).  Para deshacer: deshacer-….sql
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ----- a. Revisiones previas -----
do $$
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261212120000') then
    raise exception '20261212120000 ya está aplicada. No hice nada.';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fachada_documentos' and column_name = 'hojalateria_tipo'
  ) then
    raise exception 'La columna fachada_documentos.hojalateria_tipo ya existe. No hice nada.';
  end if;
end $$;

-- ----- b. Conteo antes y huella de los documentos -----
drop table if exists pg_temp.fh_conteos;
create temp table fh_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;
insert into fh_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';
drop table if exists pg_temp.fh_huella;
drop table if exists pg_temp.fh_resumen;
create temp table fh_huella on commit drop as
select md5(coalesce(string_agg(to_jsonb(d)::text, '|' order by d.id), '')) as huella
from public.fachada_documentos d;

-- ----- c. Cambios -----
-- ----- INICIO de supabase/migrations/20261212120000_fachadas_hojalateria_tipo.sql -----
-- Fachadas · hojalatería: servicio o materiales (Imagen › Fachadas › Costos).
-- ADITIVA. Solo agrega una columna VACÍA; no cambia ni borra filas:
--   fachada_documentos.hojalateria_tipo: 'servicio' | 'materiales' | null.
--   Solo para documentos de categoría hojalatería. null = sin indicar: se cuenta como servicio
--   (igual que hoy). 'materiales' (planchas de zinc, zincalum, PV4…) suma a Materiales y va en SUMINISTRO.
-- Quién edita: los mismos que hoy editan documentos (RLS de public.fachada_documentos, sin cambios).
-- No aplicar en producción sin OK explícito.

alter table public.fachada_documentos
  add column hojalateria_tipo text;

alter table public.fachada_documentos
  add constraint fachada_documentos_hojalateria_tipo_check
    check (
      hojalateria_tipo is null
      or (categoria = 'hojalateria' and hojalateria_tipo in ('servicio', 'materiales'))
    );

comment on column public.fachada_documentos.hojalateria_tipo is
  'Solo hojalatería: servicio (suma a Proveedores) o materiales (suma a Materiales, hoja SUMINISTRO). Vacío = servicio.';
-- ----- FIN de supabase/migrations/20261212120000_fachadas_hojalateria_tipo.sql -----

-- ----- d. Verificación -----
do $$
declare
  n int;
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fachada_documentos' and column_name = 'hojalateria_tipo'
  ) then
    raise exception 'La columna hojalateria_tipo no quedó creada. Cancelado, no cambió nada.';
  end if;
  select count(*) into n from public.fachada_documentos where hojalateria_tipo is not null;
  if n > 0 then
    raise exception 'La columna hojalateria_tipo no quedó vacía. Cancelado, no cambió nada.';
  end if;
  if (select huella from fh_huella) is distinct from (
    select md5(coalesce(string_agg((to_jsonb(d) - 'hojalateria_tipo')::text, '|' order by d.id), ''))
    from public.fachada_documentos d
  ) then
    raise exception 'Algún documento cambió. Cancelado, no cambió nada.';
  end if;
end $$;

-- ----- e. Conteo después: ninguna tabla cambia -----
update fh_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint;

do $$
declare
  cambiadas text;
begin
  select string_agg(tabla || ' (' || antes || ' → ' || despues || ')', ', ')
  into cambiadas
  from fh_conteos
  where antes is distinct from despues;
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261212120000', 'fachadas_hojalateria_tipo', array['-- supabase/migrations/20261212120000_fachadas_hojalateria_tipo.sql']);

-- Resumen (se ve abajo al terminar).
create temp table fh_resumen on commit preserve rows as
select tabla, antes, despues,
  case when antes = despues then 'igual' else 'CAMBIÓ' end as resultado
from fh_conteos
union all
select 'documentos con servicio/materiales indicado (columna nueva)', 0,
  (select count(*) from public.fachada_documentos where hojalateria_tipo is not null), 'nuevo: vacía, 0 esperadas';

COMMIT;

notify pgrst, 'reload schema';

select * from fh_resumen order by tabla;
