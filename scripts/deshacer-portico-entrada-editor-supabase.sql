-- =============================================================================
-- PÓRTICO DE ENTRADA · DESHACER 1 · SQL para el editor de Supabase
-- =============================================================================
-- Solo para emergencias y con OK explícito.
-- Quita las tablas nuevas del pórtico y deja la subcategoría "Pórtico de entrada" EXACTAMENTE como estaba
-- antes de aplicar (misma clave y misma marca "protegida"); si el SQL de aplicar la había creado, la borra.
-- No toca Fachadas, Lluvias, Letreros ni otros módulos.
-- Se detiene sin cambiar nada si ya hay trabajos, documentos o fotos del pórtico, o si se llenaron los datos
-- de la ficha o se cambiaron las frecuencias (se perderían).
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261218120000') then
    raise exception '20261218120000 no está aplicada. No hice nada.';
  end if;
  if to_regclass('public.portico_instalacion') is null
     or (select count(*) from public.portico_instalacion) <> 1 then
    raise exception 'No encontré cómo estaba la subcategoría (portico_instalacion). No hice nada.';
  end if;
end $$;

-- Cómo estaba la subcategoría antes de aplicar, y cómo está ahora (sin clave ni "protegida").
drop table if exists pg_temp.pt_inst;
create temp table pt_inst on commit drop as
select i.subtipo_id, i.subtipo_creado, i.clave_antes, i.protegida_antes,
       to_jsonb(s) - 'clave' - 'protegida' as fila_sin_marcas,
       -- Si se borra la subcategoría creada, se van con ella los permisos de visibilidad que se le dieron.
       (select count(*) from public.usuario_visibilidad v where v.subtipo_id = i.subtipo_id) as visibilidad
from public.portico_instalacion i
left join public.trabajo_subtipos s on s.id = i.subtipo_id;

-- ----- Conteo antes (todas las tablas de public) -----
drop table if exists pg_temp.pt_conteos;
create temp table pt_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;
insert into pt_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

-- Huellas: cualquier cambio en estas tablas cancela todo (la subcategoría del pórtico se revisa aparte).
drop table if exists pg_temp.pt_huella;
create temp table pt_huella on commit drop as
select
  (select md5(coalesce(string_agg(to_jsonb(c)::text, '|' order by c.id), '')) from public.trabajo_categorias c)
    as categorias,
  (select md5(coalesce(string_agg(to_jsonb(s)::text, '|' order by s.id), ''))
     from public.trabajo_subtipos s where s.id not in (select subtipo_id from pt_inst)) as subtipos,
  (select md5(coalesce(string_agg(to_jsonb(p)::text, '|' order by p.id), '')) from public.proveedores p)
    as proveedores;

-- ----- INICIO de supabase/rollback/20261218120000_portico_entrada_down.sql -----
-- Deshace 20261218120000_portico_entrada.sql.
-- Quita las tablas del pórtico y su función, y deja la subcategoría "Pórtico de entrada" EXACTAMENTE como
-- estaba antes (misma clave y misma marca "protegida"), o la borra si la había creado ese SQL.
-- No toca Fachadas, Lluvias, Letreros ni otros módulos.
-- Se detiene sin cambiar nada si ya hay trabajos, documentos o fotos del pórtico, o si se llenaron los datos
-- de la ficha o se cambiaron las frecuencias (se perderían). Los archivos en R2 tampoco se borran aquí.

do $$
declare
  trabajos integer;
  documentos integer;
  fotos integer;
begin
  select count(*) into trabajos from public.portico_intervenciones;
  select count(*) into documentos from public.portico_documentos;
  select count(*) into fotos from public.portico_fotos;
  if trabajos > 0 or documentos > 0 or fotos > 0 then
    raise exception 'Hay % trabajos, % documentos y % fotos del pórtico guardados que se perderían. No deshice nada.',
      trabajos, documentos, fotos;
  end if;
  if exists (
    select 1 from public.portico_ficha
    where nombre <> 'Pórtico de entrada' or ubicacion is not null or medidas is not null
      or materiales is not null or fecha_instalacion is not null or notas is not null
  ) then
    raise exception 'Los datos de la ficha del pórtico ya se llenaron y se perderían. No deshice nada.';
  end if;
  if exists (
    select 1 from public.portico_frecuencias f
    where f.meses is distinct from (case f.tipo
      when 'limpieza' then 6 when 'pintura' then 24 when 'iluminacion' then 12 when 'porton' then 6 else null end)
  ) then
    raise exception 'Las frecuencias del pórtico se cambiaron y se perderían. No deshice nada.';
  end if;
end $$;

drop table public.portico_fotos;
drop table public.portico_documentos;
drop table public.portico_intervenciones;
drop table public.portico_frecuencias;
drop table public.portico_ficha;
drop function public.ve_portico();

-- La subcategoría vuelve a como estaba.
do $$
declare
  r public.portico_instalacion%rowtype;
  n integer;
begin
  select * into r from public.portico_instalacion where id;
  if not found then
    raise exception 'No encontré cómo estaba la subcategoría (portico_instalacion). No deshice nada.';
  end if;
  if r.subtipo_creado then
    if exists (select 1 from public.trabajos t where t.subtipo_id = r.subtipo_id) then
      raise exception 'La subcategoría del pórtico tiene trabajos de otro tipo guardados. No deshice nada.';
    end if;
    -- Una subcategoría protegida no se puede borrar: primero se le quita la marca.
    update public.trabajo_subtipos set clave = null, protegida = false
    where id = r.subtipo_id and clave = 'portico_entrada';
    get diagnostics n = row_count;
    if n <> 1 then
      raise exception 'Esperaba la subcategoría creada con clave portico_entrada y no la encontré. No deshice nada.';
    end if;
    delete from public.trabajo_subtipos where id = r.subtipo_id;
  else
    update public.trabajo_subtipos
    set clave = r.clave_antes, protegida = r.protegida_antes
    where id = r.subtipo_id and clave = 'portico_entrada';
    get diagnostics n = row_count;
    if n <> 1 then
      raise exception 'Esperaba 1 subcategoría con clave portico_entrada y encontré %. No deshice nada.', n;
    end if;
  end if;
end $$;

drop table public.portico_instalacion;
-- ----- FIN de supabase/rollback/20261218120000_portico_entrada_down.sql -----

do $$
declare
  t text;
  r record;
begin
  foreach t in array array[
    'portico_instalacion', 'portico_ficha', 'portico_frecuencias',
    'portico_intervenciones', 'portico_documentos', 'portico_fotos'
  ] loop
    if to_regclass('public.' || t) is not null then
      raise exception 'La tabla % sigue ahí. Cancelado, no cambió nada.', t;
    end if;
  end loop;
  if to_regprocedure('public.ve_portico()') is not null then
    raise exception 'La función ve_portico sigue ahí. Cancelado, no cambió nada.';
  end if;
  if exists (select 1 from public.trabajo_subtipos where clave = 'portico_entrada') then
    raise exception 'Una subcategoría sigue con la clave portico_entrada. Cancelado, no cambió nada.';
  end if;
  select * into r from pt_inst;
  if r.subtipo_creado then
    if exists (select 1 from public.trabajo_subtipos where id = r.subtipo_id) then
      raise exception 'La subcategoría creada por el pórtico sigue ahí. Cancelado, no cambió nada.';
    end if;
  elsif not exists (
    select 1 from public.trabajo_subtipos s
    where s.id = r.subtipo_id
      and s.clave is not distinct from r.clave_antes
      and s.protegida is not distinct from r.protegida_antes
      and to_jsonb(s) - 'clave' - 'protegida' = r.fila_sin_marcas
  ) then
    raise exception 'La subcategoría no quedó exactamente como estaba. Cancelado, no cambió nada.';
  end if;
end $$;

do $$
begin
  if (select categorias from pt_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(c)::text, '|' order by c.id), '')) from public.trabajo_categorias c
  ) then
    raise exception 'Alguna categoría del menú cambió. Cancelado, no cambió nada.';
  end if;
  if (select subtipos from pt_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(s)::text, '|' order by s.id), ''))
    from public.trabajo_subtipos s where s.id not in (select subtipo_id from pt_inst)
  ) then
    raise exception 'Alguna otra subcategoría del menú cambió. Cancelado, no cambió nada.';
  end if;
  if (select proveedores from pt_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(p)::text, '|' order by p.id), '')) from public.proveedores p
  ) then
    raise exception 'Algún proveedor cambió. Cancelado, no cambió nada.';
  end if;
end $$;

-- ----- Conteo después: ninguna otra tabla cambia -----
-- (Solo si el pórtico había creado su subcategoría, el menú tiene 1 subcategoría menos.)
update pt_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint
where to_regclass('public.' || quote_ident(c.tabla)) is not null;

do $$
declare
  cambiadas text;
  creada integer := (select count(*) from pt_inst where subtipo_creado);
  visibilidad integer := (select coalesce(sum(visibilidad), 0) from pt_inst where subtipo_creado);
begin
  select string_agg(tabla || ' (' || antes || ' → ' || coalesce(despues::text, 'quitada') || ')', ', ')
  into cambiadas
  from pt_conteos
  where tabla not like 'portico\_%'
    and despues is distinct from antes - (case tabla when 'trabajo_subtipos' then creada
                                                     when 'usuario_visibilidad' then visibilidad
                                                     else 0 end);
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

delete from supabase_migrations.schema_migrations where version = '20261218120000';

drop table if exists pg_temp.pt_fin;
create temp table pt_fin on commit preserve rows as
select case when i.subtipo_creado
            then 'Pórtico quitado. La subcategoría que había creado se borró. Ninguna otra tabla cambió.'
            else 'Pórtico quitado. La subcategoría quedó como estaba: clave = '
                 || coalesce(i.clave_antes, '(vacía)') || ', protegida = ' || i.protegida_antes::text
                 || '. Ninguna otra tabla cambió.' end as resultado
from pt_inst i;

COMMIT;

notify pgrst, 'reload schema';

select * from pt_fin;
