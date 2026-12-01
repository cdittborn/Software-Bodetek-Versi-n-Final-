-- Rollback de supabase/migrations/20261128120000_contingencias.sql
-- Deja todo como estaba antes de la migración:
--   - borra las tablas nuevas (y sus filas: gastos, cotizaciones, repartos, historial)
--     y las columnas nuevas;
--   - devuelve "Lluvias" a "Techumbres y canales" con su nombre "Lluvias y temporales",
--     y sus filtraciones a esa categoría;
--   - devuelve los permisos por persona (quita solo los que agregó la migración);
--   - devuelve el nombre del evento y la función que guarda el informe;
--   - borra la categoría "Contingencias".
-- No toca filtraciones, fotos, materiales ni versiones del informe.
-- Los PDF subidos a R2 (eventos/…/gastos y eventos/…/cotizaciones) no se borran.
-- NO ejecutar salvo OK explícito.

begin;

drop table if exists public.contingencia_gasto_historial cascade;
drop table if exists public.contingencia_gasto_repartos cascade;
drop table if exists public.contingencia_gastos cascade;
drop table if exists public.contingencia_cotizacion_bodegas cascade;
drop table if exists public.contingencia_cotizaciones cascade;

drop function if exists public.contingencia_gastos_registrar_historial();
drop function if exists public.contingencia_repartos_registrar_historial();
drop function if exists public.contingencia_gastos_set_updated_by();
drop function if exists public.contingencia_gastos_cotizacion();

alter table public.eventos drop column if exists descripcion, drop column if exists aprendizajes;
alter table public.informes_seguro drop column if exists mostrar_gastos;
alter table public.informe_seguro_media drop constraint if exists informe_seguro_media_seccion_check;
alter table public.informe_seguro_media drop column if exists seccion;

-- Función que guarda el informe tal como estaba (sin sección).
create or replace function public.guardar_borrador_informe_seguro(
  p_evento_id uuid,
  p_token text,
  p_recintos jsonb,
  p_subproyectos jsonb,
  p_media jsonb
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
  v_token text;
  v_activo boolean;
  v_nuevos bigint;
  v_insertados bigint;
begin
  if public.mi_rol() is distinct from 'admin' and public.mi_rol() is distinct from 'pablo' then
    raise exception 'Solo admin y pablo pueden editar el informe.' using errcode = '42501';
  end if;

  if p_token is null or char_length(p_token) < 32 then
    raise exception 'El token del informe no es válido.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_recintos, '[]'::jsonb)) as elem
    where not (elem ? 'version')
  ) then
    raise exception 'Falta la versión del recinto. No escribí nada en la base.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(coalesce(p_recintos, '[]'::jsonb)) as p(trabajo_id uuid)
    where p.trabajo_id is null
  ) then
    raise exception 'El recinto del guardado no es válido. No escribí nada en la base.';
  end if;

  if (
    select count(*)
    from jsonb_to_recordset(coalesce(p_recintos, '[]'::jsonb)) as p(trabajo_id uuid)
  ) is distinct from (
    select count(distinct p.trabajo_id)
    from jsonb_to_recordset(coalesce(p_recintos, '[]'::jsonb)) as p(trabajo_id uuid)
  ) then
    raise exception 'Hay un recinto repetido en el guardado. No escribí nada en la base.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(coalesce(p_subproyectos, '[]'::jsonb)) as s(trabajo_id uuid)
    where not exists (
      select 1
      from jsonb_to_recordset(coalesce(p_recintos, '[]'::jsonb)) as p(trabajo_id uuid)
      where p.trabajo_id = s.trabajo_id
    )
  ) or exists (
    select 1
    from jsonb_to_recordset(coalesce(p_media, '[]'::jsonb)) as m(trabajo_id uuid)
    where not exists (
      select 1
      from jsonb_to_recordset(coalesce(p_recintos, '[]'::jsonb)) as p(trabajo_id uuid)
      where p.trabajo_id = m.trabajo_id
    )
  ) then
    raise exception 'El guardado trae datos de un recinto que no va a actualizar. No escribí nada en la base.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(coalesce(p_recintos, '[]'::jsonb))
      as r(trabajo_id uuid, descripcion_validada boolean)
    where r.descripcion_validada is true
      and not exists (
        select 1
        from jsonb_to_recordset(coalesce(p_subproyectos, '[]'::jsonb))
          as s(trabajo_id uuid, descripcion_seguro text)
        where s.trabajo_id = r.trabajo_id
          and length(btrim(coalesce(s.descripcion_seguro, ''))) > 0
      )
  ) then
    raise exception 'Para validar un recinto, pasa al menos un texto al informe.';
  end if;

  if jsonb_array_length(coalesce(p_recintos, '[]'::jsonb)) = 0 then
    select id, token, token_activo
      into v_id, v_token, v_activo
    from public.informes_seguro
    where evento_id = p_evento_id;

    return jsonb_build_object(
      'token', v_token,
      'token_activo', coalesce(v_activo, false),
      'recintos', '[]'::jsonb
    );
  end if;

  select id, token, token_activo
    into v_id, v_token, v_activo
  from public.informes_seguro
  where evento_id = p_evento_id;

  if v_id is null then
    insert into public.informes_seguro (evento_id, token, token_activo, created_by)
    values (p_evento_id, p_token, false, auth.uid())
    on conflict (evento_id) do nothing
    returning id, token, token_activo into v_id, v_token, v_activo;

    if v_id is null then
      select id, token, token_activo
        into v_id, v_token, v_activo
      from public.informes_seguro
      where evento_id = p_evento_id;
    end if;
  end if;

  perform 1
  from public.informe_seguro_recintos r
  where r.informe_id = v_id
    and r.trabajo_id in (
      select p.trabajo_id
      from jsonb_to_recordset(p_recintos) as p(trabajo_id uuid)
    )
  order by r.trabajo_id
  for update;

  if exists (
    select 1
    from jsonb_to_recordset(p_recintos) as p(trabajo_id uuid, version integer)
    left join public.informe_seguro_recintos r
      on r.informe_id = v_id
     and r.trabajo_id = p.trabajo_id
    where (p.version is null and r.trabajo_id is not null)
       or (p.version is not null and (r.trabajo_id is null or r.version is distinct from p.version))
  ) then
    raise exception 'Este informe se guardó desde otra pestaña o dispositivo. Recarga para ver lo último antes de seguir.'
      using errcode = 'P0001';
  end if;

  delete from public.informe_seguro_media m
  using jsonb_to_recordset(p_recintos) as p(trabajo_id uuid)
  where m.informe_id = v_id
    and m.trabajo_id = p.trabajo_id;

  delete from public.informe_seguro_subproyectos s
  using jsonb_to_recordset(p_recintos) as p(trabajo_id uuid)
  where s.informe_id = v_id
    and s.trabajo_id = p.trabajo_id;

  update public.informe_seguro_recintos as r
  set
    incluido = coalesce(p.incluido, true),
    descripcion_seguro = btrim(coalesce(p.descripcion_seguro, '')),
    descripcion_validada = coalesce(p.descripcion_validada, false),
    validada_at = case
      when coalesce(p.descripcion_validada, false) and r.descripcion_validada then r.validada_at
      when coalesce(p.descripcion_validada, false) then now()
      else null
    end,
    validada_por = case
      when coalesce(p.descripcion_validada, false) and r.descripcion_validada then r.validada_por
      when coalesce(p.descripcion_validada, false) then auth.uid()
      else null
    end,
    version = r.version + 1
  from jsonb_to_recordset(p_recintos)
    as p(
      trabajo_id uuid,
      incluido boolean,
      descripcion_seguro text,
      descripcion_validada boolean,
      version integer
    )
  where r.informe_id = v_id
    and r.trabajo_id = p.trabajo_id
    and p.version is not null;

  select count(*)
    into v_nuevos
  from jsonb_to_recordset(p_recintos) as p(version integer)
  where p.version is null;

  insert into public.informe_seguro_recintos (
    informe_id, trabajo_id, incluido, descripcion_seguro,
    descripcion_validada, validada_at, validada_por, version
  )
  select
    v_id,
    p.trabajo_id,
    coalesce(p.incluido, true),
    btrim(coalesce(p.descripcion_seguro, '')),
    coalesce(p.descripcion_validada, false),
    case when coalesce(p.descripcion_validada, false) then now() else null end,
    case when coalesce(p.descripcion_validada, false) then auth.uid() else null end,
    1
  from jsonb_to_recordset(p_recintos)
    as p(
      trabajo_id uuid,
      incluido boolean,
      descripcion_seguro text,
      descripcion_validada boolean,
      version integer
    )
  where p.version is null
  on conflict (informe_id, trabajo_id) do nothing;

  get diagnostics v_insertados = row_count;
  if v_insertados < v_nuevos then
    raise exception 'Este informe se guardó desde otra pestaña o dispositivo. Recarga para ver lo último antes de seguir.'
      using errcode = 'P0001';
  end if;

  insert into public.informe_seguro_subproyectos (
    informe_id, trabajo_id, tipo_problema, incluido, descripcion_seguro
  )
  select
    v_id,
    s.trabajo_id,
    s.tipo_problema,
    coalesce(s.incluido, true),
    btrim(coalesce(s.descripcion_seguro, ''))
  from jsonb_to_recordset(coalesce(p_subproyectos, '[]'::jsonb))
    as s(
      trabajo_id uuid,
      tipo_problema text,
      incluido boolean,
      descripcion_seguro text
    );

  insert into public.informe_seguro_media (
    informe_id, trabajo_media_id, trabajo_id, tipo_problema, incluido, orden, es_portada
  )
  select
    v_id,
    m.trabajo_media_id,
    m.trabajo_id,
    m.tipo_problema,
    coalesce(m.incluido, false),
    coalesce(m.orden, 0),
    coalesce(m.es_portada, false)
  from jsonb_to_recordset(coalesce(p_media, '[]'::jsonb))
    as m(
      trabajo_media_id uuid,
      trabajo_id uuid,
      tipo_problema text,
      incluido boolean,
      orden integer,
      es_portada boolean
    );

  return jsonb_build_object(
    'token', v_token,
    'token_activo', v_activo,
    'recintos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'trabajo_id', r.trabajo_id,
        'version', r.version
      ) order by r.trabajo_id)
      from public.informe_seguro_recintos r
      where r.informe_id = v_id
        and r.trabajo_id in (
          select p.trabajo_id
          from jsonb_to_recordset(p_recintos) as p(trabajo_id uuid)
        )
    ), '[]'::jsonb)
  );
end;
$$;

-- Nombre del evento (solo si sigue con el nombre que le puso la migración).
update public.eventos
set nombre = 'Temporal 16 ago 2026'
where id = '703356ea-67df-4490-9f92-bb88886973e4' and nombre = 'Lluvias · Agosto 2026';

-- Permisos por persona: se quitan los que agregó la migración y el resto vuelve a Techumbres.
delete from public.usuario_visibilidad v
using public.contingencias_migracion_visibilidad m
where v.usuario_id = m.usuario_id
  and v.categoria_id = '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f'
  and v.subtipo_id = '9595d715-d7eb-4c0d-85d7-cfea3168b600';
update public.usuario_visibilidad
set categoria_id = '8fc81213-50bb-4403-ae8c-f6a2902059c4'
where categoria_id = '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f' and subtipo_id = '9595d715-d7eb-4c0d-85d7-cfea3168b600';
drop table if exists public.contingencias_migracion_visibilidad;

-- Filtraciones y subcategoría de vuelta a Techumbres y canales.
update public.trabajos
set categoria_id = '8fc81213-50bb-4403-ae8c-f6a2902059c4'
where subtipo_id = '9595d715-d7eb-4c0d-85d7-cfea3168b600';
update public.trabajo_subtipos
set categoria_id = '8fc81213-50bb-4403-ae8c-f6a2902059c4', nombre = 'Lluvias y temporales'
where id = '9595d715-d7eb-4c0d-85d7-cfea3168b600';

-- Categoría "Contingencias" (y las subcategorías que se le hayan agregado después, sin datos).
delete from public.usuario_visibilidad where categoria_id = '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f';
update public.trabajo_subtipos set protegida = false where categoria_id = '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f';
delete from public.trabajo_subtipos where categoria_id = '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f';
update public.trabajo_categorias set protegida = false where id = '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f';
delete from public.trabajo_categorias where id = '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f';

delete from supabase_migrations.schema_migrations
where version = '20261128120000';

commit;
