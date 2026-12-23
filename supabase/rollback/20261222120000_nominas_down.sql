-- Deshace 20261222120000_nominas.sql.
-- Quita las tablas y funciones de Nóminas. No toca nada más (al aplicar no cambió modulo_permisos,
-- Proveedores ni otros módulos).
-- Se detiene sin cambiar nada si ya se trabajó en Nóminas desde la app (se perdería): documentos,
-- movimientos, cajas, proveedores, reglas o quincenas agregados o cambiados, pasos del flujo, archivos,
-- observaciones o cuentas bancarias. Lo cargado desde la copia de consulta sí se borra (se puede volver a
-- cargar). Los archivos en R2 no se borran.

do $$
declare
  t0 timestamptz;
  n integer;
begin
  select count(*) into n from public.nomina_archivos;
  if n > 0 then
    raise exception 'Hay % archivos subidos en Nóminas que se perderían. No deshice nada.', n;
  end if;
  select count(*) into n from public.nomina_cuentas;
  if n > 0 then
    raise exception 'Hay % cuentas bancarias en Nóminas que se perderían. No deshice nada.', n;
  end if;
  select count(*) into n from public.nomina_observaciones;
  if n > 0 then
    raise exception 'Hay % observaciones en Nóminas que se perderían. No deshice nada.', n;
  end if;
  -- Todo lo cargado en el paso 2 tiene la misma hora de creación (la de esa carga).
  select creado_en into t0 from public.nomina_quincenas order by creado_en limit 1;
  select
    (select count(*) from public.nomina_quincenas where creado_en <> t0 or actualizado_en <> creado_en)
    + (select count(*) from public.nomina_documentos where creado_en <> t0 or actualizado_en <> creado_en)
    + (select count(*) from public.nomina_caja_movimientos where creado_en <> t0 or actualizado_en <> creado_en)
    + (select count(*) from public.nomina_cajas where creado_en <> t0 or actualizado_en <> creado_en)
    + (select count(*) from public.nomina_proveedores where creado_en <> t0 or actualizado_en <> creado_en)
    + (select count(*) from public.nomina_reglas where creado_en <> t0 or actualizado_en <> creado_en)
  into n;
  if n > 0 then
    raise exception 'Hay % datos de Nóminas agregados o cambiados desde la app que se perderían. No deshice nada.', n;
  end if;
end $$;

drop table public.nomina_cuentas_historial;
drop table public.nomina_cuentas;
drop table public.nomina_eventos;
drop table public.nomina_observaciones;
drop table public.nomina_archivos;
drop table public.nomina_caja_movimientos;
drop table public.nomina_documentos;
drop table public.nomina_cajas;
drop table public.nomina_quincenas;
drop table public.nomina_reglas;
drop table public.nomina_proveedores;
drop table public.nomina_equipo;

drop function public.nomina_cuentas_resumen();
drop function public.nomina_flujo(text, text, text);
drop function public.nomina_roto(text);
drop function public.nomina_huella_cuentas(text);
drop function public.nomina_huella(text);
drop function public.nomina_cuentas_poner_autor();
drop function public.nomina_cuentas_anotar();
drop function public.nomina_bloqueo_observaciones();
drop function public.nomina_bloqueo_archivos();
drop function public.nomina_bloqueo_cajas();
drop function public.nomina_documento_caja();
drop function public.nomina_caja_total();
drop function public.nomina_bloqueo_movimientos();
drop function public.nomina_bloqueo_documentos();
drop function public.nomina_quincena_de_caja(integer);
drop function public.nomina_exigir_cambio(text, boolean);
drop function public.nomina_tocar_actualizado();
drop function public.nomina_personas();
drop function public.nomina_solo();
drop function public.nomina_puede_ver();
drop function public.nomina_papel();
