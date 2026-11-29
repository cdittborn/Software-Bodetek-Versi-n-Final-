-- Rollback de supabase/migrations/20261128120000_contingencias.sql
-- Borra las cuatro tablas de Contingencias (y sus filas), sus funciones y el
-- registro de schema_migrations. No toca trabajos, eventos, recintos ni proveedores.
-- Los PDF subidos a R2 (contingencias/…) no se borran.
-- NO ejecutar salvo OK explícito.

begin;

drop table if exists public.contingencia_gasto_historial cascade;
drop table if exists public.contingencia_gasto_repartos cascade;
drop table if exists public.contingencia_gastos cascade;
drop table if exists public.contingencias cascade;

drop function if exists public.contingencia_gastos_registrar_historial();
drop function if exists public.contingencia_repartos_registrar_historial();
drop function if exists public.contingencia_gastos_set_updated_by();

delete from supabase_migrations.schema_migrations
where version = '20261128120000';

commit;
