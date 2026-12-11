-- =============================================================================
-- FACHADAS · Marcar 4 documentos de hojalatería como MATERIALES
--           + revisar la regla "Visibilidad fachadas" de las remuneraciones
-- SQL para el editor de Supabase
-- =============================================================================
-- Requiere: 2c-hojalateria-aplicar.sql ya aplicado (columna hojalateria_tipo).
--
-- Qué hace:
--   1. Marca como MATERIALES (hojalateria_tipo = 'materiales') SOLO estas 4 facturas de hojalatería,
--      según la hoja SUMINISTRO de Pablo. Cada una se busca por N°, fachada y monto neto:
--        N° 2151  · F-18 · $680.000
--        N° 2083  · F-21 · $228.000
--        N° 2112  · F-34 · $560.000
--        N° 93742 · F-34 · $143.550
--      Si alguna no aparece exactamente UNA vez, o ya tiene servicio/materiales indicado, se detiene
--      sin cambiar nada.
--   2. Revisa la regla "Visibilidad fachadas" de fachada_remuneraciones y fachada_remuneracion_horas.
--      Debe ser RESTRICTIVE (así la creó el SQL de costos). Si en la base fuera PERMISSIVE, la
--      corrige (la vuelve RESTRICTIVE), para que solo el Gerente General (admin) y el Administrador
--      (pablo) vean las remuneraciones. Si ya está bien, no la toca.
--
-- Qué NO hace: no borra nada, no agrega ni quita filas, no cambia ningún otro dato (ni el monto,
-- N°, fecha, proveedor, archivo de esas 4 facturas; ni ningún otro documento). No toca Lluvias.
--
-- Cómo funciona: revisa → cuenta todas las tablas y toma una "huella" de todos los documentos →
-- marca → corrige la regla solo si hace falta → verifica (exactamente 4 cambiadas, el resto
-- idéntico, regla restrictiva) → vuelve a contar. Si algo no calza, se cancela TODO.
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Al final muestra un resumen. Deshacer: 3d-…-deshacer-SOLO-EMERGENCIA.sql
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

drop table if exists pg_temp.hm_objetivo;
drop table if exists pg_temp.hm_conteos;
drop table if exists pg_temp.hm_huella;
drop table if exists pg_temp.hm_ids;
drop table if exists pg_temp.hm_reglas;
drop table if exists pg_temp.hm_resumen;
create temp table hm_objetivo (numero text primary key, codigo text not null, valor integer not null) on commit drop;
insert into hm_objetivo values
  ('2151', 'F-18', 680000),
  ('2083', 'F-21', 228000),
  ('2112', 'F-34', 560000),
  ('93742', 'F-34', 143550);

-- ----- a. Revisiones previas -----
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fachada_documentos' and column_name = 'hojalateria_tipo'
  ) then
    raise exception 'Falta aplicar primero 2c-hojalateria-aplicar.sql (columna hojalateria_tipo). No hice nada.';
  end if;
end $$;

create temp table hm_ids on commit drop as
select o.numero as objetivo, d.id
from hm_objetivo o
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
  ya int;
begin
  select string_agg(o.numero || ' (encontradas: ' || coalesce(c.n, 0) || ')', ', ')
  into problemas
  from hm_objetivo o
  left join (select objetivo, count(*) as n from hm_ids group by objetivo) c on c.objetivo = o.numero
  where coalesce(c.n, 0) <> 1;
  if problemas is not null then
    raise exception 'Estas facturas no aparecen exactamente una vez (factura de hojalatería, con ese N°, fachada y monto): %. No hice nada.', problemas;
  end if;
  select count(*) into ya
  from public.fachada_documentos d join hm_ids x on x.id = d.id
  where d.hojalateria_tipo is not null;
  if ya = 4 and (select count(*) from public.fachada_documentos d join hm_ids x on x.id = d.id where d.hojalateria_tipo = 'materiales') = 4 then
    raise exception 'Las 4 facturas ya están marcadas como materiales. No hice nada.';
  end if;
  if ya > 0 then
    raise exception '% de las 4 facturas ya tienen servicio/materiales indicado. Revisar a mano. No hice nada.', ya;
  end if;
end $$;

-- ----- b. Conteo antes y huella de los documentos -----
create temp table hm_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;
insert into hm_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

create temp table hm_huella on commit drop as
select
  md5(coalesce(string_agg(to_jsonb(d)::text, '|' order by d.id) filter (where x.id is null), '')) as otros,
  md5(coalesce(string_agg((to_jsonb(d) - 'hojalateria_tipo' - 'updated_at')::text, '|' order by d.id) filter (where x.id is not null), '')) as los4
from public.fachada_documentos d
left join hm_ids x on x.id = d.id;

-- ----- c. Marcar las 4 como materiales -----
update public.fachada_documentos d
set hojalateria_tipo = 'materiales'
from hm_ids x
where x.id = d.id and d.hojalateria_tipo is null;

-- ----- d. Regla "Visibilidad fachadas" de las remuneraciones (solo si hace falta) -----
create temp table hm_reglas (tabla text primary key, antes text, despues text) on commit drop;
insert into hm_reglas (tabla, antes)
select t, coalesce((
  select p.permissive from pg_policies p
  where p.schemaname = 'public' and p.tablename = t and p.policyname = 'Visibilidad fachadas'
), 'NO EXISTE')
from unnest(array['fachada_remuneraciones', 'fachada_remuneracion_horas']) as t;

do $$
declare
  r record;
begin
  for r in select tabla from hm_reglas where antes = 'PERMISSIVE' loop
    execute format('drop policy "Visibilidad fachadas" on public.%I', r.tabla);
    execute format(
      'create policy "Visibilidad fachadas" on public.%I as restrictive for select to authenticated using (public.ve_fachadas())',
      r.tabla
    );
  end loop;
end $$;

update hm_reglas h
set despues = coalesce((
  select p.permissive from pg_policies p
  where p.schemaname = 'public' and p.tablename = h.tabla and p.policyname = 'Visibilidad fachadas'
), 'NO EXISTE');

-- ----- e. Verificación -----
do $$
declare
  n int;
  malas text;
begin
  select count(*) into n
  from public.fachada_documentos d join hm_ids x on x.id = d.id
  where d.hojalateria_tipo = 'materiales';
  if n <> 4 then
    raise exception 'Quedaron % de 4 marcadas. Cancelado, no cambió nada.', n;
  end if;
  if (select otros from hm_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(d)::text, '|' order by d.id), ''))
    from public.fachada_documentos d where d.id not in (select id from hm_ids)
  ) then
    raise exception 'Cambió algún otro documento. Cancelado, no cambió nada.';
  end if;
  if (select los4 from hm_huella) is distinct from (
    select md5(coalesce(string_agg((to_jsonb(d) - 'hojalateria_tipo' - 'updated_at')::text, '|' order by d.id), ''))
    from public.fachada_documentos d where d.id in (select id from hm_ids)
  ) then
    raise exception 'Cambió algo más que servicio/materiales en esas 4 facturas. Cancelado, no cambió nada.';
  end if;
  select string_agg(tabla, ', ') into malas from hm_reglas where despues = 'PERMISSIVE';
  if malas is not null then
    raise exception 'La regla "Visibilidad fachadas" sigue permisiva en: %. Cancelado, no cambió nada.', malas;
  end if;
end $$;

-- ----- f. Conteo después: ninguna tabla cambia -----
update hm_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint;

do $$
declare
  cambiadas text;
begin
  select string_agg(tabla || ' (' || antes || ' → ' || despues || ')', ', ')
  into cambiadas
  from hm_conteos
  where antes is distinct from despues;
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

-- Resumen (se ve abajo al terminar).
create temp table hm_resumen on commit preserve rows as
select 1 as orden, 'tabla' as que, tabla as detalle, antes::text, despues::text,
  case when antes = despues then 'igual' else 'CAMBIÓ' end as resultado
from hm_conteos
union all
select 0, 'factura marcada', 'N° ' || o.numero || ' · ' || o.codigo || ' · $' || o.valor,
  'sin indicar', d.hojalateria_tipo, case when d.hojalateria_tipo = 'materiales' then 'OK' else 'REVISAR' end
from hm_objetivo o join hm_ids x on x.objetivo = o.numero join public.fachada_documentos d on d.id = x.id
union all
select 0, 'regla Visibilidad fachadas', tabla, antes, despues,
  case when antes = 'PERMISSIVE' then 'CORREGIDA (ahora restrictiva)'
       when despues = 'RESTRICTIVE' then 'OK (ya era restrictiva, no se tocó)'
       else 'REVISAR' end
from hm_reglas
union all
select 0, 'hojalatería sin indicar (quedan)', 'documentos', null,
  (select count(*) from public.fachada_documentos where categoria = 'hojalateria' and hojalateria_tipo is null)::text,
  'informativo';

COMMIT;

notify pgrst, 'reload schema';

select que, detalle, antes, despues, resultado from hm_resumen order by orden, que, detalle;
