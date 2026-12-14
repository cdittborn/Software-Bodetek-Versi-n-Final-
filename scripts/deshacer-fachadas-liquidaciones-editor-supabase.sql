-- =============================================================================
-- FACHADAS · DESHACER 1. Liquidaciones por maestro · SQL para el editor de Supabase
-- =============================================================================
-- Solo para emergencias y con OK explícito.
-- Quita las 3 tablas nuevas y la función. La "Remuneración personal" antigua nunca se tocó: sigue igual.
-- Se detiene sin cambiar nada si:
--   - la mano de obra está protegida (paso 3): deshaz ese primero;
--   - hay maestros, liquidaciones u horas NUEVOS (o copiados y cambiados después): se perderían.
-- Si se subieron PDF de liquidaciones, esos datos son nuevos: también se detiene.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261215120000') then
    raise exception '20261215120000 no está aplicada. No hice nada.';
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

-- ----- INICIO de supabase/rollback/20261215120000_fachadas_liquidaciones_down.sql -----
-- Deshace 20261215120000_fachadas_liquidaciones.sql.
-- Antes hay que deshacer 20261215140000 (protección de la mano de obra) si se aplicó: la app vieja lee la
-- columna directo.
-- Se detiene sin cambiar nada si hay datos NUEVOS que se perderían: maestros, liquidaciones u horas que no
-- vienen de la copia de la remuneración mensual antigua (lo copiado sigue intacto en las tablas antiguas).

do $$
declare
  maestros int;
  liquidaciones int;
  horas int;
begin
  if not has_column_privilege('authenticated', 'public.fachada_intervenciones', 'costo_mano_obra', 'SELECT') then
    raise exception 'La mano de obra está protegida (20261215140000). Deshaz eso primero. No deshice nada.';
  end if;
  select count(*) into maestros from public.fachada_maestros
    where nombre <> 'Personal Bodetek (remuneración mensual antigua)';
  -- Nuevas, o copiadas pero cambiadas después (monto, horas o PDF).
  select count(*) into liquidaciones from public.fachada_liquidaciones l
    left join public.fachada_remuneraciones r on r.id = l.remuneracion_antigua_id
    where r.id is null or l.archivo_path is not null
       or l.monto <> r.monto_total or l.horas_totales <> r.horas_totales;
  select count(*) into horas from public.fachada_liquidacion_horas h
    join public.fachada_liquidaciones l on l.id = h.liquidacion_id
    where not exists (
      select 1 from public.fachada_remuneracion_horas a
      where a.remuneracion_id = l.remuneracion_antigua_id
        and a.intervencion_id = h.intervencion_id
        and a.horas = h.horas
    );
  if maestros + liquidaciones + horas > 0 then
    raise exception 'Hay datos nuevos que se perderían (maestros: %, liquidaciones: %, horas: %). No deshice nada.',
      maestros, liquidaciones, horas;
  end if;
end $$;

drop function public.fachada_mano_obra_visible();
drop table public.fachada_liquidacion_horas;
drop table public.fachada_liquidaciones;
drop table public.fachada_maestros;
-- ----- FIN de supabase/rollback/20261215120000_fachadas_liquidaciones_down.sql -----

delete from supabase_migrations.schema_migrations where version = '20261215120000';

do $$
begin
  if to_regclass('public.fachada_maestros') is not null
     or to_regclass('public.fachada_liquidaciones') is not null
     or to_regclass('public.fachada_liquidacion_horas') is not null
     or to_regprocedure('public.fachada_mano_obra_visible()') is not null then
    raise exception 'No se quitó todo. Cancelado, no cambió nada.';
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
  where antes is distinct from despues and tabla not in ('fachada_maestros', 'fachada_liquidaciones', 'fachada_liquidacion_horas');
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

drop table if exists pg_temp.fl_resumen;
create temp table fl_resumen on commit preserve rows as
select tabla, antes, despues, case when antes = despues then 'igual' else 'quitada (nueva)' end as resultado
from fl_conteos;

COMMIT;

notify pgrst, 'reload schema';

select * from fl_resumen order by tabla;
