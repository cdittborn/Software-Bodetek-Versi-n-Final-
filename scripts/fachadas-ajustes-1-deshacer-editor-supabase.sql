-- =============================================================================
-- FACHADAS AJUSTES · DESHACER el paso 1 (borrado de datos antiguos) · SQL para el editor de Supabase
-- =============================================================================
-- Solo para emergencias y con OK explícito.
-- Devuelve TODO lo que borró el paso 1, desde la copia guardada en respaldo_fachadas_paso1:
--   la intervención de SERVIPRO de la F-21 con sus tipos, documentos, hojalatería y 12 fotos;
--   las 19 fotos antiguas de la ficha de la F-21 y la F-34;
--   los 280 m² y las fechas de la ficha de la F-34.
-- Los archivos en el almacenamiento nunca se borraron, así que las fotos vuelven a verse.
--
-- Se detiene sin cambiar nada si:
--   - no existe la copia (el paso 1 no se aplicó);
--   - alguna fila ya volvió a existir;
--   - alguien ya escribió m² o fechas nuevas en la F-34 (no se pisan).
-- Si una foto devuelta era portada y hoy esa fachada ya tiene otra portada en el mismo grupo,
-- vuelve sin marca de portada (la base solo permite una).
-- Al terminar bien, borra la copia (ya no hace falta: todo volvió a su lugar).
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

do $$
declare
  n int;
begin
  if to_regnamespace('respaldo_fachadas_paso1') is null then
    raise exception 'No existe la copia respaldo_fachadas_paso1: el paso 1 no está aplicado. No hice nada.';
  end if;

  select count(*) into n from public.fachada_intervenciones t
    join respaldo_fachadas_paso1.fachada_intervenciones r on r.id = t.id;
  if n > 0 then raise exception 'La intervención ya existe de nuevo. No hice nada.'; end if;
  select count(*) into n from public.fachada_archivos t
    join respaldo_fachadas_paso1.fachada_archivos r on r.id = t.id;
  if n > 0 then raise exception '% foto(s) de ficha ya existen de nuevo. No hice nada.', n; end if;

  select count(*) into n
  from public.fachadas f join respaldo_fachadas_paso1.fachadas_f34 r on r.id = f.id
  where f.superficie_m2 is not null or f.ultima_limpieza_fecha is not null
     or f.ultima_reparacion_fecha is not null or f.ultima_pintura_fecha is not null;
  if n > 0 then
    raise exception 'La F-34 ya tiene m² o fechas nuevas escritas. No las piso: no hice nada.';
  end if;
end $$;

-- Devuelve las filas, con las columnas que tienen en común la copia y la tabla.
create or replace function pg_temp.p1_devolver(tabla text, extra_select text default null)
returns bigint language plpgsql as $f$
declare
  columnas text;
  seleccion text;
  n bigint;
begin
  select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position),
         string_agg(
           case when extra_select is not null and c.column_name = 'es_portada' then extra_select
                else 'r.' || quote_ident(c.column_name) end,
           ', ' order by c.ordinal_position)
  into columnas, seleccion
  from information_schema.columns c
  where c.table_schema = 'respaldo_fachadas_paso1' and c.table_name = tabla
    and exists (
      select 1 from information_schema.columns p
      where p.table_schema = 'public' and p.table_name = tabla and p.column_name = c.column_name
    );
  execute format('insert into public.%I (%s) select %s from respaldo_fachadas_paso1.%I r', tabla, columnas, seleccion, tabla);
  get diagnostics n = row_count;
  return n;
end
$f$;

do $$
declare
  n bigint;
begin
  n := pg_temp.p1_devolver('fachada_intervenciones');
  if n <> 1 then raise exception 'Se devolvieron % intervenciones (se esperaba 1). Cancelado.', n; end if;
  n := pg_temp.p1_devolver('fachada_intervencion_tipos');
  if n <> 3 then raise exception 'Se devolvieron % tipos (se esperaban 3). Cancelado.', n; end if;
  n := pg_temp.p1_devolver('fachada_documentos');
  if n <> 2 then raise exception 'Se devolvieron % documentos (se esperaban 2). Cancelado.', n; end if;
  n := pg_temp.p1_devolver('fachada_hojalateria');
  if n <> 1 then raise exception 'Se devolvieron % filas de hojalatería (se esperaba 1). Cancelado.', n; end if;
  n := pg_temp.p1_devolver('fachada_media');
  if n <> 12 then raise exception 'Se devolvieron % fotos de intervención (se esperaban 12). Cancelado.', n; end if;
  -- Portada: solo si esa fachada no tiene hoy otra portada en el mismo grupo (antes/después).
  n := pg_temp.p1_devolver(
    'fachada_archivos',
    'r.es_portada and not exists (select 1 from public.fachada_archivos o '
      || 'where o.fachada_id = r.fachada_id and o.momento = r.momento and o.es_portada)'
  );
  if n <> 19 then raise exception 'Se devolvieron % fotos de ficha (se esperaban 19). Cancelado.', n; end if;
end $$;

update public.fachadas f
set superficie_m2 = r.superficie_m2,
    ultima_limpieza_fecha = r.ultima_limpieza_fecha,
    ultima_reparacion_fecha = r.ultima_reparacion_fecha,
    ultima_pintura_fecha = r.ultima_pintura_fecha
from respaldo_fachadas_paso1.fachadas_f34 r
where r.id = f.id;

do $$
begin
  if not exists (
    select 1 from public.fachadas f join respaldo_fachadas_paso1.fachadas_f34 r on r.id = f.id
    where f.superficie_m2 is not distinct from r.superficie_m2
      and f.ultima_limpieza_fecha is not distinct from r.ultima_limpieza_fecha
      and f.ultima_reparacion_fecha is not distinct from r.ultima_reparacion_fecha
      and f.ultima_pintura_fecha is not distinct from r.ultima_pintura_fecha
  ) then
    raise exception 'No se pudieron devolver los m² y fechas de la F-34. Cancelado.';
  end if;
end $$;

drop schema respaldo_fachadas_paso1 cascade;

COMMIT;

select 'Paso 1 de Fachadas ajustes deshecho: todo volvió a su lugar' as resultado;
