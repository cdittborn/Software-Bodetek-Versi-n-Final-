-- Fachadas fase 2 (Imagen › Fachadas): pintura usada, frecuencia de hojalatería y proveedor de hojalatería.
-- ADITIVA. No borra filas ni cambia el número de filas de ninguna tabla; no cambia datos existentes.
--   1. Columna nueva fachadas.frecuencia_hojalateria_meses: cada cuántos meses toca hojalatería.
--      Vacía = sin frecuencia (no se calcula "próxima hojalatería" hasta que alguien la escriba).
--   2. Columnas nuevas en fachada_materiales para la "pintura usada" (solo informativa, no suma al costo):
--      marca (marca o calidad), color, unidad (galón, tineta…), cantidad y precio_unitario.
--   3. Una sola fila de fachada_hojalateria por intervención: ahí se guarda el proveedor del bloque
--      "Hojalatería" (el del bloque "Limpieza / reparación / pintura" ya va en fachada_intervenciones.proveedor_id).
-- Quién edita: los mismos que hoy (RLS de cada tabla, sin cambios).
-- No aplicar en producción sin OK explícito.

-- ========== 1. Frecuencia de hojalatería ==========
alter table public.fachadas
  add column frecuencia_hojalateria_meses integer;

alter table public.fachadas
  add constraint fachadas_frecuencia_hojalateria_meses_check
    check (frecuencia_hojalateria_meses is null or frecuencia_hojalateria_meses > 0);

comment on column public.fachadas.frecuencia_hojalateria_meses is
  'Cada cuántos meses toca hojalatería. Null = sin frecuencia: no se calcula la próxima.';

-- ========== 2. Pintura usada ==========
alter table public.fachada_materiales
  add column marca text,
  add column color text,
  add column unidad text,
  add column cantidad numeric(12, 2),
  add column precio_unitario integer;

alter table public.fachada_materiales
  add constraint fachada_materiales_cantidad_check
    check (cantidad is null or cantidad > 0),
  add constraint fachada_materiales_precio_unitario_check
    check (precio_unitario is null or precio_unitario >= 0);

comment on column public.fachada_materiales.marca is 'Pintura usada: marca o calidad.';
comment on column public.fachada_materiales.color is 'Pintura usada: color.';
comment on column public.fachada_materiales.unidad is 'Pintura usada: unidad de compra (galón, tineta, litro…).';
comment on column public.fachada_materiales.cantidad is 'Pintura usada: cuántas unidades.';
comment on column public.fachada_materiales.precio_unitario is
  'Pintura usada: precio por unidad en pesos. Total = cantidad × precio_unitario. Solo informativo: '
  'el costo real viene de las facturas y boletas (fachada_documentos), por eso valor_neto queda en 0.';

-- ========== 3. Una fila de hojalatería por intervención ==========
create unique index fachada_hojalateria_intervencion_unica
  on public.fachada_hojalateria (intervencion_id);

comment on index public.fachada_hojalateria_intervencion_unica is
  'Una fila por intervención: guarda el proveedor del bloque Hojalatería.';
