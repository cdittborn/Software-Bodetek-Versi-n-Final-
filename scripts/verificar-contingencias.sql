-- Verificación de 20261128120000_contingencias. Solo lectura.
SET default_transaction_read_only = on;

select version, name
from supabase_migrations.schema_migrations
where version = '20261128120000';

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
    if n <> 4 then
      raise exception 'La tabla % tiene % políticas (se esperaban 4)', t, n;
    end if;
  end loop;

  -- El historial: solo una política (leer) y authenticated solo puede SELECT.
  if to_regclass('public.contingencia_gasto_historial') is null then
    raise exception 'Falta la tabla contingencia_gasto_historial';
  end if;
  select count(*) into n from pg_policies
  where schemaname = 'public' and tablename = 'contingencia_gasto_historial';
  if n <> 1 then
    raise exception 'El historial tiene % políticas (se esperaba 1, solo lectura)', n;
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

  raise notice 'Contingencias OK: 4 tablas, permisos correctos, historial de solo lectura y triggers creados.';
end $$;
