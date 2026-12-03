/**
 * Genera la migración de Fachadas real y su versión para el editor de Supabase.
 *   npx tsx scripts/generar-fachadas-real-sql.ts
 *
 * Fuente de los 69 valores: src/app/dev/fachadas-v2/esqueleto/fachadasDelPlano.ts
 * (plano-fachadas-bodetek.json, entregado el 2026-12-03).
 * Un test (src/lib/fachadas/sql-real.test.ts) comprueba que los archivos generados calzan.
 */
import { writeFileSync } from "node:fs";
import { FACHADAS_DEL_PLANO } from "../src/app/dev/fachadas-v2/esqueleto/fachadasDelPlano";

export const VERSION = "20261203120000";
export const NOMBRE = "fachadas_real";
export const RUTA_MIGRACION = `supabase/migrations/${VERSION}_${NOMBRE}.sql`;
export const RUTA_EDITOR = "scripts/aplicar-fachadas-real-editor-supabase.sql";

const texto = (s: string) => `'${s.replace(/'/g, "''")}'`;

export function valoresPlano(): string {
  return FACHADAS_DEL_PLANO.map(
    (f) =>
      `  (${texto(f.idPlano)}, ${texto(f.codigo)}, ${texto(f.unidad)}, ${f.numero}, ${texto(f.tipo)}, ${texto(f.hacia)}, ${f.m2Estimado})`,
  ).join(",\n");
}

export function migracion(): string {
  return `-- Fachadas real (Imagen › Fachadas): datos del plano, costos simples y Hojalatería.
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
${valoresPlano()}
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
`;
}

export function editor(): string {
  return `-- =============================================================================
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
  if exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}') then
    raise exception '${VERSION} ya está aplicada. No hice nada.';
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
-- ----- INICIO de ${RUTA_MIGRACION} -----
${migracion()}-- ----- FIN de ${RUTA_MIGRACION} -----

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
values ('${VERSION}', '${NOMBRE}', array['-- ${RUTA_MIGRACION}']);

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
`;
}

if (process.argv[1]?.endsWith("generar-fachadas-real-sql.ts")) {
  writeFileSync(RUTA_MIGRACION, migracion());
  writeFileSync(RUTA_EDITOR, editor());
  console.log(`Escribí ${RUTA_MIGRACION} y ${RUTA_EDITOR}`);
}
