-- Fachadas ajustes · Verificar el paso 1 (borrado de datos antiguos) · SOLO LECTURA
-- Se pega completo en el editor SQL de Supabase y se ejecuta con "Run". Cada fila dice OK, FALLA o INFO.

select 'copia guardada (respaldo_fachadas_paso1)' as prueba,
  case when to_regnamespace('respaldo_fachadas_paso1') is not null then 'OK' else 'FALLA' end as resultado
union all
select 'ya no hay intervenciones de antes del 3 de diciembre',
  case when not exists (select 1 from public.fachada_intervenciones
                        where created_at < timestamptz '2026-12-03 00:00:00-03') then 'OK' else 'FALLA' end
union all
select 'ya no hay fotos de ficha de antes del 3 de diciembre',
  case when not exists (select 1 from public.fachada_archivos
                        where created_at < timestamptz '2026-12-03 00:00:00-03') then 'OK' else 'FALLA' end
union all
select 'F-34 sin los 280 m² ni las fechas antiguas',
  case when exists (
    select 1 from public.fachadas f join public.fachadas_plano p on p.fachada_id = f.id
    where p.codigo = 'F-34' and f.superficie_m2 is null and f.ultima_limpieza_fecha is null
      and f.ultima_reparacion_fecha is null and f.ultima_pintura_fecha is null
  ) then 'OK' else 'INFO: tiene datos (¿los escribió alguien después?)' end
union all
select 'siguen las 69 fachadas del plano',
  case when (select count(*) from public.fachadas_plano) = 69 then 'OK' else 'FALLA' end
union all
select 'intervenciones que quedan (las de Pablo): ' || (select count(*) from public.fachada_intervenciones), 'INFO'
union all
select 'fotos de ficha que quedan: ' || (select count(*) from public.fachada_archivos), 'INFO'
union all
select 'notas de fachadas que siguen guardadas: '
  || (select count(*) from public.fachadas where nullif(trim(notas), '') is not null), 'INFO';
