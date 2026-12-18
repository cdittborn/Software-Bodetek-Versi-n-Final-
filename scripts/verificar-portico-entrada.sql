-- =============================================================================
-- PÓRTICO DE ENTRADA · 2. VERIFICAR (SOLO LECTURA)
-- =============================================================================
-- No cambia nada. Correr después de aplicar. Son 4 resultados (pestañas abajo).
-- =============================================================================

-- 1. Aplicado y protegido (todo debe salir true, y reglas_de_permisos = 16)
select
  (select count(*) from supabase_migrations.schema_migrations where version = '20261218120000') = 1
    as portico_aplicado,
  (select count(*) from public.trabajo_subtipos where clave = 'portico_entrada') = 1 as subcategoria_con_clave,
  (select bool_and(c.relrowsecurity) from pg_class c
     where c.oid in ('public.portico_instalacion'::regclass, 'public.portico_ficha'::regclass,
                     'public.portico_frecuencias'::regclass, 'public.portico_intervenciones'::regclass,
                     'public.portico_documentos'::regclass, 'public.portico_fotos'::regclass)) as tablas_protegidas,
  not has_table_privilege('anon', 'public.portico_intervenciones', 'SELECT') as sin_sesion_no_ve,
  (select count(*) from pg_policies where schemaname = 'public' and tablename like 'portico\_%')
    as reglas_de_permisos,
  (select count(*) from public.portico_ficha) = 1 as ficha_con_su_fila,
  (select count(*) from public.portico_frecuencias) = 5 as cinco_frecuencias;

-- 2. La subcategoría: cómo estaba antes (guardado para el deshacer) y cómo está ahora
select i.subtipo_creado as la_creo_este_sql, i.clave_antes, i.protegida_antes,
       s.nombre, s.clave as clave_ahora, s.protegida as protegida_ahora, s.orden, c.nombre as categoria
from public.portico_instalacion i
join public.trabajo_subtipos s on s.id = i.subtipo_id
join public.trabajo_categorias c on c.id = s.categoria_id;

-- 3. Frecuencias iniciales (meses; vacío = solo cuando se necesite)
select tipo, meses from public.portico_frecuencias order by tipo;

-- 4. Permisos de las tablas nuevas
select tablename as tabla, policyname as regla, cmd as accion, coalesce(qual, with_check) as quien
from pg_policies
where schemaname = 'public' and tablename like 'portico\_%'
order by tabla, accion, regla;
