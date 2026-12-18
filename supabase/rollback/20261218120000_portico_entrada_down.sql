-- Deshace 20261218120000_portico_entrada.sql.
-- Quita las tablas del pórtico y su función, y deja la subcategoría "Pórtico de entrada" EXACTAMENTE como
-- estaba antes (misma clave y misma marca "protegida"), o la borra si la había creado ese SQL.
-- No toca Fachadas, Lluvias, Letreros ni otros módulos.
-- Se detiene sin cambiar nada si ya hay trabajos, documentos o fotos del pórtico, o si se llenaron los datos
-- de la ficha o se cambiaron las frecuencias (se perderían). Los archivos en R2 tampoco se borran aquí.

do $$
declare
  trabajos integer;
  documentos integer;
  fotos integer;
begin
  select count(*) into trabajos from public.portico_intervenciones;
  select count(*) into documentos from public.portico_documentos;
  select count(*) into fotos from public.portico_fotos;
  if trabajos > 0 or documentos > 0 or fotos > 0 then
    raise exception 'Hay % trabajos, % documentos y % fotos del pórtico guardados que se perderían. No deshice nada.',
      trabajos, documentos, fotos;
  end if;
  if exists (
    select 1 from public.portico_ficha
    where nombre <> 'Pórtico de entrada' or ubicacion is not null or medidas is not null
      or materiales is not null or fecha_instalacion is not null or notas is not null
  ) then
    raise exception 'Los datos de la ficha del pórtico ya se llenaron y se perderían. No deshice nada.';
  end if;
  if exists (
    select 1 from public.portico_frecuencias f
    where f.meses is distinct from (case f.tipo
      when 'limpieza' then 6 when 'pintura' then 24 when 'iluminacion' then 12 when 'porton' then 6 else null end)
  ) then
    raise exception 'Las frecuencias del pórtico se cambiaron y se perderían. No deshice nada.';
  end if;
end $$;

drop table public.portico_fotos;
drop table public.portico_documentos;
drop table public.portico_intervenciones;
drop table public.portico_frecuencias;
drop table public.portico_ficha;
drop function public.ve_portico();

-- La subcategoría vuelve a como estaba.
do $$
declare
  r public.portico_instalacion%rowtype;
  n integer;
begin
  select * into r from public.portico_instalacion where id;
  if not found then
    raise exception 'No encontré cómo estaba la subcategoría (portico_instalacion). No deshice nada.';
  end if;
  if r.subtipo_creado then
    if exists (select 1 from public.trabajos t where t.subtipo_id = r.subtipo_id) then
      raise exception 'La subcategoría del pórtico tiene trabajos de otro tipo guardados. No deshice nada.';
    end if;
    -- Una subcategoría protegida no se puede borrar: primero se le quita la marca.
    update public.trabajo_subtipos set clave = null, protegida = false
    where id = r.subtipo_id and clave = 'portico_entrada';
    get diagnostics n = row_count;
    if n <> 1 then
      raise exception 'Esperaba la subcategoría creada con clave portico_entrada y no la encontré. No deshice nada.';
    end if;
    delete from public.trabajo_subtipos where id = r.subtipo_id;
  else
    update public.trabajo_subtipos
    set clave = r.clave_antes, protegida = r.protegida_antes
    where id = r.subtipo_id and clave = 'portico_entrada';
    get diagnostics n = row_count;
    if n <> 1 then
      raise exception 'Esperaba 1 subcategoría con clave portico_entrada y encontré %. No deshice nada.', n;
    end if;
  end if;
end $$;

drop table public.portico_instalacion;
