-- Deshace 20261211120000_fachadas_costos.sql.
-- Se detiene sin cambiar nada si ya hay datos que se perderían (repartos, remuneraciones, horas
-- o m² trabajados escritos).

do $$
declare
  repartos int;
  remuneraciones int;
  horas int;
  m2 int;
begin
  select count(*) into repartos from public.fachada_documento_repartos;
  select count(*) into remuneraciones from public.fachada_remuneraciones;
  select count(*) into horas from public.fachada_remuneracion_horas;
  select count(*) into m2 from public.fachada_intervenciones where m2_trabajados is not null;
  if repartos + remuneraciones + horas + m2 > 0 then
    raise exception 'Hay datos que se perderían (repartos: %, remuneraciones: %, horas: %, intervenciones con m² trabajados: %). No deshice nada.',
      repartos, remuneraciones, horas, m2;
  end if;
end $$;

drop table public.fachada_remuneracion_horas;
drop table public.fachada_remuneraciones;
drop table public.fachada_documento_repartos;

alter table public.fachada_intervenciones
  drop constraint if exists fachada_intervenciones_m2_trabajados_check;

alter table public.fachada_intervenciones
  drop column m2_trabajados;
