-- =============================================================================
-- FACHADAS · DESHACER la orientación automática desde el plano · SQL para el editor de Supabase
-- =============================================================================
-- Solo para emergencias y con OK explícito.
-- Vuelve a dejar VACÍA la orientación de las fachadas que llenó el SQL automático
-- (las que están en la copia respaldo_fachadas_orientacion.llenadas).
--
-- Qué NO toca:
--   - Las orientaciones que ya estaban escritas antes (por ejemplo la F-21 de Pablo).
--   - Las que alguien cambió después a mano: si hoy tienen otra orientación que la puesta
--     por el SQL automático, se dejan como están y se muestran en "NO SE TOCÓ".
--
-- Se detiene sin cambiar nada si no existe la copia (el SQL automático no se aplicó).
-- Al terminar bien, borra la copia (ya no hace falta).
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Al final muestra UNA tabla con el conteo antes y después y lo que se dejó como estaba.
-- Para revisar después: scripts/verificar-fachadas-orientacion-auto.sql (solo lectura).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

do $$
begin
  if to_regclass('respaldo_fachadas_orientacion.llenadas') is null then
    raise exception 'No existe la copia respaldo_fachadas_orientacion.llenadas: el SQL automático no está aplicado. No hice nada.';
  end if;
end $$;

drop table if exists pg_temp.od_resumen;
drop table if exists pg_temp.od_vaciar;
drop table if exists pg_temp.od_huellas;

create temp table od_resumen (orden int, seccion text, codigo text, detalle text) on commit drop;

insert into od_resumen
select 1, 'ANTES', null,
  count(*) || ' fachadas · ' || count(f.orientacion) || ' con orientación · ' || (count(*) - count(f.orientacion)) || ' vacías'
from public.fachadas f;

-- Solo las que siguen con lo que puso el SQL automático.
create temp table od_vaciar on commit drop as
select r.id, r.codigo
from respaldo_fachadas_orientacion.llenadas r
join public.fachadas f on f.id = r.id
where f.orientacion = r.orientacion_puesta;

insert into od_resumen
select 4, 'NO SE TOCÓ', r.codigo,
  'hoy tiene ' || coalesce(f.orientacion, 'vacía') || ' (el SQL automático había puesto ' || r.orientacion_puesta || ')'
from respaldo_fachadas_orientacion.llenadas r
join public.fachadas f on f.id = r.id
where f.orientacion is distinct from r.orientacion_puesta;

-- Huella de todo lo demás, para verificar que no cambia.
create or replace function pg_temp.od_huella() returns table (parte text, huella text) language sql as $f$
  select 'no se tocan', count(*) || ' · ' || md5(coalesce(string_agg(t::text, '|' order by t.id), ''))
    from public.fachadas t where t.id not in (select id from pg_temp.od_vaciar)
  union all
  select 'se vacían (sin orientación)', count(*) || ' · ' || md5(coalesce(string_agg(
      (to_jsonb(t) - 'orientacion' - 'updated_at')::text, '|' order by t.id), ''))
    from public.fachadas t where t.id in (select id from pg_temp.od_vaciar)
$f$;
create temp table od_huellas on commit drop as
select parte, huella as antes, null::text as despues from pg_temp.od_huella();

update public.fachadas f
set orientacion = null
from od_vaciar v
where f.id = v.id;

update od_huellas h set despues = x.huella from pg_temp.od_huella() x where x.parte = h.parte;

do $$
declare
  n int;
  texto text;
begin
  select count(*) into n from od_vaciar v join public.fachadas f on f.id = v.id where f.orientacion is not null;
  if n > 0 then raise exception '% fachada(s) no quedaron vacías. Cancelé todo.', n; end if;
  select string_agg(parte, ', ') into texto from od_huellas where antes is distinct from despues;
  if texto is not null then raise exception 'Cambió algo que no debía (%). Cancelé todo.', texto; end if;
end $$;

insert into od_resumen
select 2, 'DESPUÉS', null,
  count(*) || ' fachadas · ' || count(f.orientacion) || ' con orientación · ' || (count(*) - count(f.orientacion)) || ' vacías'
from public.fachadas f;

insert into od_resumen
select 3, 'VACIADAS', null, count(*) || ' fachadas volvieron a quedar vacías' from od_vaciar;

drop schema respaldo_fachadas_orientacion cascade;

select seccion, codigo, detalle from od_resumen order by orden, codigo;

COMMIT;
