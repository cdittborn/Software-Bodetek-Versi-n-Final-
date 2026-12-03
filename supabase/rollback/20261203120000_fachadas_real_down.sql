-- Deshace 20261203120000_fachadas_real.
-- Se niega si ya se guardaron datos que se perderían:
--   - intervenciones con tipo 'hojalateria' (la regla vieja no las acepta), o
--   - costos escritos en costo_mano_obra / costo_materiales.
-- No toca ninguna otra fila.

do $$
declare
  n int;
begin
  select count(*) into n from public.fachada_intervencion_tipos where tipo = 'hojalateria';
  if n > 0 then
    raise exception 'Hay % tipo(s) de trabajo Hojalatería guardados. No deshice nada para no perderlos.', n;
  end if;
  select count(*) into n from public.fachada_intervenciones
  where costo_mano_obra is not null or costo_materiales is not null;
  if n > 0 then
    raise exception 'Hay % intervención(es) con costos guardados. No deshice nada para no perderlos.', n;
  end if;
end $$;

drop table public.fachadas_plano;

alter table public.fachada_intervenciones
  drop constraint fachada_intervenciones_costo_mano_obra_check,
  drop constraint fachada_intervenciones_costo_materiales_check,
  drop column costo_mano_obra,
  drop column costo_materiales;

alter table public.fachada_intervencion_tipos
  drop constraint fachada_intervencion_tipos_tipo_check;

alter table public.fachada_intervencion_tipos
  add constraint fachada_intervencion_tipos_tipo_check
    check (tipo in ('limpieza', 'reparacion', 'pintura'));
