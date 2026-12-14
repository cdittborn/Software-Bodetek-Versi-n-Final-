-- =============================================================================
-- FACHADAS · Liquidaciones · 0. CONTAR ANTES (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Correr ANTES de aplicar, para tener la foto de cómo está todo.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run. Son 3 resultados (pestañas abajo).
-- =============================================================================

-- 1. Estado general
select
  (select count(*) from supabase_migrations.schema_migrations where version = '20261211120000') = 1 as costos_aplicado,
  (select count(*) from supabase_migrations.schema_migrations where version = '20261215120000') = 1 as paso1_ya_aplicado,
  (select count(*) from supabase_migrations.schema_migrations where version = '20261215130000') = 1 as paso2_ya_aplicado,
  (select count(*) from supabase_migrations.schema_migrations where version = '20261215140000') = 1 as paso3_ya_aplicado,
  (select count(*) from public.fachada_intervenciones) as intervenciones,
  (select count(*) from public.fachada_remuneraciones) as meses_remuneracion_antigua,
  (select coalesce(sum(monto_total), 0) from public.fachada_remuneraciones) as suma_remuneracion_antigua,
  (select count(*) from public.fachada_remuneracion_horas) as filas_horas_antiguas,
  exists (select 1 from storage.buckets where id = 'fachadas-liquidaciones') as almacenamiento_pdf_existe;

-- 2. Intervenciones por ejecutor y mano de obra escrita a mano
--    ("(sin ejecutor)" se trata como Maestros Bodetek: su monto también queda protegido)
select coalesce(ejecutado_por, '(sin ejecutor)') as ejecutor,
       count(*) as intervenciones,
       coalesce(sum(costo_mano_obra), 0) as mano_obra_escrita_a_mano
from public.fachada_intervenciones
group by 1
order by 1;

-- 3. Remuneración mensual antigua (se copiará tal cual como liquidaciones)
select to_char(r.mes, 'YYYY-MM') as mes, r.monto_total, r.horas_totales,
       count(h.id) as intervenciones_con_horas, coalesce(sum(h.horas), 0) as horas_asignadas
from public.fachada_remuneraciones r
left join public.fachada_remuneracion_horas h on h.remuneracion_id = r.id
group by r.id, r.mes, r.monto_total, r.horas_totales
order by r.mes;
