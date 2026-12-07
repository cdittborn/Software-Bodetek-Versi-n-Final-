-- Fachadas fase 2 · Verificar · SOLO LECTURA
-- Se pega completo en el editor SQL de Supabase y se ejecuta con "Run". Cada fila dice OK, FALLA o INFO.

select 'migración 20261208120000 registrada' as prueba,
  case when exists (select 1 from supabase_migrations.schema_migrations where version = '20261208120000')
    then 'OK' else 'FALLA' end as resultado
union all
select 'columna fachadas.frecuencia_hojalateria_meses',
  case when exists (select 1 from information_schema.columns where table_schema = 'public'
                    and table_name = 'fachadas' and column_name = 'frecuencia_hojalateria_meses')
    then 'OK' else 'FALLA' end
union all
select 'columnas de pintura usada en fachada_materiales (5)',
  case when (select count(*) from information_schema.columns where table_schema = 'public'
             and table_name = 'fachada_materiales'
             and column_name in ('marca', 'color', 'unidad', 'cantidad', 'precio_unitario')) = 5
    then 'OK' else 'FALLA' end
union all
select 'reglas (frecuencia > 0, cantidad > 0, precio >= 0)',
  case when (select count(*) from pg_constraint
             where conname in ('fachadas_frecuencia_hojalateria_meses_check', 'fachada_materiales_cantidad_check',
                               'fachada_materiales_precio_unitario_check')) = 3
    then 'OK' else 'FALLA' end
union all
select 'una fila de hojalatería por intervención (índice)',
  case when to_regclass('public.fachada_hojalateria_intervencion_unica') is not null then 'OK' else 'FALLA' end
union all
select 'siguen las 69 fachadas del plano',
  case when (select count(*) from public.fachadas_plano) = 69 then 'OK' else 'FALLA' end
union all
select 'fachadas con frecuencia de hojalatería escrita: '
  || (select count(*) from public.fachadas where frecuencia_hojalateria_meses is not null), 'INFO'
union all
select 'pinturas usadas guardadas: '
  || (select count(*) from public.fachada_materiales where tipo = 'pintura' and marca is not null), 'INFO';
