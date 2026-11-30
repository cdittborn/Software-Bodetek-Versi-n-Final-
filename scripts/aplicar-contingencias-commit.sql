-- Aplica Contingencias (20261128120000): categoría del menú + 4 tablas nuevas.
-- UNA sesión: BEGIN → COMMIT. No usar salvo OK explícito.
-- No modifica ni borra filas de ninguna tabla existente.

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
  if to_regclass('public.contingencias') is not null then
    raise exception 'La tabla contingencias ya existe';
  end if;
  if to_regprocedure('public.set_updated_at()') is null then
    raise exception 'Falta la función set_updated_at() (migración de Fachadas)';
  end if;
  if to_regprocedure('public.mi_rol()') is null then
    raise exception 'Falta la función mi_rol()';
  end if;
  if to_regprocedure('public.ve_categoria_o_subtipo(uuid,uuid)') is null then
    raise exception 'Falta la función ve_categoria_o_subtipo (migración de visibilidad)';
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
