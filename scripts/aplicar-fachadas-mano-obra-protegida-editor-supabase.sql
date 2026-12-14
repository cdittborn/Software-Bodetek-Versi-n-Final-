-- =============================================================================
-- FACHADAS · 3. Proteger la mano de obra de Maestros Bodetek · SQL para el editor de Supabase
-- =============================================================================
-- ¡Aplicar DESPUÉS de que Vercel publique la app nueva! (La app vieja lee esa columna directo y dejaría
-- de cargar Fachadas.)
-- Qué hace: la app deja de poder leer DIRECTO la columna "mano de obra escrita a mano" de las intervenciones.
-- El monto se entrega con la función del paso 1: en las de Maestros Bodetek (o sin ejecutor) solo al Gerente
-- General y al Administrador; en las de proveedores externos, a todos como hoy.
-- Qué NO hace: no cambia ningún dato (ni montos, ni intervenciones). Crear y editar sigue igual.
-- Para deshacer: deshacer-3-proteger-mano-obra.sql
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ----- a. Revisiones previas -----
do $$
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261215140000') then
    raise exception '20261215140000 ya está aplicada. No hice nada.';
  end if;
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261215120000') then
    raise exception 'Falta aplicar antes el paso 1 (liquidaciones, 20261215120000). No hice nada.';
  end if;
  if to_regprocedure('public.fachada_mano_obra_visible()') is null then
    raise exception 'Falta la función fachada_mano_obra_visible (paso 1). No hice nada.';
  end if;
  if not has_column_privilege('authenticated', 'public.fachada_intervenciones', 'costo_mano_obra', 'SELECT') then
    raise exception 'La mano de obra ya está protegida. No hice nada.';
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

-- ----- b. Cambios -----
-- ----- INICIO de supabase/migrations/20261215140000_fachadas_mano_obra_protegida.sql -----
-- Fachadas · protege en la base la mano de obra escrita a mano (Imagen › Fachadas). Pedido de Cristóbal (2026-12-15).
-- Aplicar DESPUÉS de publicar la app que lee ese monto con public.fachada_mano_obra_visible() (20261215120000).
-- No cambia ningún dato. Solo permisos:
--   - La app (rol authenticated) deja de poder leer DIRECTO la columna fachada_intervenciones.costo_mano_obra.
--     Todas las demás columnas se siguen leyendo igual.
--   - El monto se lee con public.fachada_mano_obra_visible(): en las intervenciones de Maestros Bodetek (o sin
--     ejecutor) solo lo reciben el Gerente General (admin) y el Administrador (pablo).
--   - Crear y editar intervenciones sigue igual (la app no envía el monto cuando está oculto, así no lo borra).
-- OJO para migraciones futuras: una columna NUEVA en fachada_intervenciones no queda legible sola; hay que
-- agregar "grant select (columna_nueva) on public.fachada_intervenciones to authenticated;".
-- No toca Lluvias ni otros módulos. No aplicar en producción sin OK explícito.

revoke select on table public.fachada_intervenciones from authenticated;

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
  execute format('grant select (%s) on table public.fachada_intervenciones to authenticated', columnas);
end $$;
-- ----- FIN de supabase/migrations/20261215140000_fachadas_mano_obra_protegida.sql -----

-- ----- c. Verificación -----
do $$
declare
  sin_permiso text;
begin
  if has_column_privilege('authenticated', 'public.fachada_intervenciones', 'costo_mano_obra', 'SELECT') then
    raise exception 'La columna sigue legible directo. Cancelado, no cambió nada.';
  end if;
  select string_agg(column_name, ', ') into sin_permiso
  from information_schema.columns
  where table_schema = 'public' and table_name = 'fachada_intervenciones' and column_name <> 'costo_mano_obra'
    and not has_column_privilege('authenticated', 'public.fachada_intervenciones', column_name, 'SELECT');
  if sin_permiso is not null then
    raise exception 'Estas columnas quedarían sin poder leerse: %. Cancelado, no cambió nada.', sin_permiso;
  end if;
  if not has_table_privilege('authenticated', 'public.fachada_intervenciones', 'INSERT')
     or not has_table_privilege('authenticated', 'public.fachada_intervenciones', 'UPDATE')
     or not has_table_privilege('authenticated', 'public.fachada_intervenciones', 'DELETE') then
    raise exception 'Crear, editar o borrar intervenciones quedaría sin permiso. Cancelado, no cambió nada.';
  end if;
  if not has_function_privilege('authenticated', 'public.fachada_mano_obra_visible()', 'EXECUTE') then
    raise exception 'La app no podría leer la mano de obra. Cancelado, no cambió nada.';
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
values ('20261215140000', 'fachadas_mano_obra_protegida', array['-- supabase/migrations/20261215140000_fachadas_mano_obra_protegida.sql']);

COMMIT;

notify pgrst, 'reload schema';

select
  has_column_privilege('authenticated', 'public.fachada_intervenciones', 'costo_mano_obra', 'SELECT')
    as mano_obra_legible_directo_debe_ser_false,
  has_column_privilege('authenticated', 'public.fachada_intervenciones', 'costo_materiales', 'SELECT')
    as materiales_legible_debe_ser_true;
