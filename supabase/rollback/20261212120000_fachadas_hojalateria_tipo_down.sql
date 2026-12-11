-- Deshace 20261212120000_fachadas_hojalateria_tipo.sql.
-- Se detiene sin cambiar nada si algún documento ya tiene indicado servicio o materiales (se perdería).

do $$
declare
  n int;
begin
  select count(*) into n from public.fachada_documentos where hojalateria_tipo is not null;
  if n > 0 then
    raise exception 'Hay % documento(s) de hojalatería marcados como servicio o materiales. No deshice nada para no perder eso.', n;
  end if;
end $$;

alter table public.fachada_documentos
  drop constraint if exists fachada_documentos_hojalateria_tipo_check;

alter table public.fachada_documentos
  drop column hojalateria_tipo;
