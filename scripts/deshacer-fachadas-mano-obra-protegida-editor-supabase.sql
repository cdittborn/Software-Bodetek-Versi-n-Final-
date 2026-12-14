-- =============================================================================
-- FACHADAS · DESHACER 3. Protección de la mano de obra · SQL para el editor de Supabase
-- =============================================================================
-- Solo para emergencias y con OK explícito.
-- La app vuelve a poder leer todas las columnas de las intervenciones, como antes. No cambia ningún dato.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261215140000') then
    raise exception '20261215140000 no está aplicada. No hice nada.';
  end if;
end $$;

-- ----- Conteo antes (todas las tablas de public) -----
drop table if exists pg_temp.fl_conteos;
create temp table fl_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;
insert into fl_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

-- Huellas: cualquier cambio en estas tablas cancela todo.
drop table if exists pg_temp.fl_huella;
create temp table fl_huella on commit drop as
select
  (select md5(coalesce(string_agg(to_jsonb(i)::text, '|' order by i.id), '')) from public.fachada_intervenciones i)
    as intervenciones,
  (select md5(coalesce(string_agg(to_jsonb(d)::text, '|' order by d.id), '')) from public.fachada_documentos d)
    as documentos,
  (select md5(coalesce(string_agg(to_jsonb(r)::text, '|' order by r.id), '')) from public.fachada_remuneraciones r)
    as remuneraciones,
  (select md5(coalesce(string_agg(to_jsonb(h)::text, '|' order by h.id), '')) from public.fachada_remuneracion_horas h)
    as remuneracion_horas;

-- ----- INICIO de supabase/rollback/20261215140000_fachadas_mano_obra_protegida_down.sql -----
-- Deshace 20261215140000_fachadas_mano_obra_protegida.sql: la app vuelve a poder leer todas las columnas de
-- fachada_intervenciones, como antes. No cambia ningún dato.

do $$
declare
  columnas text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
  into columnas
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'fachada_intervenciones'
    and column_name <> 'costo_mano_obra';
  execute format('revoke select (%s) on table public.fachada_intervenciones from authenticated', columnas);
end $$;

grant select on table public.fachada_intervenciones to authenticated;
-- ----- FIN de supabase/rollback/20261215140000_fachadas_mano_obra_protegida_down.sql -----

delete from supabase_migrations.schema_migrations where version = '20261215140000';

do $$
begin
  if not has_column_privilege('authenticated', 'public.fachada_intervenciones', 'costo_mano_obra', 'SELECT') then
    raise exception 'La columna no quedó legible. Cancelado, no cambió nada.';
  end if;
  if (select intervenciones from fl_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(i)::text, '|' order by i.id), '')) from public.fachada_intervenciones i
  ) then
    raise exception 'Alguna intervención cambió. Cancelado, no cambió nada.';
  end if;
  if (select documentos from fl_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(d)::text, '|' order by d.id), '')) from public.fachada_documentos d
  ) then
    raise exception 'Algún documento cambió. Cancelado, no cambió nada.';
  end if;
  if (select remuneraciones from fl_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(r)::text, '|' order by r.id), '')) from public.fachada_remuneraciones r
  ) or (select remuneracion_horas from fl_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(h)::text, '|' order by h.id), '')) from public.fachada_remuneracion_horas h
  ) then
    raise exception 'La remuneración mensual antigua cambió. Cancelado, no cambió nada.';
  end if;
end $$;

-- ----- Conteo después: ninguna tabla que ya existía cambia -----
update fl_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint
where to_regclass('public.' || quote_ident(c.tabla)) is not null;

do $$
declare
  cambiadas text;
begin
  select string_agg(tabla || ' (' || antes || ' → ' || coalesce(despues::text, 'quitada') || ')', ', ')
  into cambiadas
  from fl_conteos
  where antes is distinct from despues and tabla not in ('');
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

COMMIT;

notify pgrst, 'reload schema';
