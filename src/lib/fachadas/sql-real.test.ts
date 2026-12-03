import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  editor,
  migracion,
  RUTA_EDITOR,
  RUTA_MIGRACION,
} from "../../../scripts/generar-fachadas-real-sql";

test("SQL de Fachadas real: los archivos calzan con el generador", () => {
  assert.equal(readFileSync(RUTA_MIGRACION, "utf8").replace(/\r\n/g, "\n"), migracion());
  assert.equal(readFileSync(RUTA_EDITOR, "utf8").replace(/\r\n/g, "\n"), editor());
});

test("SQL de Fachadas real: es aditivo (no borra ni actualiza filas existentes)", () => {
  const sql = migracion().toLowerCase();
  assert.doesNotMatch(sql, /\bdelete\s+from\b/);
  assert.doesNotMatch(sql, /\bupdate\s+public\./);
  assert.doesNotMatch(sql, /\btruncate\b/);
  assert.doesNotMatch(sql, /\bdrop\s+(table|column)\b/);
  // Lo único que se quita es la regla de tipos, para volver a crearla con Hojalatería.
  assert.equal((sql.match(/\bdrop constraint\b/g) ?? []).length, 1);
  assert.match(sql, /check \(tipo in \('limpieza', 'reparacion', 'pintura', 'hojalateria'\)\)/);
  assert.equal((sql.match(/^  \('s[12]-/gm) ?? []).length, 69);
});

test("SQL de Fachadas real: el deshacer se niega si hay datos que se perderían", () => {
  const down = readFileSync("supabase/rollback/20261203120000_fachadas_real_down.sql", "utf8");
  assert.match(down, /tipo = 'hojalateria'/);
  assert.match(down, /costo_mano_obra is not null or costo_materiales is not null/);
  const editorDown = readFileSync("scripts/deshacer-fachadas-real-editor-supabase.sql", "utf8").replace(/\r\n/g, "\n");
  // Sin el encabezado de comentarios, el rollback va tal cual dentro del archivo del editor.
  const cuerpo = down.replace(/\r\n/g, "\n").replace(/^(--.*\n)+\n?/, "").trim();
  assert.ok(editorDown.includes(cuerpo), "el deshacer del editor incluye el rollback tal cual");
});
