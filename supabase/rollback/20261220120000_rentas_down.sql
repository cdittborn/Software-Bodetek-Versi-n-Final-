-- Deshace 20261220120000_rentas.sql.
-- Quita las tablas y funciones de Rentas y deja modulo_permisos (modulo = rentas) EXACTAMENTE como estaba.
-- No toca Recintos ni otros módulos.
-- Se detiene sin cambiar nada si ya se trabajó en Rentas desde la app: documentos subidos, revisiones con IA,
-- contactos escritos, contratos editados, meses nuevos anotados en el historial o la meta 2027 (se perderían).
-- Los datos cargados desde el Excel sí se borran (se pueden volver a cargar). Los archivos en R2 no se borran.

do $$
declare
  documentos integer;
  revisiones integer;
  contactos integer;
  editados integer;
begin
  select count(*) into documentos from public.rentas_documentos;
  select count(*) into revisiones from public.rentas_revisiones;
  select count(*) into contactos from public.rentas_contactos
    where btrim(nombre || cargo || mail || celular) <> '';
  select count(*) into editados from public.rentas_contratos where actualizado_en <> creado_en;
  if documentos > 0 or revisiones > 0 then
    raise exception 'Hay % documentos y % revisiones con IA en Rentas que se perderían. No deshice nada.',
      documentos, revisiones;
  end if;
  if contactos > 0 then
    raise exception 'Hay % contactos escritos en Rentas que se perderían. No deshice nada.', contactos;
  end if;
  if editados > 0 then
    raise exception 'Hay % contratos editados desde la app que se perderían. No deshice nada.', editados;
  end if;
  if exists (select 1 from public.rentas_historial where mes > date '2026-12-01') then
    raise exception 'Ya se anotaron en el historial meses después de diciembre de 2026 y se perderían. No deshice nada.';
  end if;
  if exists (select 1 from public.rentas_config where meta_conservadora_uf is not null) then
    raise exception 'La meta conservadora 2027 ya se anotó y se perdería. No deshice nada.';
  end if;
  if not exists (select 1 from public.rentas_instalacion) then
    raise exception 'No está guardado cómo estaba modulo_permisos. No deshice nada.';
  end if;
end $$;

-- modulo_permisos de rentas: exactamente como estaba.
delete from public.modulo_permisos where modulo = 'rentas';
insert into public.modulo_permisos
select * from jsonb_populate_recordset(
  null::public.modulo_permisos,
  (select permisos_antes from public.rentas_instalacion)
);

drop table public.rentas_revisiones;
drop table public.rentas_documentos;
drop table public.rentas_historial;
drop table public.rentas_contrato_recintos;
drop table public.rentas_contratos;
drop table public.rentas_recintos;
drop table public.rentas_contactos;
drop table public.rentas_arrendatarios;
drop table public.rentas_config;
drop table public.rentas_lectores;
drop table public.rentas_instalacion;

drop function public.rentas_tocar_actualizado();
drop function public.rentas_puede_editar();
drop function public.rentas_puede_ver();
