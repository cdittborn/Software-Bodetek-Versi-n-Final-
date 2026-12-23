-- Nóminas (sección nueva). Pedido de Cristóbal (2026-12-22).
-- Cierre de nómina por quincena, igual que el sistema que ya usa: Pablo prepara y presenta → Cristóbal aprueba
-- o devuelve → Jessica prepara los pagos → Cristóbal autoriza → Jessica paga.
-- ADITIVA. No borra ni cambia datos de Rentas, Fachadas, Lluvias, Letreros, Pórtico, Jardines, Banderas,
-- Proveedores ni de otros módulos, ni modulo_permisos:
--   1. Tablas nuevas nomina_* (vacías; el historial se carga con otro SQL).
--   2. Permisos: ve y hace todo el Gerente General (rol admin). Además, las personas anotadas en nomina_equipo:
--        prepara  → arma la nómina (Pablo)
--        paga     → prepara los pagos y paga (Jessica)
--        ve       → solo ve (Constanza)
--      Nadie más. La base lo exige con nomina_papel().
--   3. Bloqueos (los exige la base, no solo la pantalla):
--        en preparación: cambian Pablo y Cristóbal
--        presentada:     solo Cristóbal; Pablo solo puede escribir comentarios
--        aprobada o más: nadie cambia nada. Para corregir, Cristóbal la devuelve a Pablo.
--      El avance de etapa solo se hace con nomina_flujo(), que revisa quién es y en qué etapa está.
--   4. Cuentas bancarias: solo Cristóbal y Jessica las ven completas y las cambian. El número va cifrado
--      (la clave está en Vercel, no en la base). Los demás ven banco, tipo y los últimos dígitos.
--      Si una cuenta cambia después de la autorización, no se puede pagar hasta que Cristóbal autorice de nuevo.
-- Los archivos van a R2 en nominas/documentos/.

-- 1. Quién es quién ---------------------------------------------------------------------------------

create table public.nomina_equipo (
  usuario_id uuid primary key references auth.users (id) on delete cascade,
  papel text not null check (papel in ('prepara', 'paga', 've')),
  solo_nominas boolean not null default false,
  nota text not null default '',
  creado_en timestamptz not null default now()
);

comment on table public.nomina_equipo is
  'Nóminas: quién prepara (Pablo), quién paga (Jessica) y quién solo ve (Constanza). El Gerente General no va aquí: '
  've y hace todo por su rol. solo_nominas = esa persona no ve otros módulos.';

alter table public.nomina_equipo enable row level security;
revoke all on table public.nomina_equipo from public, anon, authenticated;
grant all on table public.nomina_equipo to service_role;

-- 'gerente', 'prepara', 'paga', 've' o null (no tiene acceso).
create function public.nomina_papel()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when coalesce(public.mi_rol() = 'admin', false) then 'gerente'
    else (select e.papel from public.nomina_equipo e where e.usuario_id = auth.uid())
  end;
$$;

create function public.nomina_puede_ver()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.nomina_papel() is not null;
$$;

-- true si la persona solo debe ver Nóminas (el menú y las rutas esconden lo demás).
create function public.nomina_solo()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.nomina_equipo e where e.usuario_id = auth.uid() and e.solo_nominas)
    and not coalesce(public.mi_rol() = 'admin', false);
$$;

-- Nombres de quienes participan en el flujo (para mostrar "Aprobó Cristóbal, 22 dic").
create function public.nomina_personas()
returns table (usuario_id uuid, nombre text, papel text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, coalesce(p.nombre, ''), case when p.rol = 'admin' then 'gerente' else e.papel end
  from public.perfiles p
  left join public.nomina_equipo e on e.usuario_id = p.id
  where public.nomina_puede_ver() and (p.rol = 'admin' or e.usuario_id is not null);
$$;

revoke all on function public.nomina_papel() from public, anon;
revoke all on function public.nomina_puede_ver() from public, anon;
revoke all on function public.nomina_solo() from public, anon;
revoke all on function public.nomina_personas() from public, anon;
grant execute on function public.nomina_papel() to authenticated;
grant execute on function public.nomina_puede_ver() to authenticated;
grant execute on function public.nomina_solo() to authenticated;
grant execute on function public.nomina_personas() to authenticated;

create function public.nomina_tocar_actualizado()
returns trigger
language plpgsql
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

-- 2. Tablas -----------------------------------------------------------------------------------------

create table public.nomina_proveedores (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique check (btrim(nombre) <> '' and nombre = upper(nombre)),
  rut text not null default '',
  recurrente boolean not null default false,
  por_caja boolean not null default false,
  nota text not null default '',
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

comment on table public.nomina_proveedores is
  'Nóminas: proveedores de la nómina (propios de Nóminas; el catálogo de Proveedores no cambia). '
  'recurrente = va en la zona de recurrentes y avisa si falta; por_caja = se rinde en la caja chica.';

create table public.nomina_reglas (
  id text primary key check (id ~ '^[a-z0-9-]{1,80}$'),
  eje text not null check (eje in ('cc', 'cat', 'pm')),
  nombre text not null check (btrim(nombre) <> ''),
  destino text not null check (btrim(destino) <> ''),
  palabras text[] not null default '{}',
  proveedores text[] not null default '{}',
  excepto text[] not null default '{}',
  modo text not null default 'o' check (modo in ('o', 'y')),
  activa boolean not null default true,
  orden integer not null default 0,
  texto text not null default '',
  origen text not null default 'propia',
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

comment on table public.nomina_reglas is
  'Nóminas: reglas que sugieren GGCC o BODETEK (cc), la categoría (cat) y el plan de mantención (pm). '
  'Se leen por orden y gana la primera que calza.';

create table public.nomina_quincenas (
  id text primary key check (id ~ '^20[0-9]{2}-(0[1-9]|1[0-2])-[012]$'),
  estado text not null default 'preparacion' check (
    estado in ('historica', 'preparacion', 'revision', 'con_jessica', 'por_autorizar', 'autorizada', 'pagada')
  ),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

comment on table public.nomina_quincenas is
  'Nóminas: una fila por quincena (AAAA-MM-1 o -2; -0 = mes completo, solo en el historial). '
  'El estado solo cambia con nomina_flujo().';

create table public.nomina_cajas (
  n integer primary key check (n > 0),
  fecha date not null,
  asignado bigint not null default 0 check (asignado >= 0),
  nombre text not null default '',
  url text not null default '' check (url = '' or url ~ '^https://'),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

comment on table public.nomina_cajas is 'Nóminas: rendiciones de caja chica (N°, fecha de rendición y monto asignado).';

create table public.nomina_documentos (
  id uuid primary key default gen_random_uuid(),
  orden bigint generated always as identity,
  quincena_id text not null references public.nomina_quincenas (id) on delete restrict,
  legado text unique,
  estado_pago text not null default 'Pendiente' check (estado_pago in ('Pendiente', 'Pagada')),
  seccion text not null default 'spot' check (seccion in ('spot', 'recurrente')),
  proveedor text not null check (btrim(proveedor) <> ''),
  rut text not null default '',
  tipo text not null default 'FACTURA' check (
    tipo in ('FACTURA', 'GUIA DESPACHO', 'BOLETA HONORARIOS', 'BOLETA', 'CAJA CHICA', 'SIN DOCUMENTO')
  ),
  folio text not null default '',
  oc text not null default '',
  fecha date,
  vence date,
  glosa text not null default '',
  neto bigint not null default 0,
  iva bigint not null default 0,
  bruto bigint not null default 0,
  nc bigint not null default 0 check (nc >= 0),
  cc text not null default '' check (cc in ('', 'GGCC', 'BODETEK', 'POR DEFINIR')),
  pm text not null default '' check (pm in ('', 'PM-PF', 'PM-INPF', 'PM-OTROS')),
  cat text not null default '',
  sub text not null default '',
  rec boolean,
  r1 text not null default '',
  r2 text not null default '',
  comentario text not null default '',
  oks jsonb not null default '{}'::jsonb check (jsonb_typeof(oks) = 'object'),
  links jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array'),
  caja_n integer unique references public.nomina_cajas (n) on delete restrict,
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

comment on table public.nomina_documentos is
  'Nóminas: facturas, boletas y guías de cada quincena. caja_n = la caja chica que va en esta línea '
  '(su monto sale de los movimientos). links = enlaces de Drive del historial. oks = alertas marcadas "Está bien".';

create table public.nomina_caja_movimientos (
  id uuid primary key default gen_random_uuid(),
  caja_n integer not null references public.nomina_cajas (n) on delete cascade,
  legado text unique,
  n integer not null default 0,
  fecha date,
  doc text not null default '',
  tipo text not null default 'BOLETA' check (tipo in ('FACTURA', 'BOLETA', 'SIN DOCUMENTO')),
  empresa text not null default '',
  glosa text not null default '',
  monto bigint not null default 0,
  cc text not null default '' check (cc in ('', 'GGCC', 'BODETEK', 'POR DEFINIR')),
  cat text not null default '',
  sub text not null default '',
  rec boolean,
  comentario text not null default '',
  oks jsonb not null default '{}'::jsonb check (jsonb_typeof(oks) = 'object'),
  links jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array'),
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

comment on table public.nomina_caja_movimientos is 'Nóminas: cada gasto rendido en una caja chica.';

create table public.nomina_archivos (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid references public.nomina_documentos (id) on delete cascade,
  movimiento_id uuid references public.nomina_caja_movimientos (id) on delete cascade,
  nombre_archivo text not null check (btrim(nombre_archivo) <> ''),
  object_key text not null unique check (
    object_key ~ '^nominas/documentos/[0-9a-f-]{36}(\.[a-z0-9]{1,10})?$'
  ),
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  check ((documento_id is null) <> (movimiento_id is null))
);

comment on table public.nomina_archivos is 'Nóminas: PDF o fotos subidos a un documento o a un movimiento de caja chica (R2).';

create table public.nomina_observaciones (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid references public.nomina_documentos (id) on delete cascade,
  movimiento_id uuid references public.nomina_caja_movimientos (id) on delete cascade,
  nota text not null check (btrim(nota) <> ''),
  respuesta text not null default '',
  respuesta_en timestamptz,
  resuelta_en timestamptz,
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check ((documento_id is null) <> (movimiento_id is null))
);

comment on table public.nomina_observaciones is
  'Nóminas: observaciones o preguntas de Cristóbal sobre un documento, y la respuesta de Pablo.';

create unique index nomina_observaciones_abierta_doc on public.nomina_observaciones (documento_id)
  where resuelta_en is null and documento_id is not null;
create unique index nomina_observaciones_abierta_mov on public.nomina_observaciones (movimiento_id)
  where resuelta_en is null and movimiento_id is not null;

create table public.nomina_eventos (
  id bigint generated always as identity primary key,
  quincena_id text not null references public.nomina_quincenas (id) on delete cascade,
  accion text not null check (
    accion in ('presentar', 'retirar', 'aprobar', 'devolver_pablo', 'preparar', 'autorizar', 'devolver_jessica', 'pagar')
  ),
  estado text not null,
  nota text not null default '',
  total bigint,
  documentos integer,
  huella text,
  huella_cuentas text,
  por uuid default auth.uid() references auth.users (id) on delete set null,
  en timestamptz not null default clock_timestamp()
);

comment on table public.nomina_eventos is
  'Nóminas: cada paso del flujo (quién presentó, aprobó, devolvió, autorizó o pagó, cuándo y con qué total). '
  'Solo lo escribe nomina_flujo().';

create table public.nomina_cuentas (
  proveedor_id uuid primary key references public.nomina_proveedores (id) on delete cascade,
  titular text not null default '',
  rut text not null default '',
  banco text not null default '',
  tipo text not null default '',
  numero_cifrado text not null default '' check (numero_cifrado = '' or numero_cifrado ~ '^v1:'),
  ultimos text not null default '' check (ultimos ~ '^[0-9A-Za-z]{0,4}$'),
  mail text not null default '',
  nota text not null default '',
  actualizado_por uuid default auth.uid() references auth.users (id) on delete set null,
  actualizado_en timestamptz not null default now()
);

comment on table public.nomina_cuentas is
  'Nóminas: cuenta bancaria de cada proveedor. El número va cifrado (clave en Vercel). Solo la ven el '
  'Gerente General y quien paga.';

create table public.nomina_cuentas_historial (
  id bigint generated always as identity primary key,
  proveedor_id uuid not null,
  accion text not null check (accion in ('crear', 'cambiar', 'borrar')),
  titular text not null default '',
  rut text not null default '',
  banco text not null default '',
  tipo text not null default '',
  ultimos text not null default '',
  numero_cambio boolean not null default false,
  por uuid default auth.uid(),
  en timestamptz not null default now()
);

comment on table public.nomina_cuentas_historial is 'Nóminas: cada cambio de una cuenta bancaria (sin el número completo).';

create index nomina_documentos_quincena_idx on public.nomina_documentos (quincena_id, orden);
create index nomina_movimientos_caja_idx on public.nomina_caja_movimientos (caja_n, n);
create index nomina_archivos_documento_idx on public.nomina_archivos (documento_id);
create index nomina_archivos_movimiento_idx on public.nomina_archivos (movimiento_id);
create index nomina_eventos_quincena_idx on public.nomina_eventos (quincena_id, id);

create trigger nomina_proveedores_actualizado before update on public.nomina_proveedores
  for each row execute function public.nomina_tocar_actualizado();
create trigger nomina_reglas_actualizado before update on public.nomina_reglas
  for each row execute function public.nomina_tocar_actualizado();
create trigger nomina_quincenas_actualizado before update on public.nomina_quincenas
  for each row execute function public.nomina_tocar_actualizado();
create trigger nomina_cajas_actualizado before update on public.nomina_cajas
  for each row execute function public.nomina_tocar_actualizado();
create trigger nomina_documentos_actualizado before update on public.nomina_documentos
  for each row execute function public.nomina_tocar_actualizado();
create trigger nomina_movimientos_actualizado before update on public.nomina_caja_movimientos
  for each row execute function public.nomina_tocar_actualizado();
create trigger nomina_observaciones_actualizado before update on public.nomina_observaciones
  for each row execute function public.nomina_tocar_actualizado();

-- 3. Bloqueos ----------------------------------------------------------------------------------------
-- Sin usuario de la app (auth.uid() nulo) es el editor SQL de Supabase: no se bloquea (carga del historial).
-- nomina_flujo() marca 'nomina.flujo' para poder anotar "Pagada" al pagar.

create function public.nomina_exigir_cambio(p_quincena text, p_solo_comentario boolean)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_papel text := public.nomina_papel();
  v_estado text;
begin
  if p_quincena is null then
    if v_papel not in ('gerente', 'prepara') then
      raise exception 'No tienes permiso para cambiar la nómina.' using errcode = '42501';
    end if;
    return;
  end if;
  select estado into v_estado from public.nomina_quincenas where id = p_quincena;
  if v_papel is null or v_papel not in ('gerente', 'prepara') then
    raise exception 'No tienes permiso para cambiar la nómina.' using errcode = '42501';
  end if;
  if v_estado in ('historica', 'preparacion') then
    return;
  end if;
  if v_estado = 'revision' then
    if v_papel = 'gerente' or p_solo_comentario then
      return;
    end if;
    raise exception 'Esta quincena ya fue presentada. Para cambiarla, retírala o pide a Cristóbal que la devuelva.'
      using errcode = 'P0001';
  end if;
  raise exception 'Esta nómina ya fue aprobada y no se puede cambiar. Para corregirla, Cristóbal debe devolverla a Pablo.'
    using errcode = 'P0001';
end;
$$;

revoke all on function public.nomina_exigir_cambio(text, boolean) from public, anon, authenticated;

-- Quincena en la que va una caja chica (null si todavía no está en ninguna nómina).
create function public.nomina_quincena_de_caja(p_caja integer)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select d.quincena_id from public.nomina_documentos d where d.caja_n = p_caja;
$$;

revoke all on function public.nomina_quincena_de_caja(integer) from public, anon, authenticated;

create function public.nomina_bloqueo_documentos()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_solo_com boolean := false;
begin
  if auth.uid() is null then
    return coalesce(new, old);
  end if;
  if current_setting('nomina.flujo', true) = 'si' then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' then
    v_solo_com := (to_jsonb(new) - 'comentario' - 'actualizado_en') = (to_jsonb(old) - 'comentario' - 'actualizado_en');
  end if;
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.nomina_exigir_cambio(old.quincena_id, v_solo_com);
  end if;
  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and new.quincena_id <> old.quincena_id) then
    perform public.nomina_exigir_cambio(new.quincena_id, false);
  end if;
  return coalesce(new, old);
end;
$$;

create trigger nomina_documentos_bloqueo before insert or update or delete on public.nomina_documentos
  for each row execute function public.nomina_bloqueo_documentos();

create function public.nomina_bloqueo_movimientos()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_solo_com boolean := false;
begin
  if auth.uid() is null then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' then
    v_solo_com := (to_jsonb(new) - 'comentario' - 'actualizado_en') = (to_jsonb(old) - 'comentario' - 'actualizado_en');
  end if;
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.nomina_exigir_cambio(public.nomina_quincena_de_caja(old.caja_n), v_solo_com);
  end if;
  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and new.caja_n <> old.caja_n) then
    perform public.nomina_exigir_cambio(public.nomina_quincena_de_caja(new.caja_n), false);
  end if;
  return coalesce(new, old);
end;
$$;

create trigger nomina_movimientos_bloqueo before insert or update or delete on public.nomina_caja_movimientos
  for each row execute function public.nomina_bloqueo_movimientos();

-- La línea de la caja chica en la nómina vale lo que suman sus movimientos (salvo en el historial,
-- donde queda el monto que se pagó).
create function public.nomina_caja_total()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caja integer;
  v_total bigint;
begin
  foreach v_caja in array array[case when tg_op <> 'INSERT' then old.caja_n end, case when tg_op <> 'DELETE' then new.caja_n end] loop
    continue when v_caja is null;
    select coalesce(sum(monto), 0) into v_total from public.nomina_caja_movimientos where caja_n = v_caja;
    update public.nomina_documentos d
    set neto = v_total, bruto = v_total, iva = 0
    where d.caja_n = v_caja
      and (d.neto <> v_total or d.bruto <> v_total or d.iva <> 0)
      and exists (select 1 from public.nomina_quincenas q where q.id = d.quincena_id and q.estado <> 'historica');
  end loop;
  return null;
end;
$$;

create trigger nomina_movimientos_total after insert or update or delete on public.nomina_caja_movimientos
  for each row execute function public.nomina_caja_total();

-- Al enviar una caja chica a la nómina, su línea toma el total de los movimientos.
create function public.nomina_documento_caja()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.caja_n is not null
    and (tg_op = 'INSERT' or new.caja_n is distinct from old.caja_n or new.quincena_id <> old.quincena_id)
    and exists (select 1 from public.nomina_quincenas q where q.id = new.quincena_id and q.estado <> 'historica') then
    select coalesce(sum(monto), 0) into new.neto from public.nomina_caja_movimientos where caja_n = new.caja_n;
    new.bruto := new.neto;
    new.iva := 0;
  end if;
  return new;
end;
$$;

create trigger nomina_documentos_caja before insert or update on public.nomina_documentos
  for each row execute function public.nomina_documento_caja();

create function public.nomina_bloqueo_cajas()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return coalesce(new, old);
  end if;
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.nomina_exigir_cambio(public.nomina_quincena_de_caja(old.n), false);
  end if;
  if tg_op = 'INSERT' then
    perform public.nomina_exigir_cambio(null, false);
  end if;
  return coalesce(new, old);
end;
$$;

create trigger nomina_cajas_bloqueo before insert or update or delete on public.nomina_cajas
  for each row execute function public.nomina_bloqueo_cajas();

create function public.nomina_bloqueo_archivos()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.nomina_archivos := coalesce(new, old);
  v_quincena text;
begin
  if auth.uid() is null then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' then
    raise exception 'Los archivos no se cambian: quítalo y súbelo de nuevo.' using errcode = 'P0001';
  end if;
  if r.documento_id is not null then
    select quincena_id into v_quincena from public.nomina_documentos where id = r.documento_id;
    if v_quincena is null then
      -- El documento se está borrando (cascada): ya pasó por su propio bloqueo.
      return coalesce(new, old);
    end if;
  else
    select public.nomina_quincena_de_caja(m.caja_n) into v_quincena
    from public.nomina_caja_movimientos m where m.id = r.movimiento_id;
    if not found then
      return coalesce(new, old);
    end if;
  end if;
  perform public.nomina_exigir_cambio(v_quincena, false);
  return coalesce(new, old);
end;
$$;

create trigger nomina_archivos_bloqueo before insert or update or delete on public.nomina_archivos
  for each row execute function public.nomina_bloqueo_archivos();

-- Observaciones: las escribe y resuelve Cristóbal; Pablo solo responde.
create function public.nomina_bloqueo_observaciones()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.nomina_papel() = 'gerente' then
    return coalesce(new, old);
  end if;
  -- Se borra porque se borró su documento o movimiento (eso ya pasó por su propio bloqueo).
  if tg_op = 'DELETE'
    and not exists (select 1 from public.nomina_documentos d where d.id = old.documento_id)
    and not exists (select 1 from public.nomina_caja_movimientos m where m.id = old.movimiento_id) then
    return old;
  end if;
  if tg_op = 'UPDATE' and public.nomina_papel() = 'prepara'
    and (to_jsonb(new) - 'respuesta' - 'respuesta_en' - 'actualizado_en')
      = (to_jsonb(old) - 'respuesta' - 'respuesta_en' - 'actualizado_en') then
    return new;
  end if;
  raise exception 'Solo Cristóbal escribe o resuelve observaciones; Pablo puede responderlas.' using errcode = '42501';
end;
$$;

create trigger nomina_observaciones_bloqueo before insert or update or delete on public.nomina_observaciones
  for each row execute function public.nomina_bloqueo_observaciones();

-- Historial de cuentas (sin el número completo).
create function public.nomina_cuentas_anotar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.nomina_cuentas := coalesce(new, old);
begin
  insert into public.nomina_cuentas_historial (proveedor_id, accion, titular, rut, banco, tipo, ultimos, numero_cambio)
  values (
    r.proveedor_id,
    case tg_op when 'INSERT' then 'crear' when 'UPDATE' then 'cambiar' else 'borrar' end,
    r.titular, r.rut, r.banco, r.tipo, r.ultimos,
    tg_op <> 'UPDATE' or new.numero_cifrado is distinct from old.numero_cifrado
  );
  return coalesce(new, old);
end;
$$;

create trigger nomina_cuentas_historial after insert or update or delete on public.nomina_cuentas
  for each row execute function public.nomina_cuentas_anotar();

create function public.nomina_cuentas_poner_autor()
returns trigger
language plpgsql
as $$
begin
  new.actualizado_por := auth.uid();
  new.actualizado_en := now();
  return new;
end;
$$;

create trigger nomina_cuentas_autor before insert or update on public.nomina_cuentas
  for each row execute function public.nomina_cuentas_poner_autor();

-- 4. Flujo --------------------------------------------------------------------------------------------

-- Huella de lo que se aprobó: si cambia algo de la nómina después, no se puede autorizar.
create function public.nomina_huella(p_quincena text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select md5(coalesce(string_agg(concat_ws('|',
      d.id, d.proveedor, d.rut, d.folio, d.neto, d.iva, d.bruto, d.nc, d.cc, d.pm, d.cat, d.sub, d.caja_n,
      (select string_agg(concat_ws('~', m.id, m.fecha, m.doc, m.empresa, m.glosa, m.monto, m.cc, m.cat, m.sub), '^'
                         order by m.n, m.id)
       from public.nomina_caja_movimientos m where m.caja_n = d.caja_n)
    ), E'\n' order by d.id), ''))
  from public.nomina_documentos d
  where d.quincena_id = p_quincena;
$$;

-- Huella de las cuentas bancarias de los proveedores de la quincena.
create function public.nomina_huella_cuentas(p_quincena text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select md5(coalesce(string_agg(x.linea, E'\n' order by x.linea), ''))
  from (
    select distinct concat_ws('|', d.proveedor, c.titular, c.rut, c.banco, c.tipo, c.numero_cifrado) as linea
    from public.nomina_documentos d
    left join public.nomina_proveedores p on p.nombre = d.proveedor
    left join public.nomina_cuentas c on c.proveedor_id = p.id
    where d.quincena_id = p_quincena
  ) x;
$$;

revoke all on function public.nomina_huella(text) from public, anon, authenticated;
revoke all on function public.nomina_huella_cuentas(text) from public, anon, authenticated;

-- Aviso si algo cambió después de aprobar o autorizar ('' si está todo en orden).
create function public.nomina_roto(p_quincena text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_estado text;
  v_aprob text;
  v_aut text;
begin
  if not public.nomina_puede_ver() then
    return '';
  end if;
  select estado into v_estado from public.nomina_quincenas where id = p_quincena;
  if v_estado not in ('con_jessica', 'por_autorizar', 'autorizada') then
    return '';
  end if;
  select huella into v_aprob from public.nomina_eventos
    where quincena_id = p_quincena and accion = 'aprobar' order by id desc limit 1;
  if v_aprob is distinct from public.nomina_huella(p_quincena) then
    return 'La nómina cambió después de la aprobación de Cristóbal. No pagues: hay que devolverla y aprobarla de nuevo.';
  end if;
  if v_estado = 'autorizada' then
    select huella_cuentas into v_aut from public.nomina_eventos
      where quincena_id = p_quincena and accion = 'autorizar' order by id desc limit 1;
    if v_aut is distinct from public.nomina_huella_cuentas(p_quincena) then
      return 'Cambió una cuenta bancaria después de la autorización. No pagues hasta que Cristóbal la autorice de nuevo.';
    end if;
  end if;
  return '';
end;
$$;

create function public.nomina_flujo(p_quincena text, p_accion text, p_nota text default '')
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_papel text := public.nomina_papel();
  v_estado text;
  v_nuevo text;
  v_nota text := btrim(coalesce(p_nota, ''));
  v_huella text;
  v_cuentas text;
  v_total bigint;
  v_docs integer;
  v_roto text;
begin
  if v_papel is null then
    raise exception 'No tienes acceso a Nóminas.' using errcode = '42501';
  end if;
  select estado into v_estado from public.nomina_quincenas where id = p_quincena for update;
  if not found then
    raise exception 'La quincena % no existe.', p_quincena;
  end if;
  select count(*), coalesce(sum(bruto - nc), 0) into v_docs, v_total
    from public.nomina_documentos where quincena_id = p_quincena;

  if p_accion = 'presentar' then
    if v_papel not in ('gerente', 'prepara') then
      raise exception 'Solo Pablo o Cristóbal pueden presentar la nómina.' using errcode = '42501';
    end if;
    if v_estado <> 'preparacion' then
      raise exception 'La nómina no está en preparación.';
    end if;
    if v_docs = 0 then
      raise exception 'Agrega al menos un documento antes de presentar.';
    end if;
    v_nuevo := 'revision';
  elsif p_accion = 'retirar' then
    if v_papel not in ('gerente', 'prepara') then
      raise exception 'Solo Pablo o Cristóbal pueden retirar la nómina.' using errcode = '42501';
    end if;
    if v_estado <> 'revision' then
      raise exception 'Solo se puede retirar una nómina presentada que Cristóbal todavía no aprueba.';
    end if;
    v_nuevo := 'preparacion';
  elsif p_accion = 'aprobar' then
    if v_papel <> 'gerente' then
      raise exception 'Solo Cristóbal aprueba la nómina.' using errcode = '42501';
    end if;
    if v_estado <> 'revision' then
      raise exception 'La nómina no está presentada.';
    end if;
    if exists (
      select 1 from public.nomina_observaciones o
      left join public.nomina_documentos d on d.id = o.documento_id
      left join public.nomina_caja_movimientos m on m.id = o.movimiento_id
      left join public.nomina_documentos dc on dc.caja_n = m.caja_n
      where o.resuelta_en is null and coalesce(d.quincena_id, dc.quincena_id) = p_quincena
    ) then
      raise exception 'Hay observaciones abiertas. Márcalas resueltas o devuelve la nómina a Pablo.';
    end if;
    v_huella := public.nomina_huella(p_quincena);
    v_nuevo := 'con_jessica';
  elsif p_accion = 'devolver_pablo' then
    if v_papel <> 'gerente' then
      raise exception 'Solo Cristóbal devuelve la nómina.' using errcode = '42501';
    end if;
    if v_estado not in ('revision', 'con_jessica', 'por_autorizar') then
      raise exception 'En esta etapa la nómina no se puede devolver a Pablo.';
    end if;
    if v_nota = '' then
      raise exception 'Escribe qué debe corregir Pablo.';
    end if;
    v_nuevo := 'preparacion';
  elsif p_accion = 'preparar' then
    if v_papel not in ('gerente', 'paga') then
      raise exception 'Solo Jessica o Cristóbal pueden marcar los pagos como preparados.' using errcode = '42501';
    end if;
    if v_estado <> 'con_jessica' then
      raise exception 'La nómina todavía no está aprobada.';
    end if;
    v_nuevo := 'por_autorizar';
  elsif p_accion = 'autorizar' then
    if v_papel <> 'gerente' then
      raise exception 'Solo Cristóbal autoriza el pago.' using errcode = '42501';
    end if;
    if v_estado <> 'por_autorizar' then
      raise exception 'Los pagos todavía no están preparados.';
    end if;
    v_roto := public.nomina_roto(p_quincena);
    if v_roto <> '' then
      raise exception '%', v_roto;
    end if;
    v_cuentas := public.nomina_huella_cuentas(p_quincena);
    v_nuevo := 'autorizada';
  elsif p_accion = 'devolver_jessica' then
    if v_papel <> 'gerente' then
      raise exception 'Solo Cristóbal devuelve los pagos.' using errcode = '42501';
    end if;
    if v_estado not in ('por_autorizar', 'autorizada') then
      raise exception 'En esta etapa no hay pagos que devolver.';
    end if;
    if v_nota = '' then
      raise exception 'Escribe qué debe revisar Jessica.';
    end if;
    v_nuevo := 'con_jessica';
  elsif p_accion = 'pagar' then
    if v_papel not in ('gerente', 'paga') then
      raise exception 'Solo Jessica o Cristóbal pueden marcar la nómina como pagada.' using errcode = '42501';
    end if;
    if v_estado <> 'autorizada' then
      raise exception 'El pago todavía no está autorizado.';
    end if;
    v_roto := public.nomina_roto(p_quincena);
    if v_roto <> '' then
      raise exception '%', v_roto;
    end if;
    v_nuevo := 'pagada';
  else
    raise exception 'Acción desconocida: %', p_accion;
  end if;

  perform set_config('nomina.flujo', 'si', true);
  update public.nomina_quincenas set estado = v_nuevo where id = p_quincena;
  if v_nuevo = 'pagada' then
    update public.nomina_documentos set estado_pago = 'Pagada' where quincena_id = p_quincena;
  end if;
  perform set_config('nomina.flujo', '', true);

  insert into public.nomina_eventos (quincena_id, accion, estado, nota, total, documentos, huella, huella_cuentas)
  values (p_quincena, p_accion, v_nuevo, v_nota, v_total, v_docs, v_huella, v_cuentas);
  return v_nuevo;
end;
$$;

revoke all on function public.nomina_roto(text) from public, anon;
revoke all on function public.nomina_flujo(text, text, text) from public, anon;
grant execute on function public.nomina_roto(text) to authenticated;
grant execute on function public.nomina_flujo(text, text, text) to authenticated;

-- Banco, tipo y últimos dígitos de cada cuenta, para quien ve Nóminas pero no las cuentas completas.
create function public.nomina_cuentas_resumen()
returns table (proveedor_id uuid, banco text, tipo text, ultimos text, rut text, nota text)
language sql
stable
security definer
set search_path = public
as $$
  select c.proveedor_id, c.banco, c.tipo, c.ultimos, c.rut, c.nota
  from public.nomina_cuentas c
  where public.nomina_puede_ver();
$$;

revoke all on function public.nomina_cuentas_resumen() from public, anon;
grant execute on function public.nomina_cuentas_resumen() to authenticated;

-- 5. Permisos de las tablas ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'nomina_proveedores', 'nomina_reglas', 'nomina_quincenas', 'nomina_cajas', 'nomina_documentos',
    'nomina_caja_movimientos', 'nomina_archivos', 'nomina_observaciones', 'nomina_eventos',
    'nomina_cuentas', 'nomina_cuentas_historial'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;

  -- Ven todo quienes tienen acceso a Nóminas (menos cuentas e historial de cuentas).
  foreach t in array array[
    'nomina_proveedores', 'nomina_reglas', 'nomina_quincenas', 'nomina_cajas', 'nomina_documentos',
    'nomina_caja_movimientos', 'nomina_archivos', 'nomina_observaciones', 'nomina_eventos'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.nomina_puede_ver())',
      'Nóminas: ven quienes tienen acceso', t);
    execute format('grant select on table public.%I to authenticated', t);
  end loop;

  -- Arman la nómina Pablo y Cristóbal (los bloqueos por etapa los ponen los triggers).
  foreach t in array array['nomina_proveedores', 'nomina_cajas', 'nomina_documentos', 'nomina_caja_movimientos', 'nomina_archivos'] loop
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.nomina_papel() in (''gerente'', ''prepara''))',
      'Nóminas: agregan Pablo y Cristóbal', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.nomina_papel() in (''gerente'', ''prepara'')) with check (public.nomina_papel() in (''gerente'', ''prepara''))',
      'Nóminas: cambian Pablo y Cristóbal', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.nomina_papel() in (''gerente'', ''prepara''))',
      'Nóminas: borran Pablo y Cristóbal', t);
    execute format('grant insert, update, delete on table public.%I to authenticated', t);
  end loop;
end $$;

-- Proveedores: no se borran desde la app (quedan en el historial).
drop policy "Nóminas: borran Pablo y Cristóbal" on public.nomina_proveedores;
revoke delete on table public.nomina_proveedores from authenticated;
-- Archivos: no se cambian (se quitan y se suben de nuevo).
drop policy "Nóminas: cambian Pablo y Cristóbal" on public.nomina_archivos;
revoke update on table public.nomina_archivos from authenticated;
-- Cajas: no se borran desde la app.
drop policy "Nóminas: borran Pablo y Cristóbal" on public.nomina_cajas;
revoke delete on table public.nomina_cajas from authenticated;

-- Reglas: solo Cristóbal.
create policy "Nóminas: reglas, solo Cristóbal" on public.nomina_reglas for all to authenticated
  using (public.nomina_papel() = 'gerente') with check (public.nomina_papel() = 'gerente');
grant insert, update, delete on table public.nomina_reglas to authenticated;

-- Quincenas: Pablo y Cristóbal abren una nueva (en preparación). El estado solo cambia con nomina_flujo().
create policy "Nóminas: abren quincena Pablo y Cristóbal" on public.nomina_quincenas for insert to authenticated
  with check (public.nomina_papel() in ('gerente', 'prepara') and estado = 'preparacion');
grant insert on table public.nomina_quincenas to authenticated;

-- Observaciones: escribe y resuelve Cristóbal; Pablo responde (el trigger revisa qué cambia).
create policy "Nóminas: observa Cristóbal" on public.nomina_observaciones for insert to authenticated
  with check (public.nomina_papel() = 'gerente');
create policy "Nóminas: responden Pablo y Cristóbal" on public.nomina_observaciones for update to authenticated
  using (public.nomina_papel() in ('gerente', 'prepara')) with check (public.nomina_papel() in ('gerente', 'prepara'));
create policy "Nóminas: borra observaciones Cristóbal" on public.nomina_observaciones for delete to authenticated
  using (public.nomina_papel() = 'gerente');
grant insert, update, delete on table public.nomina_observaciones to authenticated;

-- Cuentas bancarias: solo Cristóbal y Jessica (ven, agregan, cambian y borran).
create policy "Nóminas: cuentas, Cristóbal y Jessica" on public.nomina_cuentas for all to authenticated
  using (public.nomina_papel() in ('gerente', 'paga')) with check (public.nomina_papel() in ('gerente', 'paga'));
grant select, insert, update, delete on table public.nomina_cuentas to authenticated;
create policy "Nóminas: historial de cuentas, Cristóbal y Jessica" on public.nomina_cuentas_historial for select
  to authenticated using (public.nomina_papel() in ('gerente', 'paga'));
grant select on table public.nomina_cuentas_historial to authenticated;
