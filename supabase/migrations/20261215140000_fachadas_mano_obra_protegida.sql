-- Fachadas · protege en la base la mano de obra escrita a mano (Imagen › Fachadas). Pedido de Cristóbal (2026-12-15).
-- Aplicar DESPUÉS de publicar la app que lee ese monto con public.fachada_mano_obra_visible() (20261215120000).
-- No cambia ningún dato. Solo permisos:
--   - La app (rol authenticated) deja de poder leer DIRECTO la columna fachada_intervenciones.costo_mano_obra.
--     Todas las demás columnas se siguen leyendo igual.
--   - El monto se lee con public.fachada_mano_obra_visible(): en las intervenciones de Maestros Bodetek (o sin
--     ejecutor) solo lo reciben el Gerente General (admin) y el Administrador (pablo).
--   - Crear y editar intervenciones sigue igual (la app no envía el monto cuando está oculto, así no lo borra).
-- OJO para migraciones futuras: una columna NUEVA en fachada_intervenciones no queda legible sola; hay que
-- agregar "grant select (columna_nueva) on public.fachada_intervenciones to authenticated;".
-- No toca Lluvias ni otros módulos. No aplicar en producción sin OK explícito.

revoke select on table public.fachada_intervenciones from authenticated;

do $$
declare
  columnas text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
  into columnas
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'fachada_intervenciones'
    and column_name <> 'costo_mano_obra';
  execute format('grant select (%s) on table public.fachada_intervenciones to authenticated', columnas);
end $$;
