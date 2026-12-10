import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = (ruta: string) => readFileSync(ruta, "utf8").replace(/\r\n/g, "\n");

const MIG = "supabase/migrations/20261211120000_fachadas_costos.sql";
const DOWN = "supabase/rollback/20261211120000_fachadas_costos_down.sql";
const APLICAR = "scripts/aplicar-fachadas-costos-editor-supabase.sql";
const DESHACER = "scripts/deshacer-fachadas-costos-editor-supabase.sql";

function bloque(texto: string, ruta: string): string {
  const inicio = `-- ----- INICIO de ${ruta} -----\n`;
  const fin = `\n-- ----- FIN de ${ruta} -----`;
  const i = texto.indexOf(inicio);
  const j = texto.indexOf(fin);
  assert.ok(i >= 0 && j > i, `No encontré el bloque de ${ruta}`);
  return texto.slice(i + inicio.length, j);
}

/** Sin comentarios, para buscar sentencias. */
function sinComentarios(sql: string): string {
  return sql.replace(/--.*$/gm, "");
}

test("SQL de costos: los scripts del editor llevan la migración y el deshacer tal cual", () => {
  assert.equal(bloque(leer(APLICAR), MIG), leer(MIG).trimEnd());
  assert.equal(bloque(leer(DESHACER), DOWN), leer(DOWN).trimEnd());
});

test("SQL de costos: es aditivo (no borra, no actualiza ni inserta en tablas existentes)", () => {
  const sql = sinComentarios(leer(MIG)).toLowerCase();
  assert.doesNotMatch(sql, /\b(delete\s+from|update\s+public\.|truncate|drop\s+(table|column))\b/);
  assert.doesNotMatch(sql, /\binsert\s+into\b/);
  // Solo agrega una columna a una tabla existente.
  assert.deepEqual(sql.match(/add column \w+/g), ["add column m2_trabajados"]);
  assert.doesNotMatch(sql, /lluvia|contingencia|evento/);
});

test("SQL de costos: remuneración y horas solo para Gerente General (admin) y Administrador (pablo)", () => {
  const sql = leer(MIG);
  const bloqueRem = sql.slice(sql.indexOf("-- Remuneración y horas: SOLO"));
  assert.match(bloqueRem, /array\['fachada_remuneraciones', 'fachada_remuneracion_horas'\]/);
  assert.doesNotMatch(sinComentarios(bloqueRem), /asistente|socio|cliente/);
  for (const accion of ["select", "insert", "update", "delete"]) {
    assert.match(bloqueRem, new RegExp(`for ${accion} to authenticated`));
  }
});

test("SQL de costos: el deshacer se niega si hay datos que se perderían", () => {
  const down = leer(DOWN);
  assert.match(down, /raise exception 'Hay datos que se perderían/);
  const i = down.indexOf("raise exception");
  const j = down.indexOf("drop table");
  assert.ok(i >= 0 && j > i, "la revisión va antes de quitar las tablas");
  assert.match(leer(APLICAR), /^BEGIN;$/m);
  assert.match(leer(DESHACER), /^BEGIN;$/m);
});
