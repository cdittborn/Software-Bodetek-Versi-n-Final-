-- Verificación de 20261128120000_contingencias. Solo lectura.
SET default_transaction_read_only = on;

select version, name
from supabase_migrations.schema_migrations
where version = '20261128120000';

select c.nombre as categoria, c.clave, c.protegida, s.nombre as subcategoria, s.clave as clave_subcategoria
from public.trabajo_categorias c
left join public.trabajo_subtipos s on s.categoria_id = c.id
where c.clave = 'contingencias';

select c.relname as tabla, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('contingencias', 'contingencia_gastos', 'contingencia_gasto_repartos', 'contingencia_gasto_historial')
order by 1;

select tablename, policyname, cmd
from pg_policies
where schemaname = 'public'
  and tablename in ('contingencias', 'contingencia_gastos', 'contingencia_gasto_repartos', 'contingencia_gasto_historial')
order by 1, 3;

select grantee, table_name, string_agg(privilege_type, ', ' order by privilege_type) as permisos
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('contingencias', 'contingencia_gastos', 'contingencia_gasto_repartos', 'contingencia_gasto_historial')
  and grantee in ('anon', 'authenticated', 'service_role')
group by 1, 2
order by 2, 1;

select event_object_table as tabla, trigger_name
from information_schema.triggers
where trigger_schema = 'public'
  and event_object_table like 'contingencia%'
group by 1, 2
order by 1, 2;

do $$
declare
  t text;
  n int;
begin
  foreach t in array array['contingencias', 'contingencia_gastos', 'contingencia_gasto_repartos']
  loop
    if to_regclass('public.' || t) is null then
      raise exception 'Falta la tabla %', t;
    end if;
    select count(*) into n from pg_policies where schemaname = 'public' and tablename = t;
    if n <> 5 then
      raise exception 'La tabla % tiene % políticas (se esperaban 5: 4 por rol y 1 de visibilidad)', t, n;
    end if;
  end loop;

  -- El historial: solo una política (leer) y authenticated solo puede SELECT.
  if to_regclass('public.contingencia_gasto_historial') is null then
    raise exception 'Falta la tabla contingencia_gasto_historial';
  end if;
  select count(*) into n from pg_policies
  where schemaname = 'public' and tablename = 'contingencia_gasto_historial';
  if n <> 2 then
    raise exception 'El historial tiene % políticas (se esperaban 2: lectura por rol y visibilidad)', n;
  end if;
  if exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'contingencia_gasto_historial'
      and grantee = 'authenticated' and privilege_type <> 'SELECT'
  ) then
    raise exception 'authenticated puede modificar el historial';
  end if;

  if exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and table_name like 'contingencia%' and grantee = 'anon'
  ) then
    raise exception 'anon tiene permisos sobre alguna tabla de Contingencias';
  end if;

  foreach t in array array[
    'contingencia_gastos_historial', 'contingencia_repartos_historial',
    'contingencia_gastos_set_updated_by', 'contingencia_gastos_set_updated_at',
    'contingencias_set_updated_at'
  ]
  loop
    if not exists (select 1 from information_schema.triggers where trigger_schema = 'public' and trigger_name = t) then
      raise exception 'Falta el trigger %', t;
    end if;
  end loop;

  if not exists (
    select 1 from public.trabajo_categorias c
    join public.trabajo_subtipos s on s.categoria_id = c.id
    where c.clave = 'contingencias' and s.clave = 'contingencias_lluvias'
  ) then
    raise exception 'Falta la categoría Contingencias con su subcategoría Lluvias en el menú';
  end if;
  if to_regprocedure('public.ve_contingencia(uuid)') is null then
    raise exception 'Falta la función ve_contingencia';
  end if;

  raise notice 'Contingencias OK: categoría en el menú, 4 tablas, permisos, visibilidad, historial de solo lectura y triggers.';
end $$;
