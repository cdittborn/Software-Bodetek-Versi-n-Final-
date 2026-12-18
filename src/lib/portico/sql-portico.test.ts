import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FRECUENCIA_INICIAL, PARTES_PORTICO, TIPOS_PORTICO } from "@/lib/portico/logica";
import { carpetaPortico, intervencionDeCarpetaPortico, porticoHref, porticoIntervencionHref } from "@/lib/portico/rutas";

const leer = (ruta: string) => readFileSync(ruta, "utf8").replace(/\r\n/g, "\n");

const MIG = "supabase/migrations/20261218120000_portico_entrada.sql";
const DOWN = "supabase/rollback/20261218120000_portico_entrada_down.sql";
const APLICAR = "scripts/aplicar-portico-entrada-editor-supabase.sql";
const DESHACER = "scripts/deshacer-portico-entrada-editor-supabase.sql";

function bloque(texto: string, ruta: string): string {
  const inicio = `-- ----- INICIO de ${ruta} -----\n`;
  const fin = `\n-- ----- FIN de ${ruta} -----`;
  const i = texto.indexOf(inicio);
  const j = texto.indexOf(fin);
  assert.ok(i >= 0 && j > i, `No encontré el bloque de ${ruta}`);
  return texto.slice(i + inicio.length, j);
}

const sinComentarios = (sql: string) => sql.replace(/--.*$/gm, "");
const lista = (xs: readonly string[]) => xs.map((x) => `'${x}'`).join(", ");

test("SQL pórtico: los scripts del editor llevan la migración y el deshacer tal cual, en una transacción", () => {
  assert.equal(bloque(leer(APLICAR), MIG), leer(MIG).trimEnd());
  assert.equal(bloque(leer(DESHACER), DOWN), leer(DOWN).trimEnd());
  for (const s of [APLICAR, DESHACER]) {
    assert.match(leer(s), /^BEGIN;$/m);
    assert.match(leer(s), /^COMMIT;$/m);
  }
});

test("SQL pórtico: tipos, partes y frecuencias iniciales iguales a los de la app", () => {
  const sql = leer(MIG);
  assert.ok(sql.includes(`check (tipo in (${lista(TIPOS_PORTICO)}))`), "tipos de portico_frecuencias");
  assert.ok(sql.includes(`tipos <@ array[${lista(TIPOS_PORTICO)}]::text[]`), "tipos de portico_intervenciones");
  assert.ok(sql.includes(`partes <@ array[${lista(PARTES_PORTICO)}]::text[]`), "partes de portico_intervenciones");
  for (const tipo of TIPOS_PORTICO) {
    const meses = FRECUENCIA_INICIAL[tipo];
    assert.ok(sql.includes(`('${tipo}', ${meses ?? "null"})`), `frecuencia inicial de ${tipo}`);
  }
  // El deshacer revisa las mismas frecuencias iniciales.
  const down = leer(DOWN);
  for (const tipo of TIPOS_PORTICO) {
    const meses = FRECUENCIA_INICIAL[tipo];
    if (meses != null) assert.ok(down.includes(`when '${tipo}' then ${meses}`), `deshacer: frecuencia de ${tipo}`);
  }
});

test("SQL pórtico: aditivo; solo toca la subcategoría y no otros módulos", () => {
  const sql = sinComentarios(leer(MIG)).toLowerCase();
  assert.doesNotMatch(sql, /\b(delete\s+from|truncate|drop\s+(table|column|function)|alter\s+column)\b/);
  assert.doesNotMatch(sql, /lluvia|contingencia|evento|fachada_|fachadas_|letrero_|letreros_/);
  const updates = [...sql.matchAll(/update\s+(public\.\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(updates)], ["public.trabajo_subtipos"]);
  assert.match(sql, /set clave = 'portico_entrada', protegida = true/);
  const inserts = [...new Set([...sql.matchAll(/insert\s+into\s+(public\.\w+)/g)].map((m) => m[1]))].sort();
  assert.deepEqual(inserts, [
    "public.portico_ficha",
    "public.portico_frecuencias",
    "public.portico_instalacion",
    "public.trabajo_subtipos",
  ]);
  for (const t of ["portico_instalacion", "portico_ficha", "portico_frecuencias", "portico_intervenciones", "portico_documentos", "portico_fotos"]) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
  }
  assert.match(sql, /revoke all on table public\.portico_instalacion from public, anon, authenticated/);
});

test("SQL pórtico: permisos como Fachadas (editan admin/pablo/asistente; borran admin/pablo)", () => {
  const sql = leer(MIG);
  assert.match(sql, /for insert to authenticated\s+with check \(public\.mi_rol\(\) in \(''admin'', ''pablo'', ''asistente''\) and public\.ve_portico\(\)\)/);
  assert.match(sql, /for delete to authenticated\s+using \(public\.mi_rol\(\) in \(''admin'', ''pablo''\) and public\.ve_portico\(\)\)/);
  assert.match(sql, /using \(public\.mi_rol\(\) in \(''admin'', ''pablo'', ''asistente'', ''socio'', ''cliente''\) and public\.ve_portico\(\)\)/);
});

test("SQL pórtico: el deshacer se detiene con datos y deja la subcategoría como estaba", () => {
  const down = leer(DOWN);
  assert.match(down, /if trabajos > 0 or documentos > 0 or fotos > 0 then\s+raise exception/);
  assert.match(down, /set clave = r\.clave_antes, protegida = r\.protegida_antes/);
  assert.match(down, /if r\.subtipo_creado then/);
  assert.match(down, /delete from public\.trabajo_subtipos where id = r\.subtipo_id/);
});

test("pórtico: rutas y carpeta de archivos", () => {
  const id = "0b9a5f1e-2c3d-4e5f-8a9b-0c1d2e3f4a5b";
  assert.equal(porticoHref("c", "s"), "/trabajos/portico/c/s");
  assert.equal(porticoIntervencionHref("c", "s", id), `/trabajos/portico/c/s/i/${id}`);
  assert.equal(intervencionDeCarpetaPortico(carpetaPortico(id)), id);
  assert.equal(intervencionDeCarpetaPortico(`portico/${id}/x`), null);
  assert.equal(intervencionDeCarpetaPortico("portico/no-es-uuid"), null);
  assert.equal(intervencionDeCarpetaPortico(`letreros/${id}`), null);
});
