-- =============================================================================
-- FACHADAS · Orientación automática desde el plano · SQL para el editor de Supabase
-- =============================================================================
-- Qué hace: llena fachadas.orientacion de 62 fachadas con lo que sale del plano
--   (arriba / Calle Iquique = oriente, abajo / Av. Pérez Zujovic = poniente,
--    izquierda / Calle Víctor Jara = norte, derecha / Calle Huasco = sur).
--   F-68 Bodega de maestros = oriente (decidido el 2026-12-09).
--   Quedan vacías para que las llene Pablo: F-31, F-37, F-38, F-39, F-48, F-57 y F-69.
--
-- Qué NO toca:
--   - Ninguna orientación que ya esté escrita (por ejemplo la F-21 de Pablo): SOLO llena las vacías.
--     Si Pablo escribió algo distinto a la propuesta, se muestra en "DIFERENCIA" y se deja como está.
--   - Ninguna otra columna ni otra tabla, ni Lluvias ni otros módulos.
--
-- Cómo funciona (todo dentro de BEGIN … COMMIT: si algo no calza, se cancela TODO):
--   a. Revisa que estén las 69 fachadas del plano y que no se haya aplicado antes.
--   b. Cuenta antes y toma una "huella" de todo lo que debe quedar igual.
--   c. Guarda una COPIA de las filas que va a llenar en el esquema respaldo_fachadas_orientacion
--      (no se ve desde la app ni desde la API).
--   d. Llena solo las vacías.
--   e. Verifica: cada una quedó con su propuesta, la copia está completa y lo demás no cambió.
--   f. Cuenta después.
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Al final muestra UNA tabla: conteos antes/después, las diferencias con Pablo (si hay) y las que quedan vacías.
-- Para revisar después: scripts/verificar-fachadas-orientacion-auto.sql (solo lectura).
-- Para deshacer: scripts/deshacer-fachadas-orientacion-auto-editor-supabase.sql
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

-- ----- a. Revisiones previas -----
do $$
begin
  if to_regnamespace('respaldo_fachadas_orientacion') is not null then
    raise exception 'El esquema respaldo_fachadas_orientacion ya existe: este SQL ya se aplicó. No hice nada.';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fachadas' and column_name = 'orientacion'
  ) then
    raise exception 'No existe la columna fachadas.orientacion (falta el SQL de orientación del 7-dic). No hice nada.';
  end if;
end $$;

drop table if exists pg_temp.oa_propuesta;
drop table if exists pg_temp.oa_objetivo;
drop table if exists pg_temp.oa_resumen;
drop table if exists pg_temp.oa_huellas;

create temp table oa_propuesta (codigo text primary key, orientacion text not null) on commit drop;
insert into oa_propuesta (codigo, orientacion) values
  ('F-01', 'oriente'),
  ('F-02', 'norte'),
  ('F-03', 'oriente'),
  ('F-04', 'poniente'),
  ('F-05', 'oriente'),
  ('F-06', 'oriente'),
  ('F-07', 'sur'),
  ('F-08', 'poniente'),
  ('F-09', 'poniente'),
  ('F-10', 'norte'),
  ('F-11', 'sur'),
  ('F-12', 'poniente'),
  ('F-13', 'poniente'),
  ('F-14', 'norte'),
  ('F-15', 'sur'),
  ('F-16', 'sur'),
  ('F-17', 'poniente'),
  ('F-18', 'sur'),
  ('F-19', 'poniente'),
  ('F-20', 'norte'),
  ('F-21', 'oriente'),
  ('F-22', 'poniente'),
  ('F-23', 'norte'),
  ('F-24', 'oriente'),
  ('F-25', 'poniente'),
  ('F-26', 'oriente'),
  ('F-27', 'poniente'),
  ('F-28', 'oriente'),
  ('F-29', 'poniente'),
  ('F-30', 'oriente'),
  ('F-32', 'poniente'),
  ('F-33', 'oriente'),
  ('F-34', 'sur'),
  ('F-35', 'poniente'),
  ('F-36', 'oriente'),
  ('F-40', 'oriente'),
  ('F-41', 'poniente'),
  ('F-42', 'norte'),
  ('F-43', 'poniente'),
  ('F-44', 'poniente'),
  ('F-45', 'poniente'),
  ('F-46', 'norte'),
  ('F-47', 'poniente'),
  ('F-49', 'oriente'),
  ('F-50', 'norte'),
  ('F-51', 'oriente'),
  ('F-52', 'poniente'),
  ('F-53', 'norte'),
  ('F-54', 'oriente'),
  ('F-55', 'norte'),
  ('F-56', 'oriente'),
  ('F-58', 'poniente'),
  ('F-59', 'norte'),
  ('F-60', 'poniente'),
  ('F-61', 'sur'),
  ('F-62', 'poniente'),
  ('F-63', 'poniente'),
  ('F-64', 'sur'),
  ('F-65', 'sur'),
  ('F-66', 'sur'),
  ('F-67', 'sur'),
  ('F-68', 'oriente');

do $$
declare
  n int;
  faltan text;
begin
  select count(*) into n from oa_propuesta;
  if n <> 62 then raise exception 'La propuesta debería tener 62 fachadas y tiene %. No hice nada.', n; end if;

  select count(*) into n
  from public.fachadas_plano p join public.fachadas f on f.id = p.fachada_id
  where p.codigo ~ '^F-[0-9]{2}$';
  if n <> 69 then raise exception 'Se esperaban 69 fachadas del plano y hay %. No hice nada.', n; end if;

  select string_agg(o.codigo, ', ' order by o.codigo) into faltan
  from oa_propuesta o
  where not exists (
    select 1 from public.fachadas_plano p join public.fachadas f on f.id = p.fachada_id where p.codigo = o.codigo
  );
  if faltan is not null then raise exception 'No encontré estas fachadas: %. No hice nada.', faltan; end if;
end $$;

-- Las que se van a llenar: con propuesta y con la orientación vacía hoy.
create temp table oa_objetivo on commit drop as
select f.id, p.codigo, o.orientacion as propuesta
from oa_propuesta o
join public.fachadas_plano p on p.codigo = o.codigo
join public.fachadas f on f.id = p.fachada_id
where f.orientacion is null;

-- ----- b. Conteo antes y huella -----
create temp table oa_resumen (orden int, seccion text, codigo text, detalle text) on commit drop;

insert into oa_resumen
select 1, 'ANTES', null,
  count(*) || ' fachadas · ' || count(f.orientacion) || ' con orientación · ' || (count(*) - count(f.orientacion)) || ' vacías'
from public.fachadas f;

-- Huella: todas las filas de fachadas que NO se llenan (completas) y, de las que se llenan,
-- todo menos orientacion y updated_at (updated_at lo cambia solo la base al guardar).
create or replace function pg_temp.oa_huella() returns table (parte text, huella text) language sql as $f$
  select 'no se tocan', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t.id), ''))
    from public.fachadas t where t.id not in (select id from pg_temp.oa_objetivo)
  union all
  select 'se llenan (sin orientación)', count(*) || ' · ' || md5(coalesce(string_agg(
      (to_jsonb(t) - 'orientacion' - 'updated_at')::text, '|' order by t.id), ''))
    from public.fachadas t where t.id in (select id from pg_temp.oa_objetivo)
  union all
  select 'fachadas_plano', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t.fachada_id), ''))
    from public.fachadas_plano t
$f$;

create temp table oa_huellas on commit drop as
select parte, huella as antes, null::text as despues from pg_temp.oa_huella();

-- ----- c. Copia -----
create schema respaldo_fachadas_orientacion;
revoke all on schema respaldo_fachadas_orientacion from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on schema respaldo_fachadas_orientacion from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on schema respaldo_fachadas_orientacion from authenticated';
  end if;
end $$;
comment on schema respaldo_fachadas_orientacion is
  'Copia de las fachadas cuya orientación llenó el SQL automático del plano (2026-12-09). La usa el deshacer.';

create table respaldo_fachadas_orientacion.llenadas as
select f.id, o.codigo, f.orientacion as orientacion_antes, o.propuesta as orientacion_puesta,
       f.updated_at as updated_at_antes, now() as llenada_en
from public.fachadas f join oa_objetivo o on o.id = f.id;

-- ----- d. Llenar solo las vacías -----
update public.fachadas f
set orientacion = o.propuesta
from oa_objetivo o
where f.id = o.id
  and f.orientacion is null;

-- ----- e. Verificar -----
update oa_huellas h set despues = x.huella from pg_temp.oa_huella() x where x.parte = h.parte;

do $$
declare
  n int;
  texto text;
begin
  select count(*) into n from oa_objetivo o join public.fachadas f on f.id = o.id
  where f.orientacion is distinct from o.propuesta;
  if n > 0 then raise exception '% fachada(s) no quedaron con su propuesta. Cancelé todo.', n; end if;

  select count(*) into n from respaldo_fachadas_orientacion.llenadas;
  if n <> (select count(*) from oa_objetivo) then
    raise exception 'La copia no está completa (% de %). Cancelé todo.', n, (select count(*) from oa_objetivo);
  end if;

  select string_agg(parte, ', ') into texto from oa_huellas where antes is distinct from despues;
  if texto is not null then raise exception 'Cambió algo que no debía (%). Cancelé todo.', texto; end if;
end $$;

-- ----- f. Contar después y mostrar -----
insert into oa_resumen
select 2, 'DESPUÉS', null,
  count(*) || ' fachadas · ' || count(f.orientacion) || ' con orientación · ' || (count(*) - count(f.orientacion)) || ' vacías'
from public.fachadas f;

insert into oa_resumen
select 3, 'LLENADAS', null, count(*) || ' fachadas llenadas ahora (copia en respaldo_fachadas_orientacion)'
from oa_objetivo;

insert into oa_resumen
select 4, 'YA ESTABA IGUAL', p.codigo, 'ya tenía ' || f.orientacion || ' (no se tocó)'
from oa_propuesta o
join public.fachadas_plano p on p.codigo = o.codigo
join public.fachadas f on f.id = p.fachada_id
where f.id not in (select id from oa_objetivo) and f.orientacion = o.orientacion;

insert into oa_resumen
select 5, 'DIFERENCIA', p.codigo, 'tiene ' || f.orientacion || ', el plano dice ' || o.orientacion || ' (se dejó lo que estaba)'
from oa_propuesta o
join public.fachadas_plano p on p.codigo = o.codigo
join public.fachadas f on f.id = p.fachada_id
where f.id not in (select id from oa_objetivo) and f.orientacion is distinct from o.orientacion;

insert into oa_resumen
select 6, 'QUEDA VACÍA (Pablo)', p.codigo, p.unidad || ' · Fachada ' || p.numero_fachada
from public.fachadas_plano p join public.fachadas f on f.id = p.fachada_id
where p.codigo ~ '^F-[0-9]{2}$' and f.orientacion is null;

insert into oa_resumen
select 7, 'TIENE PABLO (sin propuesta)', p.codigo, p.unidad || ' · Fachada ' || p.numero_fachada || ' · ' || f.orientacion
from public.fachadas_plano p join public.fachadas f on f.id = p.fachada_id
where p.codigo ~ '^F-[0-9]{2}$' and f.orientacion is not null
  and p.codigo not in (select codigo from oa_propuesta);

select seccion, codigo, detalle from oa_resumen order by orden, codigo;

COMMIT;
