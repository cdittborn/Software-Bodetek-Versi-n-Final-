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
