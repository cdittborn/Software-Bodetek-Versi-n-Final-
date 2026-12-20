-- =============================================================================
-- RENTAS · 1. Aplicar (estructura y permisos) · SQL para el editor de Supabase
-- =============================================================================
-- Qué hace (solo agrega):
--   1. Crea 11 tablas nuevas rentas_* (vacías; los datos del Excel se cargan en el paso 2).
--   2. Permisos: Rentas la ve y la edita SOLO el Gerente General (rol admin). Además pueden verla (sin
--      editar) las personas anotadas en rentas_lectores (en el paso 3 te agrega a ti). El Administrador
--      (Pablo), socios, clientes y asistentes NO la ven. Lo exige la base, no solo la pantalla.
--   3. Permiso del módulo "rentas" en modulo_permisos: queda solo para el Gerente General. Cómo estaba queda
--      guardado (rentas_instalacion) para que el deshacer lo deje exactamente igual.
-- Qué NO hace: no cambia Recintos (sus datos quedan como están) ni Fachadas, Lluvias, Letreros, Pórtico,
-- Jardines, Banderas u otros módulos.
-- Cómo funciona: revisa → cuenta y toma huellas → aplica → verifica (nada más cambió) → vuelve a contar.
-- Para deshacer: deshacer-SOLO-EMERGENCIA.sql
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ----- a. Revisiones previas -----
do $$
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261220120000') then
    raise exception '20261220120000 ya está aplicada. No hice nada.';
  end if;
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'public' and c.relname like 'rentas\_%') then
    raise exception 'Ya existe alguna tabla rentas_*. No hice nada.';
  end if;
  if to_regprocedure('public.rentas_puede_ver()') is not null
     or to_regprocedure('public.rentas_puede_editar()') is not null
     or to_regprocedure('public.rentas_tocar_actualizado()') is not null then
    raise exception 'Ya existe alguna función rentas_*. No hice nada.';
  end if;
  if to_regprocedure('public.mi_rol()') is null then
    raise exception 'Falta la función de permisos mi_rol. No hice nada.';
  end if;
  if to_regclass('public.recintos') is null or to_regclass('public.modulo_permisos') is null then
    raise exception 'Falta la tabla recintos o modulo_permisos. No hice nada.';
  end if;
end $$;

-- ----- Conteo antes (todas las tablas de public) -----
drop table if exists pg_temp.rentas_conteos;
create temp table rentas_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;
insert into rentas_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

-- Huellas: cualquier cambio en estas tablas cancela todo.
-- (En modulo_permisos solo puede cambiar el módulo 'rentas'.)
drop table if exists pg_temp.rentas_huella;
create temp table rentas_huella on commit drop as
select
  (select md5(coalesce(string_agg(to_jsonb(r)::text, '|' order by r.id), '')) from public.recintos r) as recintos,
  (select md5(coalesce(string_agg(to_jsonb(m)::text, '|' order by m.rol, m.modulo), ''))
     from public.modulo_permisos m where m.modulo <> 'rentas') as otros_permisos,
  (select md5(coalesce(string_agg(to_jsonb(p)::text, '|' order by p.id), '')) from public.perfiles p) as perfiles;

-- ----- b. Cambios -----
-- ----- INICIO de supabase/migrations/20261220120000_rentas.sql -----
-- Rentas (sección nueva). Pedido de Cristóbal (2026-12-20).
-- Contratos de arriendo con su ficha, contactos por arrendatario, historial mensual por local (para los
-- indicadores de la presentación al Directorio), documentos de cada contrato y la revisión con IA
-- "Anotado vs. Contrato".
-- ADITIVA. No borra ni cambia datos de Recintos, Fachadas, Lluvias, Letreros, Pórtico, Jardines, Banderas ni
-- de otros módulos:
--   1. Tablas nuevas rentas_* (vacías; los datos del Excel se cargan con otro SQL).
--   2. Permisos: solo el Gerente General (rol admin) ve y edita. Además ven (sin editar) las personas anotadas
--      en rentas_lectores. Nadie más: ni el Administrador (rol pablo), ni socios, ni clientes, ni asistentes.
--      La base lo exige con rentas_puede_ver() y rentas_puede_editar().
--   3. modulo_permisos de 'rentas': queda solo el Gerente General. Cómo estaba queda guardado en
--      rentas_instalacion para que el deshacer lo deje exactamente igual.
--   4. rentas_recintos puede apuntar a la ficha de Recintos (recinto_id) solo para abrirla; Recintos no cambia.
-- Los documentos van a R2 en rentas/<contrato_id>/.

-- 0. Cómo estaba modulo_permisos ------------------------------------------------------------------

-- Solo la base la lee (sin permisos para la app).
create table public.rentas_instalacion (
  id boolean primary key default true check (id),
  permisos_antes jsonb not null,
  aplicado_en timestamptz not null default now()
);

comment on table public.rentas_instalacion is
  'Rentas: cómo estaba modulo_permisos (modulo = rentas) antes de 20261220120000 (lo usa el deshacer).';

alter table public.rentas_instalacion enable row level security;
revoke all on table public.rentas_instalacion from public, anon, authenticated;
grant all on table public.rentas_instalacion to service_role;

insert into public.rentas_instalacion (permisos_antes)
select coalesce(jsonb_agg(to_jsonb(m) order by m.rol), '[]'::jsonb)
from public.modulo_permisos m
where m.modulo = 'rentas';

-- 1. Quién ve y quién edita ----------------------------------------------------------------------

-- Personas que pueden ver Rentas sin ser Gerente General (solo ver). La app no la lee ni la cambia.
create table public.rentas_lectores (
  usuario_id uuid primary key references auth.users (id) on delete cascade,
  nota text not null default '',
  creado_en timestamptz not null default now()
);

comment on table public.rentas_lectores is 'Rentas: personas que pueden VER la sección (sin editar), además del Gerente General.';

alter table public.rentas_lectores enable row level security;
revoke all on table public.rentas_lectores from public, anon, authenticated;
grant all on table public.rentas_lectores to service_role;

create function public.rentas_puede_ver()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.mi_rol() = 'admin', false)
    or exists (select 1 from public.rentas_lectores where usuario_id = auth.uid());
$$;

create function public.rentas_puede_editar()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.mi_rol() = 'admin', false);
$$;

revoke all on function public.rentas_puede_ver() from public, anon;
revoke all on function public.rentas_puede_editar() from public, anon;
grant execute on function public.rentas_puede_ver() to authenticated;
grant execute on function public.rentas_puede_editar() to authenticated;

-- modulo_permisos: solo el Gerente General (el menú y la página también usan rentas_puede_ver()).
insert into public.modulo_permisos (rol, modulo, puede_ver, puede_editar)
values ('admin', 'rentas', true, true)
on conflict (rol, modulo) do update set puede_ver = true, puede_editar = true;

update public.modulo_permisos
set puede_ver = false, puede_editar = false
where modulo = 'rentas' and rol <> 'admin';

-- Pone la fecha de "actualizado_en" al editar.
create function public.rentas_tocar_actualizado()
returns trigger
language plpgsql
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

-- 2. Tablas ---------------------------------------------------------------------------------------

create table public.rentas_arrendatarios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique check (btrim(nombre) <> ''),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

comment on table public.rentas_arrendatarios is 'Rentas: empresas arrendatarias (un arrendatario puede tener varios contratos).';

create table public.rentas_contactos (
  id uuid primary key default gen_random_uuid(),
  arrendatario_id uuid not null references public.rentas_arrendatarios (id) on delete cascade,
  tipo text not null check (tipo in ('jefe_local', 'pagos', 'gerente')),
  nombre text not null default '',
  cargo text not null default '',
  mail text not null default '',
  celular text not null default '',
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (arrendatario_id, tipo)
);

comment on table public.rentas_contactos is 'Rentas: 3 contactos por arrendatario (Jefe de local, Pagos, Gerente o dueño).';

create table public.rentas_recintos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (btrim(nombre) <> ''),
  sitio text not null,
  grupo text not null default '',
  calle text not null default '',
  recinto_id uuid references public.recintos (id) on delete set null,
  orden integer not null default 0,
  creado_en timestamptz not null default now(),
  unique (sitio, nombre)
);

comment on table public.rentas_recintos is
  'Rentas: locales, bodegas y oficinas como en el Excel de rentas. recinto_id solo sirve para abrir la ficha de Recintos.';

create table public.rentas_contratos (
  id uuid primary key default gen_random_uuid(),
  numero integer not null unique check (numero > 0),
  arrendatario_id uuid not null references public.rentas_arrendatarios (id) on delete restrict,
  unidad_historial text not null default '',
  descripcion text not null default '',
  direccion text not null default '',
  bodega_p1 numeric(12, 2) not null default 0 check (bodega_p1 >= 0),
  bodega_p2 numeric(12, 2) not null default 0 check (bodega_p2 >= 0),
  local_p1 numeric(12, 2) not null default 0 check (local_p1 >= 0),
  oficina_p1 numeric(12, 2) not null default 0 check (oficina_p1 >= 0),
  oficina_p2 numeric(12, 2) not null default 0 check (oficina_p2 >= 0),
  canon_uf numeric(12, 4) check (canon_uf >= 0),
  garantia_uf numeric(12, 4) check (garantia_uf >= 0),
  historial_alzas text not null default '',
  proximo_reajuste_texto text not null default '',
  proximo_reajuste_fecha date,
  inicio_plazo text not null default '',
  vencimiento text not null default '',
  prorroga text not null default '',
  aviso_termino text not null default '',
  notas text not null default '',
  por_confirmar boolean not null default false,
  duda text not null default '',
  estado_2027 text check (
    estado_2027 in ('acordado', 'valor_acordado', 'renovacion_contrato', 'en_negociacion', 'se_va', 'sin_propuesta')
  ),
  renta_objetivo_2027 numeric(12, 4) check (renta_objetivo_2027 >= 0),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

comment on table public.rentas_contratos is
  'Rentas: un contrato por fila del Excel (hoja del mes). Si cubre varios recintos, están "juntos" (rentas_contrato_recintos).';

create table public.rentas_contrato_recintos (
  contrato_id uuid not null references public.rentas_contratos (id) on delete cascade,
  recinto_id uuid not null unique references public.rentas_recintos (id) on delete restrict,
  primary key (contrato_id, recinto_id)
);

comment on table public.rentas_contrato_recintos is 'Rentas: qué recintos cubre cada contrato (un recinto, un contrato).';

create table public.rentas_historial (
  id bigint generated always as identity primary key,
  mes date not null check (extract(day from mes) = 1),
  unidad text not null check (btrim(unidad) <> ''),
  arrendatario text not null default '',
  arrendatario_clave text not null default '',
  renta_uf numeric(12, 4) not null default 0 check (renta_uf >= 0),
  vacante boolean not null default false,
  estimado boolean not null default false,
  nota text not null default '',
  creado_en timestamptz not null default now(),
  unique (mes, unidad),
  check (not vacante or renta_uf = 0)
);

comment on table public.rentas_historial is
  'Rentas: una fila por mes y por local, sacada de las hojas mensuales del Excel (para los indicadores).';

create table public.rentas_documentos (
  id uuid primary key default gen_random_uuid(),
  contrato_id uuid not null references public.rentas_contratos (id) on delete cascade,
  tipo text not null check (tipo in ('contrato', 'anexo', 'acta_entrega', 'otro')),
  nombre_archivo text not null check (btrim(nombre_archivo) <> ''),
  object_key text not null unique,
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  constraint rentas_documentos_carpeta check (
    object_key ~ ('^rentas/' || contrato_id::text || '/[0-9a-f-]{36}(\.[a-z0-9]{1,10})?$')
  )
);

comment on table public.rentas_documentos is 'Rentas: contrato, anexos y actas de entrega (PDF en R2, carpeta rentas/<contrato_id>/).';

create table public.rentas_revisiones (
  id uuid primary key default gen_random_uuid(),
  contrato_id uuid not null references public.rentas_contratos (id) on delete cascade,
  modelo text not null default '',
  documento_ids uuid[] not null default '{}',
  lecturas jsonb not null default '[]'::jsonb check (jsonb_typeof(lecturas) = 'array'),
  decisiones jsonb not null default '{}'::jsonb check (jsonb_typeof(decisiones) = 'object'),
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now()
);

comment on table public.rentas_revisiones is 'Rentas: lecturas de la IA ("Anotado vs. Contrato") y lo que se decidió con cada diferencia.';

create table public.rentas_config (
  id boolean primary key default true check (id),
  meta_conservadora_uf numeric(12, 2) check (meta_conservadora_uf >= 0),
  actualizado_en timestamptz not null default now()
);

comment on table public.rentas_config is 'Rentas: una sola fila con la meta conservadora 2027 (UF al mes).';

insert into public.rentas_config (id) values (true);

create index rentas_contactos_arrendatario_idx on public.rentas_contactos (arrendatario_id);
create index rentas_contratos_arrendatario_idx on public.rentas_contratos (arrendatario_id);
create index rentas_historial_unidad_idx on public.rentas_historial (unidad, mes);
create index rentas_documentos_contrato_idx on public.rentas_documentos (contrato_id);
create index rentas_revisiones_contrato_idx on public.rentas_revisiones (contrato_id, creado_en desc);

create trigger rentas_arrendatarios_actualizado before update on public.rentas_arrendatarios
  for each row execute function public.rentas_tocar_actualizado();
create trigger rentas_contactos_actualizado before update on public.rentas_contactos
  for each row execute function public.rentas_tocar_actualizado();
create trigger rentas_contratos_actualizado before update on public.rentas_contratos
  for each row execute function public.rentas_tocar_actualizado();
create trigger rentas_config_actualizado before update on public.rentas_config
  for each row execute function public.rentas_tocar_actualizado();

-- 3. Permisos de las tablas ----------------------------------------------------------------------
-- Ven: Gerente General y rentas_lectores. Agrega, cambia y borra: solo el Gerente General.
-- El historial solo se agrega (anotar un mes nuevo); no se cambia ni se borra desde la app.

do $$
declare
  t text;
begin
  foreach t in array array[
    'rentas_arrendatarios', 'rentas_contactos', 'rentas_recintos', 'rentas_contratos',
    'rentas_contrato_recintos', 'rentas_historial', 'rentas_documentos', 'rentas_revisiones', 'rentas_config'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon', t);
    execute format('grant all on table public.%I to service_role', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.rentas_puede_ver())',
      'Rentas: ven Gerente General y lectores', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.rentas_puede_editar())',
      'Rentas: agrega Gerente General', t);
    if t <> 'rentas_historial' then
      execute format(
        'create policy %I on public.%I for update to authenticated using (public.rentas_puede_editar()) with check (public.rentas_puede_editar())',
        'Rentas: cambia Gerente General', t);
      execute format(
        'create policy %I on public.%I for delete to authenticated using (public.rentas_puede_editar())',
        'Rentas: borra Gerente General', t);
      execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    else
      execute format('grant select, insert on table public.%I to authenticated', t);
    end if;
  end loop;
end $$;

-- La configuración es una sola fila: no se agrega ni se borra otra.
drop policy "Rentas: agrega Gerente General" on public.rentas_config;
drop policy "Rentas: borra Gerente General" on public.rentas_config;
revoke insert, delete on table public.rentas_config from authenticated;
-- ----- FIN de supabase/migrations/20261220120000_rentas.sql -----

-- ----- c. Verificaciones (si algo falla, se cancela todo) -----
do $$
declare
  t text;
begin
  if (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'rentas\_%') <> 11 then
    raise exception 'No quedaron las 11 tablas nuevas. Cancelado, no cambió nada.';
  end if;
  foreach t in array array['rentas_arrendatarios', 'rentas_config', 'rentas_contactos', 'rentas_contrato_recintos', 'rentas_contratos', 'rentas_documentos', 'rentas_historial', 'rentas_instalacion', 'rentas_lectores', 'rentas_recintos', 'rentas_revisiones'] loop
    if not (select c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relname = t) then
      raise exception 'La tabla % no quedó protegida (RLS). Cancelado, no cambió nada.', t;
    end if;
    if has_table_privilege('anon', 'public.' || t, 'SELECT') then
      raise exception 'Un usuario sin sesión podría leer %. Cancelado, no cambió nada.', t;
    end if;
  end loop;
  if has_table_privilege('authenticated', 'public.rentas_instalacion', 'SELECT')
     or has_table_privilege('authenticated', 'public.rentas_lectores', 'SELECT') then
    raise exception 'La app podría leer rentas_instalacion o rentas_lectores. Cancelado, no cambió nada.';
  end if;
  if (select count(*) from pg_policies where schemaname = 'public' and tablename like 'rentas\_%') <> 32 then
    raise exception 'Faltan reglas de permisos en las tablas nuevas. Cancelado, no cambió nada.';
  end if;
  if not exists (select 1 from public.modulo_permisos where modulo = 'rentas' and rol = 'admin' and puede_ver and puede_editar)
     or exists (select 1 from public.modulo_permisos where modulo = 'rentas' and rol <> 'admin' and (puede_ver or puede_editar)) then
    raise exception 'El permiso del módulo Rentas no quedó solo para el Gerente General. Cancelado, no cambió nada.';
  end if;
  if (select count(*) from public.rentas_instalacion) <> 1 then
    raise exception 'No quedó guardado cómo estaba el permiso de Rentas. Cancelado, no cambió nada.';
  end if;
  if (select recintos from rentas_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(r)::text, '|' order by r.id), '')) from public.recintos r
  ) then
    raise exception 'Algún recinto cambió. Cancelado, no cambió nada.';
  end if;
  if (select otros_permisos from rentas_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(m)::text, '|' order by m.rol, m.modulo), ''))
    from public.modulo_permisos m where m.modulo <> 'rentas'
  ) then
    raise exception 'Cambió el permiso de otro módulo. Cancelado, no cambió nada.';
  end if;
  if (select perfiles from rentas_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(p)::text, '|' order by p.id), '')) from public.perfiles p
  ) then
    raise exception 'Algún usuario cambió. Cancelado, no cambió nada.';
  end if;
end $$;

-- ----- Conteo después: ninguna tabla que ya existía cambia -----
-- (Solo modulo_permisos puede tener 1 fila más: la del Gerente General en Rentas, si no existía.)
update rentas_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint
where to_regclass('public.' || quote_ident(c.tabla)) is not null;

do $$
declare
  cambiadas text;
  agregada integer := (
    select case when exists (select 1 from jsonb_array_elements((select permisos_antes from public.rentas_instalacion)) e
                             where e->>'rol' = 'admin') then 0 else 1 end);
begin
  select string_agg(tabla || ' (' || antes || ' → ' || coalesce(despues::text, 'quitada') || ')', ', ')
  into cambiadas
  from rentas_conteos
  where despues is distinct from antes + (case when tabla = 'modulo_permisos' then agregada else 0 end);
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261220120000', 'rentas', array['-- supabase/migrations/20261220120000_rentas.sql']);

-- Resumen (se ve abajo al terminar).
drop table if exists pg_temp.rentas_resumen;
create temp table rentas_resumen on commit preserve rows as
select tabla as que, antes, despues,
  case when antes = despues then 'igual'
       when tabla = 'modulo_permisos' then 'se agregó la fila del Gerente General en Rentas'
       else 'CAMBIÓ' end as resultado
from rentas_conteos
union all
select '>> permiso Rentas: ' || m.rol, null, null,
  case when m.puede_ver then 've y edita' else 'no la ve' end
from public.modulo_permisos m where m.modulo = 'rentas';

COMMIT;

notify pgrst, 'reload schema';

select * from rentas_resumen order by (que like '>>%') desc, que;
