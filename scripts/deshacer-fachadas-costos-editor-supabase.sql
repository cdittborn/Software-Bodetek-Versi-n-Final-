-- =============================================================================
-- FACHADAS · DESHACER los costos (repartos, remuneración, m² trabajados) · SQL para el editor de Supabase
-- =============================================================================
-- Solo para emergencias y con OK explícito.
-- Quita las 3 tablas nuevas y el campo "m² trabajados".
-- Se detiene sin cambiar nada si ya hay repartos, remuneraciones, horas o m² trabajados escritos
-- (se perderían).
-- No toca ningún otro dato: cuenta antes y después y verifica que intervenciones y documentos queden iguales.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261211120000') then
    raise exception 'Los costos de Fachadas (20261211120000) no están aplicados. No hice nada.';
  end if;
end $$;

drop table if exists pg_temp.fcd_conteos;
drop table if exists pg_temp.fcd_huella;
drop table if exists pg_temp.fcd_resumen;
create temp table fcd_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;
insert into fcd_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

create temp table fcd_huella on commit drop as
select
  (select md5(coalesce(string_agg((to_jsonb(i) - 'm2_trabajados')::text, '|' order by i.id), ''))
     from public.fachada_intervenciones i) as intervenciones,
  (select md5(coalesce(string_agg(to_jsonb(d)::text, '|' order by d.id), '')) from public.fachada_documentos d)
    as documentos;

-- ----- INICIO de supabase/rollback/20261211120000_fachadas_costos_down.sql -----
-- Deshace 20261211120000_fachadas_costos.sql.
-- Se detiene sin cambiar nada si ya hay datos que se perderían (repartos, remuneraciones, horas
-- o m² trabajados escritos).

do $$
declare
  repartos int;
  remuneraciones int;
  horas int;
  m2 int;
begin
  select count(*) into repartos from public.fachada_documento_repartos;
  select count(*) into remuneraciones from public.fachada_remuneraciones;
  select count(*) into horas from public.fachada_remuneracion_horas;
  select count(*) into m2 from public.fachada_intervenciones where m2_trabajados is not null;
  if repartos + remuneraciones + horas + m2 > 0 then
    raise exception 'Hay datos que se perderían (repartos: %, remuneraciones: %, horas: %, intervenciones con m² trabajados: %). No deshice nada.',
      repartos, remuneraciones, horas, m2;
  end if;
end $$;

drop table public.fachada_remuneracion_horas;
drop table public.fachada_remuneraciones;
drop table public.fachada_documento_repartos;

alter table public.fachada_intervenciones
  drop constraint if exists fachada_intervenciones_m2_trabajados_check;

alter table public.fachada_intervenciones
  drop column m2_trabajados;
-- ----- FIN de supabase/rollback/20261211120000_fachadas_costos_down.sql -----

update fcd_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint
where to_regclass('public.' || c.tabla) is not null;

do $$
declare
  cambiadas text;
begin
  if (select intervenciones from fcd_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(i)::text, '|' order by i.id), '')) from public.fachada_intervenciones i
  ) then
    raise exception 'Alguna intervención cambió. Cancelado, no cambió nada.';
  end if;
  if (select documentos from fcd_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(d)::text, '|' order by d.id), '')) from public.fachada_documentos d
  ) then
    raise exception 'Algún documento cambió. Cancelado, no cambió nada.';
  end if;
  -- Las 3 tablas quitadas estaban vacías (lo exige el paso anterior); las demás no pueden cambiar.
  select string_agg(tabla || ' (' || antes || ' → ' || despues || ')', ', ')
  into cambiadas
  from fcd_conteos
  where tabla not in ('fachada_documento_repartos', 'fachada_remuneraciones', 'fachada_remuneracion_horas')
    and antes is distinct from despues;
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

delete from supabase_migrations.schema_migrations where version = '20261211120000';

create temp table fcd_resumen on commit preserve rows as
select tabla, antes, despues,
  case
    when tabla in ('fachada_documento_repartos', 'fachada_remuneraciones', 'fachada_remuneracion_horas') then 'quitada (estaba vacía)'
    when antes = despues then 'igual'
    else 'CAMBIÓ'
  end as resultado
from fcd_conteos;

COMMIT;

notify pgrst, 'reload schema';

select * from fcd_resumen order by tabla;
