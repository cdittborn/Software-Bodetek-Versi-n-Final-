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

test("SQL marcar 4 hojalaterías como materiales: solo esas 4, solo esa columna; contar y verificar son de lectura", () => {
  const aplicar = sinComentarios(leer("scripts/marcar-hojalateria-materiales-editor-supabase.sql")).toLowerCase();
  // Única escritura de datos: poner hojalateria_tipo = 'materiales' en los documentos encontrados.
  assert.deepEqual(aplicar.match(/update public\.\w+/g), ["update public.fachada_documentos"]);
  assert.match(aplicar, /set hojalateria_tipo = 'materiales'\s+from hm_ids/);
  assert.doesNotMatch(aplicar, /delete from public|insert into public|truncate|drop table public|drop column/);
  for (const [n, c, v] of [["2151", "f-18", "680000"], ["2083", "f-21", "228000"], ["2112", "f-34", "560000"], ["93742", "f-34", "143550"]]) {
    assert.match(aplicar, new RegExp(`\('${n}', '${c}', ${v}\)`));
  }
  // La regla de remuneraciones solo se recrea si era permisiva, y siempre como restrictiva.
  assert.match(aplicar, /where antes = 'permissive'/);
  assert.match(aplicar, /as restrictive for select to authenticated using \(public\.ve_fachadas\(\)\)/);
  for (const ruta of ["scripts/marcar-hojalateria-materiales-0-contar.sql", "scripts/verificar-marcar-hojalateria-materiales.sql"]) {
    assert.doesNotMatch(sinComentarios(leer(ruta)).toLowerCase(), /\b(delete|update|insert|alter|drop|truncate|create)\b/, ruta);
  }
  const deshacer = sinComentarios(leer("scripts/deshacer-marcar-hojalateria-materiales-editor-supabase.sql")).toLowerCase();
  assert.doesNotMatch(deshacer, /permissive|create policy|drop policy/, "el deshacer nunca vuelve a abrir las remuneraciones");
});
