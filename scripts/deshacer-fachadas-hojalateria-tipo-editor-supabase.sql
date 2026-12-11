-- =============================================================================
-- FACHADAS · DESHACER hojalatería servicio/materiales · SQL para el editor de Supabase
-- =============================================================================
-- Solo para emergencias y con OK explícito.
-- Quita el campo "Hojalatería: servicio o materiales" de los documentos.
-- Se detiene sin cambiar nada si algún documento ya tiene indicado servicio o materiales.
-- No toca ningún otro dato: cuenta antes y después y verifica que los documentos queden iguales.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261212120000') then
    raise exception 'Hojalatería servicio/materiales (20261212120000) no está aplicada. No hice nada.';
  end if;
end $$;

drop table if exists pg_temp.fhd_conteos;
create temp table fhd_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;
insert into fhd_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';
drop table if exists pg_temp.fhd_huella;
drop table if exists pg_temp.fhd_resumen;
create temp table fhd_huella on commit drop as
select md5(coalesce(string_agg((to_jsonb(d) - 'hojalateria_tipo')::text, '|' order by d.id), '')) as huella
from public.fachada_documentos d;

-- ----- INICIO de supabase/rollback/20261212120000_fachadas_hojalateria_tipo_down.sql -----
-- Deshace 20261212120000_fachadas_hojalateria_tipo.sql.
-- Se detiene sin cambiar nada si algún documento ya tiene indicado servicio o materiales (se perdería).

do $$
declare
  n int;
begin
  select count(*) into n from public.fachada_documentos where hojalateria_tipo is not null;
  if n > 0 then
    raise exception 'Hay % documento(s) de hojalatería marcados como servicio o materiales. No deshice nada para no perder eso.', n;
  end if;
end $$;

alter table public.fachada_documentos
  drop constraint if exists fachada_documentos_hojalateria_tipo_check;

alter table public.fachada_documentos
  drop column hojalateria_tipo;
-- ----- FIN de supabase/rollback/20261212120000_fachadas_hojalateria_tipo_down.sql -----

update fhd_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint;

do $$
declare
  cambiadas text;
begin
  if (select huella from fhd_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(d)::text, '|' order by d.id), '')) from public.fachada_documentos d
  ) then
    raise exception 'Algún documento cambió. Cancelado, no cambió nada.';
  end if;
  select string_agg(tabla || ' (' || antes || ' → ' || despues || ')', ', ')
  into cambiadas
  from fhd_conteos
  where antes is distinct from despues;
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

delete from supabase_migrations.schema_migrations where version = '20261212120000';

create temp table fhd_resumen on commit preserve rows as
select tabla, antes, despues,
  case when antes = despues then 'igual' else 'CAMBIÓ' end as resultado
from fhd_conteos;

COMMIT;

notify pgrst, 'reload schema';

select * from fhd_resumen order by tabla;
