/**
 * Genera el SQL de Jardines y Banderas (Trabajos › Imagen) desde la configuración de la app, para que los
 * tipos de trabajo y las frecuencias iniciales calcen siempre:
 *   - supabase/migrations/20261219120000_jardines_banderas.sql
 *   - supabase/rollback/20261219120000_jardines_banderas_down.sql
 *   - scripts/aplicar-jardines-banderas-editor-supabase.sql   (para pegar en el editor de Supabase)
 *   - scripts/deshacer-jardines-banderas-editor-supabase.sql  (SOLO EMERGENCIA)
 *
 *   npx tsx scripts/generar-jardines-banderas-sql.ts
 */
import { writeFileSync } from "node:fs";
import { BANDERAS, JARDINES, type ConfigSeccion } from "../src/lib/secciones-imagen/config";
import { ALTO_PLANO, ANCHO_PLANO, JARDINES_INICIALES, LADO_MINIMO } from "../src/lib/plano-centro/zonas";

const VERSION = "20261219120000";
const NOMBRE = "jardines_banderas";
const MIG = `supabase/migrations/${VERSION}_${NOMBRE}.sql`;
const DOWN = `supabase/rollback/${VERSION}_${NOMBRE}_down.sql`;
const APLICAR = "scripts/aplicar-jardines-banderas-editor-supabase.sql";
const DESHACER = "scripts/deshacer-jardines-banderas-editor-supabase.sql";

const lista = (xs: readonly string[]) => xs.map((x) => `'${x}'`).join(", ");
const texto = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** Patrón (LIKE, sobre el nombre en minúsculas) de la subcategoría que ya pudiera existir en Imagen. */
const PATRON: Record<string, string> = { jardines: "jard_n%", banderas: "bandera%" };

const PREFIJO: Record<string, string> = { jardines: "Jardín", banderas: "Bandera" };

/** Nombres de las tablas de una sección. */
function t(s: ConfigSeccion) {
  const p = s.seccion;
  return {
    elementos: `${p}_elementos`,
    frecuencias: `${p}_frecuencias`,
    intervenciones: `${p}_intervenciones`,
    enlace: `${p}_intervencion_elementos`,
    documentos: `${p}_documentos`,
    fotos: `${p}_fotos`,
    ve: `ve_${p}`,
  };
}

const COLUMNAS_PROPIAS: Record<string, string> = {
  jardines: `  superficie_m2 numeric(10, 1) check (superficie_m2 is null or superficie_m2 > 0),
  vegetacion text check (vegetacion is null or char_length(vegetacion) <= 300),
  riego_automatico boolean,
  -- Dónde está en el plano del centro (rectángulo en coordenadas del plano ${ANCHO_PLANO} × ${ALTO_PLANO}). Vacío = sin marcar.
  plano_x numeric(6, 1),
  plano_y numeric(6, 1),
  plano_ancho numeric(6, 1),
  plano_alto numeric(6, 1),
`,
  banderas: `  medidas text check (medidas is null or char_length(medidas) <= 200),
  mastil text check (mastil is null or char_length(mastil) <= 300),
  -- Las retiradas no piden mantención.
  activa boolean not null default true,
`,
};

const RESTRICCIONES_PROPIAS: Record<string, string> = {
  jardines: `,
  constraint jardines_elementos_plano check (
    (plano_x is null and plano_y is null and plano_ancho is null and plano_alto is null)
    or (
      plano_x >= 0 and plano_y >= 0 and plano_ancho >= ${LADO_MINIMO} and plano_alto >= ${LADO_MINIMO}
      and plano_x + plano_ancho <= ${ANCHO_PLANO} and plano_y + plano_alto <= ${ALTO_PLANO}
    )
  )`,
  banderas: "",
};

function seccionSql(s: ConfigSeccion, n: number): string {
  const T = t(s);
  const p = s.seccion;
  const titulo = s.titulo;
  const frecs = s.tipos.map((tipo) => `  ('${tipo}', ${s.frecuenciaInicial[tipo] ?? "null"})`).join(",\n");
  const semilla =
    p === "jardines"
      ? `
-- Las 2 franjas de "Área verde" del frente de Pérez Zujovic (plano de abril 2025). Pablo puede moverlas,
-- renombrarlas, borrarlas o agregar más desde la pantalla.
insert into public.jardines_elementos (codigo, nombre, ubicacion, plano_x, plano_y, plano_ancho, plano_alto, orden) values
${JARDINES_INICIALES.map(
  (j, i) =>
    `  (${texto(j.codigo)}, ${texto(j.nombre)}, ${texto(j.ubicacion)}, ${j.forma.x}, ${j.forma.y}, ${j.forma.ancho}, ${j.forma.alto}, ${i + 1})`,
).join(",\n")};
`
      : `
-- Sin banderas: Pablo las agrega desde la pantalla.
`;

  return `-- ${n}. ${titulo.toUpperCase()} ${"-".repeat(Math.max(4, 80 - titulo.length - 6))}

-- ${n}a. Subcategoría "${titulo}" de Imagen: si ya existe una, le pone la clave; si no, la crea al final de Imagen.
do $$
declare
  n integer;
  v_categoria uuid;
  v_id uuid;
  v_clave text;
  v_protegida boolean;
begin
  if exists (select 1 from public.trabajo_subtipos where clave = '${s.claveSubtipo}') then
    raise exception 'Ya hay una subcategoría con la clave ${s.claveSubtipo}.';
  end if;
  select id into v_categoria from public.trabajo_categorias where clave = 'imagen';
  if v_categoria is null then
    raise exception 'No encontré la categoría Imagen (clave imagen).';
  end if;
  select count(*) into n
  from public.trabajo_subtipos s
  where s.categoria_id = v_categoria and lower(btrim(s.nombre)) like '${PATRON[p]}';
  if n > 1 then
    raise exception 'Hay % subcategorías de Imagen que empiezan con "${PREFIJO[p]}". Debe haber 1 o ninguna.', n;
  end if;
  if n = 1 then
    select s.id, s.clave, s.protegida into v_id, v_clave, v_protegida
    from public.trabajo_subtipos s
    where s.categoria_id = v_categoria and lower(btrim(s.nombre)) like '${PATRON[p]}';
    if v_clave is not null then
      raise exception 'La subcategoría de ${s.plural} ya tiene otra clave interna (%).', v_clave;
    end if;
    update public.trabajo_subtipos
    set clave = '${s.claveSubtipo}', protegida = true
    where id = v_id;
    insert into public.jardines_banderas_instalacion (seccion, subtipo_id, subtipo_creado, clave_antes, protegida_antes)
    values ('${p}', v_id, false, v_clave, v_protegida);
  else
    insert into public.trabajo_subtipos (categoria_id, nombre, orden, clave, protegida)
    values (
      v_categoria,
      '${titulo}',
      (select coalesce(max(orden), 0) + 1 from public.trabajo_subtipos where categoria_id = v_categoria),
      '${s.claveSubtipo}',
      true
    )
    returning id into v_id;
    insert into public.jardines_banderas_instalacion (seccion, subtipo_id, subtipo_creado, clave_antes, protegida_antes)
    values ('${p}', v_id, true, null, null);
  end if;
end $$;

-- ${n}b. Visibilidad: igual que ve_portico(). El Gerente General ve todo; los demás según su visibilidad del menú.
create function public.${T.ve}()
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
      where s.clave = '${s.claveSubtipo}'
        and public.ve_categoria_o_subtipo(s.categoria_id, s.id)
    );
$$;

-- ${n}c. Tablas.

-- Cada ${s.singular}.
create table public.${T.elementos} (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (char_length(btrim(codigo)) between 1 and 20),
  nombre text not null check (char_length(btrim(nombre)) between 1 and 200),
  ubicacion text check (ubicacion is null or char_length(ubicacion) <= 500),
${COLUMNAS_PROPIAS[p]}  notas text check (notas is null or char_length(notas) <= 2000),
  orden integer not null default 0,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  actualizado_en timestamptz not null default now()${RESTRICCIONES_PROPIAS[p]}
);

comment on table public.${T.elementos} is '${titulo}: cada ${s.singular} (Trabajos › Imagen › ${titulo}).';
${semilla}
-- Cada cuántos meses se repite cada tipo de trabajo (una sola frecuencia para toda la sección).
-- meses null = solo cuando se necesita.
create table public.${T.frecuencias} (
  tipo text primary key
    check (tipo in (${lista(s.tipos)})),
  meses integer check (meses is null or meses between 1 and 120)
);

comment on table public.${T.frecuencias} is
  '${titulo}: frecuencia de mantención (meses) por tipo de trabajo; null = cuando se necesite.';

insert into public.${T.frecuencias} (tipo, meses) values
${frecs};

create table public.${T.intervenciones} (
  id uuid primary key default gen_random_uuid(),
  tipos text[] not null
    check (
      cardinality(tipos) between 1 and ${s.tipos.length}
      and tipos <@ array[${lista(s.tipos)}]::text[]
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
  constraint ${T.intervenciones}_fechas check (fecha_termino is null or fecha_termino >= fecha_inicio),
  -- Proveedor solo si lo hace un proveedor; maestros y mano de obra solo si lo hacen los Maestros Bodetek.
  constraint ${T.intervenciones}_ejecutor check (
    (ejecutor = 'proveedor' and maestros is null and mano_obra_neto is null)
    or (ejecutor = 'maestros' and proveedor_id is null)
  )
);

comment on table public.${T.intervenciones} is '${titulo}: trabajos de mantención (programados, en curso o terminados).';

create index ${T.intervenciones}_inicio_idx on public.${T.intervenciones} (fecha_inicio);
create index ${T.intervenciones}_proveedor_idx on public.${T.intervenciones} (proveedor_id);

-- Qué ${s.plural} cubre cada trabajo (uno o varios; el costo se reparte en partes iguales).
-- Un ${s.singular} con trabajos no se puede borrar (on delete restrict).
create table public.${T.enlace} (
  intervencion_id uuid not null references public.${T.intervenciones} (id) on delete cascade,
  elemento_id uuid not null references public.${T.elementos} (id) on delete restrict,
  primary key (intervencion_id, elemento_id)
);

comment on table public.${T.enlace} is '${titulo}: qué ${s.plural} cubre cada trabajo.';

create index ${T.enlace}_elemento_idx on public.${T.enlace} (elemento_id);

create table public.${T.documentos} (
  id uuid primary key default gen_random_uuid(),
  intervencion_id uuid not null references public.${T.intervenciones} (id) on delete cascade,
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
  constraint ${T.documentos}_carpeta check (
    object_key is null
    or (object_key like '${p}/' || intervencion_id::text || '/%' and object_key not like '%..%')
  )
);

comment on table public.${T.documentos} is '${titulo}: cotizaciones, facturas y boletas de cada trabajo (monto neto).';

create index ${T.documentos}_intervencion_idx on public.${T.documentos} (intervencion_id);

create table public.${T.fotos} (
  id uuid primary key default gen_random_uuid(),
  intervencion_id uuid not null references public.${T.intervenciones} (id) on delete cascade,
  momento text not null check (momento in ('antes', 'despues')),
  object_key text not null,
  thumbnail_key text,
  nombre_archivo text check (nombre_archivo is null or char_length(nombre_archivo) <= 300),
  orden integer not null default 0,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  constraint ${T.fotos}_carpeta check (
    object_key like '${p}/' || intervencion_id::text || '/%'
    and object_key not like '%..%'
    and (
      thumbnail_key is null
      or (thumbnail_key like '${p}/' || intervencion_id::text || '/%' and thumbnail_key not like '%..%')
    )
  )
);

comment on table public.${T.fotos} is '${titulo}: fotos Antes y Después de cada trabajo.';

create index ${T.fotos}_intervencion_idx on public.${T.fotos} (intervencion_id, momento, orden);

-- ${n}d. Permisos (como el Pórtico): ven los mismos roles (según su visibilidad del menú); agregan y editan
--     Gerente General, Administrador y Asistente; los trabajos, documentos y fotos los borran solo
--     Gerente General y Administrador. Los ${s.plural} los agregan, mueven, renombran y borran quienes editan
--     (solo se puede borrar un ${s.singular} sin trabajos).
do $$
declare
  t text;
begin
  foreach t in array array[
    '${T.elementos}', '${T.frecuencias}', '${T.intervenciones}', '${T.enlace}', '${T.documentos}', '${T.fotos}'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'', ''socio'', ''cliente'') and public.${T.ve}())',
      '${titulo} ver ' || t, t);
    execute format('revoke all on table public.%I from public, anon', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;

  foreach t in array array['${T.elementos}', '${T.frecuencias}', '${T.intervenciones}', '${T.documentos}', '${T.fotos}'] loop
    execute format(
      'create policy %I on public.%I for update to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.${T.ve}())
       with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.${T.ve}())',
      '${titulo} editar ' || t, t);
  end loop;

  foreach t in array array['${T.elementos}', '${T.intervenciones}', '${T.enlace}', '${T.documentos}', '${T.fotos}'] loop
    execute format(
      'create policy %I on public.%I for insert to authenticated
       with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.${T.ve}())',
      '${titulo} agregar ' || t, t);
  end loop;

  -- Borran quienes editan: los ${s.plural} (sin trabajos) y qué ${s.plural} cubre un trabajo (al editarlo).
  foreach t in array array['${T.elementos}', '${T.enlace}'] loop
    execute format(
      'create policy %I on public.%I for delete to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.${T.ve}())',
      '${titulo} quitar ' || t, t);
  end loop;

  -- Trabajos, documentos y fotos: borran solo Gerente General y Administrador.
  foreach t in array array['${T.intervenciones}', '${T.documentos}', '${T.fotos}'] loop
    execute format(
      'create policy %I on public.%I for delete to authenticated
       using (public.mi_rol() in (''admin'', ''pablo'') and public.${T.ve}())',
      '${titulo} borrar ' || t, t);
  end loop;
end $$;

-- Las frecuencias ya traen sus filas: la app solo las edita. El enlace no se edita: se agrega o se quita.
grant select, update on table public.${T.frecuencias} to authenticated;
grant select, insert, delete on table public.${T.enlace} to authenticated;
grant select, insert, update, delete on table public.${T.elementos} to authenticated;
grant select, insert, update, delete on table public.${T.intervenciones} to authenticated;
grant select, insert, update, delete on table public.${T.documentos} to authenticated;
grant select, insert, update, delete on table public.${T.fotos} to authenticated;

revoke all on function public.${T.ve}() from public, anon;
grant execute on function public.${T.ve}() to authenticated;
`;
}

const migracion = `-- Jardines y Banderas (Trabajos › Imagen). Pedido de Cristóbal (2026-12-19).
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
  'Jardines y Banderas: cómo estaban las subcategorías antes de ${VERSION} (lo usa el deshacer).';

alter table public.jardines_banderas_instalacion enable row level security;
revoke all on table public.jardines_banderas_instalacion from public, anon, authenticated;
grant all on table public.jardines_banderas_instalacion to service_role;

${seccionSql(JARDINES, 1)}
${seccionSql(BANDERAS, 2)}`;

// ------------------------------------------------------------------------------------------------
// Deshacer
// ------------------------------------------------------------------------------------------------

function frecuenciasIniciales(s: ConfigSeccion): string {
  const conMeses = s.tipos.filter((tipo) => s.frecuenciaInicial[tipo] != null);
  return conMeses.map((tipo) => `when '${tipo}' then ${s.frecuenciaInicial[tipo]}`).join(" ");
}

const jardinesIguales = JARDINES_INICIALES.map(
  (j, i) =>
    `(${texto(j.codigo)}, ${texto(j.nombre)}, ${texto(j.ubicacion)}, null::numeric, null::text, null::boolean, null::text, ${j.forma.x}::numeric, ${j.forma.y}::numeric, ${j.forma.ancho}::numeric, ${j.forma.alto}::numeric, ${i + 1})`,
).join(",\n        ");

const deshacer = `-- Deshace ${VERSION}_${NOMBRE}.sql.
-- Quita las tablas de Jardines y Banderas y sus funciones, y deja las subcategorías "Jardines" y "Banderas"
-- EXACTAMENTE como estaban antes (misma clave y misma marca "protegida"), o las borra si las había creado
-- ese SQL. Así el menú queda igual que antes.
-- No toca el Pórtico, Fachadas, Lluvias, Letreros ni otros módulos.
-- Se detiene sin cambiar nada si ya hay trabajos, documentos, fotos o banderas guardados, si los jardines
-- ya no son los 2 iniciales tal cual, o si se cambiaron las frecuencias (se perderían).
-- Los archivos en R2 tampoco se borran aquí.

do $$
declare
  trabajos integer;
  documentos integer;
  fotos integer;
  banderas integer;
begin
  select (select count(*) from public.jardines_intervenciones) + (select count(*) from public.banderas_intervenciones)
    into trabajos;
  select (select count(*) from public.jardines_documentos) + (select count(*) from public.banderas_documentos)
    into documentos;
  select (select count(*) from public.jardines_fotos) + (select count(*) from public.banderas_fotos)
    into fotos;
  select count(*) into banderas from public.banderas_elementos;
  if trabajos > 0 or documentos > 0 or fotos > 0 then
    raise exception 'Hay % trabajos, % documentos y % fotos de Jardines o Banderas que se perderían. No deshice nada.',
      trabajos, documentos, fotos;
  end if;
  if banderas > 0 then
    raise exception 'Hay % banderas anotadas que se perderían. No deshice nada.', banderas;
  end if;
  if exists (
    (select codigo, nombre, ubicacion, superficie_m2, vegetacion, riego_automatico, notas,
            plano_x, plano_y, plano_ancho, plano_alto, orden
     from public.jardines_elementos)
    except
    (values
        ${jardinesIguales})
  ) or (select count(*) from public.jardines_elementos) <> ${JARDINES_INICIALES.length} then
    raise exception 'Los jardines ya se cambiaron (agregados, movidos, renombrados o con datos) y se perderían. No deshice nada.';
  end if;
  if exists (
    select 1 from public.jardines_frecuencias f
    where f.meses is distinct from (case f.tipo ${frecuenciasIniciales(JARDINES)} else null end)
  ) or exists (
    select 1 from public.banderas_frecuencias f
    where f.meses is distinct from (case f.tipo ${frecuenciasIniciales(BANDERAS)} else null end)
  ) then
    raise exception 'Las frecuencias de Jardines o Banderas se cambiaron y se perderían. No deshice nada.';
  end if;
end $$;

drop table public.jardines_fotos;
drop table public.jardines_documentos;
drop table public.jardines_intervencion_elementos;
drop table public.jardines_intervenciones;
drop table public.jardines_frecuencias;
drop table public.jardines_elementos;
drop function public.ve_jardines();

drop table public.banderas_fotos;
drop table public.banderas_documentos;
drop table public.banderas_intervencion_elementos;
drop table public.banderas_intervenciones;
drop table public.banderas_frecuencias;
drop table public.banderas_elementos;
drop function public.ve_banderas();

-- Las subcategorías vuelven a como estaban.
do $$
declare
  r public.jardines_banderas_instalacion%rowtype;
  n integer;
  clave_nueva text;
begin
  if (select count(*) from public.jardines_banderas_instalacion) <> 2 then
    raise exception 'No encontré cómo estaban las 2 subcategorías (jardines_banderas_instalacion). No deshice nada.';
  end if;
  for r in select * from public.jardines_banderas_instalacion order by seccion loop
    clave_nueva := r.seccion;
    if r.subtipo_creado then
      if exists (select 1 from public.trabajos t where t.subtipo_id = r.subtipo_id) then
        raise exception 'La subcategoría % tiene trabajos de otro tipo guardados. No deshice nada.', r.seccion;
      end if;
      -- Una subcategoría protegida no se puede borrar: primero se le quita la marca.
      update public.trabajo_subtipos set clave = null, protegida = false
      where id = r.subtipo_id and clave = clave_nueva;
      get diagnostics n = row_count;
      if n <> 1 then
        raise exception 'Esperaba la subcategoría creada con clave % y no la encontré. No deshice nada.', clave_nueva;
      end if;
      delete from public.trabajo_subtipos where id = r.subtipo_id;
    else
      update public.trabajo_subtipos
      set clave = r.clave_antes, protegida = r.protegida_antes
      where id = r.subtipo_id and clave = clave_nueva;
      get diagnostics n = row_count;
      if n <> 1 then
        raise exception 'Esperaba 1 subcategoría con clave % y encontré %. No deshice nada.', clave_nueva, n;
      end if;
    end if;
  end loop;
end $$;

drop table public.jardines_banderas_instalacion;`;

// ------------------------------------------------------------------------------------------------
// Scripts para el editor de Supabase
// ------------------------------------------------------------------------------------------------

const TABLAS_NUEVAS = [JARDINES, BANDERAS].flatMap((s) => {
  const T = t(s);
  return [T.elementos, T.frecuencias, T.intervenciones, T.enlace, T.documentos, T.fotos];
});
const POLITICAS = 2 * 21;

/** Huella del menú: ignora solo clave y protegida de las subcategorías de Jardines y Banderas de Imagen. */
const HUELLA_SUBTIPOS = `md5(coalesce(string_agg(
     (case when s.categoria_id = (select id from public.trabajo_categorias where clave = 'imagen')
                and (lower(btrim(s.nombre)) like '${PATRON.jardines}' or lower(btrim(s.nombre)) like '${PATRON.banderas}')
           then to_jsonb(s) - 'clave' - 'protegida'
           else to_jsonb(s) end)::text, '|' order by s.id), ''))`;

const aplicar = `-- =============================================================================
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
  if exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}') then
    raise exception '${VERSION} ya está aplicada. No hice nada.';
  end if;
  if to_regclass('public.jardines_banderas_instalacion') is not null
${TABLAS_NUEVAS.map((x) => `     or to_regclass('public.${x}') is not null`).join("\n")} then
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
  (select ${HUELLA_SUBTIPOS} from public.trabajo_subtipos s) as subtipos,
  (select md5(coalesce(string_agg(to_jsonb(p)::text, '|' order by p.id), '')) from public.proveedores p)
    as proveedores;

-- ----- b. Cambios -----
-- ----- INICIO de ${MIG} -----
${migracion.trimEnd()}
-- ----- FIN de ${MIG} -----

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
        and (tablename like 'jardines\\_%' or tablename like 'banderas\\_%')) <> ${POLITICAS} then
    raise exception 'Faltan reglas de permisos en las tablas nuevas. Cancelado, no cambió nada.';
  end if;
  foreach t in array array['jardines_banderas_instalacion', ${lista(TABLAS_NUEVAS)}] loop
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
  if (select count(*) from public.jardines_elementos) <> ${JARDINES_INICIALES.length}
     or (select count(*) from public.banderas_elementos) <> 0
     or (select count(*) from public.jardines_frecuencias) <> ${JARDINES.tipos.length}
     or (select count(*) from public.banderas_frecuencias) <> ${BANDERAS.tipos.length} then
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
    select ${HUELLA_SUBTIPOS}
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
values ('${VERSION}', '${NOMBRE}', array['-- ${MIG}']);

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
select 'jardines_frecuencias (nueva)', 0, (select count(*) from public.jardines_frecuencias), 'nueva, ${JARDINES.tipos.length} tipos'
union all
select 'banderas_elementos (nueva)', 0, (select count(*) from public.banderas_elementos), 'nueva, vacía'
union all
select 'banderas_frecuencias (nueva)', 0, (select count(*) from public.banderas_frecuencias), 'nueva, ${BANDERAS.tipos.length} tipos'
union all
select '>> subcategoría ' || i.seccion, null, null,
  (case when i.subtipo_creado then 'CREADA ahora: ' else 'existente, solo se le puso la clave: ' end)
    || s.nombre || ' (id ' || s.id || ')'
from public.jardines_banderas_instalacion i join public.trabajo_subtipos s on s.id = i.subtipo_id;

COMMIT;

notify pgrst, 'reload schema';

select * from jb_resumen order by (tabla like '>>%') desc, tabla;
`;

const deshacerEditor = `-- =============================================================================
-- JARDINES Y BANDERAS · DESHACER · SOLO EMERGENCIA · SQL para el editor de Supabase
-- =============================================================================
-- Qué hace: quita las 13 tablas de Jardines y Banderas y deja las subcategorías "Jardines" y "Banderas"
-- del menú EXACTAMENTE como estaban antes de aplicar (o las borra si las creó el SQL de aplicar).
-- Se detiene SIN CAMBIAR NADA si ya se guardó algo (trabajos, documentos, fotos, banderas, jardines
-- cambiados o frecuencias cambiadas). Los archivos en R2 no se borran.
-- No toca el Pórtico, Fachadas, Lluvias, Letreros ni otros módulos.
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

do $$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}') then
    raise exception '${VERSION} no está aplicada. No hice nada.';
  end if;
end $$;

-- ----- INICIO de ${DOWN} -----
${deshacer.trimEnd()}
-- ----- FIN de ${DOWN} -----

delete from supabase_migrations.schema_migrations where version = '${VERSION}';

COMMIT;

notify pgrst, 'reload schema';

select
  (select count(*) from public.trabajo_subtipos where clave in ('jardines', 'banderas')) as subcategorias_con_clave_nueva_deben_ser_0,
  to_regclass('public.jardines_elementos') is null and to_regclass('public.banderas_elementos') is null as tablas_quitadas;
`;

writeFileSync(MIG, migracion.trimEnd() + "\n");
writeFileSync(DOWN, deshacer.trimEnd() + "\n");
writeFileSync(APLICAR, aplicar);
writeFileSync(DESHACER, deshacerEditor);
console.log("Listo:", MIG, DOWN, APLICAR, DESHACER);
