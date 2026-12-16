import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MIN_FOTOS_POR_BLOQUE } from "@/lib/letreros/reglas";

const leer = (ruta: string) => readFileSync(ruta, "utf8").replace(/\r\n/g, "\n");

const MIG = "supabase/migrations/20261216120000_letreros_locales.sql";
const DOWN = "supabase/rollback/20261216120000_letreros_locales_down.sql";
const APLICAR = "scripts/aplicar-letreros-locales-editor-supabase.sql";
const DESHACER = "scripts/deshacer-letreros-locales-editor-supabase.sql";

function bloque(texto: string, ruta: string): string {
  const inicio = `-- ----- INICIO de ${ruta} -----\n`;
  const fin = `\n-- ----- FIN de ${ruta} -----`;
  const i = texto.indexOf(inicio);
  const j = texto.indexOf(fin);
  assert.ok(i >= 0 && j > i, `No encontré el bloque de ${ruta}`);
  return texto.slice(i + inicio.length, j);
}

const sinComentarios = (sql: string) => sql.replace(/--.*$/gm, "");

test("SQL letreros: los scripts del editor llevan la migración y el deshacer tal cual, en una transacción", () => {
  assert.equal(bloque(leer(APLICAR), MIG), leer(MIG).trimEnd());
  assert.equal(bloque(leer(DESHACER), DOWN), leer(DOWN).trimEnd());
  for (const s of [APLICAR, DESHACER]) {
    assert.match(leer(s), /^BEGIN;$/m);
    assert.match(leer(s), /^COMMIT;$/m);
  }
});

test("SQL letreros: el mínimo de fotos de la base es el mismo de la app", () => {
  const m = /function public\.letreros_min_fotos\(\)[\s\S]*?select (\d+);/.exec(leer(MIG));
  assert.ok(m, "no encontré letreros_min_fotos");
  assert.equal(Number(m[1]), MIN_FOTOS_POR_BLOQUE);
});

test("SQL letreros: aditivo; solo toca la clave del subtipo y no otros módulos", () => {
  const sql = sinComentarios(leer(MIG)).toLowerCase();
  assert.doesNotMatch(sql, /\b(delete\s+from|truncate|drop\s+(table|column)|alter\s+column|insert\s+into\s+public\.(?!letrero_))\b/);
  assert.doesNotMatch(sql, /lluvia|contingencia|evento|fachada_|fachadas_/);
  const updates = [...sql.matchAll(/update\s+(public\.\w+)/g)].map((m) => m[1]);
  assert.deepEqual(
    [...new Set(updates)].sort(),
    ["public.letrero_fotos", "public.trabajo_subtipos"],
    "solo actualiza la clave del subtipo (y la foto principal dentro de su propia función)",
  );
  assert.match(sql, /set clave = 'letreros_locales', protegida = true/);
  // Las tablas nuevas quedan protegidas y anon no las ve.
  assert.match(sql, /alter table public\.letrero_registros enable row level security/);
  assert.match(sql, /alter table public\.letrero_fotos enable row level security/);
  assert.match(sql, /revoke all on table public\.%i from public, anon/);
});

test("SQL letreros: permisos como Fachadas (editan admin/pablo/asistente; borran admin/pablo)", () => {
  const sql = leer(MIG);
  assert.match(sql, /for insert to authenticated\s+with check \(public\.mi_rol\(\) in \(''admin'', ''pablo'', ''asistente''\) and public\.ve_letreros\(\)\)/);
  assert.match(sql, /for delete to authenticated\s+using \(public\.mi_rol\(\) in \(''admin'', ''pablo''\) and public\.ve_letreros\(\)\)/);
});

test("SQL letreros: el deshacer se detiene si hay registros o fotos guardados", () => {
  const down = leer(DOWN);
  assert.match(down, /if registros > 0 or fotos > 0 then\s+raise exception/);
  assert.match(down, /set clave = null, protegida = false/);
});
