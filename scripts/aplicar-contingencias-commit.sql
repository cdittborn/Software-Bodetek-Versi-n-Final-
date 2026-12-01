-- Aplica Contingencias › Lluvias (20261128120000). REEMPLAZA a la versión anterior.
-- UNA sesión: BEGIN → COMMIT. No usar salvo OK explícito.
-- Mueve "Lluvias y temporales" a la categoría Contingencias, crea las tablas de gastos y
-- cotizaciones y columnas opcionales. No borra filtraciones, fotos, materiales ni informes.

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if exists (
    select 1 from supabase_migrations.schema_migrations
    where version = '20261128120000'
  ) then
    raise exception '20261128120000 ya está aplicada';
  end if;
  if to_regclass('public.contingencia_gastos') is not null then
    raise exception 'La tabla contingencia_gastos ya existe';
  end if;
  if to_regprocedure('public.set_updated_at()') is null then
    raise exception 'Falta la función set_updated_at() (migración de Fachadas)';
  end if;
  if to_regprocedure('public.mi_rol()') is null then
    raise exception 'Falta la función mi_rol()';
  end if;
  if to_regprocedure('public.ve_evento(uuid)') is null then
    raise exception 'Falta la función ve_evento (migración de visibilidad por persona)';
  end if;
  if to_regprocedure('public.guardar_borrador_informe_seguro(uuid,text,jsonb,jsonb,jsonb)') is null then
    raise exception 'Falta la función guardar_borrador_informe_seguro (migraciones del informe para el seguro)';
  end if;
end $$;

\ir ../supabase/migrations/20261128120000_contingencias.sql

insert into supabase_migrations.schema_migrations (version, name, statements)
values (
  '20261128120000',
  'contingencias',
  array['-- supabase/migrations/20261128120000_contingencias.sql']
);

COMMIT;

notify pgrst, 'reload schema';
