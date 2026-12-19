-- =============================================================================
-- JARDINES Y BANDERAS · DESHACER · SOLO EMERGENCIA · SQL para el editor de Supabase
-- =============================================================================
-- Qué hace: quita las 13 tablas de Jardines y Banderas y deja las subcategorías "Jardines" y "Banderas"
-- del menú EXACTAMENTE como estaban antes de aplicar (o las borra si las creó el SQL de aplicar).
-- Se detiene SIN CAMBIAR NADA si ya se guardó algo (trabajos, documentos, fotos, banderas, jardines
-- cambiados o frecuencias cambiadas). Los archivos en R2 no se borran.
-- No toca el Pórtico, Fachadas, Lluvias, Letreros ni otros módulos.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261219120000') then
    raise exception '20261219120000 no está aplicada. No hice nada.';
  end if;
end $$;

-- ----- INICIO de supabase/rollback/20261219120000_jardines_banderas_down.sql -----
-- Deshace 20261219120000_jardines_banderas.sql.
-- Quita las tablas de Jardines y Banderas y sus funciones, y deja las subcategorías "Jardines" y "Banderas"
-- EXACTAMENTE como estaban antes (misma clave y misma marca "protegida"), o las borra si las había creado
-- ese SQL. Así el menú queda igual que antes.
-- No toca el Pórtico, Fachadas, Lluvias, Letreros ni otros módulos.
-- Se detiene sin cambiar nada si ya hay trabajos, documentos, fotos o banderas guardados, si los jardines
-- ya no son los 2 iniciales tal cual, o si se cambiaron las frecuencias (se perderían).
-- Los archivos en R2 tampoco se borran aquí.

do $$
declare
  trabajos integer;
  documentos integer;
  fotos integer;
  banderas integer;
begin
  select (select count(*) from public.jardines_intervenciones) + (select count(*) from public.banderas_intervenciones)
    into trabajos;
  select (select count(*) from public.jardines_documentos) + (select count(*) from public.banderas_documentos)
    into documentos;
  select (select count(*) from public.jardines_fotos) + (select count(*) from public.banderas_fotos)
    into fotos;
  select count(*) into banderas from public.banderas_elementos;
  if trabajos > 0 or documentos > 0 or fotos > 0 then
    raise exception 'Hay % trabajos, % documentos y % fotos de Jardines o Banderas que se perderían. No deshice nada.',
      trabajos, documentos, fotos;
  end if;
  if banderas > 0 then
    raise exception 'Hay % banderas anotadas que se perderían. No deshice nada.', banderas;
  end if;
  if exists (
    (select codigo, nombre, ubicacion, superficie_m2, vegetacion, riego_automatico, notas,
            plano_x, plano_y, plano_ancho, plano_alto, orden
     from public.jardines_elementos)
    except
    (values
        ('J-01', 'Área verde frente (lado Víctor Jara)', 'Frente a Av. Pérez Zujovic, lado calle Víctor Jara', null::numeric, null::text, null::boolean, null::text, 74::numeric, 815::numeric, 760::numeric, 34::numeric, 1),
        ('J-02', 'Área verde frente (lado Huasco)', 'Frente a Av. Pérez Zujovic, lado calle Huasco', null::numeric, null::text, null::boolean, null::text, 960::numeric, 815::numeric, 524::numeric, 34::numeric, 2))
  ) or (select count(*) from public.jardines_elementos) <> 2 then
    raise exception 'Los jardines ya se cambiaron (agregados, movidos, renombrados o con datos) y se perderían. No deshice nada.';
  end if;
  if exists (
    select 1 from public.jardines_frecuencias f
    where f.meses is distinct from (case f.tipo when 'riego' then 1 when 'limpieza' then 1 when 'poda' then 3 when 'fertilizacion' then 6 when 'plagas' then 6 else null end)
  ) or exists (
    select 1 from public.banderas_frecuencias f
    where f.meses is distinct from (case f.tipo when 'cambio' then 6 when 'izado' then 6 when 'mastil' then 12 else null end)
  ) then
    raise exception 'Las frecuencias de Jardines o Banderas se cambiaron y se perderían. No deshice nada.';
  end if;
end $$;

drop table public.jardines_fotos;
drop table public.jardines_documentos;
drop table public.jardines_intervencion_elementos;
drop table public.jardines_intervenciones;
drop table public.jardines_frecuencias;
drop table public.jardines_elementos;
drop function public.ve_jardines();

drop table public.banderas_fotos;
drop table public.banderas_documentos;
drop table public.banderas_intervencion_elementos;
drop table public.banderas_intervenciones;
drop table public.banderas_frecuencias;
drop table public.banderas_elementos;
drop function public.ve_banderas();

-- Las subcategorías vuelven a como estaban.
do $$
declare
  r public.jardines_banderas_instalacion%rowtype;
  n integer;
  clave_nueva text;
begin
  if (select count(*) from public.jardines_banderas_instalacion) <> 2 then
    raise exception 'No encontré cómo estaban las 2 subcategorías (jardines_banderas_instalacion). No deshice nada.';
  end if;
  for r in select * from public.jardines_banderas_instalacion order by seccion loop
    clave_nueva := r.seccion;
    if r.subtipo_creado then
      if exists (select 1 from public.trabajos t where t.subtipo_id = r.subtipo_id) then
        raise exception 'La subcategoría % tiene trabajos de otro tipo guardados. No deshice nada.', r.seccion;
      end if;
      -- Una subcategoría protegida no se puede borrar: primero se le quita la marca.
      update public.trabajo_subtipos set clave = null, protegida = false
      where id = r.subtipo_id and clave = clave_nueva;
      get diagnostics n = row_count;
      if n <> 1 then
        raise exception 'Esperaba la subcategoría creada con clave % y no la encontré. No deshice nada.', clave_nueva;
      end if;
      delete from public.trabajo_subtipos where id = r.subtipo_id;
    else
      update public.trabajo_subtipos
      set clave = r.clave_antes, protegida = r.protegida_antes
      where id = r.subtipo_id and clave = clave_nueva;
      get diagnostics n = row_count;
      if n <> 1 then
        raise exception 'Esperaba 1 subcategoría con clave % y encontré %. No deshice nada.', clave_nueva, n;
      end if;
    end if;
  end loop;
end $$;

drop table public.jardines_banderas_instalacion;
-- ----- FIN de supabase/rollback/20261219120000_jardines_banderas_down.sql -----

delete from supabase_migrations.schema_migrations where version = '20261219120000';

COMMIT;

notify pgrst, 'reload schema';

select
  (select count(*) from public.trabajo_subtipos where clave in ('jardines', 'banderas')) as subcategorias_con_clave_nueva_deben_ser_0,
  to_regclass('public.jardines_elementos') is null and to_regclass('public.banderas_elementos') is null as tablas_quitadas;
