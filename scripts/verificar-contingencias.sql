-- Verificación de 20261128120000_contingencias (Contingencias › Lluvias). Solo lectura.
SET default_transaction_read_only = on;

select version, name
from supabase_migrations.schema_migrations
where version = '20261128120000';

-- Menú: Contingencias › Lluvias, y Techumbres y canales con lo que le queda.
select c.nombre as categoria, c.clave, s.nombre as subcategoria, s.clave as clave_subcategoria
from public.trabajo_categorias c
left join public.trabajo_subtipos s on s.categoria_id = c.id
where c.clave in ('contingencias', 'techumbres')
order by c.clave, s.nombre;

-- Datos que se movieron con Lluvias (deben ser los mismos números que antes).
select
  (select count(*) from public.eventos where subtipo_id = '9595d715-d7eb-4c0d-85d7-cfea3168b600') as eventos,
  (select count(*) from public.trabajos where subtipo_id = '9595d715-d7eb-4c0d-85d7-cfea3168b600') as filtraciones,
  (select count(*) from public.trabajos
     where subtipo_id = '9595d715-d7eb-4c0d-85d7-cfea3168b600'
       and categoria_id <> '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f') as filtraciones_en_otra_categoria,
  (select count(*) from public.trabajo_media m join public.trabajos t on t.id = m.trabajo_id
     where t.subtipo_id = '9595d715-d7eb-4c0d-85d7-cfea3168b600') as fotos_y_archivos,
  (select count(*) from public.compras_materiales c join public.eventos e on e.id = c.evento_id
     where e.subtipo_id = '9595d715-d7eb-4c0d-85d7-cfea3168b600') as compras_materiales,
  (select count(*) from public.informes_seguro i join public.eventos e on e.id = i.evento_id
     where e.subtipo_id = '9595d715-d7eb-4c0d-85d7-cfea3168b600') as informes;

select nombre from public.eventos where id = '703356ea-67df-4490-9f92-bb88886973e4';

select tablename, policyname, cmd
from pg_policies
where schemaname = 'public' and tablename like 'contingencia%'
order by 1, 3;

do $$
declare
  t text;
  n int;
begin
  if not exists (
    select 1 from public.trabajo_subtipos s
    join public.trabajo_categorias c on c.id = s.categoria_id
    where s.id = '9595d715-d7eb-4c0d-85d7-cfea3168b600'
      and s.nombre = 'Lluvias' and s.clave = 'lluvias_temporales'
      and c.clave = 'contingencias' and c.id = '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f'
  ) then
    raise exception 'Lluvias no quedó dentro de Contingencias';
  end if;
  if not exists (
    select 1 from public.trabajo_subtipos s
    join public.trabajo_categorias c on c.id = s.categoria_id
    where s.clave = 'revisiones_mantenciones' and c.clave = 'techumbres'
  ) then
    raise exception '«Revisiones y mantenciones periódicas» debe seguir en Techumbres y canales';
  end if;
  if exists (
    select 1 from public.trabajos
    where subtipo_id = '9595d715-d7eb-4c0d-85d7-cfea3168b600'
      and categoria_id <> '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f'
  ) then
    raise exception 'Hay filtraciones de Lluvias con otra categoría';
  end if;
  if exists (
    select 1 from public.usuario_visibilidad v
    join public.trabajo_categorias c on c.id = v.categoria_id
    where v.subtipo_id = '9595d715-d7eb-4c0d-85d7-cfea3168b600' and c.clave <> 'contingencias'
  ) then
    raise exception 'Hay permisos de Lluvias que siguen en otra categoría';
  end if;

  foreach t in array array[
    'contingencia_cotizaciones', 'contingencia_cotizacion_bodegas',
    'contingencia_gastos', 'contingencia_gasto_repartos'
  ]
  loop
    if to_regclass('public.' || t) is null then
      raise exception 'Falta la tabla %', t;
    end if;
    select count(*) into n from pg_policies where schemaname = 'public' and tablename = t;
    if n <> 5 then
      raise exception 'La tabla % tiene % políticas (se esperaban 5: 4 por rol y 1 de visibilidad)', t, n;
    end if;
  end loop;

  select count(*) into n from pg_policies
  where schemaname = 'public' and tablename = 'contingencia_gasto_historial';
  if n <> 2 then
    raise exception 'El historial tiene % políticas (se esperaban 2: lectura por rol y visibilidad)', n;
  end if;
  if exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'contingencia_gasto_historial'
      and grantee = 'authenticated' and privilege_type <> 'SELECT'
  ) then
    raise exception 'authenticated puede modificar el historial';
  end if;
  if exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and table_name like 'contingencia%' and grantee = 'anon'
  ) then
    raise exception 'anon tiene permisos sobre alguna tabla de Contingencias';
  end if;

  foreach t in array array[
    'contingencia_gastos_historial', 'contingencia_repartos_historial',
    'contingencia_gastos_set_updated_by', 'contingencia_gastos_set_updated_at',
    'contingencia_gastos_cotizacion', 'contingencia_cotizaciones_set_updated_at'
  ]
  loop
    if not exists (select 1 from information_schema.triggers where trigger_schema = 'public' and trigger_name = t) then
      raise exception 'Falta el trigger %', t;
    end if;
  end loop;

  if not exists (select 1 from information_schema.columns where table_schema = 'public'
                 and table_name = 'informes_seguro' and column_name = 'mostrar_gastos') then
    raise exception 'Falta informes_seguro.mostrar_gastos';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public'
                 and table_name = 'informe_seguro_media' and column_name = 'seccion') then
    raise exception 'Falta informe_seguro_media.seccion';
  end if;
  if position('seccion' in pg_get_functiondef(
       'public.guardar_borrador_informe_seguro(uuid,text,jsonb,jsonb,jsonb)'::regprocedure)) = 0 then
    raise exception 'La función que guarda el informe no guarda la sección';
  end if;

  raise notice 'Contingencias › Lluvias OK: menú, datos movidos, permisos, tablas, historial e informe.';
end $$;
