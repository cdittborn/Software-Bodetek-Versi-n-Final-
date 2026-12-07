-- =============================================================================
-- FACHADAS FASE 2 · DESHACER · SQL para el editor de Supabase
-- =============================================================================
-- Solo para emergencias y con OK explícito.
-- Quita la frecuencia de hojalatería, los campos de pintura usada y el índice de hojalatería.
-- Se detiene sin cambiar nada si ya hay datos que se perderían
-- (frecuencias de hojalatería escritas o pinturas guardadas).
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261208120000') then
    raise exception 'La fase 2 (20261208120000) no está aplicada. No hice nada.';
  end if;
end $$;

-- ----- INICIO de supabase/rollback/20261208120000_fachadas_fase2_down.sql -----
-- Deshace 20261208120000_fachadas_fase2.sql.
-- Se detiene sin cambiar nada si ya hay datos que se perderían
-- (frecuencias de hojalatería escritas o pinturas guardadas).
-- Las filas de fachada_hojalateria (proveedor del bloque Hojalatería) NO se borran: solo se quita el índice único.

do $$
declare
  n int;
begin
  select count(*) into n from public.fachadas where frecuencia_hojalateria_meses is not null;
  if n > 0 then
    raise exception 'Hay % fachada(s) con frecuencia de hojalatería escrita. No deshice nada para no perderlas.', n;
  end if;
  select count(*) into n from public.fachada_materiales
  where marca is not null or color is not null or unidad is not null or cantidad is not null or precio_unitario is not null;
  if n > 0 then
    raise exception 'Hay % pintura(s) usada(s) guardadas. No deshice nada para no perderlas.', n;
  end if;
end $$;

drop index public.fachada_hojalateria_intervencion_unica;

alter table public.fachada_materiales
  drop constraint fachada_materiales_cantidad_check,
  drop constraint fachada_materiales_precio_unitario_check,
  drop column marca,
  drop column color,
  drop column unidad,
  drop column cantidad,
  drop column precio_unitario;

alter table public.fachadas
  drop constraint fachadas_frecuencia_hojalateria_meses_check,
  drop column frecuencia_hojalateria_meses;
-- ----- FIN de supabase/rollback/20261208120000_fachadas_fase2_down.sql -----

delete from supabase_migrations.schema_migrations where version = '20261208120000';

COMMIT;

notify pgrst, 'reload schema';

select 'Fase 2 de Fachadas deshecha' as resultado;
