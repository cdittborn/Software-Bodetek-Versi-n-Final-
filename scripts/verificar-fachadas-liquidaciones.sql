-- =============================================================================
-- FACHADAS · Liquidaciones · VERIFICAR (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Se puede correr después de cada paso. Son 4 resultados (pestañas abajo).
-- =============================================================================

-- 1. Qué pasos están aplicados
select
  (select count(*) from supabase_migrations.schema_migrations where version = '20261215120000') = 1 as paso1_liquidaciones,
  (select count(*) from supabase_migrations.schema_migrations where version = '20261215130000') = 1 as paso2_almacenamiento_pdf,
  (select count(*) from supabase_migrations.schema_migrations where version = '20261215140000') = 1 as paso3_mano_obra_protegida,
  not has_column_privilege('authenticated', 'public.fachada_intervenciones', 'costo_mano_obra', 'SELECT')
    as mano_obra_protegida_en_la_base,
  (select public from storage.buckets where id = 'fachadas-liquidaciones') as almacenamiento_publico_debe_ser_false;

-- 2. Lo nuevo y la copia de la remuneración antigua (las sumas deben calzar)
select
  (select count(*) from public.fachada_maestros) as maestros,
  (select count(*) from public.fachada_liquidaciones) as liquidaciones,
  (select count(*) from public.fachada_liquidaciones where archivo_path is not null) as liquidaciones_con_pdf,
  (select count(*) from public.fachada_liquidacion_horas) as filas_horas,
  (select coalesce(sum(l.monto), 0) from public.fachada_liquidaciones l
     where l.remuneracion_antigua_id is not null) as suma_copiada,
  (select coalesce(sum(monto_total), 0) from public.fachada_remuneraciones) as suma_antigua;

-- 3. Permisos: tablas nuevas y almacenamiento (solo admin y pablo)
select schemaname as esquema, tablename as tabla, policyname as regla, cmd as accion,
       coalesce(qual, with_check) as quien
from pg_policies
where (schemaname = 'public' and tablename in ('fachada_maestros', 'fachada_liquidaciones', 'fachada_liquidacion_horas'))
   or (schemaname = 'storage' and tablename = 'objects' and policyname like 'Fachadas liquidaciones%')
order by esquema, tabla, accion, regla;

-- 4. Meses contados dos veces (remuneración antigua y liquidaciones por maestro el mismo mes). Debería salir vacío.
select to_char(l.mes, 'YYYY-MM') as mes, string_agg(m.nombre, ', ' order by m.nombre) as maestros
from public.fachada_liquidaciones l
join public.fachada_maestros m on m.id = l.maestro_id
group by l.mes
having bool_or(m.nombre = 'Personal Bodetek (remuneración mensual antigua)')
   and bool_or(m.nombre <> 'Personal Bodetek (remuneración mensual antigua)')
order by l.mes;
