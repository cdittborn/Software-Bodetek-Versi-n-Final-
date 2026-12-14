-- Deshace 20261215140000_fachadas_mano_obra_protegida.sql: la app vuelve a poder leer todas las columnas de
-- fachada_intervenciones, como antes. No cambia ningún dato.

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
  execute format('revoke select (%s) on table public.fachada_intervenciones from authenticated', columnas);
end $$;

grant select on table public.fachada_intervenciones to authenticated;
