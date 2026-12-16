-- Deshace 20261216120000_letreros_locales.sql.
-- Quita las 2 tablas, sus funciones y la clave interna del subtipo "Letreros de locales" (vuelve a ser un
-- subtipo común, con el mismo nombre y lugar en el menú). No toca Recintos, Fachadas, Lluvias ni otros módulos.
-- Se detiene sin cambiar nada si ya hay registros de letreros guardados (se perderían). Las fotos en R2
-- tampoco se borran aquí.

do $$
declare
  registros integer;
  fotos integer;
begin
  select count(*) into registros from public.letrero_registros;
  select count(*) into fotos from public.letrero_fotos;
  if registros > 0 or fotos > 0 then
    raise exception 'Hay % registros y % fotos de letreros guardados que se perderían. No deshice nada.',
      registros, fotos;
  end if;
end $$;

drop function public.letrero_marcar_principal(uuid);
drop function public.letrero_guardar_registro(uuid, text, text, date, boolean, text, jsonb);

drop table public.letrero_fotos;
drop table public.letrero_registros;

drop function public.letrero_revisar_bloque();
drop function public.letrero_fotos_al_editar();
drop function public.letrero_fotos_al_insertar();
drop function public.letrero_registros_al_borrar();
drop function public.letrero_registros_al_editar();
drop function public.letrero_registros_al_insertar();
drop function public.letrero_validar_registro(uuid);
drop function public.ve_letreros();
drop function public.letreros_min_fotos();

do $$
declare
  n integer;
begin
  update public.trabajo_subtipos
  set clave = null, protegida = false
  where clave = 'letreros_locales';
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'Esperaba 1 subtipo con clave letreros_locales y encontré %. No deshice nada.', n;
  end if;
end $$;
