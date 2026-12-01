-- =============================================================================
-- CONTINGENCIAS › LLUVIAS · SQL para el editor de Supabase (opción 1)
-- =============================================================================
-- REEMPLAZA a la versión anterior de este archivo (que nunca se aplicó).
--
-- Qué hace:
--   - Crea la categoría "Contingencias" y mueve ahí "Lluvias y temporales" con el
--     nombre "Lluvias" (con sus eventos, filtraciones, fotos, materiales e informe).
--   - Pasa los permisos por persona de Lluvias a Contingencias › Lluvias.
--   - Renombra el evento "Temporal 16 ago 2026" a "Lluvias · Agosto 2026".
--   - Crea las tablas de gastos, cotizaciones, reparto por bodega e historial.
--   - Agrega columnas opcionales al evento y al informe (mostrar gastos al liquidador
--     y la sección ANTES/DESPUÉS de cada foto en el informe).
-- Qué NO hace: no borra ni cambia filtraciones, fotos, materiales ni versiones del informe.
--
-- Cómo usarlo (solo con OK explícito, idealmente después de un respaldo):
--   1. Supabase → SQL Editor → New query.
--   2. Pegar TODO este archivo y apretar "Run".
--   3. Si algo falla, no se cambia nada (todo va dentro de BEGIN … COMMIT).
--   4. Verificar con scripts/verificar-contingencias.sql (solo lectura).
--
-- Para deshacerlo: supabase/rollback/20261128120000_contingencias_down.sql
--
-- Este archivo es la migración supabase/migrations/20261128120000_contingencias.sql
-- copiada entre BEGIN y COMMIT. Si se cambia la migración, hay que regenerarlo
-- (un test compara ambos archivos).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if exists (
    select 1 from supabase_migrations.schema_migrations
    where version = '20261128120000'
  ) then
    raise exception '20261128120000 ya está aplicada';
  end if;
  if to_regclass('public.contingencia_gastos') is not null then
    raise exception 'La tabla contingencia_gastos ya existe';
  end if;
  if to_regprocedure('public.set_updated_at()') is null then
    raise exception 'Falta la función set_updated_at() (migración de Fachadas)';
  end if;
  if to_regprocedure('public.mi_rol()') is null then
    raise exception 'Falta la función mi_rol()';
  end if;
  if to_regprocedure('public.ve_evento(uuid)') is null then
    raise exception 'Falta la función ve_evento (migración de visibilidad por persona)';
  end if;
  if to_regprocedure('public.guardar_borrador_informe_seguro(uuid,text,jsonb,jsonb,jsonb)') is null then
    raise exception 'Falta la función guardar_borrador_informe_seguro (migraciones del informe para el seguro)';
  end if;
end $$;

-- ----- INICIO de supabase/migrations/20261128120000_contingencias.sql -----
-- Contingencias › Lluvias
--
-- Lo de "Techumbres y canales › Lluvias y temporales" pasa a "Contingencias › Lluvias".
-- Cada evento de Lluvias es una contingencia: además de sus filtraciones, fotos,
-- materiales e informe para el seguro, ahora tiene sus gastos y cotizaciones.
--
-- Reemplaza la versión anterior de esta migración (que nunca se aplicó).
--
-- Qué hace:
--   1. Crea la categoría "Contingencias" (id fijo, protegida).
--   2. Mueve la subcategoría "Lluvias y temporales" (la misma fila, el mismo id) a
--      Contingencias y la renombra "Lluvias". Eventos, filtraciones, fotos, materiales e
--      informe siguen colgados de ella: no se copian ni se borran.
--   3. Las filtraciones de Lluvias pasan a la categoría Contingencias (solo ese dato).
--   4. Permisos por persona: quien veía Lluvias y temporales, o algo de Techumbres y
--      canales, ve Contingencias › Lluvias.
--   5. El evento "Temporal 16 ago 2026" pasa a llamarse "Lluvias · Agosto 2026".
--   6. Tablas nuevas: cotizaciones (con sus bodegas), gastos (facturas), reparto por
--      bodega e historial de cambios. Cuelgan del evento.
--   7. Columnas nuevas opcionales: eventos.descripcion y eventos.aprendizajes;
--      informes_seguro.mostrar_gastos; informe_seguro_media.seccion.
--   8. La función que guarda el informe también guarda la sección (ANTES/DESPUÉS) de
--      cada foto. Todo lo demás de esa función queda igual.
--
-- Qué NO hace: no borra ni cambia filtraciones, fotos (trabajo_media), compras de
-- materiales ni versiones del informe. "Revisiones y mantenciones periódicas" se queda
-- en Techumbres y canales.
--
-- Permisos de las tablas nuevas, igual que compras_materiales: ver todos los roles;
-- crear y editar admin, pablo y asistente; borrar admin y pablo. Visibilidad por
-- persona con ve_evento (la misma de eventos y compras).
-- NO aplicar sin el OK explícito de Cristóbal.

-- ---------------------------------------------------------------------------
-- 0. Verificaciones: si algo no está como se espera, no se hace nada
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from public.trabajo_categorias where clave = 'contingencias' or id = '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f') then
    raise exception 'Ya existe la categoría «Contingencias»: esta migración ya se aplicó';
  end if;
  if not exists (
    select 1 from public.trabajo_subtipos s
    join public.trabajo_categorias c on c.id = s.categoria_id
    where s.id = '9595d715-d7eb-4c0d-85d7-cfea3168b600' and s.clave = 'lluvias_temporales' and c.clave = 'techumbres'
  ) then
    raise exception 'No se encontró «Lluvias y temporales» dentro de «Techumbres y canales»';
  end if;
  if to_regclass('public.contingencias') is not null or to_regclass('public.contingencia_gastos') is not null then
    raise exception 'Ya existen tablas de Contingencias';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Categoría "Contingencias"
-- ---------------------------------------------------------------------------
-- Id fijo: así la app redirige los links antiguos sin consultar la base.
insert into public.trabajo_categorias (id, nombre, clave, protegida, color, orden)
select
  '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f',
  'Contingencias',
  'contingencias',
  true,
  '#C7707D',
  coalesce((select max(orden) from public.trabajo_categorias), -1) + 1;

-- ---------------------------------------------------------------------------
-- 2. "Lluvias y temporales" pasa a Contingencias como "Lluvias"
-- ---------------------------------------------------------------------------
update public.trabajo_subtipos
set categoria_id = '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f', nombre = 'Lluvias', orden = 0
where id = '9595d715-d7eb-4c0d-85d7-cfea3168b600';

-- ---------------------------------------------------------------------------
-- 3. Las filtraciones de Lluvias pasan a la categoría Contingencias
-- ---------------------------------------------------------------------------
-- Solo cambia la categoría (los permisos por persona la usan). Nada más.
update public.trabajos
set categoria_id = '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f'
where subtipo_id = '9595d715-d7eb-4c0d-85d7-cfea3168b600';

-- ---------------------------------------------------------------------------
-- 4. Permisos por persona
-- ---------------------------------------------------------------------------
-- Quiénes reciben Contingencias › Lluvias sin haber tenido Lluvias y temporales:
-- se anotan aquí para que el rollback los quite (y solo a ellos).
create table public.contingencias_migracion_visibilidad (
  usuario_id uuid primary key
);
comment on table public.contingencias_migracion_visibilidad is
  'Personas a las que la migración de Contingencias agregó Contingencias › Lluvias. La usa el rollback.';
alter table public.contingencias_migracion_visibilidad enable row level security;
revoke all on table public.contingencias_migracion_visibilidad from public, anon, authenticated;

-- a) Quien tenía Techumbres › Lluvias y temporales: pasa a Contingencias › Lluvias.
update public.usuario_visibilidad
set categoria_id = '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f'
where subtipo_id = '9595d715-d7eb-4c0d-85d7-cfea3168b600';

-- b) Quien veía otra parte de Techumbres y canales: también ve Contingencias › Lluvias.
insert into public.contingencias_migracion_visibilidad (usuario_id)
select distinct v.usuario_id
from public.usuario_visibilidad v
join public.trabajo_categorias c on c.id = v.categoria_id
where c.clave = 'techumbres'
  and not exists (
    select 1 from public.usuario_visibilidad x
    where x.usuario_id = v.usuario_id and x.subtipo_id = '9595d715-d7eb-4c0d-85d7-cfea3168b600'
  );

insert into public.usuario_visibilidad (usuario_id, categoria_id, subtipo_id)
select m.usuario_id, '5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f', '9595d715-d7eb-4c0d-85d7-cfea3168b600'
from public.contingencias_migracion_visibilidad m;

-- ---------------------------------------------------------------------------
-- 5. Nombre del evento del temporal de agosto
-- ---------------------------------------------------------------------------
-- Solo si se llama exactamente como hoy. La copia congelada del informe guarda su
-- propio nombre: el link del liquidador no cambia.
update public.eventos
set nombre = 'Lluvias · Agosto 2026'
where id = '703356ea-67df-4490-9f92-bb88886973e4' and nombre = 'Temporal 16 ago 2026';

-- ---------------------------------------------------------------------------
-- 6. Datos del evento como contingencia
-- ---------------------------------------------------------------------------
alter table public.eventos
  add column descripcion text,
  add column aprendizajes text;
comment on column public.eventos.descripcion is 'Qué pasó (opcional).';
comment on column public.eventos.aprendizajes is 'Aprendizajes para la próxima vez (opcional).';

-- ---------------------------------------------------------------------------
-- 7. Cotizaciones (aparte de las facturas)
-- ---------------------------------------------------------------------------
create table public.contingencia_cotizaciones (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos (id) on delete restrict,
  tipo_gasto text not null check (tipo_gasto in ('contratista', 'insumo', 'servicio')),
  empresa text not null check (length(btrim(empresa)) > 0),
  numero text,
  fecha date,
  monto_neto integer not null check (monto_neto > 0),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  pdf_key text,
  pdf_nombre text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.perfiles (id) default auth.uid()
);

comment on table public.contingencia_cotizaciones is
  'Cotización de una contingencia (evento). Lo facturado y lo que falta se calculan con sus facturas.';
comment on column public.contingencia_cotizaciones.pdf_key is
  'Key de R2 del PDF (eventos/{id}/cotizaciones/…). Null = sin archivo.';

create index contingencia_cotizaciones_evento_idx on public.contingencia_cotizaciones (evento_id);

create trigger contingencia_cotizaciones_set_updated_at
  before update on public.contingencia_cotizaciones
  for each row execute function public.set_updated_at();

-- Bodegas que cubre la cotización (sin montos: los montos van en cada factura).
create table public.contingencia_cotizacion_bodegas (
  id uuid primary key default gen_random_uuid(),
  cotizacion_id uuid not null references public.contingencia_cotizaciones (id) on delete cascade,
  recinto_id uuid references public.recintos (id) on delete restrict,
  destino_texto text not null check (length(btrim(destino_texto)) > 0)
);

create index contingencia_cotizacion_bodegas_cotizacion_idx
  on public.contingencia_cotizacion_bodegas (cotizacion_id);

-- ---------------------------------------------------------------------------
-- 8. Gastos (facturas, boletas y costo del personal)
-- ---------------------------------------------------------------------------
create table public.contingencia_gastos (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos (id) on delete restrict,
  tipo_gasto text not null check (tipo_gasto in ('contratista', 'insumo', 'servicio', 'personal')),
  empresa text not null check (length(btrim(empresa)) > 0),
  fecha date,
  detalle text not null default '',
  tipo_documento text not null default 'factura' check (
    tipo_documento in ('factura', 'boleta_honorarios', 'otro')
  ),
  numero_documento text,
  -- Cotización a la que corresponde (opcional) y qué cuota es. La cuota solo con cotización.
  cotizacion_id uuid references public.contingencia_cotizaciones (id) on delete restrict,
  cuota_numero integer,
  cuota_total integer,
  -- Propuesta "¿Quién paga?". Por defecto, "por definir".
  quien_paga text not null default 'por_definir' check (
    quien_paga in ('seguro', 'bodetek', 'arrendatario', 'por_definir')
  ),
  valor_neto integer not null check (valor_neto >= 0),
  valor_iva integer not null check (valor_iva >= 0),
  valor_total integer not null check (valor_total >= 0),
  documento_key text,
  documento_nombre text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.perfiles (id) default auth.uid(),
  updated_by uuid references public.perfiles (id),
  constraint contingencia_gastos_total_check check (valor_total = valor_neto + valor_iva),
  constraint contingencia_gastos_cuota_check check (
    (cuota_numero is null and cuota_total is null)
    or (
      cotizacion_id is not null
      and cuota_numero is not null and cuota_total is not null
      and cuota_numero >= 1 and cuota_numero <= cuota_total
    )
  ),
  constraint contingencia_gastos_personal_check check (tipo_gasto <> 'personal' or cotizacion_id is null)
);

comment on table public.contingencia_gastos is
  'Gasto de una contingencia (evento). Montos en pesos enteros; el reparto por bodega es neto.';
comment on column public.contingencia_gastos.documento_key is
  'Key de R2 de la factura o boleta (eventos/{id}/gastos/…). Null = sin archivo.';

create index contingencia_gastos_evento_idx on public.contingencia_gastos (evento_id, tipo_gasto);
create index contingencia_gastos_cotizacion_idx on public.contingencia_gastos (cotizacion_id);

create trigger contingencia_gastos_set_updated_at
  before update on public.contingencia_gastos
  for each row execute function public.set_updated_at();

-- Quién editó por última vez: lo pone la base, no la app.
create function public.contingencia_gastos_set_updated_by()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := auth.uid();
  return new;
end;
$$;

create trigger contingencia_gastos_set_updated_by
  before update on public.contingencia_gastos
  for each row execute function public.contingencia_gastos_set_updated_by();

-- Una factura de una cotización pendiente la deja aprobada. La cotización tiene que
-- ser del mismo evento y del mismo tipo de gasto.
create function public.contingencia_gastos_cotizacion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
begin
  if new.cotizacion_id is null then
    return new;
  end if;
  select evento_id, tipo_gasto, estado into c
  from public.contingencia_cotizaciones
  where id = new.cotizacion_id;
  if c.evento_id is distinct from new.evento_id then
    raise exception 'La cotización es de otro evento';
  end if;
  if c.tipo_gasto is distinct from new.tipo_gasto then
    raise exception 'La cotización es de otro tipo de gasto';
  end if;
  if c.estado = 'rechazada' then
    raise exception 'La cotización está rechazada';
  end if;
  if c.estado = 'pendiente' then
    update public.contingencia_cotizaciones set estado = 'aprobada' where id = new.cotizacion_id;
  end if;
  return new;
end;
$$;

create trigger contingencia_gastos_cotizacion
  before insert or update of cotizacion_id, tipo_gasto, evento_id on public.contingencia_gastos
  for each row execute function public.contingencia_gastos_cotizacion();

-- ---------------------------------------------------------------------------
-- 9. Reparto por bodega
-- ---------------------------------------------------------------------------
create table public.contingencia_gasto_repartos (
  id uuid primary key default gen_random_uuid(),
  gasto_id uuid not null references public.contingencia_gastos (id) on delete cascade,
  recinto_id uuid references public.recintos (id) on delete restrict,
  destino_texto text not null check (length(btrim(destino_texto)) > 0),
  monto_neto integer not null check (monto_neto >= 0),
  created_at timestamptz not null default now()
);

comment on table public.contingencia_gasto_repartos is
  'Parte neta de un gasto asignada a un recinto o a un espacio sin recinto (Espacio común, Administración…).';

create index contingencia_gasto_repartos_gasto_idx on public.contingencia_gasto_repartos (gasto_id);
create index contingencia_gasto_repartos_recinto_idx on public.contingencia_gasto_repartos (recinto_id);

-- ---------------------------------------------------------------------------
-- 10. Historial de cambios (solo lectura para las personas)
-- ---------------------------------------------------------------------------
create table public.contingencia_gasto_historial (
  id uuid primary key default gen_random_uuid(),
  -- Sin FK: el historial se conserva aunque el gasto se borre.
  gasto_id uuid not null,
  evento_id uuid not null references public.eventos (id) on delete cascade,
  ocurrido_at timestamptz not null default now(),
  autor_id uuid references public.perfiles (id) default auth.uid(),
  accion text not null check (accion in ('creado', 'editado', 'archivo', 'eliminado')),
  -- Lista de {campo, antes, despues} con los valores tal como están en la base.
  cambios jsonb not null default '[]'::jsonb
);

comment on table public.contingencia_gasto_historial is
  'Historial de cambios de cada gasto. Lo escriben triggers; las personas solo pueden leerlo.';

create index contingencia_gasto_historial_gasto_idx
  on public.contingencia_gasto_historial (gasto_id, ocurrido_at desc);
create index contingencia_gasto_historial_evento_idx
  on public.contingencia_gasto_historial (evento_id);

create function public.contingencia_gastos_registrar_historial()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  campos text[] := array[
    'tipo_gasto', 'empresa', 'fecha', 'detalle', 'tipo_documento', 'numero_documento',
    'cotizacion_id', 'cuota_numero', 'cuota_total', 'quien_paga',
    'valor_neto', 'valor_iva', 'valor_total', 'documento_nombre'
  ];
  viejo jsonb;
  nuevo jsonb;
  c text;
  cambios jsonb := '[]'::jsonb;
  solo_archivos boolean := true;
begin
  if tg_op = 'INSERT' then
    insert into public.contingencia_gasto_historial (gasto_id, evento_id, accion)
    values (new.id, new.evento_id, 'creado');
    return new;
  end if;

  if tg_op = 'DELETE' then
    insert into public.contingencia_gasto_historial (gasto_id, evento_id, accion, cambios)
    values (
      old.id,
      old.evento_id,
      'eliminado',
      jsonb_build_array(
        jsonb_build_object('campo', 'empresa', 'antes', old.empresa, 'despues', null),
        jsonb_build_object('campo', 'valor_neto', 'antes', old.valor_neto::text, 'despues', null)
      )
    );
    return old;
  end if;

  viejo := to_jsonb(old);
  nuevo := to_jsonb(new);
  foreach c in array campos loop
    if viejo -> c is distinct from nuevo -> c then
      cambios := cambios || jsonb_build_array(
        jsonb_build_object('campo', c, 'antes', viejo ->> c, 'despues', nuevo ->> c)
      );
      if c <> 'documento_nombre' then
        solo_archivos := false;
      end if;
    end if;
  end loop;

  if jsonb_array_length(cambios) > 0 then
    insert into public.contingencia_gasto_historial (gasto_id, evento_id, accion, cambios)
    values (new.id, new.evento_id, case when solo_archivos then 'archivo' else 'editado' end, cambios);
  end if;
  return new;
end;
$$;

create trigger contingencia_gastos_historial
  after insert or update or delete on public.contingencia_gastos
  for each row execute function public.contingencia_gastos_registrar_historial();

-- Cambios del reparto de un gasto ya creado (al crear el gasto no se repite).
create function public.contingencia_repartos_registrar_historial()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gasto_id uuid;
  v_evento_id uuid;
  v_creado timestamptz;
  antes text;
  despues text;
begin
  if tg_op = 'DELETE' then
    v_gasto_id := old.gasto_id;
  else
    v_gasto_id := new.gasto_id;
  end if;

  select g.evento_id, g.created_at into v_evento_id, v_creado
  from public.contingencia_gastos g
  where g.id = v_gasto_id;

  -- Gasto borrado (cascada) o creado en esta misma transacción: ya quedó en el historial.
  if v_evento_id is null or v_creado = now() then
    return null;
  end if;

  if tg_op in ('UPDATE', 'DELETE') then
    antes := old.destino_texto || ' ' || old.monto_neto;
  end if;
  if tg_op in ('UPDATE', 'INSERT') then
    despues := new.destino_texto || ' ' || new.monto_neto;
  end if;

  insert into public.contingencia_gasto_historial (gasto_id, evento_id, accion, cambios)
  values (
    v_gasto_id,
    v_evento_id,
    'editado',
    jsonb_build_array(jsonb_build_object('campo', 'reparto', 'antes', antes, 'despues', despues))
  );
  return null;
end;
$$;

create trigger contingencia_repartos_historial
  after insert or update or delete on public.contingencia_gasto_repartos
  for each row execute function public.contingencia_repartos_registrar_historial();

revoke all on function public.contingencia_gastos_registrar_historial() from public, anon, authenticated;
revoke all on function public.contingencia_repartos_registrar_historial() from public, anon, authenticated;
revoke all on function public.contingencia_gastos_set_updated_by() from public, anon, authenticated;
revoke all on function public.contingencia_gastos_cotizacion() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 11. Permisos (RLS)
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'contingencia_cotizaciones',
    'contingencia_cotizacion_bodegas',
    'contingencia_gastos',
    'contingencia_gasto_repartos'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    -- El esquema trae ALL para authenticated por defecto: se revoca antes del GRANT.
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format(
      'create policy %I on public.%I for select to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'', ''socio'', ''cliente''))',
      'Roles can select ' || t, t
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated
       with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente''))',
      'Admin pablo asistente can insert ' || t, t
    );
    execute format(
      'create policy %I on public.%I for update to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente''))
       with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente''))',
      'Admin pablo asistente can update ' || t, t
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated
       using (public.mi_rol() in (''admin'', ''pablo''))',
      'Admin pablo can delete ' || t, t
    );
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;

-- Historial: solo lectura. Lo escriben los triggers (security definer).
alter table public.contingencia_gasto_historial enable row level security;
revoke all on table public.contingencia_gasto_historial from public, anon, authenticated;
create policy "Roles can select contingencia_gasto_historial"
  on public.contingencia_gasto_historial for select to authenticated
  using (public.mi_rol() in ('admin', 'pablo', 'asistente', 'socio', 'cliente'));
grant select on table public.contingencia_gasto_historial to authenticated;
grant all on table public.contingencia_gasto_historial to service_role;

-- Visibilidad por persona: restrictivas (se suman con AND a las de rol), con la misma
-- función que eventos y compras.
create policy "Visibilidad contingencia_cotizaciones"
  on public.contingencia_cotizaciones as restrictive for select to authenticated
  using (public.ve_evento(evento_id));
create policy "Visibilidad contingencia_cotizacion_bodegas"
  on public.contingencia_cotizacion_bodegas as restrictive for select to authenticated
  using (
    public.ve_evento((select c.evento_id from public.contingencia_cotizaciones c where c.id = cotizacion_id))
  );
create policy "Visibilidad contingencia_gastos"
  on public.contingencia_gastos as restrictive for select to authenticated
  using (public.ve_evento(evento_id));
create policy "Visibilidad contingencia_gasto_repartos"
  on public.contingencia_gasto_repartos as restrictive for select to authenticated
  using (
    public.ve_evento((select g.evento_id from public.contingencia_gastos g where g.id = gasto_id))
  );
create policy "Visibilidad contingencia_gasto_historial"
  on public.contingencia_gasto_historial as restrictive for select to authenticated
  using (public.ve_evento(evento_id));

-- ---------------------------------------------------------------------------
-- 12. Informe para el seguro
-- ---------------------------------------------------------------------------
-- El liquidador ve la pestaña "Gastos" solo si se activa (parte apagado).
alter table public.informes_seguro
  add column mostrar_gastos boolean not null default false;
comment on column public.informes_seguro.mostrar_gastos is
  'Interruptor "Mostrar gastos al liquidador". False: el liquidador solo ve los recintos.';

-- Sección del informe (ANTES o DESPUÉS) elegida para cada foto. Null = como se subió en
-- Lluvias. Es solo la selección del informe: no cambia la foto (trabajo_media).
alter table public.informe_seguro_media
  add column seccion text,
  add constraint informe_seguro_media_seccion_check check (seccion is null or seccion in ('antes', 'despues'));
comment on column public.informe_seguro_media.seccion is
  'Sección del informe elegida (antes/despues). Null = la de cómo se subió en Lluvias.';

-- Misma función de 20261007180000_informe_seguro_version_recinto.sql; solo agrega la sección.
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
    informe_id, trabajo_media_id, trabajo_id, tipo_problema, incluido, orden, es_portada, seccion
  )
  select
    v_id,
    m.trabajo_media_id,
    m.trabajo_id,
    m.tipo_problema,
    coalesce(m.incluido, false),
    coalesce(m.orden, 0),
    coalesce(m.es_portada, false),
    -- Sección elegida en el informe (ANTES o DESPUÉS). Null = como se subió en Lluvias.
    case when m.seccion in ('antes', 'despues') then m.seccion else null end
  from jsonb_to_recordset(coalesce(p_media, '[]'::jsonb))
    as m(
      trabajo_media_id uuid,
      trabajo_id uuid,
      tipo_problema text,
      incluido boolean,
      orden integer,
      es_portada boolean,
      seccion text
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
-- ----- FIN de supabase/migrations/20261128120000_contingencias.sql -----

insert into supabase_migrations.schema_migrations (version, name, statements)
values (
  '20261128120000',
  'contingencias',
  array['-- supabase/migrations/20261128120000_contingencias.sql']
);

COMMIT;

notify pgrst, 'reload schema';
