-- =============================================================================
-- LETREROS DE LOCALES · DESHACER 1 · SQL para el editor de Supabase
-- =============================================================================
-- Solo para emergencias y con OK explícito.
-- Quita las 2 tablas nuevas, sus funciones y la clave interna del subtipo "Letreros de locales"
-- (la pantalla vuelve a decir "Vista específica pendiente"). No toca recintos ni otros módulos.
-- Se detiene sin cambiar nada si ya hay registros o fotos de letreros guardados (se perderían).
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261216120000') then
    raise exception '20261216120000 no está aplicada. No hice nada.';
  end if;
end $$;

-- ----- Conteo antes (todas las tablas de public) -----
drop table if exists pg_temp.ll_conteos;
create temp table ll_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;
insert into ll_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

-- Huellas: cualquier cambio en estas tablas cancela todo.
-- (En los subtipos se ignoran solo la clave y "protegida" del subtipo Letreros de locales.)
drop table if exists pg_temp.ll_huella;
create temp table ll_huella on commit drop as
select
  (select md5(coalesce(string_agg(to_jsonb(r)::text, '|' order by r.id), '')) from public.recintos r) as recintos,
  (select md5(coalesce(string_agg(to_jsonb(c)::text, '|' order by c.id), '')) from public.trabajo_categorias c)
    as categorias,
  (select md5(coalesce(string_agg(
     (case when lower(btrim(s.nombre)) = 'letreros de locales' then to_jsonb(s) - 'clave' - 'protegida'
           else to_jsonb(s) end)::text, '|' order by s.id), '')) from public.trabajo_subtipos s) as subtipos;

-- ----- INICIO de supabase/rollback/20261216120000_letreros_locales_down.sql -----
-- Deshace 20261216120000_letreros_locales.sql.
-- Quita las 2 tablas, sus funciones y la clave interna del subtipo "Letreros de locales" (vuelve a ser un
-- subtipo común, con el mismo nombre y lugar en el menú). No toca Recintos, Fachadas, Lluvias ni otros módulos.
-- Se detiene sin cambiar nada si ya hay registros de letreros guardados (se perderían). Las fotos en R2
-- tampoco se borran aquí.

do $$
declare
  registros integer;
  fotos integer;
begin
  select count(*) into registros from public.letrero_registros;
  select count(*) into fotos from public.letrero_fotos;
  if registros > 0 or fotos > 0 then
    raise exception 'Hay % registros y % fotos de letreros guardados que se perderían. No deshice nada.',
      registros, fotos;
  end if;
end $$;

drop function public.letrero_marcar_principal(uuid);
drop function public.letrero_guardar_registro(uuid, text, text, date, boolean, text, jsonb);

drop table public.letrero_fotos;
drop table public.letrero_registros;

drop function public.letrero_revisar_bloque();
drop function public.letrero_fotos_al_editar();
drop function public.letrero_fotos_al_insertar();
drop function public.letrero_registros_al_borrar();
drop function public.letrero_registros_al_editar();
drop function public.letrero_registros_al_insertar();
drop function public.letrero_validar_registro(uuid);
drop function public.ve_letreros();
drop function public.letreros_min_fotos();

do $$
declare
  n integer;
begin
  update public.trabajo_subtipos
  set clave = null, protegida = false
  where clave = 'letreros_locales';
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'Esperaba 1 subtipo con clave letreros_locales y encontré %. No deshice nada.', n;
  end if;
end $$;
-- ----- FIN de supabase/rollback/20261216120000_letreros_locales_down.sql -----

do $$
begin
  if to_regclass('public.letrero_registros') is not null or to_regclass('public.letrero_fotos') is not null then
    raise exception 'Las tablas de letreros siguen ahí. Cancelado, no cambió nada.';
  end if;
  if exists (select 1 from public.trabajo_subtipos where clave = 'letreros_locales') then
    raise exception 'El subtipo sigue con la clave letreros_locales. Cancelado, no cambió nada.';
  end if;
end $$;

do $$
begin
  if (select recintos from ll_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(r)::text, '|' order by r.id), '')) from public.recintos r
  ) then
    raise exception 'Algún recinto cambió. Cancelado, no cambió nada.';
  end if;
  if (select categorias from ll_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(c)::text, '|' order by c.id), '')) from public.trabajo_categorias c
  ) then
    raise exception 'Alguna categoría del menú cambió. Cancelado, no cambió nada.';
  end if;
  if (select subtipos from ll_huella) is distinct from (
    select md5(coalesce(string_agg(
      (case when lower(btrim(s.nombre)) = 'letreros de locales' then to_jsonb(s) - 'clave' - 'protegida'
            else to_jsonb(s) end)::text, '|' order by s.id), '')) from public.trabajo_subtipos s
  ) then
    raise exception 'Algún subtipo del menú cambió (además de la clave de Letreros). Cancelado, no cambió nada.';
  end if;
end $$;

-- ----- Conteo después: ninguna tabla que ya existía cambia -----
update ll_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint
where to_regclass('public.' || quote_ident(c.tabla)) is not null;

do $$
declare
  cambiadas text;
begin
  select string_agg(tabla || ' (' || antes || ' → ' || coalesce(despues::text, 'quitada') || ')', ', ')
  into cambiadas
  from ll_conteos
  where antes is distinct from despues and tabla not in ('letrero_registros', 'letrero_fotos');
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

delete from supabase_migrations.schema_migrations where version = '20261216120000';

COMMIT;

notify pgrst, 'reload schema';

select 'Letreros quitados. Ninguna otra tabla cambió.' as resultado;
