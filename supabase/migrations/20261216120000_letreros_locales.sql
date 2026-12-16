-- Letreros de locales (Trabajos › Imagen › Letreros de locales). Pedido de Cristóbal (2026-12-16).
-- Catastro fotográfico: cada local y bodega del módulo Recintos tiene 2 letreros (marca y número) y cada
-- letrero tiene un registro "Antes" y uno "Después", con sus fotos (4 bloques por recinto).
-- ADITIVA. No borra ni cambia datos de Recintos, Fachadas, Lluvias ni de otros módulos:
--   1. Pone la clave interna 'letreros_locales' al subtipo "Letreros de locales" de Imagen (como Fachadas,
--      Lluvias o Patentes), para que la app lo reconozca. No cambia su nombre ni su lugar en el menú.
--   2. letrero_registros (tabla nueva): un bloque = recinto + letrero (marca | numero) + etapa (antes | despues).
--      Fecha de registro y quién registró las pone la base al guardar (no se pueden cambiar).
--   3. letrero_fotos (tabla nueva): fotos de cada bloque con su tipo (frontis | letrero | detalle).
--   4. Reglas en la base: mínimo letreros_min_fotos() fotos por bloque (5), al menos 1 de frontis y 1 del
--      letrero; "Después" solo si existe "Antes"; "Antes" no se borra mientras exista su "Después".
--   5. Permisos como Fachadas: ven los mismos roles (y según la visibilidad del usuario); suben y editan
--      Gerente General, Administrador y Asistente; borran solo Gerente General y Administrador.
-- Los archivos van a R2 en la carpeta letreros/<recinto_id>/ (igual que las fotos de Fachadas).

-- 1. Clave interna del subtipo ------------------------------------------------
do $$
declare
  n integer;
begin
  if exists (select 1 from public.trabajo_subtipos where clave = 'letreros_locales') then
    raise exception 'Ya hay un subtipo con la clave letreros_locales.';
  end if;
  update public.trabajo_subtipos s
  set clave = 'letreros_locales', protegida = true
  where s.clave is null
    and lower(btrim(s.nombre)) = 'letreros de locales'
    and s.categoria_id in (select c.id from public.trabajo_categorias c where c.clave = 'imagen');
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'Esperaba 1 subtipo "Letreros de locales" en Imagen y encontré %.', n;
  end if;
end $$;

-- 2. Parámetro y visibilidad --------------------------------------------------

-- Mínimo de fotos por bloque. Debe calzar con MIN_FOTOS_POR_BLOQUE de src/lib/letreros/reglas.ts.
create function public.letreros_min_fotos()
returns integer
language sql
immutable
as $$
  select 5;
$$;

-- Igual que ve_fachadas(): el Gerente General ve todo; los demás según su visibilidad del menú.
create function public.ve_letreros()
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
      where s.clave = 'letreros_locales'
        and public.ve_categoria_o_subtipo(s.categoria_id, s.id)
    );
$$;

-- 3. Tablas ------------------------------------------------------------------

create table public.letrero_registros (
  id uuid primary key default gen_random_uuid(),
  recinto_id uuid not null references public.recintos (id) on delete cascade,
  letrero text not null check (letrero in ('marca', 'numero')),
  etapa text not null check (etapa in ('antes', 'despues')),
  fecha_foto date not null,
  fecha_registro timestamptz not null default now(),
  registrado_por uuid references auth.users (id) on delete set null,
  sin_letrero_existente boolean not null default false,
  observaciones text,
  constraint letrero_registros_unico unique (recinto_id, letrero, etapa),
  constraint letrero_registros_sin_letrero_solo_numero_antes
    check (not sin_letrero_existente or (letrero = 'numero' and etapa = 'antes')),
  constraint letrero_registros_observaciones_largo
    check (observaciones is null or char_length(observaciones) <= 2000)
);

comment on table public.letrero_registros is
  'Letreros de locales: un bloque de fotos por recinto, letrero (marca|numero) y etapa (antes|despues).';

create table public.letrero_fotos (
  id uuid primary key default gen_random_uuid(),
  registro_id uuid not null references public.letrero_registros (id) on delete cascade,
  object_key text not null,
  thumbnail_key text,
  nombre_archivo text,
  tipo text not null check (tipo in ('frontis', 'letrero', 'detalle')),
  es_principal boolean not null default false,
  orden integer not null default 0,
  exif_fecha timestamp,
  subida_en timestamptz not null default now(),
  subida_por uuid references auth.users (id) on delete set null
);

comment on table public.letrero_fotos is
  'Letreros de locales: fotos de cada bloque (frontis completo, letrero en detalle u otro detalle).';

create index letrero_fotos_registro_idx on public.letrero_fotos (registro_id, orden);
create unique index letrero_fotos_una_principal on public.letrero_fotos (registro_id) where es_principal;

-- 4. Reglas -------------------------------------------------------------------

-- Revisa un bloque guardado: mínimo de fotos, 1 de frontis y 1 del letrero. Si el bloque ya no existe, nada.
create function public.letrero_validar_registro(p_registro_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = public
set row_security = off
as $$
declare
  total integer;
  frontis integer;
  letrero integer;
  minimo integer := public.letreros_min_fotos();
begin
  if not exists (select 1 from public.letrero_registros where id = p_registro_id) then
    return;
  end if;
  select count(*),
         count(*) filter (where tipo = 'frontis'),
         count(*) filter (where tipo = 'letrero')
  into total, frontis, letrero
  from public.letrero_fotos
  where registro_id = p_registro_id;
  if total < minimo then
    raise exception 'Cada registro necesita al menos % fotos (quedaría con %).', minimo, total
      using errcode = 'check_violation';
  end if;
  if frontis = 0 then
    raise exception 'Cada registro necesita al menos 1 foto del frontis completo.'
      using errcode = 'check_violation';
  end if;
  if letrero = 0 then
    raise exception 'Cada registro necesita al menos 1 foto específica del letrero.'
      using errcode = 'check_violation';
  end if;
end;
$$;

create function public.letrero_registros_al_insertar()
returns trigger
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
begin
  -- Las pone la base: no se pueden mandar desde la app.
  new.fecha_registro := now();
  new.registrado_por := auth.uid();
  if not exists (
    select 1 from public.recintos r where r.id = new.recinto_id and r.tipo in ('local', 'bodega')
  ) then
    raise exception 'Solo los locales y las bodegas tienen letreros.' using errcode = 'check_violation';
  end if;
  if new.etapa = 'despues' and not exists (
    select 1 from public.letrero_registros a
    where a.recinto_id = new.recinto_id and a.letrero = new.letrero and a.etapa = 'antes'
  ) then
    raise exception 'Primero hay que guardar el registro "Antes" de este letrero.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create function public.letrero_registros_al_editar()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.recinto_id is distinct from old.recinto_id
    or new.letrero is distinct from old.letrero
    or new.etapa is distinct from old.etapa
    or new.fecha_registro is distinct from old.fecha_registro
    or new.registrado_por is distinct from old.registrado_por
  then
    raise exception 'El recinto, el letrero, la etapa, la fecha de registro y quién registró no se cambian.';
  end if;
  return new;
end;
$$;

create function public.letrero_registros_al_borrar()
returns trigger
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
begin
  -- Si se está borrando el recinto completo (desde Recintos), se van sus letreros sin preguntar.
  if not exists (select 1 from public.recintos where id = old.recinto_id) then
    return old;
  end if;
  if old.etapa = 'antes' and exists (
    select 1 from public.letrero_registros d
    where d.recinto_id = old.recinto_id and d.letrero = old.letrero and d.etapa = 'despues'
  ) then
    raise exception 'No se puede borrar el registro "Antes" mientras exista su registro "Después".';
  end if;
  return old;
end;
$$;

create function public.letrero_fotos_al_insertar()
returns trigger
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_recinto uuid;
begin
  new.subida_en := now();
  new.subida_por := auth.uid();
  select recinto_id into v_recinto from public.letrero_registros where id = new.registro_id;
  -- El archivo tiene que estar en la carpeta de ese recinto (así borrar nunca toca archivos ajenos).
  if v_recinto is null
    or new.object_key not like 'letreros/' || v_recinto::text || '/%'
    or (new.thumbnail_key is not null and new.thumbnail_key not like 'letreros/' || v_recinto::text || '/%')
    or new.object_key like '%..%'
  then
    raise exception 'El archivo no corresponde a la carpeta de este recinto.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create function public.letrero_fotos_al_editar()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.registro_id is distinct from old.registro_id
    or new.object_key is distinct from old.object_key
    or new.thumbnail_key is distinct from old.thumbnail_key
    or new.subida_en is distinct from old.subida_en
    or new.subida_por is distinct from old.subida_por
  then
    raise exception 'Solo se puede cambiar el tipo, el orden y la foto principal.';
  end if;
  return new;
end;
$$;

-- Al final de cada transacción: el bloque sigue cumpliendo las reglas.
create function public.letrero_revisar_bloque()
returns trigger
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
begin
  if tg_table_name = 'letrero_registros' then
    perform public.letrero_validar_registro(new.id);
  else
    if tg_op in ('UPDATE', 'DELETE') then
      perform public.letrero_validar_registro(old.registro_id);
    end if;
    if tg_op in ('INSERT', 'UPDATE') then
      perform public.letrero_validar_registro(new.registro_id);
    end if;
  end if;
  return null;
end;
$$;

create trigger letrero_registros_al_insertar
  before insert on public.letrero_registros
  for each row execute function public.letrero_registros_al_insertar();

create trigger letrero_registros_al_editar
  before update on public.letrero_registros
  for each row execute function public.letrero_registros_al_editar();

create trigger letrero_registros_al_borrar
  before delete on public.letrero_registros
  for each row execute function public.letrero_registros_al_borrar();

create constraint trigger letrero_registros_revisar_bloque
  after insert on public.letrero_registros
  deferrable initially deferred
  for each row execute function public.letrero_revisar_bloque();

create trigger letrero_fotos_al_insertar
  before insert on public.letrero_fotos
  for each row execute function public.letrero_fotos_al_insertar();

create trigger letrero_fotos_al_editar
  before update on public.letrero_fotos
  for each row execute function public.letrero_fotos_al_editar();

create constraint trigger letrero_fotos_revisar_bloque
  after update or delete on public.letrero_fotos
  deferrable initially deferred
  for each row execute function public.letrero_revisar_bloque();

-- 5. Guardar un bloque completo y elegir la foto principal ---------------------
-- Con los permisos del usuario (security invoker): las reglas de abajo deciden si puede.

create function public.letrero_guardar_registro(
  p_recinto_id uuid,
  p_letrero text,
  p_etapa text,
  p_fecha_foto date,
  p_sin_letrero_existente boolean,
  p_observaciones text,
  p_fotos jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
  v_foto jsonb;
  v_orden integer := 0;
begin
  if jsonb_typeof(coalesce(p_fotos, 'null'::jsonb)) <> 'array' then
    raise exception 'Faltan las fotos del registro.' using errcode = 'check_violation';
  end if;
  insert into public.letrero_registros
    (recinto_id, letrero, etapa, fecha_foto, sin_letrero_existente, observaciones)
  values
    (p_recinto_id, p_letrero, p_etapa, p_fecha_foto, coalesce(p_sin_letrero_existente, false),
     nullif(btrim(coalesce(p_observaciones, '')), ''))
  returning id into v_id;
  for v_foto in select value from jsonb_array_elements(p_fotos) loop
    insert into public.letrero_fotos
      (registro_id, object_key, thumbnail_key, nombre_archivo, tipo, orden, exif_fecha)
    values (
      v_id,
      v_foto ->> 'object_key',
      nullif(v_foto ->> 'thumbnail_key', ''),
      nullif(v_foto ->> 'nombre_archivo', ''),
      v_foto ->> 'tipo',
      v_orden,
      nullif(v_foto ->> 'exif_fecha', '')::timestamp
    );
    v_orden := v_orden + 1;
  end loop;
  -- Error claro altiro (la base lo vuelve a revisar al terminar).
  perform public.letrero_validar_registro(v_id);
  return v_id;
end;
$$;

create function public.letrero_marcar_principal(p_foto_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_registro uuid;
begin
  select registro_id into v_registro from public.letrero_fotos where id = p_foto_id;
  if v_registro is null then
    raise exception 'Foto no encontrada.';
  end if;
  update public.letrero_fotos set es_principal = false
  where registro_id = v_registro and es_principal and id <> p_foto_id;
  update public.letrero_fotos set es_principal = true where id = p_foto_id;
  if not found then
    raise exception 'No tienes permiso para cambiar la foto principal.' using errcode = '42501';
  end if;
end;
$$;

-- 6. Permisos (como Fachadas) -------------------------------------------------

alter table public.letrero_registros enable row level security;
alter table public.letrero_fotos enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['letrero_registros', 'letrero_fotos'] loop
    execute format(
      'create policy %I on public.%I for select to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'', ''socio'', ''cliente'') and public.ve_letreros())',
      'Letreros ver ' || t, t);
    execute format(
      'create policy %I on public.%I for insert to authenticated
       with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.ve_letreros())',
      'Letreros agregar ' || t, t);
    execute format(
      'create policy %I on public.%I for update to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.ve_letreros())
       with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.ve_letreros())',
      'Letreros editar ' || t, t);
    execute format(
      'create policy %I on public.%I for delete to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'') and public.ve_letreros())',
      'Letreros borrar ' || t, t);
    execute format('revoke all on table public.%I from public, anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;

revoke all on function public.letreros_min_fotos() from public, anon;
revoke all on function public.ve_letreros() from public, anon;
revoke all on function public.letrero_validar_registro(uuid) from public, anon;
revoke all on function public.letrero_registros_al_insertar() from public, anon, authenticated;
revoke all on function public.letrero_registros_al_editar() from public, anon, authenticated;
revoke all on function public.letrero_registros_al_borrar() from public, anon, authenticated;
revoke all on function public.letrero_fotos_al_insertar() from public, anon, authenticated;
revoke all on function public.letrero_fotos_al_editar() from public, anon, authenticated;
revoke all on function public.letrero_revisar_bloque() from public, anon, authenticated;
revoke all on function public.letrero_guardar_registro(uuid, text, text, date, boolean, text, jsonb) from public, anon;
revoke all on function public.letrero_marcar_principal(uuid) from public, anon;

grant execute on function public.letreros_min_fotos() to authenticated;
grant execute on function public.ve_letreros() to authenticated;
-- La usa letrero_guardar_registro (con los permisos del usuario). Solo revisa y avisa; no cambia nada.
grant execute on function public.letrero_validar_registro(uuid) to authenticated;
grant execute on function public.letrero_guardar_registro(uuid, text, text, date, boolean, text, jsonb) to authenticated;
grant execute on function public.letrero_marcar_principal(uuid) to authenticated;
