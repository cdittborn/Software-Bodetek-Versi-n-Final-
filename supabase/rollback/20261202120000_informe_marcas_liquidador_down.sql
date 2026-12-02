-- Rollback de supabase/migrations/20261202120000_informe_marcas_liquidador.sql
-- Borra la tabla de marcas "No incluido en su inspección" (y sus filas).
-- No toca el informe, los recintos, los textos ni las fotos.
-- NO ejecutar salvo OK explícito.

begin;

drop table if exists public.informe_seguro_marcas_liquidador cascade;

delete from supabase_migrations.schema_migrations
where version = '20261202120000';

commit;
