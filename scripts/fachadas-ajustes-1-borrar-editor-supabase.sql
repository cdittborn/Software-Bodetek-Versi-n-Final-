-- =============================================================================
-- FACHADAS AJUSTES · Paso 1 · BORRAR datos antiguos · SQL para el editor de Supabase
-- =============================================================================
-- Qué borra (lo marcado BORRAR en el paso 0, revisado el 2026-12-06; decidido por Cristóbal):
--   1. La intervención de prueba de SERVIPRO en la F-21 (creada el 5 oct 2026), y con ella:
--      sus 3 tipos de trabajo, sus 2 documentos (cotización y factura), su fila de hojalatería
--      y sus 12 fotos de intervención.
--   2. 19 fotos antiguas de la ficha: 10 de la F-21 (4–5 oct) y 9 de la F-34 (13 nov).
--   3. En la ficha de la F-34: los 280 m² y las fechas de última limpieza, reparación y pintura.
--
-- Qué NO toca:
--   - Nada creado desde el 3 de diciembre (lo que subió Pablo): se compara antes y después.
--   - Las notas antiguas, las 69 fachadas, el plano, Recintos y todos los demás módulos.
--   - Los archivos en el almacenamiento (R2): siguen guardados; solo se borran las filas.
--
-- Cómo funciona (todo dentro de BEGIN … COMMIT: si algo no calza, se cancela TODO):
--   a. Revisa que todo esté exactamente como en el paso 0 (cantidades, F-21, SERVIPRO, F-34…).
--   b. Cuenta las filas de todas las tablas y toma una "huella" de todo lo que debe quedar igual.
--   c. Guarda una COPIA de todo lo que se va a borrar en el esquema respaldo_fachadas_paso1
--      (no se ve desde la app ni desde la API).
--   d. Borra.
--   e. Verifica: la copia está completa, lo borrado ya no está y la huella de lo demás no cambió.
--   f. Vuelve a contar: solo pueden bajar las 6 tablas esperadas, en lo esperado.
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Al final muestra una tabla con el conteo antes y después de cada tabla.
-- Para revisar después: scripts/fachadas-ajustes-1-verificar.sql (solo lectura).
-- Para deshacer: scripts/fachadas-ajustes-1-deshacer-editor-supabase.sql
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

-- ----- a. Revisiones previas -----
do $$
begin
  if to_regnamespace('respaldo_fachadas_paso1') is not null then
    raise exception 'El esquema respaldo_fachadas_paso1 ya existe: este paso ya se aplicó. No hice nada.';
  end if;
end $$;

drop table if exists pg_temp.p1_obj_int;
drop table if exists pg_temp.p1_obj_arch;
drop table if exists pg_temp.p1_conteos;
drop table if exists pg_temp.p1_huellas;
drop table if exists pg_temp.p1_resumen;

-- Intervenciones a borrar: las creadas antes del 3 de diciembre (en el paso 0 era 1 sola).
create temp table p1_obj_int on commit drop as
select i.id
from public.fachada_intervenciones i
where i.created_at < timestamptz '2026-12-03 00:00:00-03';

-- Fotos de ficha a borrar: las creadas antes del 3 de diciembre (en el paso 0 eran 19).
create temp table p1_obj_arch on commit drop as
select a.id
from public.fachada_archivos a
where a.created_at < timestamptz '2026-12-03 00:00:00-03';

do $$
declare
  n int;
  texto text;
begin
  -- La intervención: exactamente 1, de la F-21, SERVIPRO, 180 m², creada el 5 oct.
  select count(*) into n from p1_obj_int;
  if n <> 1 then
    raise exception 'Se esperaba 1 intervención antigua y hay %. No hice nada.', n;
  end if;
  select p.codigo || ' · ' || coalesce(pr.nombre_empresa, '?') || ' · ' || coalesce(i.superficie_m2_snapshot::text, '?')
    || ' · ' || to_char(i.created_at at time zone 'America/Santiago', 'YYYY-MM-DD')
  into texto
  from public.fachada_intervenciones i
  join public.fachadas_plano p on p.fachada_id = i.fachada_id
  left join public.proveedores pr on pr.id = i.proveedor_id
  where i.id in (select id from p1_obj_int);
  if texto is distinct from 'F-21 · SERVIPRO · 180.00 · 2026-10-05' then
    raise exception 'La intervención antigua no es la de SERVIPRO en la F-21 (encontré: %). No hice nada.', texto;
  end if;

  -- Lo que cuelga de ella: 3 tipos, 2 documentos, 1 hojalatería, 12 fotos, 0 cotizaciones, 0 materiales.
  select count(*) into n from public.fachada_intervencion_tipos where intervencion_id in (select id from p1_obj_int);
  if n <> 3 then raise exception 'Se esperaban 3 tipos de trabajo y hay %. No hice nada.', n; end if;
  select count(*) into n from public.fachada_documentos where intervencion_id in (select id from p1_obj_int);
  if n <> 2 then raise exception 'Se esperaban 2 documentos y hay %. No hice nada.', n; end if;
  select count(*) into n from public.fachada_hojalateria where intervencion_id in (select id from p1_obj_int);
  if n <> 1 then raise exception 'Se esperaba 1 fila de hojalatería y hay %. No hice nada.', n; end if;
  select count(*) into n from public.fachada_media where intervencion_id in (select id from p1_obj_int);
  if n <> 12 then raise exception 'Se esperaban 12 fotos de la intervención y hay %. No hice nada.', n; end if;
  select count(*) into n from public.fachada_cotizaciones where intervencion_id in (select id from p1_obj_int);
  if n <> 0 then raise exception 'Hay % cotización(es) antiguas que el paso 0 no mostró. No hice nada.', n; end if;
  select count(*) into n from public.fachada_materiales where intervencion_id in (select id from p1_obj_int);
  if n <> 0 then raise exception 'Hay % material(es) que el paso 0 no mostró. No hice nada.', n; end if;

  -- Nada nuevo (desde el 3 de diciembre) puede colgar de la intervención que se borra.
  select count(*) into n from (
    select created_at from public.fachada_documentos where intervencion_id in (select id from p1_obj_int)
    union all select created_at from public.fachada_hojalateria where intervencion_id in (select id from p1_obj_int)
    union all select created_at from public.fachada_media where intervencion_id in (select id from p1_obj_int)
  ) x where x.created_at >= timestamptz '2026-12-03 00:00:00-03';
  if n <> 0 then
    raise exception 'Hay % cosa(s) nuevas colgando de la intervención de SERVIPRO. No hice nada.', n;
  end if;

  -- Fotos de ficha: 19 = 10 de la F-21 y 9 de la F-34.
  select string_agg(codigo || ': ' || cuantas, ', ' order by codigo) into texto
  from (
    select p.codigo, count(*) as cuantas
    from public.fachada_archivos a
    join public.fachadas_plano p on p.fachada_id = a.fachada_id
    where a.id in (select id from p1_obj_arch)
    group by p.codigo
  ) x;
  if texto is distinct from 'F-21: 10, F-34: 9' or (select count(*) from p1_obj_arch) <> 19 then
    raise exception 'Las fotos antiguas no son las 10 de la F-21 y las 9 de la F-34 (encontré: %). No hice nada.', coalesce(texto, 'ninguna');
  end if;

  -- F-34: los datos antiguos siguen igual y la ficha no se cambió desde el 3 de diciembre.
  select f.superficie_m2 || ' · ' || f.ultima_limpieza_fecha || ' · ' || f.ultima_reparacion_fecha
    || ' · ' || f.ultima_pintura_fecha || ' · ' || (f.updated_at < timestamptz '2026-12-03 00:00:00-03')
  into texto
  from public.fachadas f
  join public.fachadas_plano p on p.fachada_id = f.id
  where p.codigo = 'F-34';
  if texto is distinct from '280.00 · 2026-10-26 · 2026-11-09 · 2026-11-10 · true' then
    raise exception 'La ficha de la F-34 no está como en el paso 0 (encontré: %). Puede que alguien la haya editado. No hice nada.', coalesce(texto, 'sin F-34');
  end if;
end $$;

-- ----- b. Conteo antes y huella de lo que debe quedar igual -----
create temp table p1_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;

insert into p1_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

-- Huella = cantidad + md5 de todas las filas que NO se borran (incluye todo lo de Pablo desde el 3 dic).
create or replace function pg_temp.p1_huella() returns table (tabla text, huella text)
language sql as $f$
  select 'fachada_intervenciones', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t.id), ''))
    from public.fachada_intervenciones t where t.id not in (select id from pg_temp.p1_obj_int)
  union all
  select 'fachada_intervencion_tipos', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t::text), ''))
    from public.fachada_intervencion_tipos t where t.intervencion_id not in (select id from pg_temp.p1_obj_int)
  union all
  select 'fachada_documentos', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t.id), ''))
    from public.fachada_documentos t where t.intervencion_id not in (select id from pg_temp.p1_obj_int)
  union all
  select 'fachada_hojalateria', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t.id), ''))
    from public.fachada_hojalateria t where t.intervencion_id not in (select id from pg_temp.p1_obj_int)
  union all
  select 'fachada_media', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t.id), ''))
    from public.fachada_media t where t.intervencion_id not in (select id from pg_temp.p1_obj_int)
  union all
  select 'fachada_cotizaciones', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t.id), ''))
    from public.fachada_cotizaciones t
  union all
  select 'fachada_cotizacion_tipos', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t::text), ''))
    from public.fachada_cotizacion_tipos t
  union all
  select 'fachada_materiales', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t.id), ''))
    from public.fachada_materiales t
  union all
  select 'fachada_archivos', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t.id), ''))
    from public.fachada_archivos t where t.id not in (select id from pg_temp.p1_obj_arch)
  union all
  -- Las fachadas: todas iguales, salvo en la F-34 los 4 campos que se vacían (y su fecha de cambio).
  select 'fachadas', count(*) || ' · ' || md5(coalesce(string_agg(
      (to_jsonb(t) - case when p.codigo = 'F-34'
        then array['superficie_m2', 'ultima_limpieza_fecha', 'ultima_reparacion_fecha', 'ultima_pintura_fecha', 'updated_at']
        else array[]::text[] end)::text, '|' order by t.id), ''))
    from public.fachadas t left join public.fachadas_plano p on p.fachada_id = t.id
  union all
  select 'fachadas_plano', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t.fachada_id), ''))
    from public.fachadas_plano t
  union all
  select 'fachada_recintos', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t::text), ''))
    from public.fachada_recintos t
  union all
  select 'recintos', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t.id), ''))
    from public.recintos t
$f$;

create temp table p1_huellas on commit drop as
select tabla, huella as antes, null::text as despues from pg_temp.p1_huella();

-- ----- c. Copia de todo lo que se borra -----
create schema respaldo_fachadas_paso1;
revoke all on schema respaldo_fachadas_paso1 from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on schema respaldo_fachadas_paso1 from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on schema respaldo_fachadas_paso1 from authenticated';
  end if;
end $$;
comment on schema respaldo_fachadas_paso1 is
  'Copia de lo borrado en el paso 1 de Fachadas ajustes (datos antiguos). Para deshacer: scripts/fachadas-ajustes-1-deshacer-editor-supabase.sql';

create table respaldo_fachadas_paso1.fachada_intervenciones as
  select * from public.fachada_intervenciones where id in (select id from p1_obj_int);
create table respaldo_fachadas_paso1.fachada_intervencion_tipos as
  select * from public.fachada_intervencion_tipos where intervencion_id in (select id from p1_obj_int);
create table respaldo_fachadas_paso1.fachada_documentos as
  select * from public.fachada_documentos where intervencion_id in (select id from p1_obj_int);
create table respaldo_fachadas_paso1.fachada_hojalateria as
  select * from public.fachada_hojalateria where intervencion_id in (select id from p1_obj_int);
create table respaldo_fachadas_paso1.fachada_media as
  select * from public.fachada_media where intervencion_id in (select id from p1_obj_int);
create table respaldo_fachadas_paso1.fachada_archivos as
  select * from public.fachada_archivos where id in (select id from p1_obj_arch);
create table respaldo_fachadas_paso1.fachadas_f34 as
  select f.* from public.fachadas f join public.fachadas_plano p on p.fachada_id = f.id where p.codigo = 'F-34';

-- ----- d. Borrar -----
-- Al borrar la intervención se borran solos (on delete cascade) sus tipos, documentos, hojalatería y fotos.
delete from public.fachada_intervenciones where id in (select id from p1_obj_int);
delete from public.fachada_archivos where id in (select id from p1_obj_arch);
update public.fachadas f
set superficie_m2 = null,
    ultima_limpieza_fecha = null,
    ultima_reparacion_fecha = null,
    ultima_pintura_fecha = null
from public.fachadas_plano p
where p.fachada_id = f.id and p.codigo = 'F-34';

-- ----- e. Verificación -----
update p1_huellas h set despues = x.huella from pg_temp.p1_huella() x where x.tabla = h.tabla;

do $$
declare
  cambiadas text;
  texto text;
begin
  -- La copia está completa.
  select (select count(*) from respaldo_fachadas_paso1.fachada_intervenciones) || '/'
      || (select count(*) from respaldo_fachadas_paso1.fachada_intervencion_tipos) || '/'
      || (select count(*) from respaldo_fachadas_paso1.fachada_documentos) || '/'
      || (select count(*) from respaldo_fachadas_paso1.fachada_hojalateria) || '/'
      || (select count(*) from respaldo_fachadas_paso1.fachada_media) || '/'
      || (select count(*) from respaldo_fachadas_paso1.fachada_archivos) || '/'
      || (select count(*) from respaldo_fachadas_paso1.fachadas_f34)
  into texto;
  if texto <> '1/3/2/1/12/19/1' then
    raise exception 'La copia no quedó completa (%). Cancelado, no cambió nada.', texto;
  end if;

  -- Lo borrado ya no está.
  if exists (select 1 from public.fachada_intervenciones where id in (select id from p1_obj_int))
     or exists (select 1 from public.fachada_archivos where id in (select id from p1_obj_arch))
     or exists (select 1 from public.fachada_documentos d join respaldo_fachadas_paso1.fachada_documentos r on r.id = d.id)
     or exists (select 1 from public.fachada_media m join respaldo_fachadas_paso1.fachada_media r on r.id = m.id) then
    raise exception 'Quedó algo sin borrar. Cancelado, no cambió nada.';
  end if;
  if exists (
    select 1 from public.fachadas f join public.fachadas_plano p on p.fachada_id = f.id
    where p.codigo = 'F-34'
      and (f.superficie_m2 is not null or f.ultima_limpieza_fecha is not null
           or f.ultima_reparacion_fecha is not null or f.ultima_pintura_fecha is not null)
  ) then
    raise exception 'La ficha de la F-34 no quedó vacía en m² y fechas. Cancelado, no cambió nada.';
  end if;

  -- Todo lo demás (incluido lo de Pablo desde el 3 de diciembre) quedó idéntico.
  select string_agg(tabla, ', ' order by tabla) into cambiadas
  from p1_huellas where antes is distinct from despues;
  if cambiadas is not null then
    raise exception 'Cambió algo que no debía cambiar en: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

-- ----- f. Conteo después: solo bajan las 6 tablas esperadas -----
update p1_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint;

do $$
declare
  raras text;
begin
  select string_agg(tabla || ' (' || antes || ' → ' || despues || ')', ', ' order by tabla) into raras
  from p1_conteos
  where antes - despues is distinct from case tabla
    when 'fachada_intervenciones' then 1
    when 'fachada_intervencion_tipos' then 3
    when 'fachada_documentos' then 2
    when 'fachada_hojalateria' then 1
    when 'fachada_media' then 12
    when 'fachada_archivos' then 19
    else 0 end;
  if raras is not null then
    raise exception 'El número de filas no calza en: %. Cancelado, no cambió nada.', raras;
  end if;
end $$;

-- Resumen (se ve abajo al terminar).
create temp table p1_resumen on commit preserve rows as
select tabla, antes, despues,
  case when antes = despues then 'igual' else 'borradas: ' || (antes - despues) end as resultado
from p1_conteos
union all
select 'F-34: m² y fechas de la ficha', 4, 0, 'vaciados (copia en respaldo_fachadas_paso1.fachadas_f34)'
union all
select 'lo demás (huella de ' || count(*) || ' tablas)', null, null, 'idéntico'
from p1_huellas;

COMMIT;

select * from p1_resumen order by resultado = 'igual', tabla;
