-- =============================================================================
-- FACHADAS · 2. Almacenamiento privado de los PDF de liquidaciones · SQL para el editor de Supabase
-- =============================================================================
-- Qué hace (solo agrega): crea en Supabase Storage el espacio PRIVADO "fachadas-liquidaciones"
-- (solo PDF, hasta 20 MB) y sus 4 reglas: solo el Gerente General y el Administrador suben, ven y borran.
-- Qué NO hace: no toca ningún archivo ni dato existente. No toca Lluvias ni otros módulos.
-- Aplicar después del paso 1. Para deshacer: deshacer-2-almacenamiento-pdf.sql
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ----- a. Revisiones previas -----
do $$
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261215130000') then
    raise exception '20261215130000 ya está aplicada. No hice nada.';
  end if;
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261215120000') then
    raise exception 'Falta aplicar antes el paso 1 (liquidaciones, 20261215120000). No hice nada.';
  end if;
  if exists (select 1 from storage.buckets where id = 'fachadas-liquidaciones') then
    raise exception 'El almacenamiento fachadas-liquidaciones ya existe. No hice nada.';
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

drop table if exists pg_temp.fl_storage;
create temp table fl_storage on commit drop as
select (select count(*) from storage.objects) as archivos, (select count(*) from storage.buckets) as espacios;

-- ----- b. Cambios -----
-- ----- INICIO de supabase/migrations/20261215130000_fachadas_liquidaciones_pdf.sql -----
-- Fachadas · almacenamiento PRIVADO para los PDF de las liquidaciones de sueldo. Pedido de Cristóbal (2026-12-15).
-- ADITIVA. Crea en Supabase Storage el espacio "fachadas-liquidaciones":
--   - privado (sin enlace público; la app pide un enlace que dura 2 minutos),
--   - solo PDF, hasta 20 MB por archivo,
--   - solo el Gerente General (admin) y el Administrador (pablo) pueden subir, ver, reemplazar y borrar.
-- No toca los archivos que ya existen (fotos y documentos de Fachadas siguen en su lugar de siempre).
-- No toca Lluvias ni otros módulos. No aplicar en producción sin OK explícito.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fachadas-liquidaciones', 'fachadas-liquidaciones', false, 20971520, array['application/pdf']);

create policy "Fachadas liquidaciones admin pablo select" on storage.objects
  for select to authenticated
  using (bucket_id = 'fachadas-liquidaciones' and public.mi_rol() in ('admin', 'pablo'));

create policy "Fachadas liquidaciones admin pablo insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fachadas-liquidaciones' and public.mi_rol() in ('admin', 'pablo'));

create policy "Fachadas liquidaciones admin pablo update" on storage.objects
  for update to authenticated
  using (bucket_id = 'fachadas-liquidaciones' and public.mi_rol() in ('admin', 'pablo'))
  with check (bucket_id = 'fachadas-liquidaciones' and public.mi_rol() in ('admin', 'pablo'));

create policy "Fachadas liquidaciones admin pablo delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'fachadas-liquidaciones' and public.mi_rol() in ('admin', 'pablo'));
-- ----- FIN de supabase/migrations/20261215130000_fachadas_liquidaciones_pdf.sql -----

-- ----- c. Verificación -----
do $$
declare
  n int;
begin
  if not exists (
    select 1 from storage.buckets
    where id = 'fachadas-liquidaciones' and public = false and allowed_mime_types = array['application/pdf']
  ) then
    raise exception 'El almacenamiento no quedó privado y solo para PDF. Cancelado, no cambió nada.';
  end if;
  select count(*) into n from pg_policies
  where schemaname = 'storage' and tablename = 'objects' and policyname like 'Fachadas liquidaciones admin pablo %';
  if n <> 4 then
    raise exception 'Se esperaban 4 reglas del almacenamiento y hay %. Cancelado, no cambió nada.', n;
  end if;
  if exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname like 'Fachadas liquidaciones%'
      and (coalesce(qual, '') ~ '(asistente|socio|cliente)' or coalesce(with_check, '') ~ '(asistente|socio|cliente)')
  ) then
    raise exception 'Los PDF quedarían visibles para otros roles. Cancelado, no cambió nada.';
  end if;
  if (select archivos from fl_storage) <> (select count(*) from storage.objects) then
    raise exception 'Cambió el número de archivos guardados. Cancelado, no cambió nada.';
  end if;
  if (select espacios from fl_storage) + 1 <> (select count(*) from storage.buckets) then
    raise exception 'Se esperaba exactamente 1 espacio nuevo. Cancelado, no cambió nada.';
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

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261215130000', 'fachadas_liquidaciones_pdf', array['-- supabase/migrations/20261215130000_fachadas_liquidaciones_pdf.sql']);

COMMIT;

select id as espacio, public as publico, file_size_limit as limite_bytes, allowed_mime_types as tipos
from storage.buckets where id = 'fachadas-liquidaciones';
