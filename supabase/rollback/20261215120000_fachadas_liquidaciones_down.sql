-- Deshace 20261215120000_fachadas_liquidaciones.sql.
-- Antes hay que deshacer 20261215140000 (protección de la mano de obra) si se aplicó: la app vieja lee la
-- columna directo.
-- Se detiene sin cambiar nada si hay datos NUEVOS que se perderían: maestros, liquidaciones u horas que no
-- vienen de la copia de la remuneración mensual antigua (lo copiado sigue intacto en las tablas antiguas).

do $$
declare
  maestros int;
  liquidaciones int;
  horas int;
begin
  if not has_column_privilege('authenticated', 'public.fachada_intervenciones', 'costo_mano_obra', 'SELECT') then
    raise exception 'La mano de obra está protegida (20261215140000). Deshaz eso primero. No deshice nada.';
  end if;
  select count(*) into maestros from public.fachada_maestros
    where nombre <> 'Personal Bodetek (remuneración mensual antigua)';
  -- Nuevas, o copiadas pero cambiadas después (monto, horas o PDF).
  select count(*) into liquidaciones from public.fachada_liquidaciones l
    left join public.fachada_remuneraciones r on r.id = l.remuneracion_antigua_id
    where r.id is null or l.archivo_path is not null
       or l.monto <> r.monto_total or l.horas_totales <> r.horas_totales;
  select count(*) into horas from public.fachada_liquidacion_horas h
    join public.fachada_liquidaciones l on l.id = h.liquidacion_id
    where not exists (
      select 1 from public.fachada_remuneracion_horas a
      where a.remuneracion_id = l.remuneracion_antigua_id
        and a.intervencion_id = h.intervencion_id
        and a.horas = h.horas
    );
  if maestros + liquidaciones + horas > 0 then
    raise exception 'Hay datos nuevos que se perderían (maestros: %, liquidaciones: %, horas: %). No deshice nada.',
      maestros, liquidaciones, horas;
  end if;
end $$;

drop function public.fachada_mano_obra_visible();
drop table public.fachada_liquidacion_horas;
drop table public.fachada_liquidaciones;
drop table public.fachada_maestros;
