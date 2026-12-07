-- Deshace 20261207120000_fachadas_orientacion.sql.
-- Se detiene sin cambiar nada si ya se escribió alguna orientación o si alguna marca de andén
-- no es la que puso el SQL (datos que se perderían).

do $$
declare
  n int;
begin
  select count(*) into n from public.fachadas where orientacion is not null;
  if n > 0 then
    raise exception 'Hay % fachada(s) con orientación guardada. No deshice nada para no perderlas.', n;
  end if;
  select count(*) into n
  from public.fachadas f
  left join public.fachadas_plano p on p.fachada_id = f.id
  where f.da_a_anden is distinct from (coalesce(p.hacia, '') = 'andenes');
  if n > 0 then
    raise exception 'Hay % fachada(s) con la marca "da a un andén" cambiada a mano. No deshice nada para no perderlas.', n;
  end if;
end $$;

alter table public.fachadas
  drop constraint fachadas_orientacion_check,
  drop column orientacion,
  drop column da_a_anden;
