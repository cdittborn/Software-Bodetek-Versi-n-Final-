-- Fachadas · hojalatería: servicio o materiales (Imagen › Fachadas › Costos).
-- ADITIVA. Solo agrega una columna VACÍA; no cambia ni borra filas:
--   fachada_documentos.hojalateria_tipo: 'servicio' | 'materiales' | null.
--   Solo para documentos de categoría hojalatería. null = sin indicar: se cuenta como servicio
--   (igual que hoy). 'materiales' (planchas de zinc, zincalum, PV4…) suma a Materiales y va en SUMINISTRO.
-- Quién edita: los mismos que hoy editan documentos (RLS de public.fachada_documentos, sin cambios).
-- No aplicar en producción sin OK explícito.

alter table public.fachada_documentos
  add column hojalateria_tipo text;

alter table public.fachada_documentos
  add constraint fachada_documentos_hojalateria_tipo_check
    check (
      hojalateria_tipo is null
      or (categoria = 'hojalateria' and hojalateria_tipo in ('servicio', 'materiales'))
    );

comment on column public.fachada_documentos.hojalateria_tipo is
  'Solo hojalatería: servicio (suma a Proveedores) o materiales (suma a Materiales, hoja SUMINISTRO). Vacío = servicio.';
