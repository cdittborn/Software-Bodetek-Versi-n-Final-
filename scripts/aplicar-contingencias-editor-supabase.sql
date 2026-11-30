-- =============================================================================
-- CONTINGENCIAS · SQL para el editor de Supabase (opción 1)
-- =============================================================================
-- Qué hace: agrega al menú la categoría "Contingencias" con su subcategoría
-- "Lluvias", crea 4 tablas nuevas (contingencias, contingencia_gastos,
-- contingencia_gasto_repartos y contingencia_gasto_historial) con sus permisos
-- y amplía la regla que impide borrar subcategorías con datos.
-- Qué NO hace: no modifica ni borra filas existentes.
--
-- Cómo usarlo (solo con OK explícito, idealmente después de un respaldo):
--   1. Supabase → SQL Editor → New query.
--   2. Pegar TODO este archivo y apretar "Run".
--   3. Si algo falla, no se crea nada (todo va dentro de BEGIN … COMMIT).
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
  if to_regclass('public.contingencias') is not null then
    raise exception 'La tabla contingencias ya existe';
  end if;
  if to_regprocedure('public.set_updated_at()') is null then
    raise exception 'Falta la función set_updated_at() (migración de Fachadas)';
  end if;
  if to_regprocedure('public.mi_rol()') is null then
    raise exception 'Falta la función mi_rol()';
  end if;
  if to_regprocedure('public.ve_categoria_o_subtipo(uuid,uuid)') is null then
    raise exception 'Falta la función ve_categoria_o_subtipo (migración de visibilidad)';
  end if;
end $$;

-- ----- INICIO de supabase/migrations/20261128120000_contingencias.sql -----
-- Contingencias: gastos de eventos excepcionales (lluvias, sismos, cortes de luz…),
-- separados de los trabajos normales.
--
-- Tablas nuevas. No modifica trabajos, eventos, recintos, proveedores ni compras_materiales.
-- Permisos por rol, igual que compras_materiales: ver todos los roles;
-- crear y editar admin, pablo y asistente; borrar admin y pablo.
-- Visibilidad por persona: igual que el resto del menú (ve_categoria_o_subtipo),
-- según la subcategoría de cada contingencia.
--
-- Incluye:
--   * En el menú: categoría "Contingencias" con su subcategoría "Lluvias"
--     (cada subcategoría que el Gerente General agregue después funciona igual).
--   * contingencias (cada una dentro de una subcategoría), contingencia_gastos
--     (con cuota, ¿quién paga?, quién editó) y contingencia_gasto_repartos.
--   * contingencia_gasto_historial: la base de datos anota sola cada cambio
--     (trigger). Solo se puede leer: nadie la edita ni la borra desde la app.

-- ---------------------------------------------------------------------------
-- Menú: categoría "Contingencias" con su subcategoría "Lluvias"
-- ---------------------------------------------------------------------------
-- Se crean aquí porque la app no puede poner claves (lo impide un trigger).
-- Solo agrega filas nuevas: no cambia ninguna categoría ni subcategoría existente.
do $$
begin
  if exists (
    select 1 from public.trabajo_categorias
    where clave = 'contingencias' or lower(btrim(nombre)) = 'contingencias'
  ) then
    raise exception 'Ya existe una categoría «Contingencias» en el menú';
  end if;
end $$;

insert into public.trabajo_categorias (nombre, clave, protegida, color, orden)
select
  'Contingencias',
  'contingencias',
  true,
  '#C7707D',
  coalesce((select max(orden) from public.trabajo_categorias), -1) + 1;

insert into public.trabajo_subtipos (categoria_id, nombre, clave, protegida, orden)
select c.id, 'Lluvias', 'contingencias_lluvias', true, 0
from public.trabajo_categorias c
where c.clave = 'contingencias';

-- ---------------------------------------------------------------------------
-- contingencias
-- ---------------------------------------------------------------------------
create table public.contingencias (
  id uuid primary key default gen_random_uuid(),
  -- Subcategoría del menú (Lluvias, y las que agregue el Gerente General).
  subtipo_id uuid not null references public.trabajo_subtipos (id) on delete restrict,
  -- Lo arma la app: "Lluvias · Agosto 2026" (si se repite el mes, con el día).
  nombre text not null check (length(btrim(nombre)) > 0),
  fecha_inicio date not null,
  fecha_fin date,
  descripcion text not null default '',
  aprendizajes text not null default '',
  evento_id uuid unique references public.eventos (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.perfiles (id) default auth.uid(),
  constraint contingencias_fechas_check check (fecha_fin is null or fecha_fin >= fecha_inicio),
  constraint contingencias_nombre_unico unique (subtipo_id, nombre)
);

comment on table public.contingencias is
  'Evento excepcional (lluvia, sismo, corte eléctrico…) con sus gastos. Referencia para la próxima vez.';
comment on column public.contingencias.evento_id is
  'Evento de Lluvias vinculado (opcional). Null = contingencia sin filtraciones.';

create index contingencias_fecha_inicio_idx on public.contingencias (fecha_inicio desc);
create index contingencias_subtipo_idx on public.contingencias (subtipo_id, fecha_inicio desc);

create trigger contingencias_set_updated_at
  before update on public.contingencias
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- contingencia_gastos
-- ---------------------------------------------------------------------------
create table public.contingencia_gastos (
  id uuid primary key default gen_random_uuid(),
  contingencia_id uuid not null references public.contingencias (id) on delete cascade,
  tipo_gasto text not null check (tipo_gasto in ('contratista', 'insumo', 'servicio', 'personal')),
  empresa text not null check (length(btrim(empresa)) > 0),
  proveedor_id uuid references public.proveedores (id) on delete set null,
  fecha date,
  detalle text not null default '',
  tipo_documento text not null default 'factura' check (
    tipo_documento in ('factura', 'boleta_honorarios', 'otro')
  ),
  numero_documento text,
  numero_cotizacion text,
  monto_cotizacion integer check (monto_cotizacion is null or monto_cotizacion >= 0),
  -- Cuota de una cotización pagada en partes (ej. 1 de 2). Ambas o ninguna.
  cuota_numero integer,
  cuota_total integer,
  -- Propuesta "¿Quién paga?". Por defecto, todos los gastos quedan "por definir".
  quien_paga text not null default 'por_definir' check (
    quien_paga in ('seguro', 'bodetek', 'arrendatario', 'por_definir')
  ),
  valor_neto integer not null check (valor_neto >= 0),
  valor_iva integer not null check (valor_iva >= 0),
  valor_total integer not null check (valor_total >= 0),
  documento_key text,
  documento_nombre text,
  cotizacion_key text,
  cotizacion_nombre text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.perfiles (id) default auth.uid(),
  updated_by uuid references public.perfiles (id),
  constraint contingencia_gastos_total_check check (valor_total = valor_neto + valor_iva),
  constraint contingencia_gastos_cuota_check check (
    (cuota_numero is null and cuota_total is null)
    or (
      cuota_numero is not null and cuota_total is not null
      and cuota_numero >= 1 and cuota_numero <= cuota_total
    )
  )
);

comment on table public.contingencia_gastos is
  'Gasto de una contingencia. Montos en pesos enteros; el reparto por bodega es neto.';
comment on column public.contingencia_gastos.documento_key is
  'Key de R2 de la factura o boleta (contingencias/{id}/gastos/…). Null = sin archivo.';
comment on column public.contingencia_gastos.cotizacion_key is
  'Key de R2 de la cotización (contingencias/{id}/gastos/…). Null = sin archivo.';
comment on column public.contingencia_gastos.quien_paga is
  'Propuesta: quién asume el gasto (seguro, bodetek, arrendatario o por_definir).';

create index contingencia_gastos_contingencia_idx
  on public.contingencia_gastos (contingencia_id, tipo_gasto);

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

-- ---------------------------------------------------------------------------
-- contingencia_gasto_repartos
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
comment on column public.contingencia_gasto_repartos.recinto_id is
  'Null = destino sin recinto; el nombre queda en destino_texto.';
comment on column public.contingencia_gasto_repartos.destino_texto is
  'Nombre visible del destino tal como se registró (arrendatario o espacio).';

create index contingencia_gasto_repartos_gasto_idx on public.contingencia_gasto_repartos (gasto_id);
create index contingencia_gasto_repartos_recinto_idx on public.contingencia_gasto_repartos (recinto_id);

-- ---------------------------------------------------------------------------
-- contingencia_gasto_historial (solo lectura para las personas)
-- ---------------------------------------------------------------------------
create table public.contingencia_gasto_historial (
  id uuid primary key default gen_random_uuid(),
  -- Sin FK: el historial se conserva aunque el gasto se borre.
  gasto_id uuid not null,
  contingencia_id uuid not null references public.contingencias (id) on delete cascade,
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
create index contingencia_gasto_historial_contingencia_idx
  on public.contingencia_gasto_historial (contingencia_id);

-- Cambios de un gasto: crear, editar (qué campos), adjuntar archivo o eliminar.
create function public.contingencia_gastos_registrar_historial()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  campos text[] := array[
    'tipo_gasto', 'empresa', 'fecha', 'detalle', 'tipo_documento', 'numero_documento',
    'numero_cotizacion', 'monto_cotizacion', 'cuota_numero', 'cuota_total', 'quien_paga',
    'valor_neto', 'valor_iva', 'valor_total', 'documento_nombre', 'cotizacion_nombre'
  ];
  viejo jsonb;
  nuevo jsonb;
  c text;
  cambios jsonb := '[]'::jsonb;
  solo_archivos boolean := true;
begin
  if tg_op = 'INSERT' then
    insert into public.contingencia_gasto_historial (gasto_id, contingencia_id, accion)
    values (new.id, new.contingencia_id, 'creado');
    return new;
  end if;

  if tg_op = 'DELETE' then
    -- Si se está borrando la contingencia completa, su historial se borra con ella.
    if not exists (select 1 from public.contingencias where id = old.contingencia_id) then
      return old;
    end if;
    insert into public.contingencia_gasto_historial (gasto_id, contingencia_id, accion, cambios)
    values (
      old.id,
      old.contingencia_id,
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
      if c not in ('documento_nombre', 'cotizacion_nombre') then
        solo_archivos := false;
      end if;
    end if;
  end loop;

  if jsonb_array_length(cambios) > 0 then
    insert into public.contingencia_gasto_historial (gasto_id, contingencia_id, accion, cambios)
    values (
      new.id,
      new.contingencia_id,
      case when solo_archivos then 'archivo' else 'editado' end,
      cambios
    );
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
  v_contingencia_id uuid;
  v_creado timestamptz;
  antes text;
  despues text;
begin
  if tg_op = 'DELETE' then
    v_gasto_id := old.gasto_id;
  else
    v_gasto_id := new.gasto_id;
  end if;

  select g.contingencia_id, g.created_at into v_contingencia_id, v_creado
  from public.contingencia_gastos g
  where g.id = v_gasto_id;

  -- Gasto borrado (cascada) o creado en esta misma transacción: ya quedó en el historial.
  if v_contingencia_id is null or v_creado = now() then
    return null;
  end if;

  if tg_op in ('UPDATE', 'DELETE') then
    antes := old.destino_texto || ' ' || old.monto_neto;
  end if;
  if tg_op in ('UPDATE', 'INSERT') then
    despues := new.destino_texto || ' ' || new.monto_neto;
  end if;

  insert into public.contingencia_gasto_historial (gasto_id, contingencia_id, accion, cambios)
  values (
    v_gasto_id,
    v_contingencia_id,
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

-- ---------------------------------------------------------------------------
-- Una subcategoría con contingencias no se puede borrar
-- ---------------------------------------------------------------------------
-- Misma función que en 20261103230000_menu_categorias.sql, más el conteo de
-- contingencias (la referencia on delete restrict también lo impide; esto da
-- un mensaje claro). Para trabajos y eventos funciona igual que antes.
create or replace function public.menu_bloquear_borrado_subtipo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if old.protegida then
    raise exception 'No se puede eliminar «%»: es una subcategoría protegida.', old.nombre;
  end if;
  if exists (
    select 1 from public.trabajo_categorias c
    where c.id = old.categoria_id and c.archivada
  ) then
    raise exception 'No se puede eliminar «%»: su categoría está archivada.', old.nombre;
  end if;
  select count(*) into n from public.trabajos t where t.subtipo_id = old.id;
  if n > 0 then
    raise exception 'Tiene % trabajos; muévelos antes de eliminar.', n;
  end if;
  select count(*) into n from public.eventos e where e.subtipo_id = old.id;
  if n > 0 then
    raise exception 'Tiene % eventos; no se puede eliminar.', n;
  end if;
  select count(*) into n from public.contingencias ct where ct.subtipo_id = old.id;
  if n > 0 then
    raise exception 'Tiene % contingencias; no se puede eliminar.', n;
  end if;
  return old;
end;
$$;

-- ---------------------------------------------------------------------------
-- Visibilidad por persona (igual que eventos, trabajos y compras)
-- ---------------------------------------------------------------------------
create function public.ve_contingencia(p_contingencia_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
set row_security = off
as $$
  select public.ve_categoria_o_subtipo(s.categoria_id, s.id)
  from public.contingencias c
  join public.trabajo_subtipos s on s.id = c.subtipo_id
  where c.id = p_contingencia_id;
$$;

revoke all on function public.ve_contingencia(uuid) from public, anon;
grant execute on function public.ve_contingencia(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS y permisos
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'contingencias',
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
      'Roles can select ' || t,
      t
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated
       with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente''))',
      'Admin pablo asistente can insert ' || t,
      t
    );
    execute format(
      'create policy %I on public.%I for update to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente''))
       with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente''))',
      'Admin pablo asistente can update ' || t,
      t
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated
       using (public.mi_rol() in (''admin'', ''pablo''))',
      'Admin pablo can delete ' || t,
      t
    );

    execute format(
      'grant select, insert, update, delete on table public.%I to authenticated',
      t
    );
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

-- Visibilidad por persona: restrictivas (se suman con AND a las de rol).
create policy "Visibilidad contingencias"
  on public.contingencias as restrictive for select to authenticated
  using (public.ve_contingencia(id));
create policy "Visibilidad contingencia_gastos"
  on public.contingencia_gastos as restrictive for select to authenticated
  using (public.ve_contingencia(contingencia_id));
create policy "Visibilidad contingencia_gasto_repartos"
  on public.contingencia_gasto_repartos as restrictive for select to authenticated
  using (
    public.ve_contingencia(
      (select g.contingencia_id from public.contingencia_gastos g where g.id = gasto_id)
    )
  );
create policy "Visibilidad contingencia_gasto_historial"
  on public.contingencia_gasto_historial as restrictive for select to authenticated
  using (public.ve_contingencia(contingencia_id));
-- ----- FIN de supabase/migrations/20261128120000_contingencias.sql -----

insert into supabase_migrations.schema_migrations (version, name, statements)
values (
  '20261128120000',
  'contingencias',
  array['-- supabase/migrations/20261128120000_contingencias.sql']
);

COMMIT;

notify pgrst, 'reload schema';
