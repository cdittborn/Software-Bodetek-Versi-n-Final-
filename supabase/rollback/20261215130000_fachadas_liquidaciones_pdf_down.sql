-- Deshace 20261215130000_fachadas_liquidaciones_pdf.sql.
-- Se detiene sin cambiar nada si ya hay PDF de liquidaciones guardados (se perderían).

do $$
declare
  pdfs int;
begin
  select count(*) into pdfs from storage.objects where bucket_id = 'fachadas-liquidaciones';
  if pdfs > 0 then
    raise exception 'Hay % PDF de liquidaciones guardados que se perderían. No deshice nada.', pdfs;
  end if;
end $$;

drop policy "Fachadas liquidaciones admin pablo select" on storage.objects;
drop policy "Fachadas liquidaciones admin pablo insert" on storage.objects;
drop policy "Fachadas liquidaciones admin pablo update" on storage.objects;
drop policy "Fachadas liquidaciones admin pablo delete" on storage.objects;

-- Vacío (revisado arriba). Si Supabase no deja quitarlo por SQL, se borra desde Storage en el panel.
delete from storage.buckets where id = 'fachadas-liquidaciones';
