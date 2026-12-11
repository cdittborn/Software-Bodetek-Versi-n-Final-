import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = (ruta: string) => readFileSync(ruta, "utf8").replace(/\r\n/g, "\n");

const MIG = "supabase/migrations/20261212120000_fachadas_hojalateria_tipo.sql";
const DOWN = "supabase/rollback/20261212120000_fachadas_hojalateria_tipo_down.sql";
const APLICAR = "scripts/aplicar-fachadas-hojalateria-tipo-editor-supabase.sql";
const DESHACER = "scripts/deshacer-fachadas-hojalateria-tipo-editor-supabase.sql";
const LISTA = "scripts/lista-fachadas-documentos-hojalateria.sql";
const VERIFICAR = "scripts/verificar-fachadas-hojalateria-tipo.sql";

function bloque(texto: string, ruta: string): string {
  const inicio = `-- ----- INICIO de ${ruta} -----\n`;
  const fin = `\n-- ----- FIN de ${ruta} -----`;
  const i = texto.indexOf(inicio);
  const j = texto.indexOf(fin);
  assert.ok(i >= 0 && j > i, `No encontré el bloque de ${ruta}`);
  return texto.slice(i + inicio.length, j);
}

const sinComentarios = (sql: string) => sql.replace(/--.*$/gm, "");

test("SQL hojalatería servicio/materiales: los scripts llevan la migración y el deshacer tal cual", () => {
  assert.equal(bloque(leer(APLICAR), MIG), leer(MIG).trimEnd());
  assert.equal(bloque(leer(DESHACER), DOWN), leer(DOWN).trimEnd());
});

test("SQL hojalatería servicio/materiales: solo agrega una columna vacía (no marca ningún documento)", () => {
  const sql = sinComentarios(leer(MIG)).toLowerCase();
  assert.doesNotMatch(sql, /\b(delete\s+from|update\s+|insert\s+into|truncate|drop\s+)/);
  assert.deepEqual(sql.match(/add column \w+/g), ["add column hojalateria_tipo"]);
  assert.match(sql, /categoria = 'hojalateria' and hojalateria_tipo in \('servicio', 'materiales'\)/);
  assert.doesNotMatch(sql, /lluvia|contingencia|evento/);
});

test("SQL hojalatería servicio/materiales: lista y verificar son solo lectura; el deshacer no pierde marcas", () => {
  for (const ruta of [LISTA, VERIFICAR]) {
    const sql = sinComentarios(leer(ruta)).toLowerCase();
    assert.doesNotMatch(sql, /\b(delete|update|insert|alter|drop|truncate|create)\b/, ruta);
  }
  assert.match(leer(DOWN), /hojalateria_tipo is not null[\s\S]*raise exception/);
});
