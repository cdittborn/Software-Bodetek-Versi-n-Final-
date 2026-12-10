-- Fachadas · nota en los documentos (Imagen › Fachadas).
-- ADITIVA. Solo agrega una columna vacía; no cambia ni borra filas:
--   fachada_documentos.nota: texto libre opcional (máx. 2000 caracteres). Ej.: cómo se reparte
--   una factura antigua entre varias fachadas.
-- Quién edita: los mismos que hoy editan documentos (RLS de public.fachada_documentos, sin cambios).
-- No aplicar en producción sin OK explícito.

alter table public.fachada_documentos
  add column nota text;

alter table public.fachada_documentos
  add constraint fachada_documentos_nota_largo_check
    check (nota is null or char_length(nota) <= 2000);

comment on column public.fachada_documentos.nota is
  'Nota libre del documento (opcional). Ej.: "Esta factura incluye materiales de F-18 y F-19: $300.000 para F-18 y $200.000 para F-19".';
