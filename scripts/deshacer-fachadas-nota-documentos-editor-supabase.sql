-- =============================================================================
-- FACHADAS · DESHACER la nota en los documentos · SQL para el editor de Supabase
-- =============================================================================
-- Solo para emergencias y con OK explícito.
-- Quita el campo "Nota" de los documentos.
-- Se detiene sin cambiar nada si algún documento ya tiene nota escrita (se perdería).
-- No toca ningún otro dato: cuenta antes y después y verifica que los documentos queden iguales.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261210120000') then
    raise exception 'La nota de documentos (20261210120000) no está aplicada. No hice nada.';
  end if;
end $$;

drop table if exists pg_temp.fnd_conteos;
drop table if exists pg_temp.fnd_huella;
drop table if exists pg_temp.fnd_resumen;
create temp table fnd_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;
insert into fnd_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

create temp table fnd_huella on commit drop as
select md5(coalesce(string_agg((to_jsonb(d) - 'nota')::text, '|' order by d.id), '')) as huella
from public.fachada_documentos d;

-- ----- INICIO de supabase/rollback/20261210120000_fachadas_nota_documentos_down.sql -----
-- Deshace 20261210120000_fachadas_nota_documentos.sql.
-- Se detiene sin cambiar nada si algún documento ya tiene nota (se perdería).

do $$
declare
  n int;
begin
  select count(*) into n from public.fachada_documentos where nota is not null;
  if n > 0 then
    raise exception 'Hay % documento(s) con nota escrita. No deshice nada para no perderlas.', n;
  end if;
end $$;

alter table public.fachada_documentos
  drop constraint if exists fachada_documentos_nota_largo_check;

alter table public.fachada_documentos
  drop column nota;
-- ----- FIN de supabase/rollback/20261210120000_fachadas_nota_documentos_down.sql -----

update fnd_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint;

do $$
declare
  cambiadas text;
begin
  if (select huella from fnd_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(d)::text, '|' order by d.id), '')) from public.fachada_documentos d
  ) then
    raise exception 'Algún documento cambió. Cancelado, no cambió nada.';
  end if;
  select string_agg(tabla || ' (' || antes || ' → ' || despues || ')', ', ')
  into cambiadas
  from fnd_conteos
  where antes is distinct from despues;
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

delete from supabase_migrations.schema_migrations where version = '20261210120000';

create temp table fnd_resumen on commit preserve rows as
select tabla, antes, despues,
  case when antes = despues then 'igual' else 'CAMBIÓ' end as resultado
from fnd_conteos;

COMMIT;

notify pgrst, 'reload schema';

select * from fnd_resumen order by tabla;
