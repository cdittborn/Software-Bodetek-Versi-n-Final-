-- =============================================================================
-- FACHADAS · Nota en los documentos · SQL para el editor de Supabase
-- =============================================================================
-- Qué hace (aditivo): agrega a los documentos (cotización / factura / boleta) el campo
--   "Nota", VACÍO. Sirve, por ejemplo, para explicar una factura antigua que cubre varias fachadas.
--
-- Qué NO hace: no borra nada, no agrega ni quita filas, no cambia ningún dato que ya exista
-- (documentos, montos, archivos, intervenciones, fotos). No toca Lluvias ni otros módulos.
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
-- Para revisar después: scripts/verificar-fachadas-nota-documentos.sql (solo lectura).
-- Para deshacer: scripts/deshacer-fachadas-nota-documentos-editor-supabase.sql
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ----- a. Revisiones previas -----
do $$
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261210120000') then
    raise exception '20261210120000 ya está aplicada. No hice nada.';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fachada_documentos' and column_name = 'nota'
  ) then
    raise exception 'La columna fachada_documentos.nota ya existe. No hice nada.';
  end if;
end $$;

-- ----- b. Conteo antes y huella de los documentos -----
drop table if exists pg_temp.fn_conteos;
drop table if exists pg_temp.fn_huella;
drop table if exists pg_temp.fn_resumen;
create temp table fn_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;

insert into fn_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

create temp table fn_huella on commit drop as
select count(*) as filas,
       md5(coalesce(string_agg(to_jsonb(d)::text, '|' order by d.id), '')) as huella
from public.fachada_documentos d;

-- ----- c. Cambios -----
-- ----- INICIO de supabase/migrations/20261210120000_fachadas_nota_documentos.sql -----
-- Fachadas · nota en los documentos (Imagen › Fachadas).
-- ADITIVA. Solo agrega una columna vacía; no cambia ni borra filas:
--   fachada_documentos.nota: texto libre opcional (máx. 2000 caracteres). Ej.: cómo se reparte
--   una factura antigua entre varias fachadas.
-- Quién edita: los mismos que hoy editan documentos (RLS de public.fachada_documentos, sin cambios).
-- No aplicar en producción sin OK explícito.

alter table public.fachada_documentos
  add column nota text;

alter table public.fachada_documentos
  add constraint fachada_documentos_nota_largo_check
    check (nota is null or char_length(nota) <= 2000);

comment on column public.fachada_documentos.nota is
  'Nota libre del documento (opcional). Ej.: "Esta factura incluye materiales de F-18 y F-19: $300.000 para F-18 y $200.000 para F-19".';
-- ----- FIN de supabase/migrations/20261210120000_fachadas_nota_documentos.sql -----

-- ----- d. Verificación -----
do $$
declare
  n int;
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fachada_documentos' and column_name = 'nota'
  ) then
    raise exception 'La columna nota no quedó creada. Cancelado, no cambió nada.';
  end if;
  select count(*) into n from public.fachada_documentos where nota is not null;
  if n > 0 then
    raise exception 'La columna nota no quedó vacía. Cancelado, no cambió nada.';
  end if;
  if (select huella from fn_huella) is distinct from (
    select md5(coalesce(string_agg((to_jsonb(d) - 'nota')::text, '|' order by d.id), ''))
    from public.fachada_documentos d
  ) then
    raise exception 'Algún documento cambió. Cancelado, no cambió nada.';
  end if;
end $$;

-- ----- e. Conteo después: ninguna tabla cambia -----
update fn_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint;

do $$
declare
  cambiadas text;
begin
  select string_agg(tabla || ' (' || antes || ' → ' || despues || ')', ', ')
  into cambiadas
  from fn_conteos
  where antes is distinct from despues;
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261210120000', 'fachadas_nota_documentos', array['-- supabase/migrations/20261210120000_fachadas_nota_documentos.sql']);

-- Resumen (se ve abajo al terminar).
create temp table fn_resumen on commit preserve rows as
select tabla, antes, despues,
  case when antes = despues then 'igual' else 'CAMBIÓ' end as resultado
from fn_conteos
union all
select 'documentos con nota (columna nueva)', 0, (select count(*) from public.fachada_documentos where nota is not null), 'nuevo: vacía, 0 esperadas';

COMMIT;

notify pgrst, 'reload schema';

select * from fn_resumen order by tabla;
