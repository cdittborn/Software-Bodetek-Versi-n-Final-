import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BANDERAS, JARDINES } from "@/lib/secciones-imagen/config";
import { ALTO_PLANO, ANCHO_PLANO, JARDINES_INICIALES, moverRect, rectEntre, rectValido, redimensionarRect } from "@/lib/plano-centro/zonas";
import { VIEWBOX_PLANO } from "@/components/fachadas/plano/geometria";

const leer = (ruta: string) => readFileSync(ruta, "utf8").replace(/\r\n/g, "\n");

const MIG = "supabase/migrations/20261219120000_jardines_banderas.sql";
const DOWN = "supabase/rollback/20261219120000_jardines_banderas_down.sql";
const APLICAR = "scripts/aplicar-jardines-banderas-editor-supabase.sql";
const DESHACER = "scripts/deshacer-jardines-banderas-editor-supabase.sql";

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

test("SQL jardines/banderas: los scripts del editor llevan la migración y el deshacer tal cual, en una transacción", () => {
  assert.equal(bloque(leer(APLICAR), MIG), leer(MIG).trimEnd());
  assert.equal(bloque(leer(DESHACER), DOWN), leer(DOWN).trimEnd());
  for (const s of [APLICAR, DESHACER]) {
    assert.match(leer(s), /^BEGIN;$/m);
    assert.match(leer(s), /^COMMIT;$/m);
  }
});

test("SQL jardines/banderas: tipos y frecuencias iniciales iguales a los de la app", () => {
  const sql = leer(MIG);
  for (const c of [JARDINES, BANDERAS]) {
    assert.ok(sql.includes(`check (tipo in (${lista(c.tipos)}))`), `tipos de ${c.seccion}_frecuencias`);
    assert.ok(sql.includes(`tipos <@ array[${lista(c.tipos)}]::text[]`), `tipos de ${c.seccion}_intervenciones`);
    for (const tipo of c.tipos) {
      assert.ok(sql.includes(`('${tipo}', ${c.frecuenciaInicial[tipo] ?? "null"})`), `frecuencia inicial de ${c.seccion}.${tipo}`);
    }
    for (const campo of c.campos) assert.ok(sql.includes(`  ${campo.columna} `), `columna ${campo.columna}`);
  }
  // Los 2 jardines iniciales.
  for (const j of JARDINES_INICIALES) assert.ok(sql.includes(`'${j.codigo}'`), j.codigo);
});

test("SQL jardines/banderas: aditivo; solo toca la subcategoría y no otros módulos", () => {
  const sql = sinComentarios(leer(MIG)).toLowerCase();
  assert.doesNotMatch(sql, /\b(delete\s+from|truncate|drop\s+(table|column|function)|alter\s+column)\b/);
  assert.doesNotMatch(sql, /lluvia|contingencia|evento|fachada|letrero|portico/);
  const updates = [...new Set([...sql.matchAll(/update\s+(public\.\w+)/g)].map((m) => m[1]))];
  assert.deepEqual(updates, ["public.trabajo_subtipos"]);
  const inserts = [...new Set([...sql.matchAll(/insert\s+into\s+(public\.\w+)/g)].map((m) => m[1]))].sort();
  assert.deepEqual(inserts, [
    "public.banderas_frecuencias",
    "public.jardines_banderas_instalacion",
    "public.jardines_elementos",
    "public.jardines_frecuencias",
    "public.trabajo_subtipos",
  ]);
  assert.match(sql, /revoke all on table public\.jardines_banderas_instalacion from public, anon, authenticated/);
});

test("SQL jardines/banderas: permisos como el Pórtico", () => {
  const sql = leer(MIG);
  for (const ve of ["ve_jardines", "ve_banderas"]) {
    assert.ok(sql.includes(`using (public.mi_rol() in (''admin'', ''pablo'', ''asistente'', ''socio'', ''cliente'') and public.${ve}())`));
    assert.ok(sql.includes(`with check (public.mi_rol() in (''admin'', ''pablo'', ''asistente'') and public.${ve}())`));
    assert.ok(sql.includes(`for delete to authenticated\n       using (public.mi_rol() in (''admin'', ''pablo'') and public.${ve}())`));
  }
  assert.match(sql, /elemento_id uuid not null references public\.jardines_elementos \(id\) on delete restrict/);
});

test("SQL jardines/banderas: el deshacer se detiene con datos y deja el menú como estaba", () => {
  const down = leer(DOWN);
  assert.match(down, /if trabajos > 0 or documentos > 0 or fotos > 0 then\s+raise exception/);
  assert.match(down, /set clave = r\.clave_antes, protegida = r\.protegida_antes/);
  assert.match(down, /if r\.subtipo_creado then/);
  assert.match(down, /delete from public\.trabajo_subtipos where id = r\.subtipo_id/);
});

test("plano: mismo tamaño que el plano de Fachadas; zonas que no se salen", () => {
  assert.equal(ANCHO_PLANO, VIEWBOX_PLANO.width);
  assert.equal(ALTO_PLANO, VIEWBOX_PLANO.height);
  for (const j of JARDINES_INICIALES) {
    assert.ok(j.forma.x + j.forma.ancho <= ANCHO_PLANO && j.forma.y + j.forma.alto <= ALTO_PLANO, j.codigo);
  }
  assert.deepEqual(rectEntre({ x: 50, y: 40 }, { x: 10, y: 20 }), { x: 10, y: 20, ancho: 40, alto: 20 });
  assert.equal(rectValido(rectEntre({ x: 5, y: 5 }, { x: 7, y: 30 })), false);
  assert.deepEqual(moverRect({ x: 1500, y: 900, ancho: 90, alto: 40 }, 100, 100), { x: 1504, y: 905, ancho: 90, alto: 40 });
  assert.deepEqual(redimensionarRect({ x: 10, y: 10, ancho: 50, alto: 50 }, -100, 2000), { x: 10, y: 10, ancho: 8, alto: 935 });
});
