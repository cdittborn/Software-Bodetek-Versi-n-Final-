-- =============================================================================
-- FACHADAS · DESHACER la marca de las 4 hojalaterías como materiales · editor de Supabase
-- =============================================================================
-- Solo para emergencias y con OK explícito.
-- Vuelve a "sin indicar" (cuentan como servicio) SOLO estas 4 facturas, y solo si hoy dicen
-- "materiales": N° 2151 (F-18), 2083 (F-21), 2112 (F-34), 93742 (F-34).
-- NO vuelve a poner permisiva la regla "Visibilidad fachadas" (eso dejaría ver remuneraciones
-- a quien no debe); si el aplicar la corrigió, la corrección se mantiene.
-- No toca ningún otro dato: cuenta antes y después y verifica que los demás documentos queden iguales.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

drop table if exists pg_temp.hmd_objetivo;
drop table if exists pg_temp.hmd_conteos;
drop table if exists pg_temp.hmd_huella;
drop table if exists pg_temp.hmd_ids;
drop table if exists pg_temp.hmd_resumen;
create temp table hmd_objetivo (numero text primary key, codigo text not null, valor integer not null) on commit drop;
insert into hmd_objetivo values
  ('2151', 'F-18', 680000),
  ('2083', 'F-21', 228000),
  ('2112', 'F-34', 560000),
  ('93742', 'F-34', 143550);

create temp table hmd_ids on commit drop as
select o.numero as objetivo, d.id
from hmd_objetivo o
join public.fachada_documentos d
  on d.categoria = 'hojalateria'
 and d.tipo_documento = 'factura'
 and trim(d.numero) = o.numero
 and d.valor_neto = o.valor
join public.fachada_intervenciones i on i.id = d.intervencion_id
join public.fachadas_plano pl on pl.fachada_id = i.fachada_id and pl.codigo = o.codigo;

do $$
declare
  problemas text;
  n int;
begin
  select string_agg(o.numero, ', ') into problemas
  from hmd_objetivo o
  where (select count(*) from hmd_ids x where x.objetivo = o.numero) <> 1;
  if problemas is not null then
    raise exception 'No encontré exactamente una vez: %. No hice nada.', problemas;
  end if;
  select count(*) into n from public.fachada_documentos d join hmd_ids x on x.id = d.id
  where d.hojalateria_tipo = 'materiales';
  if n = 0 then
    raise exception 'Ninguna de las 4 está marcada como materiales. No hice nada.';
  end if;
end $$;

create temp table hmd_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;
insert into hmd_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

create temp table hmd_huella on commit drop as
select md5(coalesce(string_agg(to_jsonb(d)::text, '|' order by d.id), '')) as otros
from public.fachada_documentos d where d.id not in (select id from hmd_ids);

update public.fachada_documentos d
set hojalateria_tipo = null
from hmd_ids x
where x.id = d.id and d.hojalateria_tipo = 'materiales';

do $$
begin
  if exists (select 1 from public.fachada_documentos d join hmd_ids x on x.id = d.id where d.hojalateria_tipo = 'materiales') then
    raise exception 'Alguna sigue marcada. Cancelado, no cambió nada.';
  end if;
  if (select otros from hmd_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(d)::text, '|' order by d.id), ''))
    from public.fachada_documentos d where d.id not in (select id from hmd_ids)
  ) then
    raise exception 'Cambió algún otro documento. Cancelado, no cambió nada.';
  end if;
end $$;

update hmd_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint;

do $$
declare
  cambiadas text;
begin
  select string_agg(tabla || ' (' || antes || ' → ' || despues || ')', ', ')
  into cambiadas
  from hmd_conteos
  where antes is distinct from despues;
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

create temp table hmd_resumen on commit preserve rows as
select 1 as orden, tabla as detalle, antes::text, despues::text,
  case when antes = despues then 'igual' else 'CAMBIÓ' end as resultado
from hmd_conteos
union all
select 0, 'N° ' || o.numero || ' · ' || o.codigo, 'materiales', coalesce(d.hojalateria_tipo, 'sin indicar'), 'vuelta a sin indicar'
from hmd_objetivo o join hmd_ids x on x.objetivo = o.numero join public.fachada_documentos d on d.id = x.id;

COMMIT;

select detalle, antes, despues, resultado from hmd_resumen order by orden, detalle;
