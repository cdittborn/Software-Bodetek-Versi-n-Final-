import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { carpetaRentas } from "@/lib/rentas/rutas";
import { ESTADO_2027, TIPOS_CONTACTO, TIPO_DOCUMENTO_LABEL } from "@/lib/rentas/tipos";

const leer = (ruta: string) => readFileSync(ruta, "utf8").replace(/\r\n/g, "\n");

const MIG = "supabase/migrations/20261220120000_rentas.sql";
const DOWN = "supabase/rollback/20261220120000_rentas_down.sql";
const APLICAR = "scripts/aplicar-rentas-editor-supabase.sql";
const DESHACER = "scripts/deshacer-rentas-editor-supabase.sql";

function bloque(texto: string, ruta: string): string {
  const inicio = `-- ----- INICIO de ${ruta} -----\n`;
  const fin = `\n-- ----- FIN de ${ruta} -----`;
  const i = texto.indexOf(inicio);
  const j = texto.indexOf(fin);
  assert.ok(i >= 0 && j > i, `No encontré el bloque de ${ruta}`);
  return texto.slice(i + inicio.length, j);
}

const lista = (xs: readonly string[]) => xs.map((x) => `'${x}'`).join(", ");

test("SQL rentas: los scripts del editor llevan la migración y el deshacer tal cual, en una transacción", () => {
  assert.equal(bloque(leer(APLICAR), MIG), leer(MIG).trimEnd());
  assert.equal(bloque(leer(DESHACER), DOWN), leer(DOWN).trimEnd());
  for (const s of [APLICAR, DESHACER]) {
    assert.match(leer(s), /^BEGIN;$/m);
    assert.match(leer(s), /^COMMIT;$/m);
  }
});

test("SQL rentas: estados 2027, tipos de contacto y de documento iguales a los de la app", () => {
  const sql = leer(MIG);
  assert.ok(sql.includes(`estado_2027 in (${lista(ESTADO_2027.map((e) => e.estado))})`), "estados 2027");
  assert.ok(sql.includes(`tipo in (${lista(TIPOS_CONTACTO.map((t) => t.tipo))})`), "tipos de contacto");
  assert.ok(sql.includes(`tipo in (${lista(Object.keys(TIPO_DOCUMENTO_LABEL))})`), "tipos de documento");
});

test("SQL rentas: la carpeta de documentos que exige la base es la que usa la app", () => {
  const id = "0b4bd5e2-4f6e-4a43-9a3b-1f1f8f1f1f1f";
  assert.equal(carpetaRentas(id), `rentas/${id}`);
  assert.ok(leer(MIG).includes(`'^rentas/' || contrato_id::text || '/[0-9a-f-]{36}`));
});

test("SQL rentas: sin datos del Excel ni correos en el repo", () => {
  for (const s of [MIG, DOWN, APLICAR, DESHACER, "scripts/verificar-rentas.sql", "scripts/rentas-0-contar.sql", "scripts/rentas-3-contar-despues.sql"]) {
    const t = leer(s);
    assert.doesNotMatch(t, /@[a-z0-9-]+\.[a-z]{2,}/i, `${s} no debe tener correos`);
    assert.doesNotMatch(t, /insert into public\.rentas_(contratos|historial|arrendatarios)/i, `${s} no debe cargar datos`);
  }
});
