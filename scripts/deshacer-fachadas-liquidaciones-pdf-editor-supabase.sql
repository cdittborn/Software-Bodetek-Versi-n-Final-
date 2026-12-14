-- =============================================================================
-- FACHADAS · DESHACER 2. Almacenamiento de los PDF de liquidaciones · SQL para el editor de Supabase
-- =============================================================================
-- Solo para emergencias y con OK explícito.
-- Quita el espacio privado "fachadas-liquidaciones" y sus reglas.
-- Se detiene sin cambiar nada si ya hay PDF guardados (se perderían).
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261215130000') then
    raise exception '20261215130000 no está aplicada. No hice nada.';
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

-- ----- INICIO de supabase/rollback/20261215130000_fachadas_liquidaciones_pdf_down.sql -----
-- Deshace 20261215130000_fachadas_liquidaciones_pdf.sql.
-- Se detiene sin cambiar nada si ya hay PDF de liquidaciones guardados (se perderían).

do $$
declare
  pdfs int;
begin
  select count(*) into pdfs from storage.objects where bucket_id = 'fachadas-liquidaciones';
  if pdfs > 0 then
    raise exception 'Hay % PDF de liquidaciones guardados que se perderían. No deshice nada.', pdfs;
  end if;
end $$;

drop policy "Fachadas liquidaciones admin pablo select" on storage.objects;
drop policy "Fachadas liquidaciones admin pablo insert" on storage.objects;
drop policy "Fachadas liquidaciones admin pablo update" on storage.objects;
drop policy "Fachadas liquidaciones admin pablo delete" on storage.objects;

-- Vacío (revisado arriba). Si Supabase no deja quitarlo por SQL, se borra desde Storage en el panel.
delete from storage.buckets where id = 'fachadas-liquidaciones';
-- ----- FIN de supabase/rollback/20261215130000_fachadas_liquidaciones_pdf_down.sql -----

delete from supabase_migrations.schema_migrations where version = '20261215130000';

do $$
begin
  if exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname like 'Fachadas liquidaciones%'
  ) then
    raise exception 'Quedaron reglas del almacenamiento. Cancelado, no cambió nada.';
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
