-- Rollback de supabase/migrations/20261128120000_contingencias.sql
-- Borra las cuatro tablas de Contingencias (y sus filas), sus funciones, la
-- categoría "Contingencias" del menú con sus subcategorías, devuelve la regla de
-- borrado de subcategorías a su versión anterior y saca el registro de
-- schema_migrations. No toca trabajos, eventos, recintos ni proveedores.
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
drop function if exists public.ve_contingencia(uuid);

-- Regla de borrado de subcategorías tal como estaba (sin contingencias).
create or replace function public.menu_bloquear_borrado_subtipo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if old.protegida then
    raise exception 'No se puede eliminar «%»: es una subcategoría protegida.', old.nombre;
  end if;
  if exists (
    select 1 from public.trabajo_categorias c
    where c.id = old.categoria_id and c.archivada
  ) then
    raise exception 'No se puede eliminar «%»: su categoría está archivada.', old.nombre;
  end if;
  select count(*) into n from public.trabajos t where t.subtipo_id = old.id;
  if n > 0 then
    raise exception 'Tiene % trabajos; muévelos antes de eliminar.', n;
  end if;
  select count(*) into n from public.eventos e where e.subtipo_id = old.id;
  if n > 0 then
    raise exception 'Tiene % eventos; no se puede eliminar.', n;
  end if;
  return old;
end;
$$;

-- Categoría "Contingencias" y sus subcategorías (incluidas las agregadas después).
delete from public.usuario_visibilidad
where categoria_id in (select id from public.trabajo_categorias where clave = 'contingencias');
update public.trabajo_subtipos set protegida = false
where categoria_id in (select id from public.trabajo_categorias where clave = 'contingencias');
update public.trabajo_categorias set protegida = false where clave = 'contingencias';
delete from public.trabajo_subtipos
where categoria_id in (select id from public.trabajo_categorias where clave = 'contingencias');
delete from public.trabajo_categorias where clave = 'contingencias';

delete from supabase_migrations.schema_migrations
where version = '20261128120000';

commit;
