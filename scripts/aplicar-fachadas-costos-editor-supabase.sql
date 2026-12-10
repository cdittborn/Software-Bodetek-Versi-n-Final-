-- =============================================================================
-- FACHADAS · Costos (metodología de la planilla de Pablo) · SQL para el editor de Supabase
-- =============================================================================
-- Qué hace (aditivo):
--   1. Agrega a las intervenciones el campo "m² trabajados", VACÍO y opcional.
--   2. Crea 3 tablas nuevas y VACÍAS:
--        - fachada_documento_repartos: reparto de una factura o boleta entre intervenciones.
--        - fachada_remuneraciones: remuneración total del personal Bodetek y horas del mes.
--        - fachada_remuneracion_horas: horas aproximadas de cada intervención en el mes.
--      Remuneración y horas: solo las ven y editan el Gerente General y el Administrador.
--
-- Qué NO hace: no borra nada, no agrega ni quita filas de lo que ya existe y no cambia ningún dato
-- (intervenciones, documentos, montos, archivos, fotos). Una factura sin reparto sigue contando
-- 100% para su intervención. No toca Lluvias ni otros módulos.
--
-- Cómo funciona:
--   a. Revisa que se pueda aplicar (si ya se aplicó, se detiene).
--   b. Cuenta las filas de TODAS las tablas y toma una "huella" de intervenciones y documentos.
--   c. Hace los cambios.
--   d. Verifica: las tablas nuevas existen, están vacías y con permisos; la columna nueva está vacía;
--      intervenciones y documentos quedaron idénticos.
--   e. Vuelve a contar: ninguna tabla que ya existía puede cambiar su número de filas.
--   Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Al final muestra una tabla con el conteo antes y después de cada tabla.
--
-- Antes (solo lectura): fachadas-costos-0-contar.sql
-- Para revisar después: verificar-fachadas-costos.sql (solo lectura).
-- Para deshacer: deshacer-fachadas-costos-editor-supabase.sql
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ----- a. Revisiones previas -----
do $$
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261211120000') then
    raise exception '20261211120000 ya está aplicada. No hice nada.';
  end if;
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261210120000') then
    raise exception 'Falta aplicar antes la nota en documentos (20261210120000). No hice nada.';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fachada_intervenciones' and column_name = 'm2_trabajados'
  ) then
    raise exception 'La columna fachada_intervenciones.m2_trabajados ya existe. No hice nada.';
  end if;
  if to_regclass('public.fachada_documento_repartos') is not null
     or to_regclass('public.fachada_remuneraciones') is not null
     or to_regclass('public.fachada_remuneracion_horas') is not null then
    raise exception 'Alguna de las tablas nuevas ya existe. No hice nada.';
  end if;
end $$;

-- ----- b. Conteo antes y huellas -----
drop table if exists pg_temp.fc_conteos;
drop table if exists pg_temp.fc_huella;
drop table if exists pg_temp.fc_resumen;
create temp table fc_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;
insert into fc_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

create temp table fc_huella on commit drop as
select
  (select md5(coalesce(string_agg(to_jsonb(i)::text, '|' order by i.id), '')) from public.fachada_intervenciones i)
    as intervenciones,
  (select md5(coalesce(string_agg(to_jsonb(d)::text, '|' order by d.id), '')) from public.fachada_documentos d)
    as documentos;

-- ----- c. Cambios -----
-- ----- INICIO de supabase/migrations/20261211120000_fachadas_costos.sql -----
-- Fachadas · costos con la metodología de la planilla de Pablo (Imagen › Fachadas). Pedido de Cristóbal.
-- ADITIVA. No borra, no actualiza y no agrega filas a tablas existentes:
--   1. fachada_intervenciones.m2_trabajados: columna nueva VACÍA y opcional (m² del trabajo si no es
--      la fachada entera; vacío = los m² de la fachada). Sirve para el valor m² = cotización ÷ m².
--   2. fachada_documento_repartos (tabla nueva, vacía): reparto de una factura o boleta entre varias
--      intervenciones (o una parte "Fuera de Fachadas"). Un documento sin reparto cuenta 100% para
--      su intervención, igual que hoy. Permisos iguales a fachada_documentos.
--   3. fachada_remuneraciones (tabla nueva, vacía): remuneración total del personal Bodetek por mes
--      y horas totales trabajadas (valor hora = total ÷ horas).
--   4. fachada_remuneracion_horas (tabla nueva, vacía): horas aproximadas de cada intervención en el mes
--      (monto asignado = horas × valor hora).
--      3 y 4: SOLO Gerente General (admin) y Administrador (pablo) pueden verlas y editarlas.
-- No toca Lluvias ni otros módulos. No aplicar en producción sin OK explícito.

-- ---------------------------------------------------------------------------
-- 1. m² trabajados
-- ---------------------------------------------------------------------------
alter table public.fachada_intervenciones
  add column m2_trabajados numeric(10, 2);

alter table public.fachada_intervenciones
  add constraint fachada_intervenciones_m2_trabajados_check
    check (m2_trabajados is null or m2_trabajados > 0);

comment on column public.fachada_intervenciones.m2_trabajados is
  'm² trabajados (opcional). Vacío = m² de la fachada (medidos o estimados). Valor m² = cotización de servicio ÷ m².';

-- ---------------------------------------------------------------------------
-- 2. Reparto de facturas y boletas
-- ---------------------------------------------------------------------------
create table public.fachada_documento_repartos (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid not null
    references public.fachada_documentos (id) on delete cascade,
  -- null = parte "Fuera de Fachadas" (no suma). restrict: no se borra una intervención que recibe una parte
  -- sin antes sacarla del reparto (así nunca queda una factura descuadrada sin aviso).
  intervencion_id uuid
    references public.fachada_intervenciones (id) on delete restrict,
  detalle_fuera text,
  monto_neto integer not null,
  created_at timestamptz not null default now(),
  created_by uuid references public.perfiles (id),
  constraint fachada_documento_repartos_monto_check check (monto_neto >= 0),
  constraint fachada_documento_repartos_destino_check check (
    (intervencion_id is not null and detalle_fuera is null)
    or (intervencion_id is null and detalle_fuera is not null and length(btrim(detalle_fuera)) > 0)
  ),
  constraint fachada_documento_repartos_detalle_largo_check
    check (detalle_fuera is null or char_length(detalle_fuera) <= 500)
);

comment on table public.fachada_documento_repartos is
  'Partes de una factura o boleta de Fachadas (montos netos). Sin filas = 100% para la intervención del documento. '
  'La app exige que las partes sumen el neto del documento.';

create unique index fachada_documento_repartos_intervencion_unica
  on public.fachada_documento_repartos (documento_id, intervencion_id)
  where intervencion_id is not null;

create unique index fachada_documento_repartos_fuera_unica
  on public.fachada_documento_repartos (documento_id)
  where intervencion_id is null;

create index fachada_documento_repartos_intervencion_idx
  on public.fachada_documento_repartos (intervencion_id);

-- ---------------------------------------------------------------------------
-- 3. Remuneración del personal Bodetek por mes
-- ---------------------------------------------------------------------------
create table public.fachada_remuneraciones (
  id uuid primary key default gen_random_uuid(),
  -- Primer día del mes (2026-11-01 = noviembre 2026).
  mes date not null,
  monto_total integer not null,
  horas_totales numeric(8, 2) not null,
  nota text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.perfiles (id),
  constraint fachada_remuneraciones_mes_unico unique (mes),
  constraint fachada_remuneraciones_mes_check check (mes = date_trunc('month', mes)::date),
  constraint fachada_remuneraciones_monto_check check (monto_total > 0),
  constraint fachada_remuneraciones_horas_check check (horas_totales > 0),
  constraint fachada_remuneraciones_nota_largo_check check (nota is null or char_length(nota) <= 2000)
);

comment on table public.fachada_remuneraciones is
  'Remuneración total del personal Bodetek y horas totales trabajadas en el mes. Valor hora = monto_total ÷ horas_totales. '
  'Solo Gerente General y Administrador.';

create trigger fachada_remuneraciones_set_updated_at
  before update on public.fachada_remuneraciones
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Horas por intervención en el mes
-- ---------------------------------------------------------------------------
create table public.fachada_remuneracion_horas (
  id uuid primary key default gen_random_uuid(),
  remuneracion_id uuid not null
    references public.fachada_remuneraciones (id) on delete cascade,
  intervencion_id uuid not null
    references public.fachada_intervenciones (id) on delete restrict,
  horas numeric(8, 2) not null,
  created_at timestamptz not null default now(),
  created_by uuid references public.perfiles (id),
  constraint fachada_remuneracion_horas_check check (horas > 0),
  constraint fachada_remuneracion_horas_unica unique (remuneracion_id, intervencion_id)
);

comment on table public.fachada_remuneracion_horas is
  'Horas aproximadas del personal Bodetek en una intervención de Fachadas durante el mes. '
  'Monto asignado = horas × valor hora del mes. Solo Gerente General y Administrador.';

create index fachada_remuneracion_horas_intervencion_idx
  on public.fachada_remuneracion_horas (intervencion_id);

-- ---------------------------------------------------------------------------
-- 5. Permisos (RLS)
-- ---------------------------------------------------------------------------

-- Repartos: igual que fachada_documentos (ver: todos los roles; crear y editar: admin, pablo y asistente;
-- borrar: admin y pablo) + la misma restricción por persona de Fachadas (ve_fachadas).
alter table public.fachada_documento_repartos enable row level security;

create policy "Roles can select fachada_documento_repartos" on public.fachada_documento_repartos
  for select to authenticated
  using (public.mi_rol() in ('admin', 'pablo', 'asistente', 'socio', 'cliente'));

create policy "Admin pablo asistente can insert fachada_documento_repartos" on public.fachada_documento_repartos
  for insert to authenticated
  with check (public.mi_rol() in ('admin', 'pablo', 'asistente'));

create policy "Admin pablo asistente can update fachada_documento_repartos" on public.fachada_documento_repartos
  for update to authenticated
  using (public.mi_rol() in ('admin', 'pablo', 'asistente'))
  with check (public.mi_rol() in ('admin', 'pablo', 'asistente'));

create policy "Admin pablo can delete fachada_documento_repartos" on public.fachada_documento_repartos
  for delete to authenticated
  using (public.mi_rol() in ('admin', 'pablo'));

create policy "Visibilidad fachadas" on public.fachada_documento_repartos
  as restrictive for select to authenticated
  using (public.ve_fachadas());

grant select, insert, update, delete on table public.fachada_documento_repartos to authenticated;
grant all on table public.fachada_documento_repartos to service_role;

-- Remuneración y horas: SOLO admin (Gerente General) y pablo (Administrador), para todo.
do $$
declare
  t text;
begin
  foreach t in array array['fachada_remuneraciones', 'fachada_remuneracion_horas']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.mi_rol() in (''admin'', ''pablo''))',
      'Admin pablo can select ' || t, t
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.mi_rol() in (''admin'', ''pablo''))',
      'Admin pablo can insert ' || t, t
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.mi_rol() in (''admin'', ''pablo'')) with check (public.mi_rol() in (''admin'', ''pablo''))',
      'Admin pablo can update ' || t, t
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.mi_rol() in (''admin'', ''pablo''))',
      'Admin pablo can delete ' || t, t
    );
    execute format(
      'create policy "Visibilidad fachadas" on public.%I as restrictive for select to authenticated using (public.ve_fachadas())',
      t
    );
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;
-- ----- FIN de supabase/migrations/20261211120000_fachadas_costos.sql -----

-- ----- d. Verificación -----
do $$
declare
  t text;
  n int;
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fachada_intervenciones' and column_name = 'm2_trabajados'
  ) then
    raise exception 'La columna m2_trabajados no quedó creada. Cancelado, no cambió nada.';
  end if;
  select count(*) into n from public.fachada_intervenciones where m2_trabajados is not null;
  if n > 0 then
    raise exception 'La columna m2_trabajados no quedó vacía. Cancelado, no cambió nada.';
  end if;
  foreach t in array array['fachada_documento_repartos', 'fachada_remuneraciones', 'fachada_remuneracion_horas']
  loop
    if to_regclass('public.' || t) is null then
      raise exception 'La tabla % no quedó creada. Cancelado, no cambió nada.', t;
    end if;
    execute format('select count(*) from public.%I', t) into n;
    if n > 0 then
      raise exception 'La tabla % no quedó vacía. Cancelado, no cambió nada.', t;
    end if;
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then
      raise exception 'La tabla % quedó sin permisos (RLS). Cancelado, no cambió nada.', t;
    end if;
    select count(*) into n from pg_policies where schemaname = 'public' and tablename = t;
    if n <> 5 then
      raise exception 'La tabla % tiene % reglas de permiso (se esperaban 5). Cancelado, no cambió nada.', t, n;
    end if;
  end loop;
  -- Remuneración y horas: ninguna regla puede dejar ver o editar a otros roles.
  if exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename in ('fachada_remuneraciones', 'fachada_remuneracion_horas')
      and (coalesce(qual, '') ~ '(asistente|socio|cliente)' or coalesce(with_check, '') ~ '(asistente|socio|cliente)')
  ) then
    raise exception 'La remuneración quedaría visible para otros roles. Cancelado, no cambió nada.';
  end if;
  if (select intervenciones from fc_huella) is distinct from (
    select md5(coalesce(string_agg((to_jsonb(i) - 'm2_trabajados')::text, '|' order by i.id), ''))
    from public.fachada_intervenciones i
  ) then
    raise exception 'Alguna intervención cambió. Cancelado, no cambió nada.';
  end if;
  if (select documentos from fc_huella) is distinct from (
    select md5(coalesce(string_agg(to_jsonb(d)::text, '|' order by d.id), '')) from public.fachada_documentos d
  ) then
    raise exception 'Algún documento cambió. Cancelado, no cambió nada.';
  end if;
end $$;

-- ----- e. Conteo después: ninguna tabla que ya existía cambia -----
update fc_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint;

do $$
declare
  cambiadas text;
begin
  select string_agg(tabla || ' (' || antes || ' → ' || despues || ')', ', ')
  into cambiadas
  from fc_conteos
  where antes is distinct from despues;
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261211120000', 'fachadas_costos', array['-- supabase/migrations/20261211120000_fachadas_costos.sql']);

-- Resumen (se ve abajo al terminar).
create temp table fc_resumen on commit preserve rows as
select tabla, antes, despues,
  case when antes = despues then 'igual' else 'CAMBIÓ' end as resultado
from fc_conteos
union all
select 'fachada_documento_repartos (nueva)', 0, (select count(*) from public.fachada_documento_repartos), 'nueva: vacía, 0 esperadas'
union all
select 'fachada_remuneraciones (nueva)', 0, (select count(*) from public.fachada_remuneraciones), 'nueva: vacía, 0 esperadas'
union all
select 'fachada_remuneracion_horas (nueva)', 0, (select count(*) from public.fachada_remuneracion_horas), 'nueva: vacía, 0 esperadas'
union all
select 'intervenciones con m² trabajados (columna nueva)', 0,
  (select count(*) from public.fachada_intervenciones where m2_trabajados is not null), 'nueva: vacía, 0 esperadas';

COMMIT;

notify pgrst, 'reload schema';

select * from fc_resumen order by tabla;
