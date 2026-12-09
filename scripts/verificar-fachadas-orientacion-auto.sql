-- =============================================================================
-- FACHADAS · Verificar la orientación automática desde el plano (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Muestra las 69 fachadas con su orientación de hoy, la propuesta del plano
-- y si coinciden:
--   OK            = tiene la orientación del plano.
--   DIFERENCIA    = tiene otra (la escribió alguien a mano; no es un error, solo para revisar).
--   VACÍA (Pablo) = sin orientación y sin propuesta (F-31, F-37, F-38, F-39, F-48, F-57, F-69).
--   VACÍA         = tiene propuesta pero sigue vacía (el SQL automático no se aplicó o se deshizo).
-- La última columna dice si la llenó el SQL automático (está en la copia).
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- =============================================================================

with propuesta (codigo, orientacion) as (
  values
  ('F-01', 'oriente'),
  ('F-02', 'norte'),
  ('F-03', 'oriente'),
  ('F-04', 'poniente'),
  ('F-05', 'oriente'),
  ('F-06', 'oriente'),
  ('F-07', 'sur'),
  ('F-08', 'poniente'),
  ('F-09', 'poniente'),
  ('F-10', 'norte'),
  ('F-11', 'sur'),
  ('F-12', 'poniente'),
  ('F-13', 'poniente'),
  ('F-14', 'norte'),
  ('F-15', 'sur'),
  ('F-16', 'sur'),
  ('F-17', 'poniente'),
  ('F-18', 'sur'),
  ('F-19', 'poniente'),
  ('F-20', 'norte'),
  ('F-21', 'oriente'),
  ('F-22', 'poniente'),
  ('F-23', 'norte'),
  ('F-24', 'oriente'),
  ('F-25', 'poniente'),
  ('F-26', 'oriente'),
  ('F-27', 'poniente'),
  ('F-28', 'oriente'),
  ('F-29', 'poniente'),
  ('F-30', 'oriente'),
  ('F-32', 'poniente'),
  ('F-33', 'oriente'),
  ('F-34', 'sur'),
  ('F-35', 'poniente'),
  ('F-36', 'oriente'),
  ('F-40', 'oriente'),
  ('F-41', 'poniente'),
  ('F-42', 'norte'),
  ('F-43', 'poniente'),
  ('F-44', 'poniente'),
  ('F-45', 'poniente'),
  ('F-46', 'norte'),
  ('F-47', 'poniente'),
  ('F-49', 'oriente'),
  ('F-50', 'norte'),
  ('F-51', 'oriente'),
  ('F-52', 'poniente'),
  ('F-53', 'norte'),
  ('F-54', 'oriente'),
  ('F-55', 'norte'),
  ('F-56', 'oriente'),
  ('F-58', 'poniente'),
  ('F-59', 'norte'),
  ('F-60', 'poniente'),
  ('F-61', 'sur'),
  ('F-62', 'poniente'),
  ('F-63', 'poniente'),
  ('F-64', 'sur'),
  ('F-65', 'sur'),
  ('F-66', 'sur'),
  ('F-67', 'sur'),
  ('F-68', 'oriente')
)
select p.codigo,
       p.unidad || ' · Fachada ' || p.numero_fachada as fachada,
       coalesce(f.orientacion, '—') as orientacion_hoy,
       coalesce(o.orientacion, '—') as propuesta_plano,
       case
         when o.orientacion is null and f.orientacion is null then 'VACÍA (Pablo)'
         when o.orientacion is null then 'escrita a mano'
         when f.orientacion is null then 'VACÍA'
         when f.orientacion = o.orientacion then 'OK'
         else 'DIFERENCIA'
       end as estado,
       case
         when to_regclass('respaldo_fachadas_orientacion.llenadas') is null then 'no (no hay copia)'
         when (xpath('/row/n/text()', query_to_xml(format(
           'select count(*) as n from respaldo_fachadas_orientacion.llenadas where id = %L', f.id), false, true, '')))[1]::text = '1'
           then 'sí'
         else 'no'
       end as llenada_por_sql
from public.fachadas_plano p
join public.fachadas f on f.id = p.fachada_id
left join propuesta o on o.codigo = p.codigo
where p.codigo ~ '^F-[0-9]{2}$'
order by p.codigo;
