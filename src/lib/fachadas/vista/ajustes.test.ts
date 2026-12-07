import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FACHADAS_DEL_PLANO } from "@/app/dev/fachadas-v2/esqueleto/fachadasDelPlano";
import {
  filtrarFachadas,
  leerM2,
  m2EsEstimado,
  m2Fachada,
  textoEmpresas,
  textoOrientacion,
  type FachadaVista,
} from "@/lib/fachadas/vista/logica";
import { aDatosVista, aEmpresas, type FilaFachadaDb } from "@/lib/fachadas/vista/real";

const url = (key: string) => `https://r2.example/${key}`;

test("m² reales: acepta coma, punto de miles y vacío (vuelve al estimado)", () => {
  assert.deepEqual(leerM2(""), { ok: true, valor: null });
  assert.deepEqual(leerM2("  "), { ok: true, valor: null });
  assert.deepEqual(leerM2("280"), { ok: true, valor: 280 });
  assert.deepEqual(leerM2("280,5"), { ok: true, valor: 280.5 });
  assert.deepEqual(leerM2("280.5"), { ok: true, valor: 280.5 });
  assert.deepEqual(leerM2("1.250"), { ok: true, valor: 1250 });
  assert.deepEqual(leerM2("1.250,75"), { ok: true, valor: 1250.75 });
  assert.deepEqual(leerM2("280 m²"), { ok: true, valor: 280 });
  assert.equal(leerM2("0").ok, false);
  assert.equal(leerM2("-5").ok, false);
  assert.equal(leerM2("abc").ok, false);
});

test("m²: si hay medida real se muestra esa; si no, la estimada", () => {
  const f = { m2Estimado: 88, m2Medido: null };
  assert.equal(m2Fachada(f), 88);
  assert.equal(m2EsEstimado(f), true);
  assert.equal(m2Fachada({ ...f, m2Medido: 280 }), 280);
  assert.equal(m2EsEstimado({ m2Medido: 280 }), false);
});

test("orientación: texto en la ficha y la tabla", () => {
  assert.equal(textoOrientacion({}), "");
  assert.equal(textoOrientacion({ orientacion: "norte" }), "Norte");
  assert.equal(textoOrientacion({ daAAnden: true }), "Da a un andén");
  assert.equal(textoOrientacion({ orientacion: "poniente", daAAnden: true }), "Poniente · da a un andén");
});

test("empresa usuaria: sin repetir y sin vacíos", () => {
  assert.equal(textoEmpresas({}), "");
  assert.equal(
    textoEmpresas({
      empresas: [
        { recintoId: "1", recinto: "S5", empresa: "IDIEM" },
        { recintoId: "2", recinto: "S4", empresa: null },
        { recintoId: "3", recinto: "S3", empresa: "SINSEF" },
        { recintoId: "4", recinto: "S2", empresa: "IDIEM" },
      ],
    }),
    "IDIEM · SINSEF",
  );
});

test("buscar y filtrar por orientación, andén y empresa", () => {
  const fachadas: FachadaVista[] = FACHADAS_DEL_PLANO.map((f) => ({ ...f }));
  const f01 = fachadas.find((f) => f.codigo === "F-01")!;
  f01.orientacion = "norte";
  f01.empresas = [{ recintoId: "r1", recinto: "1A", empresa: "BUPA" }];
  const f04 = fachadas.find((f) => f.codigo === "F-04")!;
  f04.daAAnden = true;
  f04.orientacion = "sur";

  assert.deepEqual(filtrarFachadas(fachadas, "", "todas", "norte").map((f) => f.codigo), ["F-01"]);
  assert.deepEqual(filtrarFachadas(fachadas, "", "todas", "anden").map((f) => f.codigo), ["F-04"]);
  assert.equal(filtrarFachadas(fachadas, "", "todas", "sin_dato").length, 67);
  assert.deepEqual(filtrarFachadas(fachadas, "bupa", "todas").map((f) => f.codigo), ["F-01"]);
  assert.deepEqual(filtrarFachadas(fachadas, "Norte", "todas").map((f) => f.codigo), ["F-01"]);
  assert.ok(filtrarFachadas(fachadas, "anden", "todas").some((f) => f.codigo === "F-04"));
  // Sin cuarto argumento sigue igual que antes.
  assert.equal(filtrarFachadas(fachadas, "", "todas").length, 69);
});

const FILA: FilaFachadaDb = {
  id: "id-31",
  svg_id: "s1-local-6-7-f1",
  superficie_m2: "280.00",
  evaluada_en: null,
  ultima_limpieza_fecha: null,
  ultima_reparacion_fecha: null,
  ultima_pintura_fecha: null,
  frecuencia_limpieza_meses: 6,
  frecuencia_reparacion_meses: 24,
  frecuencia_pintura_meses: 24,
  fachadas_plano: { codigo: "F-31", unidad: "Local 6 + Local 7", numero_fachada: 1, tipo: "Interior", hacia: "pasillo", m2_estimado: 90 },
};

test("desde la base: orientación, andén y empresas de varios recintos", () => {
  const d = aDatosVista(
    {
      fachadas: [
        {
          ...FILA,
          orientacion: "oriente",
          da_a_anden: true,
          fachada_recintos: [
            { recintos: { id: "r7", codigo: "LOCAL 7", nombre: "LOCAL 7", arrendatario_actual: " IDIEM " } },
            { recintos: { id: "r6", codigo: "LOCAL 6", nombre: "LOCAL 6", arrendatario_actual: "PINTURAS TRICOLOR" } },
          ],
        },
      ],
      intervenciones: [],
      archivos: [],
      documentos: [],
    },
    url,
  );
  const f = d.fachadas[0];
  assert.equal(f.orientacion, "oriente");
  assert.equal(f.daAAnden, true);
  assert.equal(f.m2Medido, 280);
  assert.deepEqual(f.empresas, [
    { recintoId: "r6", recinto: "LOCAL 6", empresa: "PINTURAS TRICOLOR" },
    { recintoId: "r7", recinto: "LOCAL 7", empresa: "IDIEM" },
  ]);
});

test("desde la base: sin el SQL de orientación, sin recintos visibles o con valores raros", () => {
  const d = aDatosVista({ fachadas: [FILA], intervenciones: [], archivos: [], documentos: [] }, url);
  assert.equal(d.fachadas[0].orientacion, null);
  assert.equal(d.fachadas[0].daAAnden, false);
  assert.deepEqual(d.fachadas[0].empresas, []);

  assert.deepEqual(aEmpresas({ fachada_recintos: [{ recintos: null }] }), []);
  assert.deepEqual(
    aEmpresas({
      fachada_recintos: [
        { recintos: [{ id: "r1", codigo: "S6", nombre: null, arrendatario_actual: "" }] },
        { recintos: { id: "r1", codigo: "S6", nombre: null, arrendatario_actual: "" } },
      ],
    }),
    [{ recintoId: "r1", recinto: "S6", empresa: null }],
  );
  const raro = aDatosVista(
    { fachadas: [{ ...FILA, orientacion: "arriba" }], intervenciones: [], archivos: [], documentos: [] },
    url,
  );
  assert.equal(raro.fachadas[0].orientacion, null);
});

test("SQL para el editor: contiene la migración y el deshacer sin cambios", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8").replace(/\r\n/g, "\n");
  const migracion = leer("supabase/migrations/20261207120000_fachadas_orientacion.sql");
  const rollback = leer("supabase/rollback/20261207120000_fachadas_orientacion_down.sql");
  assert.ok(leer("scripts/aplicar-fachadas-orientacion-editor-supabase.sql").includes(migracion.trimEnd()));
  assert.ok(leer("scripts/deshacer-fachadas-orientacion-editor-supabase.sql").includes(rollback.trimEnd()));
});
