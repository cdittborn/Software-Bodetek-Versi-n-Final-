-- =============================================================================
-- JARDINES Y BANDERAS · 1. Aplicar · SQL para el editor de Supabase
-- =============================================================================
-- Qué hace (solo agrega):
--   1. Subcategorías "Jardines" y "Banderas" de Imagen: si ya existen, les pone la clave interna para que la
--      app muestre las pantallas nuevas (no cambia su nombre ni su lugar en el menú). Si no existen, las crea
--      al final de Imagen. Cómo estaban queda guardado (tabla jardines_banderas_instalacion) para poder
--      deshacerlo exacto.
--   2. Crea 12 tablas nuevas (6 por sección): los jardines o banderas, las frecuencias, los trabajos, qué
--      cubre cada trabajo, los documentos (cotizaciones, facturas y boletas) y las fotos (Antes y Después).
--   3. Jardines parte con las 2 franjas de "Área verde" del frente (J-01 y J-02). Banderas parte vacía.
--   4. Permisos como el Pórtico: agregan y editan Gerente General, Administrador y Asistente; trabajos,
--      documentos y fotos los borran solo Gerente General y Administrador.
-- Qué NO hace: no cambia ningún dato existente. No toca el Pórtico, Fachadas, Lluvias, Letreros ni otros módulos.
-- Cómo funciona: revisa → cuenta y toma huellas → aplica → verifica (nada más cambió) → vuelve a contar.
-- Se puede aplicar antes o después de publicar la app nueva.
-- Para deshacer: deshacer-1-jardines-banderas-SOLO-EMERGENCIA.sql
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ----- a. Revisiones previas -----
do $$
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261219120000') then
    raise exception '20261219120000 ya está aplicada. No hice nada.';
  end if;
  if to_regclass('public.jardines_banderas_instalacion') is not null
     or to_regclass('public.jardines_elementos') is not null
     or to_regclass('public.jardines_frecuencias') is not null
     or to_regclass('public.jardines_intervenciones') is not null
     or to_regclass('public.jardines_intervencion_elementos') is not null
     or to_regclass('public.jardines_documentos') is not null
     or to_regclass('public.jardines_fotos') is not null
     or to_regclass('public.banderas_elementos') is not null
     or to_regclass('public.banderas_frecuencias') is not null
     or to_regclass('public.banderas_intervenciones') is not null
     or to_regclass('public.banderas_intervencion_elementos') is not null
     or to_regclass('public.banderas_documentos') is not null
     or to_regclass('public.banderas_fotos') is not null then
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
drop table if exists pg_temp.jb_conteos;
create temp table jb_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;
insert into jb_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

-- Huellas: cualquier cambio en estas tablas cancela todo.
-- (En las subcategorías de Jardines y Banderas se ignoran solo su clave y "protegida".)
drop table if exists pg_temp.jb_huella;
create temp table jb_huella on commit drop as
select
  (select md5(coalesce(string_agg(to_jsonb(c)::text, '|' order by c.id), '')) from public.trabajo_categorias c)
    as categorias,
  (select md5(coalesce(string_agg(
     (case when s.categoria_id = (select id from public.trabajo_categorias where clave = 'imagen')
                and (lower(btrim(s.nombre)) like 'jard_n%' or lower(btrim(s.nombre)) like 'bandera%')
           then to_jsonb(s) - 'clave' - 'protegida'
           else to_jsonb(s) end)::text, '|' order by s.id), '')) from public.trabajo_subtipos s) as subtipos,
  (select md5(coalesce(string_agg(to_jsonb(p)::text, '|' order by p.id), '')) from public.proveedores p)
    as proveedores;

-- ----- b. Cambios -----
-- ----- INICIO de supabase/migrations/20261219120000_jardines_banderas.sql -----
-- Jardines y Banderas (Trabajos › Imagen). Pedido de Cristóbal (2026-12-19).
-- Dos secciones nuevas que funcionan como el Pórtico de entrada (trabajos de mantención, documentos con monto
-- neto, fotos Antes/Después, una frecuencia por tipo de trabajo, calendario y costos), pero con VARIOS jardines
-- o banderas. Un trabajo puede cubrir varios; su costo se reparte en partes iguales (eso lo hace la app).
-- ADITIVA. No borra ni cambia datos del Pórtico, Fachadas, Lluvias, Letreros ni de otros módulos:
--   1. Subcategorías "Jardines" y "Banderas" de Imagen: si ya existen, les pone la clave interna (jardines /
--      banderas) y la marca protegida; si no, las crea al final de Imagen. No cambia su nombre ni su lugar.
--      Cómo estaban queda guardado en jardines_banderas_instalacion, para que el deshacer deje el menú
--      exactamente igual (o las borre si las creó este SQL).
--   2. Por sección, tablas nuevas: <seccion>_elementos (cada jardín o bandera), <seccion>_frecuencias,
--      <seccion>_intervenciones, <seccion>_intervencion_elementos (qué cubre cada trabajo),
--      <seccion>_documentos y <seccion>_fotos.
--   3. Jardines parte con las 2 franjas de "Área verde" del frente (J-01 y J-02) marcadas en el plano.
--      Banderas parte vacía.
--   4. Permisos como el Pórtico (ver arriba de cada bloque de permisos).
-- Los archivos van a R2 en jardines/<intervencion_id>/ y banderas/<intervencion_id>/.
-- Tipos de trabajo y frecuencias: salen de src/lib/secciones-imagen/config.ts
-- (lo genera scripts/generar-jardines-banderas-sql.ts; no editar a mano).

-- 0. Cómo estaba el menú ---------------------------------------------------------

-- Solo la base la lee (sin permisos para la app): cómo estaban las subcategorías antes de este SQL.
create table public.jardines_banderas_instalacion (
  seccion text primary key check (seccion in ('jardines', 'banderas')),
  subtipo_id uuid not null,
  subtipo_creado boolean not null,
  clave_antes text,
  protegida_antes boolean,
  aplicado_en timestamptz not null default now()
);

comment on table public.jardines_banderas_instalacion is
  'Jardines y Banderas: cómo estaban las subcategorías antes de 20261219120000 (lo usa el deshacer).';

alter table public.jardines_banderas_instalacion enable row level security;
revoke all on table public.jardines_banderas_instalacion from public, anon, authenticated;
grant all on table public.jardines_banderas_instalacion to service_role;

-- 1. JARDINES ------------------------------------------------------------------

-- 1a. Subcategoría "Jardines" de Imagen: si ya existe una, le pone la clave; si no, la crea al final de Imagen.
do $$
declare
  n integer;
  v_categoria uuid;
  v_id uuid;
  v_clave text;
  v_protegida boolean;
begin
  if exists (select 1 from public.trabajo_subtipos where clave = 'jardines') then
    raise exception 'Ya hay una subcategoría con la clave jardines.';
  end if;
  select id into v_categoria from public.trabajo_categorias where clave = 'imagen';
  if v_categoria is null then
    raise exception 'No encontré la categoría Imagen (clave imagen).';
  end if;
  select count(*) into n
  from public.trabajo_subtipos s
  where s.categoria_id = v_categoria and lower(btrim(s.nombre)) like 'jard_n%';
  if n > 1 then
    raise exception 'Hay % subcategorías de Imagen que empiezan con "Jardín". Debe haber 1 o ninguna.', n;
  end if;
  if n = 1 then
    select s.id, s.clave, s.protegida into v_id, v_clave, v_protegida
    from public.trabajo_subtipos s
    where s.categoria_id = v_categoria and lower(btrim(s.nombre)) like 'jard_n%';
    if v_clave is not null then
      raise exception 'La subcategoría de jardines ya tiene otra clave interna (%).', v_clave;
    end if;
    update public.trabajo_subtipos
    set clave = 'jardines', protegida = true
    where id = v_id;
    insert into public.jardines_banderas_instalacion (seccion, subtipo_id, subtipo_creado, clave_antes, protegida_antes)
    values ('jardines', v_id, false, v_clave, v_protegida);
  else
    insert into public.trabajo_subtipos (categoria_id, nombre, orden, clave, protegida)
    values (
      v_categoria,
      'Jardines',
      (select coalesce(max(orden), 0) + 1 from public.trabajo_subtipos where categoria_id = v_categoria),
      'jardines',
      true
    )
    returning id into v_id;
    insert into public.jardines_banderas_instalacion (seccion, subtipo_id, subtipo_creado, clave_antes, protegida_antes)
    values ('jardines', v_id, true, null, null);
  end if;
end $$;

-- 1b. Visibilidad: igual que ve_portico(). El Gerente General ve todo; los demás según su visibilidad del menú.
create function public.ve_jardines()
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
      where s.clave = 'jardines'
        and public.ve_categoria_o_subtipo(s.categoria_id, s.id)
    );
$$;

-- 1c. Tablas.

-- Cada jardín.
create table public.jardines_elementos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (char_length(btrim(codigo)) between 1 and 20),
  nombre text not null check (char_length(btrim(nombre)) between 1 and 200),
  ubicacion text check (ubicacion is null or char_length(ubicacion) <= 500),
  superficie_m2 numeric(10, 1) check (superficie_m2 is null or superficie_m2 > 0),
  vegetacion text check (vegetacion is null or char_length(vegetacion) <= 300),
  riego_automatico boolean,
  -- Dónde está en el plano del centro (rectángulo en coordenadas del plano 1594 × 945). Vacío = sin marcar.
  plano_x numeric(6, 1),
  plano_y numeric(6, 1),
  plano_ancho numeric(6, 1),
  plano_alto numeric(6, 1),
  notas text check (notas is null or char_length(notas) <= 2000),
  orden integer not null default 0,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  actualizado_en timestamptz not null default now(),
  constraint jardines_elementos_plano check (
    (plano_x is null and plano_y is null and plano_ancho is null and plano_alto is null)
    or (
      plano_x >= 0 and plano_y >= 0 and plano_ancho >= 8 and plano_alto >= 8
      and plano_x + plano_ancho <= 1594 and plano_y + plano_alto <= 945
    )
  )
);

comment on table public.jardines_elementos is 'Jardines: cada jardín (Trabajos › Imagen › Jardines).';

-- Las 2 franjas de "Área verde" del frente de Pérez Zujovic (plano de abril 2025). Pablo puede moverlas,
-- renombrarlas, borrarlas o agregar más desde la pantalla.
insert into public.jardines_elementos (codigo, nombre, ubicacion, plano_x, plano_y, plano_ancho, plano_alto, orden) values
  ('J-01', 'Área verde frente (lado Víctor Jara)', 'Frente a Av. Pérez Zujovic, lado calle Víctor Jara', 74, 815, 760, 34, 1),
  ('J-02', 'Área verde frente (lado Huasco)', 'Frente a Av. Pérez Zujovic, lado calle Huasco', 960, 815, 524, 34, 2);

-- Cada cuántos meses se repite cada tipo de trabajo (una sola frecuencia para toda la sección).
-- meses null = solo cuando se necesita.
create table public.jardines_frecuencias (
  tipo text primary key
    check (tipo in ('riego', 'limpieza', 'poda', 'fertilizacion', 'plagas', 'reposicion', 'reparacion')),
  meses integer check (meses is null or meses between 1 and 120)
);

comment on table public.jardines_frecuencias is
  'Jardines: frecuencia de mantención (meses) por tipo de trabajo; null = cuando se necesite.';

insert into public.jardines_frecuencias (tipo, meses) values
  ('riego', 1),
  ('limpieza', 1),
  ('poda', 3),
  ('fertilizacion', 6),
  ('plagas', 6),
  ('reposicion', null),
  ('reparacion', null);

create table public.jardines_intervenciones (
  id uuid primary key default gen_random_uuid(),
  tipos text[] not null
    check (
      cardinality(tipos) between 1 and 7
      and tipos <@ array['riego', 'limpieza', 'poda', 'fertilizacion', 'plagas', 'reposicion', 'reparacion']::text[]
    ),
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
  constraint jardines_intervenciones_fechas check (fecha_termino is null or fecha_termino >= fecha_inicio),
  -- Proveedor solo si lo hace un proveedor; maestros y mano de obra solo si lo hacen los Maestros Bodetek.
  constraint jardines_intervenciones_ejecutor check (
    (ejecutor = 'proveedor' and maestros is null and mano_obra_neto is null)
    or (ejecutor = 'maestros' and proveedor_id is null)
  )
);

comment on table public.jardines_intervenciones is 'Jardines: trabajos de mantención (programados, en curso o terminados).';

create index jardines_intervenciones_inicio_idx on public.jardines_intervenciones (fecha_inicio);
create index jardines_intervenciones_proveedor_idx on public.jardines_intervenciones (proveedor_id);

-- Qué jardines cubre cada trabajo (uno o varios; el costo se reparte en partes iguales).
-- Un jardín con trabajos no se puede borrar (on delete restrict).
create table public.jardines_intervencion_elementos (
  intervencion_id uuid not null references public.jardines_intervenciones (id) on delete cascade,
  elemento_id uuid not null references public.jardines_elementos (id) on delete restrict,
  primary key (intervencion_id, elemento_id)
);

comment on table public.jardines_intervencion_elementos is 'Jardines: qué jardines cubre cada trabajo.';

create index jardines_intervencion_elementos_elemento_idx on public.jardines_intervencion_elementos (elemento_id);

create table public.jardines_documentos (
  id uuid primary key default gen_random_uuid(),
  intervencion_id uuid not null references public.jardines_intervenciones (id) on delete cascade,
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
  constraint jardines_documentos_carpeta check (
    object_key is null
    or (object_key like 'jardines/' || intervencion_id::text || '/%' and object_key not like '%..%')
  )
);

comment on table public.jardines_documentos is 'Jardines: cotizaciones, facturas y boletas de cada trabajo (monto neto).';

create index jardines_documentos_intervencion_idx on public.jardines_documentos (intervencion_id);

create table public.jardines_fotos (
  id uuid primary key default gen_random_uuid(),
  intervencion_id uuid not null references public.jardines_intervenciones (id) on delete cascade,
  momento text not null check (momento in ('antes', 'despues')),
  object_key text not null,
  thumbnail_key text,
  nombre_archivo text check (nombre_archivo is null or char_length(nombre_archivo) <= 300),
  orden integer not null default 0,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  constraint jardines_fotos_carpeta check (
    object_key like 'jardines/' || intervencion_id::text || '/%'
    and object_key not like '%..%'
    and (
      thumbnail_key is null
      or (thumbnail_key like 'jardines/' || intervencion_id::text || '/%' and thumbnail_key not like '%..%')
    )
  )
);

comment on table public.jardines_fotos is 'Jardines: fotos Antes y Después de cada trabajo.';

create index jardines_fotos_intervencion_idx on public.jardines_fotos (intervencion_id, momento, orden);

-- 1d. Permisos (como el Pórtico): ven los mismos roles (según su visibilidad del menú); agregan y editan
--     Gerente General, Administrador y Asistente; los trabajos, documentos y fotos los borran solo
--     Gerente General y Administrador. Los jardines los agregan, mueven, renombran y borran quienes editan
--     (solo se puede borrar un jardín sin trabajos).
do $$
declare
  t text;
begin
  foreach t in array array[
    'jardines_elementos', 'jardines_frecuencias', 'jardines_intervenciones', 'jardines_intervencion_elementos', 'jardines_documentos', 'jardines_fotos'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'', ''socio'', ''cliente'') and public.ve_jardines())',
      'Jardines ver ' || t, t);
    execute format('revoke all on table public.%I from public, anon', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;

  foreach t in array array['jardines_elementos', 'jardines_frecuencias', 'jardines_intervenciones', 'jardines_documentos', 'jardines_fotos'] loop
    execute format(
      'create policy %I on public.%I for update to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.ve_jardines())
       with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.ve_jardines())',
      'Jardines editar ' || t, t);
  end loop;

  foreach t in array array['jardines_elementos', 'jardines_intervenciones', 'jardines_intervencion_elementos', 'jardines_documentos', 'jardines_fotos'] loop
    execute format(
      'create policy %I on public.%I for insert to authenticated
       with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.ve_jardines())',
      'Jardines agregar ' || t, t);
  end loop;

  -- Borran quienes editan: los jardines (sin trabajos) y qué jardines cubre un trabajo (al editarlo).
  foreach t in array array['jardines_elementos', 'jardines_intervencion_elementos'] loop
    execute format(
      'create policy %I on public.%I for delete to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.ve_jardines())',
      'Jardines quitar ' || t, t);
  end loop;

  -- Trabajos, documentos y fotos: borran solo Gerente General y Administrador.
  foreach t in array array['jardines_intervenciones', 'jardines_documentos', 'jardines_fotos'] loop
    execute format(
      'create policy %I on public.%I for delete to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'') and public.ve_jardines())',
      'Jardines borrar ' || t, t);
  end loop;
end $$;

-- Las frecuencias ya traen sus filas: la app solo las edita. El enlace no se edita: se agrega o se quita.
grant select, update on table public.jardines_frecuencias to authenticated;
grant select, insert, delete on table public.jardines_intervencion_elementos to authenticated;
grant select, insert, update, delete on table public.jardines_elementos to authenticated;
grant select, insert, update, delete on table public.jardines_intervenciones to authenticated;
grant select, insert, update, delete on table public.jardines_documentos to authenticated;
grant select, insert, update, delete on table public.jardines_fotos to authenticated;

revoke all on function public.ve_jardines() from public, anon;
grant execute on function public.ve_jardines() to authenticated;

-- 2. BANDERAS ------------------------------------------------------------------

-- 2a. Subcategoría "Banderas" de Imagen: si ya existe una, le pone la clave; si no, la crea al final de Imagen.
do $$
declare
  n integer;
  v_categoria uuid;
  v_id uuid;
  v_clave text;
  v_protegida boolean;
begin
  if exists (select 1 from public.trabajo_subtipos where clave = 'banderas') then
    raise exception 'Ya hay una subcategoría con la clave banderas.';
  end if;
  select id into v_categoria from public.trabajo_categorias where clave = 'imagen';
  if v_categoria is null then
    raise exception 'No encontré la categoría Imagen (clave imagen).';
  end if;
  select count(*) into n
  from public.trabajo_subtipos s
  where s.categoria_id = v_categoria and lower(btrim(s.nombre)) like 'bandera%';
  if n > 1 then
    raise exception 'Hay % subcategorías de Imagen que empiezan con "Bandera". Debe haber 1 o ninguna.', n;
  end if;
  if n = 1 then
    select s.id, s.clave, s.protegida into v_id, v_clave, v_protegida
    from public.trabajo_subtipos s
    where s.categoria_id = v_categoria and lower(btrim(s.nombre)) like 'bandera%';
    if v_clave is not null then
      raise exception 'La subcategoría de banderas ya tiene otra clave interna (%).', v_clave;
    end if;
    update public.trabajo_subtipos
    set clave = 'banderas', protegida = true
    where id = v_id;
    insert into public.jardines_banderas_instalacion (seccion, subtipo_id, subtipo_creado, clave_antes, protegida_antes)
    values ('banderas', v_id, false, v_clave, v_protegida);
  else
    insert into public.trabajo_subtipos (categoria_id, nombre, orden, clave, protegida)
    values (
      v_categoria,
      'Banderas',
      (select coalesce(max(orden), 0) + 1 from public.trabajo_subtipos where categoria_id = v_categoria),
      'banderas',
      true
    )
    returning id into v_id;
    insert into public.jardines_banderas_instalacion (seccion, subtipo_id, subtipo_creado, clave_antes, protegida_antes)
    values ('banderas', v_id, true, null, null);
  end if;
end $$;

-- 2b. Visibilidad: igual que ve_portico(). El Gerente General ve todo; los demás según su visibilidad del menú.
create function public.ve_banderas()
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
      where s.clave = 'banderas'
        and public.ve_categoria_o_subtipo(s.categoria_id, s.id)
    );
$$;

-- 2c. Tablas.

-- Cada bandera.
create table public.banderas_elementos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (char_length(btrim(codigo)) between 1 and 20),
  nombre text not null check (char_length(btrim(nombre)) between 1 and 200),
  ubicacion text check (ubicacion is null or char_length(ubicacion) <= 500),
  medidas text check (medidas is null or char_length(medidas) <= 200),
  mastil text check (mastil is null or char_length(mastil) <= 300),
  -- Las retiradas no piden mantención.
  activa boolean not null default true,
  notas text check (notas is null or char_length(notas) <= 2000),
  orden integer not null default 0,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  actualizado_en timestamptz not null default now()
);

comment on table public.banderas_elementos is 'Banderas: cada bandera (Trabajos › Imagen › Banderas).';

-- Sin banderas: Pablo las agrega desde la pantalla.

-- Cada cuántos meses se repite cada tipo de trabajo (una sola frecuencia para toda la sección).
-- meses null = solo cuando se necesita.
create table public.banderas_frecuencias (
  tipo text primary key
    check (tipo in ('cambio', 'izado', 'mastil', 'reparacion')),
  meses integer check (meses is null or meses between 1 and 120)
);

comment on table public.banderas_frecuencias is
  'Banderas: frecuencia de mantención (meses) por tipo de trabajo; null = cuando se necesite.';

insert into public.banderas_frecuencias (tipo, meses) values
  ('cambio', 6),
  ('izado', 6),
  ('mastil', 12),
  ('reparacion', null);

create table public.banderas_intervenciones (
  id uuid primary key default gen_random_uuid(),
  tipos text[] not null
    check (
      cardinality(tipos) between 1 and 4
      and tipos <@ array['cambio', 'izado', 'mastil', 'reparacion']::text[]
    ),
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
  constraint banderas_intervenciones_fechas check (fecha_termino is null or fecha_termino >= fecha_inicio),
  -- Proveedor solo si lo hace un proveedor; maestros y mano de obra solo si lo hacen los Maestros Bodetek.
  constraint banderas_intervenciones_ejecutor check (
    (ejecutor = 'proveedor' and maestros is null and mano_obra_neto is null)
    or (ejecutor = 'maestros' and proveedor_id is null)
  )
);

comment on table public.banderas_intervenciones is 'Banderas: trabajos de mantención (programados, en curso o terminados).';

create index banderas_intervenciones_inicio_idx on public.banderas_intervenciones (fecha_inicio);
create index banderas_intervenciones_proveedor_idx on public.banderas_intervenciones (proveedor_id);

-- Qué banderas cubre cada trabajo (uno o varios; el costo se reparte en partes iguales).
-- Un bandera con trabajos no se puede borrar (on delete restrict).
create table public.banderas_intervencion_elementos (
  intervencion_id uuid not null references public.banderas_intervenciones (id) on delete cascade,
  elemento_id uuid not null references public.banderas_elementos (id) on delete restrict,
  primary key (intervencion_id, elemento_id)
);

comment on table public.banderas_intervencion_elementos is 'Banderas: qué banderas cubre cada trabajo.';

create index banderas_intervencion_elementos_elemento_idx on public.banderas_intervencion_elementos (elemento_id);

create table public.banderas_documentos (
  id uuid primary key default gen_random_uuid(),
  intervencion_id uuid not null references public.banderas_intervenciones (id) on delete cascade,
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
  constraint banderas_documentos_carpeta check (
    object_key is null
    or (object_key like 'banderas/' || intervencion_id::text || '/%' and object_key not like '%..%')
  )
);

comment on table public.banderas_documentos is 'Banderas: cotizaciones, facturas y boletas de cada trabajo (monto neto).';

create index banderas_documentos_intervencion_idx on public.banderas_documentos (intervencion_id);

create table public.banderas_fotos (
  id uuid primary key default gen_random_uuid(),
  intervencion_id uuid not null references public.banderas_intervenciones (id) on delete cascade,
  momento text not null check (momento in ('antes', 'despues')),
  object_key text not null,
  thumbnail_key text,
  nombre_archivo text check (nombre_archivo is null or char_length(nombre_archivo) <= 300),
  orden integer not null default 0,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  constraint banderas_fotos_carpeta check (
    object_key like 'banderas/' || intervencion_id::text || '/%'
    and object_key not like '%..%'
    and (
      thumbnail_key is null
      or (thumbnail_key like 'banderas/' || intervencion_id::text || '/%' and thumbnail_key not like '%..%')
    )
  )
);

comment on table public.banderas_fotos is 'Banderas: fotos Antes y Después de cada trabajo.';

create index banderas_fotos_intervencion_idx on public.banderas_fotos (intervencion_id, momento, orden);

-- 2d. Permisos (como el Pórtico): ven los mismos roles (según su visibilidad del menú); agregan y editan
--     Gerente General, Administrador y Asistente; los trabajos, documentos y fotos los borran solo
--     Gerente General y Administrador. Los banderas los agregan, mueven, renombran y borran quienes editan
--     (solo se puede borrar un bandera sin trabajos).
do $$
declare
  t text;
begin
  foreach t in array array[
    'banderas_elementos', 'banderas_frecuencias', 'banderas_intervenciones', 'banderas_intervencion_elementos', 'banderas_documentos', 'banderas_fotos'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'', ''socio'', ''cliente'') and public.ve_banderas())',
      'Banderas ver ' || t, t);
    execute format('revoke all on table public.%I from public, anon', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;

  foreach t in array array['banderas_elementos', 'banderas_frecuencias', 'banderas_intervenciones', 'banderas_documentos', 'banderas_fotos'] loop
    execute format(
      'create policy %I on public.%I for update to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.ve_banderas())
       with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.ve_banderas())',
      'Banderas editar ' || t, t);
  end loop;

  foreach t in array array['banderas_elementos', 'banderas_intervenciones', 'banderas_intervencion_elementos', 'banderas_documentos', 'banderas_fotos'] loop
    execute format(
      'create policy %I on public.%I for insert to authenticated
       with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.ve_banderas())',
      'Banderas agregar ' || t, t);
  end loop;

  -- Borran quienes editan: los banderas (sin trabajos) y qué banderas cubre un trabajo (al editarlo).
  foreach t in array array['banderas_elementos', 'banderas_intervencion_elementos'] loop
    execute format(
      'create policy %I on public.%I for delete to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.ve_banderas())',
      'Banderas quitar ' || t, t);
  end loop;

  -- Trabajos, documentos y fotos: borran solo Gerente General y Administrador.
  foreach t in array array['banderas_intervenciones', 'banderas_documentos', 'banderas_fotos'] loop
    execute format(
      'create policy %I on public.%I for delete to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'') and public.ve_banderas())',
      'Banderas borrar ' || t, t);
  end loop;
end $$;

-- Las frecuencias ya traen sus filas: la app solo las edita. El enlace no se edita: se agrega o se quita.
grant select, update on table public.banderas_frecuencias to authenticated;
grant select, insert, delete on table public.banderas_intervencion_elementos to authenticated;
grant select, insert, update, delete on table public.banderas_elementos to authenticated;
grant select, insert, update, delete on table public.banderas_intervenciones to authenticated;
grant select, insert, update, delete on table public.banderas_documentos to authenticated;
grant select, insert, update, delete on table public.banderas_fotos to authenticated;

revoke all on function public.ve_banderas() from public, anon;
grant execute on function public.ve_banderas() to authenticated;
-- ----- FIN de supabase/migrations/20261219120000_jardines_banderas.sql -----

-- ----- c. Verificación -----
do $$
declare
  t text;
begin
  if (select count(*) from public.trabajo_subtipos where clave in ('jardines', 'banderas')) <> 2 then
    raise exception 'Las subcategorías no quedaron con su clave. Cancelado, no cambió nada.';
  end if;
  if (select count(*) from public.jardines_banderas_instalacion) <> 2 then
    raise exception 'No quedó guardado cómo estaban las subcategorías. Cancelado, no cambió nada.';
  end if;
  if (select count(*) from pg_policies where schemaname = 'public'
        and (tablename like 'jardines\_%' or tablename like 'banderas\_%')) <> 42 then
    raise exception 'Faltan reglas de permisos en las tablas nuevas. Cancelado, no cambió nada.';
  end if;
  foreach t in array array['jardines_banderas_instalacion', 'jardines_elementos', 'jardines_frecuencias', 'jardines_intervenciones', 'jardines_intervencion_elementos', 'jardines_documentos', 'jardines_fotos', 'banderas_elementos', 'banderas_frecuencias', 'banderas_intervenciones', 'banderas_intervencion_elementos', 'banderas_documentos', 'banderas_fotos'] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then
      raise exception 'La tabla % no quedó protegida (RLS). Cancelado, no cambió nada.', t;
    end if;
    if has_table_privilege('anon', 'public.' || t, 'SELECT') then
      raise exception 'Un usuario sin sesión podría leer %. Cancelado, no cambió nada.', t;
    end if;
  end loop;
  if has_table_privilege('authenticated', 'public.jardines_banderas_instalacion', 'SELECT') then
    raise exception 'La app podría leer jardines_banderas_instalacion. Cancelado, no cambió nada.';
  end if;
  if (select count(*) from public.jardines_elementos) <> 2
     or (select count(*) from public.banderas_elementos) <> 0
     or (select count(*) from public.jardines_frecuencias) <> 7
     or (select count(*) from public.banderas_frecuencias) <> 4 then
    raise exception 'Los jardines iniciales o las frecuencias no quedaron como se esperaba. Cancelado, no cambió nada.';
  end if;
end $$;

do $$
begin
  if (select categorias from jb_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(c)::text, '|' order by c.id), '')) from public.trabajo_categorias c
  ) then
    raise exception 'Alguna categoría del menú cambió. Cancelado, no cambió nada.';
  end if;
  if (select subtipos from jb_huella) is distinct from (
    select md5(coalesce(string_agg(
     (case when s.categoria_id = (select id from public.trabajo_categorias where clave = 'imagen')
                and (lower(btrim(s.nombre)) like 'jard_n%' or lower(btrim(s.nombre)) like 'bandera%')
           then to_jsonb(s) - 'clave' - 'protegida'
           else to_jsonb(s) end)::text, '|' order by s.id), ''))
    from public.trabajo_subtipos s
    where s.id not in (select subtipo_id from public.jardines_banderas_instalacion where subtipo_creado)
  ) then
    raise exception 'Alguna subcategoría del menú cambió (además de las claves de Jardines y Banderas). Cancelado, no cambió nada.';
  end if;
  if (select proveedores from jb_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(p)::text, '|' order by p.id), '')) from public.proveedores p
  ) then
    raise exception 'Algún proveedor cambió. Cancelado, no cambió nada.';
  end if;
end $$;

-- ----- Conteo después: ninguna tabla que ya existía cambia -----
-- (Solo si este SQL creó subcategorías, el menú tiene 1 o 2 subcategorías más.)
update jb_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint
where to_regclass('public.' || quote_ident(c.tabla)) is not null;

do $$
declare
  cambiadas text;
  creadas integer := (select count(*) from public.jardines_banderas_instalacion where subtipo_creado);
begin
  select string_agg(tabla || ' (' || antes || ' → ' || coalesce(despues::text, 'quitada') || ')', ', ')
  into cambiadas
  from jb_conteos
  where despues is distinct from antes + (case when tabla = 'trabajo_subtipos' then creadas else 0 end);
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261219120000', 'jardines_banderas', array['-- supabase/migrations/20261219120000_jardines_banderas.sql']);

-- Resumen (se ve abajo al terminar).
drop table if exists pg_temp.jb_resumen;
create temp table jb_resumen on commit preserve rows as
select tabla, antes, despues,
  case when antes = despues then 'igual'
       when tabla = 'trabajo_subtipos' and despues > antes then 'subcategoría(s) creada(s): ' || (despues - antes)
       else 'CAMBIÓ' end as resultado
from jb_conteos
union all
select 'jardines_elementos (nueva)', 0, (select count(*) from public.jardines_elementos), 'nueva, 2 jardines del frente'
union all
select 'jardines_frecuencias (nueva)', 0, (select count(*) from public.jardines_frecuencias), 'nueva, 7 tipos'
union all
select 'banderas_elementos (nueva)', 0, (select count(*) from public.banderas_elementos), 'nueva, vacía'
union all
select 'banderas_frecuencias (nueva)', 0, (select count(*) from public.banderas_frecuencias), 'nueva, 4 tipos'
union all
select '>> subcategoría ' || i.seccion, null, null,
  (case when i.subtipo_creado then 'CREADA ahora: ' else 'existente, solo se le puso la clave: ' end)
    || s.nombre || ' (id ' || s.id || ')'
from public.jardines_banderas_instalacion i join public.trabajo_subtipos s on s.id = i.subtipo_id;

COMMIT;

notify pgrst, 'reload schema';

select * from jb_resumen order by (tabla like '>>%') desc, tabla;
