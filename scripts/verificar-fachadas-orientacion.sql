-- Fachadas ajustes · Verificar orientación y andén · SOLO LECTURA
-- Se pega completo en el editor SQL de Supabase y se ejecuta con "Run".
-- Cada fila dice OK o FALLA.

select 'migración 20261207120000 registrada' as prueba,
  case when exists (select 1 from supabase_migrations.schema_migrations where version = '20261207120000')
    then 'OK' else 'FALLA' end as resultado
union all
select 'columnas orientacion y da_a_anden existen',
  case when (select count(*) from information_schema.columns
             where table_schema = 'public' and table_name = 'fachadas'
               and column_name in ('orientacion', 'da_a_anden')) = 2
    then 'OK' else 'FALLA' end
union all
select 'regla de orientación (norte/sur/oriente/poniente)',
  case when exists (select 1 from pg_constraint where conname = 'fachadas_orientacion_check')
    then 'OK' else 'FALLA' end
union all
select 'fachadas que dan a un andén: ' || coalesce((
    select string_agg(p.codigo, ', ' order by p.codigo)
    from public.fachadas f join public.fachadas_plano p on p.fachada_id = f.id
    where f.da_a_anden), 'ninguna'),
  'INFO'
union all
select 'fachadas con orientación escrita: ' || (select count(*) from public.fachadas where orientacion is not null),
  'INFO'
union all
select 'siguen las 69 fachadas del plano',
  case when (select count(*) from public.fachadas_plano) = 69 then 'OK' else 'FALLA' end;
