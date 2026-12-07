-- Fachadas · orientación y andén (Imagen › Fachadas).
-- ADITIVA. No borra filas ni cambia el número de filas de ninguna tabla:
--   1. Columna nueva fachadas.orientacion: norte, sur, oriente o poniente (vacía = sin dato).
--   2. Columna nueva fachadas.da_a_anden: sí/no (por defecto no).
--   3. Se marcan como "da a un andén" las 7 fachadas que el plano dice que miran hacia los andenes
--      (fachadas_plano.hacia = 'andenes'). Las orientaciones quedan vacías: las llena Pablo.
-- Quién edita: los mismos que hoy editan fachadas (RLS de public.fachadas, sin cambios).
-- No aplicar en producción sin OK explícito.

alter table public.fachadas
  add column orientacion text,
  add column da_a_anden boolean not null default false;

alter table public.fachadas
  add constraint fachadas_orientacion_check
    check (orientacion is null or orientacion in ('norte', 'sur', 'oriente', 'poniente'));

comment on column public.fachadas.orientacion is
  'Hacia qué punto cardinal mira la fachada: norte, sur, oriente o poniente. Null = sin dato.';
comment on column public.fachadas.da_a_anden is
  'La fachada da a un andén. Al crear la columna se marcaron las del plano con hacia = andenes.';

update public.fachadas f
set da_a_anden = true
from public.fachadas_plano p
where p.fachada_id = f.id
  and p.hacia = 'andenes';
