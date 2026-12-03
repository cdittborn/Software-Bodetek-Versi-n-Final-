-- =============================================================================
-- FACHADAS REAL · Paso 1 · SQL para el editor de Supabase
-- =============================================================================
-- Qué hace (todo aditivo):
--   1. Crea la tabla fachadas_plano con los datos del plano de las 69 fachadas
--      (código F-01…F-69, unidad, n°, Exterior/Interior, hacia y m² estimados).
--   2. Agrega dos columnas vacías a fachada_intervenciones: costo_mano_obra y costo_materiales.
--   3. Hace que los tipos de trabajo acepten también 'hojalateria'.
--
-- Qué NO hace: no borra ni cambia ninguna fila existente. Las 69 fachadas, sus fotos,
-- la intervención de prueba de la F-21 y todo lo demás quedan igual.
--
-- Cómo funciona:
--   a. Revisa que se pueda aplicar (si ya se aplicó o falta algo, se detiene).
--   b. Cuenta las filas de TODAS las tablas.
--   c. Aplica los cambios.
--   d. Verifica: 69 filas en fachadas_plano, 7.735 m², códigos F-01…F-69, columnas nuevas vacías,
--      hojalatería aceptada.
--   e. Vuelve a contar: ninguna tabla que ya existía puede cambiar su número de filas.
--   Si algo no calza, se cancela TODO (BEGIN … COMMIT) y la base queda como estaba.
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Al final muestra una tabla con el conteo antes y después de cada tabla.
--
-- Para deshacer: scripts/deshacer-fachadas-real-editor-supabase.sql
-- Este archivo se genera con scripts/generar-fachadas-real-sql.ts (no editar a mano).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ----- a. Revisiones previas -----
do $$
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261203120000') then
    raise exception '20261203120000 ya está aplicada. No hice nada.';
  end if;
  if to_regclass('public.fachadas_plano') is not null then
    raise exception 'La tabla fachadas_plano ya existe. No hice nada.';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fachada_intervenciones'
      and column_name in ('costo_mano_obra', 'costo_materiales')
  ) then
    raise exception 'Las columnas de costos ya existen. No hice nada.';
  end if;
  if (select count(*) from public.fachadas where svg_id is not null) <> 69 then
    raise exception 'Se esperaban 69 fachadas del plano (con svg_id). No hice nada.';
  end if;
  if to_regprocedure('public.mi_rol()') is null or to_regprocedure('public.ve_fachadas()') is null then
    raise exception 'Faltan las funciones mi_rol() o ve_fachadas(). No hice nada.';
  end if;
end $$;

-- ----- b. Conteo antes -----
-- (Por si este archivo ya se corrió antes en la misma sesión.)
drop table if exists pg_temp.fr_conteos;
drop table if exists pg_temp.fr_resumen;
create temp table fr_conteos (tabla text primary key, antes bigint, despues bigint) on commit drop;

insert into fr_conteos (tabla, antes)
select c.relname,
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

-- ----- c. Cambios -----
-- ----- INICIO de supabase/migrations/20261203120000_fachadas_real.sql -----
-- Fachadas real (Imagen › Fachadas): datos del plano, costos simples y Hojalatería.
-- ADITIVA. No borra ni cambia filas existentes:
--   1. Tabla nueva fachadas_plano: código F-01…F-69, unidad, n° de fachada, Exterior/Interior,
--      hacia y m² ESTIMADOS de cada una de las 69 fachadas (se une por fachadas.svg_id).
--      Las filas de public.fachadas no se tocan.
--   2. Columnas nuevas, vacías, en fachada_intervenciones: costo_mano_obra y costo_materiales.
--   3. La regla de tipos de trabajo acepta además 'hojalateria'.
-- No aplicar en producción sin OK explícito.

-- ========== 1. Datos del plano ==========
create table public.fachadas_plano (
  fachada_id uuid primary key references public.fachadas (id) on delete cascade,
  codigo text not null unique,
  unidad text not null,
  numero_fachada integer not null,
  tipo text not null,
  hacia text not null,
  m2_estimado numeric(10, 2) not null,
  created_at timestamptz not null default now(),
  constraint fachadas_plano_codigo_check check (codigo ~ '^F-[0-9]{2}$'),
  constraint fachadas_plano_numero_check check (numero_fachada > 0),
  constraint fachadas_plano_tipo_check check (tipo in ('Exterior', 'Interior')),
  constraint fachadas_plano_m2_check check (m2_estimado > 0)
);

comment on table public.fachadas_plano is
  'Datos del plano de fachadas (plano-fachadas-bodetek.json). Uno por fachada. Los m² son estimados: largo del plano por un alto supuesto.';
comment on column public.fachadas_plano.m2_estimado is
  'm² ESTIMADOS, no medidos. Si fachadas.superficie_m2 tiene valor, manda la medida real.';

insert into public.fachadas_plano (fachada_id, codigo, unidad, numero_fachada, tipo, hacia, m2_estimado)
select f.id, v.codigo, v.unidad, v.numero_fachada, v.tipo, v.hacia, v.m2_estimado
from (
  values
  ('s1-bodega-1a-f1', 'F-01', 'Bodega 1A', 1, 'Exterior', 'Calle Iquique', 192),
  ('s1-bodega-1a-f2', 'F-02', 'Bodega 1A', 2, 'Exterior', 'Calle Víctor Jara', 189),
  ('s1-bodega-1b-f1', 'F-03', 'Bodega 1B', 1, 'Exterior', 'Calle Iquique', 145),
  ('s1-bodega-1b-f2', 'F-04', 'Bodega 1B', 2, 'Interior', 'andenes', 66),
  ('s1-bodega-4a-f1', 'F-05', 'Bodega 4A', 1, 'Exterior', 'Calle Iquique', 215),
  ('s1-bodega-4b-f1', 'F-06', 'Bodega 4B', 1, 'Exterior', 'Calle Iquique', 185),
  ('s1-bodega-4b-f2', 'F-07', 'Bodega 4B', 2, 'Interior', 'circulación Sitio 1', 189),
  ('s1-bodega-4b-f3', 'F-08', 'Bodega 4B', 3, 'Interior', 'andenes', 64),
  ('s1-bodega-2a-f1', 'F-09', 'Bodega 2A', 1, 'Interior', 'calle interior Sitio 1', 120),
  ('s1-bodega-2a-f2', 'F-10', 'Bodega 2A', 2, 'Exterior', 'Calle Víctor Jara', 200),
  ('s1-bodega-2b-f1', 'F-11', 'Bodega 2B', 1, 'Interior', 'andenes', 200),
  ('s1-bodega-2b-f2', 'F-12', 'Bodega 2B', 2, 'Interior', 'calle interior Sitio 1', 124),
  ('s1-bodega-3a-f1', 'F-13', 'Bodega 3A', 1, 'Interior', 'calle interior Sitio 1', 120),
  ('s1-bodega-3a-f2', 'F-14', 'Bodega 3A', 2, 'Interior', 'andenes', 200),
  ('s1-bodega-3b2-f1', 'F-15', 'Bodega 3B2', 1, 'Interior', 'andenes', 99),
  ('s1-bodega-3b1-f1', 'F-16', 'Bodega 3B1', 1, 'Interior', 'andenes', 100),
  ('s1-bodega-3b1-f2', 'F-17', 'Bodega 3B1', 2, 'Interior', 'calle interior Sitio 1', 125),
  ('s1-bodega-5-f1', 'F-18', 'Bodega 5', 1, 'Interior', 'circulación Sitio 1', 200),
  ('s1-bodega-5-f2', 'F-19', 'Bodega 5', 2, 'Interior', 'calle interior Sitio 1', 118),
  ('s1-bodega-5-f3', 'F-20', 'Bodega 5', 3, 'Interior', 'andenes', 200),
  ('s1-local-1-f1', 'F-21', 'Local 1', 1, 'Interior', 'calle interior Sitio 1', 88),
  ('s1-local-1-f2', 'F-22', 'Local 1', 2, 'Interior', 'corredor cubierto', 88),
  ('s1-local-1-f3', 'F-23', 'Local 1', 3, 'Exterior', 'Calle Víctor Jara', 105),
  ('s1-local-2-3-f1', 'F-24', 'Local 2 y 3', 1, 'Interior', 'calle interior Sitio 1', 133),
  ('s1-local-2-3-f2', 'F-25', 'Local 2 y 3', 2, 'Interior', 'corredor cubierto', 133),
  ('s1-local-4-f1', 'F-26', 'Local 4', 1, 'Interior', 'calle interior Sitio 1', 91),
  ('s1-local-4-f2', 'F-27', 'Local 4', 2, 'Interior', 'corredor cubierto', 91),
  ('s1-local-5-f1', 'F-28', 'Local 5', 1, 'Interior', 'calle interior Sitio 1', 44),
  ('s1-local-5-f2', 'F-29', 'Local 5', 2, 'Interior', 'corredor cubierto', 44),
  ('s1-local-6-f1', 'F-30', 'Local 6', 1, 'Interior', 'calle interior Sitio 1', 36),
  ('s1-locales-6-7-f1', 'F-31', 'Local 6 + Local 7', 1, 'Interior', 'pasillo', 186),
  ('s1-local-6-f2', 'F-32', 'Local 6', 2, 'Interior', 'corredor cubierto', 86),
  ('s1-local-7-f1', 'F-33', 'Local 7', 1, 'Interior', 'calle interior Sitio 1', 92),
  ('s1-local-7-f2', 'F-34', 'Local 7', 2, 'Interior', 'acceso principal', 105),
  ('s1-local-7-f3', 'F-35', 'Local 7', 3, 'Interior', 'corredor cubierto', 92),
  ('s1-acceso-f1', 'F-36', 'Acceso principal', 1, 'Exterior', 'Calle Iquique', 53),
  ('s1-comedor-f1', 'F-37', 'Comedor', 1, 'Interior', 'calle interior Sitio 1', 51),
  ('s1-taller-maestros-f1', 'F-38', 'Taller de maestros', 1, 'Interior', 'acceso principal', 66),
  ('s1-banos-comunes-f1', 'F-39', 'Baños comunes', 1, 'Interior', 'acceso principal', 80),
  ('s2-frente-iquique-f1', 'F-40', 'Bodegas S-5 a S-1', 1, 'Exterior', 'Calle Iquique', 508),
  ('s2-bodega-s5-f1', 'F-41', 'Bodega S-5', 1, 'Interior', 'circulación Sitio 2', 102),
  ('s2-bodega-s5-f2', 'F-42', 'Bodega S-5', 2, 'Interior', 'acceso principal', 86),
  ('s2-bodega-s4-f1', 'F-43', 'Bodega S-4', 1, 'Interior', 'circulación Sitio 2', 111),
  ('s2-bodega-s3-f1', 'F-44', 'Bodega S-3', 1, 'Interior', 'circulación Sitio 2', 69),
  ('s2-bodega-s3-f2', 'F-45', 'Bodega S-3', 2, 'Interior', 'circulación Sitio 2', 51),
  ('s2-bodega-s3-f3', 'F-46', 'Bodega S-3', 3, 'Interior', 'circulación Sitio 2', 66),
  ('s2-bodega-s2-f1', 'F-47', 'Bodega S-2', 1, 'Interior', 'circulación Sitio 2', 64),
  ('s2-bodega-s1-f1', 'F-48', 'Bodega S-1', 1, 'Interior', 'circulación Sitio 2', 266),
  ('s2-bodega-s6-f1', 'F-49', 'Bodega S-6', 1, 'Interior', 'circulación Sitio 2', 78),
  ('s2-bodega-s6-f2', 'F-50', 'Bodega S-6', 2, 'Interior', 'circulación Sitio 2', 76),
  ('s2-recinto-4-f1', 'F-51', 'Recinto 4', 1, 'Interior', 'circulación Sitio 2', 209),
  ('s2-oficina-10-f1', 'F-52', 'Of. 10', 1, 'Interior', 'circulación Sitio 2', 24),
  ('s2-oficina-10-f2', 'F-53', 'Of. 10', 2, 'Interior', 'circulación Sitio 2', 51),
  ('s2-bodega-6-f1', 'F-54', 'Bodega 6', 1, 'Interior', 'circulación Sitio 2', 33),
  ('s2-bodega-6-f2', 'F-55', 'Bodega 6', 2, 'Interior', 'circulación Sitio 2', 167),
  ('s2-local-1-2-f1', 'F-56', 'Local 1 y 2', 1, 'Interior', 'circulación Sitio 2', 21),
  ('s2-locales-1-2-3-f1', 'F-57', 'Local 1 y 2 + Local 3', 1, 'Interior', 'circulación Sitio 2', 108),
  ('s2-local-1-2-f2', 'F-58', 'Local 1 y 2', 2, 'Exterior', 'Av. Edmundo Pérez Zujovic', 137),
  ('s2-local-1-2-f3', 'F-59', 'Local 1 y 2', 3, 'Interior', 'circulación Sitio 2', 116),
  ('s2-local-3-f1', 'F-60', 'Local 3', 1, 'Exterior', 'Av. Edmundo Pérez Zujovic', 65),
  ('s2-locales-4-5-f1', 'F-61', 'Local 4 + Local 5', 1, 'Exterior', 'Calle Huasco', 133),
  ('s2-local-4-f1', 'F-62', 'Local 4', 1, 'Exterior', 'Av. Edmundo Pérez Zujovic', 63),
  ('s2-local-5-f1', 'F-63', 'Local 5', 1, 'Exterior', 'Av. Edmundo Pérez Zujovic', 67),
  ('s2-cierre-huasco-f1', 'F-64', 'Cierre Calle Huasco', 1, 'Exterior', 'Calle Huasco', 94),
  ('s2-cierre-huasco-f2', 'F-65', 'Cierre Calle Huasco', 2, 'Exterior', 'Calle Huasco', 38),
  ('s2-cierre-huasco-f3', 'F-66', 'Cierre Calle Huasco', 3, 'Exterior', 'Calle Huasco', 39),
  ('s2-cierre-huasco-f4', 'F-67', 'Cierre Calle Huasco', 4, 'Exterior', 'Calle Huasco', 58),
  ('s2-bodega-maestros-f1', 'F-68', 'Bodega de maestros', 1, 'Interior', 'circulación Sitio 2', 53),
  ('s2-oficina-admin-f1', 'F-69', 'Oficina administración', 1, 'Interior', 'circulación Sitio 2', 67)
) as v (svg_id, codigo, unidad, numero_fachada, tipo, hacia, m2_estimado)
join public.fachadas f on f.svg_id = v.svg_id;

alter table public.fachadas_plano enable row level security;
revoke all on table public.fachadas_plano from public, anon, authenticated;
grant select on table public.fachadas_plano to authenticated;
grant all on table public.fachadas_plano to service_role;

-- Solo lectura desde la app: los datos del plano se cargan con SQL.
create policy "Roles can select fachadas_plano" on public.fachadas_plano
  for select to authenticated
  using (public.mi_rol() in ('admin', 'pablo', 'asistente', 'socio', 'cliente'));

create policy "Visibilidad fachadas" on public.fachadas_plano
  as restrictive for select to authenticated
  using (public.ve_fachadas());

-- ========== 2. Costos simples de cada intervención ==========
alter table public.fachada_intervenciones
  add column costo_mano_obra integer,
  add column costo_materiales integer;

alter table public.fachada_intervenciones
  add constraint fachada_intervenciones_costo_mano_obra_check
    check (costo_mano_obra is null or costo_mano_obra >= 0),
  add constraint fachada_intervenciones_costo_materiales_check
    check (costo_materiales is null or costo_materiales >= 0);

comment on column public.fachada_intervenciones.costo_mano_obra is
  'Costo de mano de obra en pesos. Estimado mientras la intervención no está terminada; solo suma a los indicadores cuando está terminada.';
comment on column public.fachada_intervenciones.costo_materiales is
  'Costo de materiales en pesos. Mismo criterio que costo_mano_obra.';

-- ========== 3. Hojalatería como cuarto tipo ==========
alter table public.fachada_intervencion_tipos
  drop constraint fachada_intervencion_tipos_tipo_check;

alter table public.fachada_intervencion_tipos
  add constraint fachada_intervencion_tipos_tipo_check
    check (tipo in ('limpieza', 'reparacion', 'pintura', 'hojalateria'));
-- ----- FIN de supabase/migrations/20261203120000_fachadas_real.sql -----

-- ----- d. Verificación -----
do $$
declare
  n int;
  m2 numeric;
  def text;
begin
  select count(*), coalesce(sum(m2_estimado), 0) into n, m2 from public.fachadas_plano;
  if n <> 69 then
    raise exception 'fachadas_plano quedó con % filas (se esperaban 69). Cancelado, no cambió nada.', n;
  end if;
  if m2 <> 7735 then
    raise exception 'La suma de m² estimados es % (se esperaban 7.735). Cancelado, no cambió nada.', m2;
  end if;
  if (select count(distinct codigo) from public.fachadas_plano) <> 69
     or (select min(codigo) from public.fachadas_plano) <> 'F-01'
     or (select max(codigo) from public.fachadas_plano) <> 'F-69' then
    raise exception 'Los códigos no van de F-01 a F-69 sin repetirse. Cancelado, no cambió nada.';
  end if;
  if exists (
    select 1 from public.fachada_intervenciones
    where costo_mano_obra is not null or costo_materiales is not null
  ) then
    raise exception 'Las columnas de costos nuevas no quedaron vacías. Cancelado, no cambió nada.';
  end if;
  select pg_get_constraintdef(oid) into def
  from pg_constraint where conname = 'fachada_intervencion_tipos_tipo_check';
  if def is null or def not like '%hojalateria%' or def not like '%limpieza%'
     or def not like '%reparacion%' or def not like '%pintura%' then
    raise exception 'La regla de tipos no quedó con los 4 tipos (%). Cancelado, no cambió nada.', def;
  end if;
end $$;

-- ----- e. Conteo después: ninguna tabla existente cambia -----
update fr_conteos c
set despues = (xpath('/row/n/text()', query_to_xml(
  format('select count(*) as n from public.%I', c.tabla), false, true, '')))[1]::text::bigint;

do $$
declare
  cambiadas text;
begin
  select string_agg(tabla || ' (' || antes || ' → ' || despues || ')', ', ')
  into cambiadas
  from fr_conteos
  where antes is distinct from despues;
  if cambiadas is not null then
    raise exception 'Cambió el número de filas de: %. Cancelado, no cambió nada.', cambiadas;
  end if;
end $$;

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261203120000', 'fachadas_real', array['-- supabase/migrations/20261203120000_fachadas_real.sql']);

-- Resumen (se ve abajo al terminar).
create temp table fr_resumen on commit preserve rows as
select tabla, antes, despues,
  case when antes = despues then 'igual' else 'CAMBIÓ' end as resultado
from fr_conteos
union all
select 'fachadas_plano (NUEVA)', 0, (select count(*) from public.fachadas_plano), 'nueva: 69 esperadas';

COMMIT;

notify pgrst, 'reload schema';

select * from fr_resumen order by tabla;
