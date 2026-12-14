import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = (ruta: string) => readFileSync(ruta, "utf8").replace(/\r\n/g, "\n");

const PASOS = [
  {
    mig: "supabase/migrations/20261215120000_fachadas_liquidaciones.sql",
    down: "supabase/rollback/20261215120000_fachadas_liquidaciones_down.sql",
    aplicar: "scripts/aplicar-fachadas-liquidaciones-editor-supabase.sql",
    deshacer: "scripts/deshacer-fachadas-liquidaciones-editor-supabase.sql",
  },
  {
    mig: "supabase/migrations/20261215130000_fachadas_liquidaciones_pdf.sql",
    down: "supabase/rollback/20261215130000_fachadas_liquidaciones_pdf_down.sql",
    aplicar: "scripts/aplicar-fachadas-liquidaciones-pdf-editor-supabase.sql",
    deshacer: "scripts/deshacer-fachadas-liquidaciones-pdf-editor-supabase.sql",
  },
  {
    mig: "supabase/migrations/20261215140000_fachadas_mano_obra_protegida.sql",
    down: "supabase/rollback/20261215140000_fachadas_mano_obra_protegida_down.sql",
    aplicar: "scripts/aplicar-fachadas-mano-obra-protegida-editor-supabase.sql",
    deshacer: "scripts/deshacer-fachadas-mano-obra-protegida-editor-supabase.sql",
  },
];

function bloque(texto: string, ruta: string): string {
  const inicio = `-- ----- INICIO de ${ruta} -----\n`;
  const fin = `\n-- ----- FIN de ${ruta} -----`;
  const i = texto.indexOf(inicio);
  const j = texto.indexOf(fin);
  assert.ok(i >= 0 && j > i, `No encontré el bloque de ${ruta}`);
  return texto.slice(i + inicio.length, j);
}

const sinComentarios = (sql: string) => sql.replace(/--.*$/gm, "");

test("SQL de liquidaciones: los scripts del editor llevan la migración y el deshacer tal cual", () => {
  for (const p of PASOS) {
    assert.equal(bloque(leer(p.aplicar), p.mig), leer(p.mig).trimEnd());
    assert.equal(bloque(leer(p.deshacer), p.down), leer(p.down).trimEnd());
    for (const s of [p.aplicar, p.deshacer]) {
      assert.match(leer(s), /^BEGIN;$/m);
      assert.match(leer(s), /^COMMIT;$/m);
    }
  }
});

test("SQL de liquidaciones: no borra ni cambia datos existentes; solo inserta en tablas nuevas", () => {
  for (const p of PASOS) {
    const sql = sinComentarios(leer(p.mig)).toLowerCase();
    assert.doesNotMatch(sql, /\b(delete\s+from|update\s+public\.|truncate|drop\s+(table|column)|alter\s+column)\b/);
    assert.doesNotMatch(sql, /lluvia|contingencia|evento/);
    const destinos = [...sql.matchAll(/insert\s+into\s+([\w.]+)/g)].map((m) => m[1]);
    for (const d of destinos) {
      assert.ok(
        ["public.fachada_maestros", "public.fachada_liquidaciones", "public.fachada_liquidacion_horas", "storage.buckets"].includes(d),
        `inserta en ${d}`,
      );
    }
  }
});

test("SQL de liquidaciones: tablas, función y PDF solo para Gerente General (admin) y Administrador (pablo)", () => {
  const m1 = leer(PASOS[0].mig);
  const permisos = sinComentarios(m1.slice(m1.indexOf("-- 6. Permisos")));
  assert.doesNotMatch(permisos, /asistente|socio|cliente/);
  for (const accion of ["select", "insert", "update", "delete"]) {
    assert.match(permisos, new RegExp(`for ${accion} to authenticated`));
  }
  assert.match(m1, /security definer/);
  assert.ok(m1.includes("coalesce(public.mi_rol() in ('admin', 'pablo'), false) as ve_todo"));
  assert.match(m1, /revoke all on function public\.fachada_mano_obra_visible\(\) from public, anon/);

  const m2 = sinComentarios(leer(PASOS[1].mig));
  assert.match(m2, /'fachadas-liquidaciones', 'fachadas-liquidaciones', false/);
  assert.equal(m2.match(/public\.mi_rol\(\) in \('admin', 'pablo'\)/g)?.length, 5);
  assert.doesNotMatch(m2, /asistente|socio|cliente/);
});

test("SQL de liquidaciones: la protección quita solo la columna de mano de obra", () => {
  const m3 = sinComentarios(leer(PASOS[2].mig));
  assert.match(m3, /revoke select on table public\.fachada_intervenciones from authenticated/);
  assert.match(m3, /column_name <> 'costo_mano_obra'/);
  assert.match(m3, /grant select \(%s\)/);
  assert.match(leer(PASOS[2].aplicar), /Falta aplicar antes el paso 1/);
});

test("SQL de liquidaciones: cada deshacer se niega si se perderían datos", () => {
  const d1 = leer(PASOS[0].down);
  assert.ok(d1.indexOf("raise exception 'Hay datos nuevos") < d1.indexOf("drop table"));
  assert.ok(d1.indexOf("Deshaz eso primero") < d1.indexOf("drop table"));
  const d2 = leer(PASOS[1].down);
  assert.ok(d2.indexOf("raise exception") < d2.indexOf("drop policy"));
});
