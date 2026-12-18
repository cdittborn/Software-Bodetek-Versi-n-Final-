-- =============================================================================
-- PÓRTICO DE ENTRADA · 1. Aplicar · SQL para el editor de Supabase
-- =============================================================================
-- Qué hace (solo agrega):
--   1. Subcategoría "Pórtico de entrada" de Imagen: le pone la clave interna 'portico_entrada' para que la
--      app muestre la pantalla nueva. No cambia su nombre ni su lugar en el menú. Si no existe, la crea al
--      final de Imagen. Cómo estaba queda guardado (tabla portico_instalacion) para poder deshacerlo exacto.
--   2. Crea 5 tablas nuevas: portico_ficha (datos del pórtico), portico_frecuencias (cada cuántos meses se
--      repite cada tipo de trabajo), portico_intervenciones (los trabajos), portico_documentos
--      (cotizaciones, facturas y boletas) y portico_fotos (Antes y Después).
--   3. Permisos como Fachadas: agregan y editan Gerente General, Administrador y Asistente; borran solo
--      Gerente General y Administrador.
-- Qué NO hace: no cambia ningún dato existente. No toca Fachadas, Lluvias, Letreros ni otros módulos.
-- Cómo funciona: revisa → cuenta y toma huellas → aplica → verifica (nada más cambió) → vuelve a contar.
-- Se puede aplicar antes o después de publicar la app nueva.
-- Para deshacer: deshacer-1-portico-SOLO-EMERGENCIA.sql
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ----- a. Revisiones previas -----
do $$
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261218120000') then
    raise exception '20261218120000 ya está aplicada. No hice nada.';
  end if;
  if to_regclass('public.portico_ficha') is not null
     or to_regclass('public.portico_frecuencias') is not null
     or to_regclass('public.portico_intervenciones') is not null
     or to_regclass('public.portico_documentos') is not null
     or to_regclass('public.portico_fotos') is not null
     or to_regclass('public.portico_instalacion') is not null then
    raise exception 'Alguna de las tablas nuevas ya existe. No hice nada.';
  end if;
  if to_regprocedure('public.mi_rol()') is null
     or to_regprocedure('public.ve_categoria_o_subtipo(uuid, uuid)') is null then
    raise exception 'Faltan funciones de permisos (mi_rol / ve_categoria_o_subtipo). No hice nada.';
  end if;
  if to_regclass('public.proveedores') is null then
    raise exception 'Falta la tabla de proveedores. No hice nada.';
  end if;
end $$;

-- ----- Conteo antes (todas las tablas de public) -----
drop table if exists pg_temp.pt_conteos;
create temp table pt_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;
insert into pt_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

-- Huellas: cualquier cambio en estas tablas cancela todo.
-- (En la subcategoría del pórtico se ignoran solo su clave y "protegida".)
drop table if exists pg_temp.pt_huella;
create temp table pt_huella on commit drop as
select
  (select md5(coalesce(string_agg(to_jsonb(c)::text, '|' order by c.id), '')) from public.trabajo_categorias c)
    as categorias,
  (select md5(coalesce(string_agg(
     (case when s.categoria_id = (select id from public.trabajo_categorias where clave = 'imagen')
                and lower(btrim(s.nombre)) like 'p_rtico%'
           then to_jsonb(s) - 'clave' - 'protegida'
           else to_jsonb(s) end)::text, '|' order by s.id), '')) from public.trabajo_subtipos s) as subtipos,
  (select md5(coalesce(string_agg(to_jsonb(p)::text, '|' order by p.id), '')) from public.proveedores p)
    as proveedores;

-- ----- b. Cambios -----
-- ----- INICIO de supabase/migrations/20261218120000_portico_entrada.sql -----
-- Pórtico de entrada (Trabajos › Imagen › Pórtico de entrada). Pedido de Cristóbal (2026-12-17).
-- Sección propia (no es una "fachada especial"): ficha del pórtico, trabajos de reparación y mantención,
-- documentos (cotización, factura, boleta), fotos Antes/Después y frecuencias de mantención por tipo.
-- ADITIVA. No borra ni cambia datos de Fachadas, Lluvias, Letreros ni de otros módulos:
--   1. Subcategoría "Pórtico de entrada" de Imagen: le pone la clave interna 'portico_entrada' (y la marca
--      protegida, como Fachadas o Letreros) para que la app la reconozca. No cambia su nombre ni su lugar.
--      Si no existe, la crea al final de Imagen. Cómo estaba queda guardado en portico_instalacion, para
--      que el deshacer la deje exactamente igual (o la borre si la creó este SQL).
--   2. Tablas nuevas: portico_ficha (1 fila: datos del pórtico), portico_frecuencias (1 fila por tipo de
--      trabajo), portico_intervenciones, portico_documentos y portico_fotos.
--   3. Permisos como Fachadas: ven los mismos roles (y según la visibilidad del usuario); agregan y editan
--      Gerente General, Administrador y Asistente; borran solo Gerente General y Administrador.
-- Los archivos van a R2 en la carpeta portico/<intervencion_id>/ (igual que las fotos de Fachadas).
-- Tipos de trabajo y partes: deben calzar con TIPOS_PORTICO y PARTES_PORTICO de src/lib/portico/logica.ts.

-- 1. Subcategoría --------------------------------------------------------------

-- Solo la base la lee (sin permisos para la app): cómo estaba la subcategoría antes de este SQL.
create table public.portico_instalacion (
  id boolean primary key default true check (id),
  subtipo_id uuid not null,
  subtipo_creado boolean not null,
  clave_antes text,
  protegida_antes boolean,
  aplicado_en timestamptz not null default now()
);

comment on table public.portico_instalacion is
  'Pórtico de entrada: cómo estaba la subcategoría antes de 20261218120000 (lo usa el deshacer).';

alter table public.portico_instalacion enable row level security;
revoke all on table public.portico_instalacion from public, anon, authenticated;
grant all on table public.portico_instalacion to service_role;

do $$
declare
  n integer;
  v_categoria uuid;
  v_id uuid;
  v_clave text;
  v_protegida boolean;
begin
  if exists (select 1 from public.trabajo_subtipos where clave = 'portico_entrada') then
    raise exception 'Ya hay una subcategoría con la clave portico_entrada.';
  end if;
  select id into v_categoria from public.trabajo_categorias where clave = 'imagen';
  if v_categoria is null then
    raise exception 'No encontré la categoría Imagen (clave imagen).';
  end if;
  select count(*) into n
  from public.trabajo_subtipos s
  where s.categoria_id = v_categoria and lower(btrim(s.nombre)) like 'p_rtico%';
  if n > 1 then
    raise exception 'Hay % subcategorías de Imagen que empiezan con "Pórtico". Debe haber 1 o ninguna.', n;
  end if;
  if n = 1 then
    select s.id, s.clave, s.protegida into v_id, v_clave, v_protegida
    from public.trabajo_subtipos s
    where s.categoria_id = v_categoria and lower(btrim(s.nombre)) like 'p_rtico%';
    if v_clave is not null then
      raise exception 'La subcategoría del pórtico ya tiene otra clave interna (%).', v_clave;
    end if;
    update public.trabajo_subtipos
    set clave = 'portico_entrada', protegida = true
    where id = v_id;
    insert into public.portico_instalacion (subtipo_id, subtipo_creado, clave_antes, protegida_antes)
    values (v_id, false, v_clave, v_protegida);
  else
    insert into public.trabajo_subtipos (categoria_id, nombre, orden, clave, protegida)
    values (
      v_categoria,
      'Pórtico de entrada',
      (select coalesce(max(orden), 0) + 1 from public.trabajo_subtipos where categoria_id = v_categoria),
      'portico_entrada',
      true
    )
    returning id into v_id;
    insert into public.portico_instalacion (subtipo_id, subtipo_creado, clave_antes, protegida_antes)
    values (v_id, true, null, null);
  end if;
end $$;

-- 2. Visibilidad ---------------------------------------------------------------

-- Igual que ve_fachadas(): el Gerente General ve todo; los demás según su visibilidad del menú.
create function public.ve_portico()
returns boolean
language sql
stable
security definer
set search_path = public
set row_security = off
as $$
  select
    public.mi_rol() = 'admin'
    or exists (
      select 1
      from public.trabajo_subtipos s
      where s.clave = 'portico_entrada'
        and public.ve_categoria_o_subtipo(s.categoria_id, s.id)
    );
$$;

-- 3. Tablas --------------------------------------------------------------------

-- Un solo pórtico: una sola fila (id = true).
create table public.portico_ficha (
  id boolean primary key default true check (id),
  nombre text not null default 'Pórtico de entrada'
    check (char_length(btrim(nombre)) between 1 and 200),
  ubicacion text check (ubicacion is null or char_length(ubicacion) <= 500),
  medidas text check (medidas is null or char_length(medidas) <= 500),
  materiales text check (materiales is null or char_length(materiales) <= 2000),
  fecha_instalacion date,
  notas text check (notas is null or char_length(notas) <= 2000),
  actualizado_en timestamptz not null default now()
);

comment on table public.portico_ficha is 'Pórtico de entrada: datos del pórtico (una sola fila).';

insert into public.portico_ficha (id) values (true);

-- Cada cuántos meses se repite cada tipo de trabajo. meses null = solo cuando se necesita.
create table public.portico_frecuencias (
  tipo text primary key
    check (tipo in ('limpieza', 'pintura', 'iluminacion', 'porton', 'reparacion')),
  meses integer check (meses is null or meses between 1 and 120)
);

comment on table public.portico_frecuencias is
  'Pórtico de entrada: frecuencia de mantención (meses) por tipo de trabajo; null = cuando se necesite.';

insert into public.portico_frecuencias (tipo, meses) values
  ('limpieza', 6),
  ('pintura', 24),
  ('iluminacion', 12),
  ('porton', 6),
  ('reparacion', null);

create table public.portico_intervenciones (
  id uuid primary key default gen_random_uuid(),
  tipos text[] not null
    check (
      cardinality(tipos) between 1 and 5
      and tipos <@ array['limpieza', 'pintura', 'iluminacion', 'porton', 'reparacion']::text[]
    ),
  partes text[] not null default '{}'
    check (partes <@ array['estructura', 'letrero', 'iluminacion', 'porton', 'terminaciones', 'otro']::text[]),
  fecha_inicio date not null,
  fecha_termino date,
  estado text not null check (estado in ('programada', 'en_ejecucion', 'terminada')),
  ejecutor text not null check (ejecutor in ('maestros', 'proveedor')),
  proveedor_id uuid references public.proveedores (id) on delete restrict,
  maestros text check (maestros is null or char_length(maestros) <= 500),
  mano_obra_neto integer check (mano_obra_neto is null or mano_obra_neto >= 0),
  costo_estimado_neto integer check (costo_estimado_neto is null or costo_estimado_neto >= 0),
  descripcion text check (descripcion is null or char_length(descripcion) <= 4000),
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  constraint portico_intervenciones_fechas check (fecha_termino is null or fecha_termino >= fecha_inicio),
  -- Proveedor solo si lo hace un proveedor; maestros y mano de obra solo si lo hacen los Maestros Bodetek.
  constraint portico_intervenciones_ejecutor check (
    (ejecutor = 'proveedor' and maestros is null and mano_obra_neto is null)
    or (ejecutor = 'maestros' and proveedor_id is null)
  )
);

comment on table public.portico_intervenciones is
  'Pórtico de entrada: trabajos de reparación y mantención (programados, en curso o terminados).';

create index portico_intervenciones_inicio_idx on public.portico_intervenciones (fecha_inicio);
create index portico_intervenciones_proveedor_idx on public.portico_intervenciones (proveedor_id);

create table public.portico_documentos (
  id uuid primary key default gen_random_uuid(),
  intervencion_id uuid not null references public.portico_intervenciones (id) on delete cascade,
  tipo text not null check (tipo in ('cotizacion', 'factura', 'boleta')),
  numero text check (numero is null or char_length(numero) <= 100),
  fecha date not null,
  monto_neto integer not null check (monto_neto >= 0),
  nota text check (nota is null or char_length(nota) <= 2000),
  object_key text,
  nombre_archivo text check (nombre_archivo is null or char_length(nombre_archivo) <= 300),
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  -- El archivo tiene que estar en la carpeta de su trabajo (así borrar nunca toca archivos ajenos).
  constraint portico_documentos_carpeta check (
    object_key is null
    or (object_key like 'portico/' || intervencion_id::text || '/%' and object_key not like '%..%')
  )
);

comment on table public.portico_documentos is
  'Pórtico de entrada: cotizaciones, facturas y boletas de cada trabajo (monto neto).';

create index portico_documentos_intervencion_idx on public.portico_documentos (intervencion_id);

create table public.portico_fotos (
  id uuid primary key default gen_random_uuid(),
  intervencion_id uuid not null references public.portico_intervenciones (id) on delete cascade,
  momento text not null check (momento in ('antes', 'despues')),
  object_key text not null,
  thumbnail_key text,
  nombre_archivo text check (nombre_archivo is null or char_length(nombre_archivo) <= 300),
  orden integer not null default 0,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  constraint portico_fotos_carpeta check (
    object_key like 'portico/' || intervencion_id::text || '/%'
    and object_key not like '%..%'
    and (
      thumbnail_key is null
      or (thumbnail_key like 'portico/' || intervencion_id::text || '/%' and thumbnail_key not like '%..%')
    )
  )
);

comment on table public.portico_fotos is 'Pórtico de entrada: fotos Antes y Después de cada trabajo.';

create index portico_fotos_intervencion_idx on public.portico_fotos (intervencion_id, momento, orden);

-- 4. Permisos (como Fachadas) ----------------------------------------------------

alter table public.portico_ficha enable row level security;
alter table public.portico_frecuencias enable row level security;
alter table public.portico_intervenciones enable row level security;
alter table public.portico_documentos enable row level security;
alter table public.portico_fotos enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array[
    'portico_ficha', 'portico_frecuencias', 'portico_intervenciones', 'portico_documentos', 'portico_fotos'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'', ''socio'', ''cliente'') and public.ve_portico())',
      'Portico ver ' || t, t);
    execute format(
      'create policy %I on public.%I for update to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.ve_portico())
       with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.ve_portico())',
      'Portico editar ' || t, t);
    execute format('revoke all on table public.%I from public, anon', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;

  -- La ficha y las frecuencias ya traen sus filas: la app solo las edita.
  grant select, update on table public.portico_ficha to authenticated;
  grant select, update on table public.portico_frecuencias to authenticated;

  foreach t in array array['portico_intervenciones', 'portico_documentos', 'portico_fotos'] loop
    execute format(
      'create policy %I on public.%I for insert to authenticated
       with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.ve_portico())',
      'Portico agregar ' || t, t);
    execute format(
      'create policy %I on public.%I for delete to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'') and public.ve_portico())',
      'Portico borrar ' || t, t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
  end loop;
end $$;

revoke all on function public.ve_portico() from public, anon;
grant execute on function public.ve_portico() to authenticated;
-- ----- FIN de supabase/migrations/20261218120000_portico_entrada.sql -----

-- ----- c. Verificación -----
do $$
declare
  t text;
begin
  if (select count(*) from public.trabajo_subtipos where clave = 'portico_entrada') <> 1 then
    raise exception 'La subcategoría del pórtico no quedó con su clave. Cancelado, no cambió nada.';
  end if;
  if (select count(*) from public.portico_instalacion) <> 1 then
    raise exception 'No quedó guardado cómo estaba la subcategoría. Cancelado, no cambió nada.';
  end if;
  if (select count(*) from pg_policies where schemaname = 'public' and tablename like 'portico\_%') <> 16 then
    raise exception 'Faltan reglas de permisos en las tablas nuevas. Cancelado, no cambió nada.';
  end if;
  foreach t in array array[
    'portico_instalacion', 'portico_ficha', 'portico_frecuencias',
    'portico_intervenciones', 'portico_documentos', 'portico_fotos'
  ] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then
      raise exception 'La tabla % no quedó protegida (RLS). Cancelado, no cambió nada.', t;
    end if;
    if has_table_privilege('anon', 'public.' || t, 'SELECT') then
      raise exception 'Un usuario sin sesión podría leer %. Cancelado, no cambió nada.', t;
    end if;
  end loop;
  if has_table_privilege('authenticated', 'public.portico_instalacion', 'SELECT') then
    raise exception 'La app podría leer portico_instalacion. Cancelado, no cambió nada.';
  end if;
  if (select count(*) from public.portico_ficha) <> 1 or (select count(*) from public.portico_frecuencias) <> 5 then
    raise exception 'La ficha o las frecuencias no quedaron con sus filas iniciales. Cancelado, no cambió nada.';
  end if;
end $$;

do $$
begin
  if (select categorias from pt_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(c)::text, '|' order by c.id), '')) from public.trabajo_categorias c
  ) then
    raise exception 'Alguna categoría del menú cambió. Cancelado, no cambió nada.';
  end if;
  if (select subtipos from pt_huella) is distinct from (
    select md5(coalesce(string_agg(
      (case when s.categoria_id = (select id from public.trabajo_categorias where clave = 'imagen')
                 and lower(btrim(s.nombre)) like 'p_rtico%'
            then to_jsonb(s) - 'clave' - 'protegida'
            else to_jsonb(s) end)::text, '|' order by s.id), ''))
    from public.trabajo_subtipos s
    where s.id not in (select subtipo_id from public.portico_instalacion where subtipo_creado)
  ) then
    raise exception 'Alguna subcategoría del menú cambió (además de la clave del pórtico). Cancelado, no cambió nada.';
  end if;
  if (select proveedores from pt_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(p)::text, '|' order by p.id), '')) from public.proveedores p
  ) then
    raise exception 'Algún proveedor cambió. Cancelado, no cambió nada.';
  end if;
end $$;

-- ----- Conteo después: ninguna tabla que ya existía cambia -----
-- (Solo si este SQL creó la subcategoría, el menú tiene 1 subcategoría más.)
update pt_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint
where to_regclass('public.' || quote_ident(c.tabla)) is not null;

do $$
declare
  cambiadas text;
  creada integer := (select count(*) from public.portico_instalacion where subtipo_creado);
begin
  select string_agg(tabla || ' (' || antes || ' → ' || coalesce(despues::text, 'quitada') || ')', ', ')
  into cambiadas
  from pt_conteos
  where despues is distinct from antes + (case when tabla = 'trabajo_subtipos' then creada else 0 end);
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261218120000', 'portico_entrada', array['-- supabase/migrations/20261218120000_portico_entrada.sql']);

-- Resumen (se ve abajo al terminar).
drop table if exists pg_temp.pt_resumen;
create temp table pt_resumen on commit preserve rows as
select tabla, antes, despues,
  case when antes = despues then 'igual'
       when tabla = 'trabajo_subtipos' and despues = antes + 1 then 'subcategoría Pórtico de entrada creada'
       else 'CAMBIÓ' end as resultado
from pt_conteos
union all
select 'portico_ficha (nueva)', 0, (select count(*) from public.portico_ficha), 'nueva, 1 fila vacía'
union all
select 'portico_frecuencias (nueva)', 0, (select count(*) from public.portico_frecuencias), 'nueva, 5 tipos'
union all
select 'portico_intervenciones (nueva)', 0, (select count(*) from public.portico_intervenciones), 'nueva, vacía'
union all
select 'portico_documentos (nueva)', 0, (select count(*) from public.portico_documentos), 'nueva, vacía'
union all
select 'portico_fotos (nueva)', 0, (select count(*) from public.portico_fotos), 'nueva, vacía'
union all
select '>> subcategoría del pórtico', null, null,
  (select case when i.subtipo_creado then 'CREADA ahora: ' else 'existente, solo se le puso la clave: ' end
          || s.nombre || ' (id ' || s.id || ')'
   from public.portico_instalacion i join public.trabajo_subtipos s on s.id = i.subtipo_id);

COMMIT;

notify pgrst, 'reload schema';

select * from pt_resumen order by (tabla like '>>%') desc, tabla;
