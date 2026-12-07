-- =============================================================================
-- FACHADAS AJUSTES · DESHACER orientación y andén · SQL para el editor de Supabase
-- =============================================================================
-- Solo para emergencias y con OK explícito.
-- Quita los campos "Orientación" y "Da a un andén" de las fachadas.
-- Se detiene sin cambiar nada si ya hay datos que se perderían
-- (orientaciones escritas o marcas de andén cambiadas a mano).
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261207120000') then
    raise exception 'La orientación (20261207120000) no está aplicada. No hice nada.';
  end if;
end $$;

-- ----- INICIO de supabase/rollback/20261207120000_fachadas_orientacion_down.sql -----
-- Deshace 20261207120000_fachadas_orientacion.sql.
-- Se detiene sin cambiar nada si ya se escribió alguna orientación o si alguna marca de andén
-- no es la que puso el SQL (datos que se perderían).

do $$
declare
  n int;
begin
  select count(*) into n from public.fachadas where orientacion is not null;
  if n > 0 then
    raise exception 'Hay % fachada(s) con orientación guardada. No deshice nada para no perderlas.', n;
  end if;
  select count(*) into n
  from public.fachadas f
  left join public.fachadas_plano p on p.fachada_id = f.id
  where f.da_a_anden is distinct from (coalesce(p.hacia, '') = 'andenes');
  if n > 0 then
    raise exception 'Hay % fachada(s) con la marca "da a un andén" cambiada a mano. No deshice nada para no perderlas.', n;
  end if;
end $$;

alter table public.fachadas
  drop constraint fachadas_orientacion_check,
  drop column orientacion,
  drop column da_a_anden;
-- ----- FIN de supabase/rollback/20261207120000_fachadas_orientacion_down.sql -----

delete from supabase_migrations.schema_migrations where version = '20261207120000';

COMMIT;

notify pgrst, 'reload schema';

select 'Orientación y andén de Fachadas deshechos' as resultado;
