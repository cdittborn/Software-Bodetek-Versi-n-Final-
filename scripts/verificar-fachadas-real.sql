-- Fachadas real · Paso 2 · VERIFICAR (solo lectura)
-- Pegar completo en Supabase → SQL Editor → Run. Cada fila debe decir "OK".

with chequeos as (
  select 1 as n, 'Paso 1 registrado' as chequeo,
    exists (select 1 from supabase_migrations.schema_migrations where version = '20261203120000') as ok,
    '' as detalle
  union all
  select 2, 'fachadas_plano tiene 69 filas',
    (select count(*) from public.fachadas_plano) = 69,
    (select count(*)::text from public.fachadas_plano)
  union all
  select 3, 'm² estimados suman 7.735',
    (select sum(m2_estimado) from public.fachadas_plano) = 7735,
    (select sum(m2_estimado)::text from public.fachadas_plano)
  union all
  select 4, 'códigos F-01 a F-69 sin repetirse',
    (select count(distinct codigo) = 69 and min(codigo) = 'F-01' and max(codigo) = 'F-69' from public.fachadas_plano),
    ''
  union all
  select 5, 'cada fila del plano apunta a una fachada del plano',
    not exists (
      select 1 from public.fachadas_plano p
      left join public.fachadas f on f.id = p.fachada_id
      where f.svg_id is null
    ),
    ''
  union all
  select 6, 'siguen las 69 fachadas',
    (select count(*) from public.fachadas) = 69,
    (select count(*)::text from public.fachadas)
  union all
  select 7, 'la intervención de prueba de la F-21 sigue igual',
    exists (
      select 1 from public.fachada_intervenciones
      where id = '5709da4d-5bd5-40d5-9075-81fdf36e7c45' and estado = 'programada'
        and fecha_inicio = '2026-09-28' and fecha_termino = '2026-10-06'
        and costo_mano_obra is null and costo_materiales is null
    ),
    ''
  union all
  select 8, 'tipos de trabajo aceptan hojalatería',
    (select pg_get_constraintdef(oid) like '%hojalateria%' from pg_constraint
     where conname = 'fachada_intervencion_tipos_tipo_check'),
    (select pg_get_constraintdef(oid) from pg_constraint where conname = 'fachada_intervencion_tipos_tipo_check')
  union all
  select 9, 'fachadas_plano tiene seguridad activada (RLS)',
    (select relrowsecurity from pg_class where oid = 'public.fachadas_plano'::regclass),
    ''
)
select chequeo, case when ok then 'OK' else 'REVISAR' end as resultado, detalle
from chequeos
order by n;
