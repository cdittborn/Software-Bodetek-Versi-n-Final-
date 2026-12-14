-- Fachadas · almacenamiento PRIVADO para los PDF de las liquidaciones de sueldo. Pedido de Cristóbal (2026-12-15).
-- ADITIVA. Crea en Supabase Storage el espacio "fachadas-liquidaciones":
--   - privado (sin enlace público; la app pide un enlace que dura 2 minutos),
--   - solo PDF, hasta 20 MB por archivo,
--   - solo el Gerente General (admin) y el Administrador (pablo) pueden subir, ver, reemplazar y borrar.
-- No toca los archivos que ya existen (fotos y documentos de Fachadas siguen en su lugar de siempre).
-- No toca Lluvias ni otros módulos. No aplicar en producción sin OK explícito.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fachadas-liquidaciones', 'fachadas-liquidaciones', false, 20971520, array['application/pdf']);

create policy "Fachadas liquidaciones admin pablo select" on storage.objects
  for select to authenticated
  using (bucket_id = 'fachadas-liquidaciones' and public.mi_rol() in ('admin', 'pablo'));

create policy "Fachadas liquidaciones admin pablo insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fachadas-liquidaciones' and public.mi_rol() in ('admin', 'pablo'));

create policy "Fachadas liquidaciones admin pablo update" on storage.objects
  for update to authenticated
  using (bucket_id = 'fachadas-liquidaciones' and public.mi_rol() in ('admin', 'pablo'))
  with check (bucket_id = 'fachadas-liquidaciones' and public.mi_rol() in ('admin', 'pablo'));

create policy "Fachadas liquidaciones admin pablo delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'fachadas-liquidaciones' and public.mi_rol() in ('admin', 'pablo'));
