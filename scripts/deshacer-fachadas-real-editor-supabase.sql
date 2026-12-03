-- =============================================================================
-- FACHADAS REAL · DESHACER el paso 1 · SQL para el editor de Supabase
-- =============================================================================
-- Solo para emergencias y con OK explícito.
-- Quita la tabla fachadas_plano, las columnas de costos y vuelve los tipos de trabajo
-- a limpieza, reparación y pintura.
-- Se detiene sin cambiar nada si ya hay datos que se perderían
-- (tipos Hojalatería guardados o costos escritos).
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261203120000') then
    raise exception 'El paso 1 (20261203120000) no está aplicado. No hice nada.';
  end if;
end $$;

-- ----- INICIO de supabase/rollback/20261203120000_fachadas_real_down.sql -----
do $$
declare
  n int;
begin
  select count(*) into n from public.fachada_intervencion_tipos where tipo = 'hojalateria';
  if n > 0 then
    raise exception 'Hay % tipo(s) de trabajo Hojalatería guardados. No deshice nada para no perderlos.', n;
  end if;
  select count(*) into n from public.fachada_intervenciones
  where costo_mano_obra is not null or costo_materiales is not null;
  if n > 0 then
    raise exception 'Hay % intervención(es) con costos guardados. No deshice nada para no perderlos.', n;
  end if;
end $$;

drop table public.fachadas_plano;

alter table public.fachada_intervenciones
  drop constraint fachada_intervenciones_costo_mano_obra_check,
  drop constraint fachada_intervenciones_costo_materiales_check,
  drop column costo_mano_obra,
  drop column costo_materiales;

alter table public.fachada_intervencion_tipos
  drop constraint fachada_intervencion_tipos_tipo_check;

alter table public.fachada_intervencion_tipos
  add constraint fachada_intervencion_tipos_tipo_check
    check (tipo in ('limpieza', 'reparacion', 'pintura'));
-- ----- FIN de supabase/rollback/20261203120000_fachadas_real_down.sql -----

delete from supabase_migrations.schema_migrations where version = '20261203120000';

COMMIT;

notify pgrst, 'reload schema';

select 'Paso 1 de Fachadas deshecho' as resultado;
