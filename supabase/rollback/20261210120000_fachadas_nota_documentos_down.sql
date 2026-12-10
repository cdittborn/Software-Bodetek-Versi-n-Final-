-- Deshace 20261210120000_fachadas_nota_documentos.sql.
-- Se detiene sin cambiar nada si algún documento ya tiene nota (se perdería).

do $$
declare
  n int;
begin
  select count(*) into n from public.fachada_documentos where nota is not null;
  if n > 0 then
    raise exception 'Hay % documento(s) con nota escrita. No deshice nada para no perderlas.', n;
  end if;
end $$;

alter table public.fachada_documentos
  drop constraint if exists fachada_documentos_nota_largo_check;

alter table public.fachada_documentos
  drop column nota;
