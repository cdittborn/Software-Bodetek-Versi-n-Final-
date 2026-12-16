-- =============================================================================
-- LETREROS DE LOCALES · VERIFICAR (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Correr después de aplicar. Son 4 resultados (pestañas abajo).
-- =============================================================================

-- 1. Aplicado y protegido
select
  (select count(*) from supabase_migrations.schema_migrations where version = '20261216120000') = 1 as letreros_aplicado,
  (select count(*) from public.trabajo_subtipos where clave = 'letreros_locales') = 1 as subtipo_con_clave,
  (select relrowsecurity from pg_class where oid = 'public.letrero_registros'::regclass) as registros_protegidos,
  (select relrowsecurity from pg_class where oid = 'public.letrero_fotos'::regclass) as fotos_protegidas,
  public.letreros_min_fotos() as minimo_fotos_por_bloque;

-- 2. Lo que hay guardado
select
  (select count(*) from public.letrero_registros) as bloques_guardados,
  (select count(*) from public.letrero_fotos) as fotos,
  (select count(distinct recinto_id) from public.letrero_registros) as recintos_con_algun_registro;

-- 3. Permisos de las tablas nuevas (8 reglas: ver, agregar, editar, borrar en cada tabla)
select tablename as tabla, policyname as regla, cmd as accion, coalesce(qual, with_check) as quien
from pg_policies
where schemaname = 'public' and tablename in ('letrero_registros', 'letrero_fotos')
order by tabla, accion, regla;

-- 4. Bloques que NO cumplen las reglas (debería salir vacío)
select r.id, r.recinto_id, r.letrero, r.etapa, count(f.id) as fotos,
       count(f.id) filter (where f.tipo = 'frontis') as frontis,
       count(f.id) filter (where f.tipo = 'letrero') as letrero
from public.letrero_registros r
left join public.letrero_fotos f on f.registro_id = r.id
group by r.id
having count(f.id) < public.letreros_min_fotos()
    or count(f.id) filter (where f.tipo = 'frontis') = 0
    or count(f.id) filter (where f.tipo = 'letrero') = 0;
