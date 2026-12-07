import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aDatosVista,
  diasDeTrabajo,
  estadoAlGuardar,
  origenDesdeEstado,
  type FilaFachadaDb,
  type FilaIntervencionDb,
} from "@/lib/fachadas/vista/real";
import {
  estadoFachadaDemo,
  estadoIntervencionDemo,
  indicadoresDemo,
  m2EsEstimado,
  m2Fachada,
} from "@/lib/fachadas/vista/logica";

const HOY = "2026-12-03";
const url = (key: string) => `https://r2.example/${key}`;

function fachada(parcial: Partial<FilaFachadaDb> & { id: string; svg_id: string; codigo: string }): FilaFachadaDb {
  const { codigo, ...resto } = parcial;
  return {
    superficie_m2: null,
    evaluada_en: null,
    ultima_limpieza_fecha: null,
    ultima_reparacion_fecha: null,
    ultima_pintura_fecha: null,
    frecuencia_limpieza_meses: 6,
    frecuencia_reparacion_meses: 24,
    frecuencia_pintura_meses: 24,
    fachadas_plano: { codigo, unidad: "Local 1", numero_fachada: 1, tipo: "Interior", hacia: "calle interior Sitio 1", m2_estimado: "88.00" },
    ...resto,
  };
}

// La F-21 tal como está en la base (paso 0): intervención de prueba "programada" del 28 sep al 6 oct.
const F21 = fachada({ id: "95c58c33", svg_id: "s1-local-1-f1", codigo: "F-21" });
const PRUEBA_F21: FilaIntervencionDb = {
  id: "5709da4d",
  fachada_id: "95c58c33",
  estado: "programada",
  fecha_inicio: "2026-09-28",
  fecha_termino: "2026-10-06",
  ejecutado_por: "proveedor_externo",
  notas: "SE INSTALO PARCHE…",
  costo_mano_obra: null,
  costo_materiales: null,
  created_at: "2026-10-05T04:00:44Z",
  fachada_intervencion_tipos: [
    { tipo: "limpieza", dias: "2.00" },
    { tipo: "pintura", dias: "5.00" },
    { tipo: "reparacion", dias: "3.00" },
  ],
};

test("convierte fachadas: código del plano, sitio, m² estimados y frecuencias", () => {
  const d = aDatosVista(
    {
      fachadas: [
        F21,
        fachada({ id: "b", svg_id: "s2-bodega-6-f1", codigo: "F-54", superficie_m2: "40" }),
        { ...fachada({ id: "c", svg_id: "s1-x", codigo: "F-99" }), fachadas_plano: null },
      ],
      intervenciones: [],
      archivos: [],
      documentos: [],
    },
    url,
  );
  assert.deepEqual(d.fachadas.map((f) => f.codigo), ["F-21", "F-54"], "sin fila de plano no se muestra");
  const [f21, f54] = d.fachadas;
  assert.equal(f21.sitio, 1);
  assert.equal(f54.sitio, 2);
  assert.equal(m2Fachada(f21), 88);
  assert.equal(m2EsEstimado(f21), true);
  assert.equal(m2Fachada(f54), 40, "los m² medidos mandan");
  assert.equal(m2EsEstimado(f54), false);
  assert.deepEqual(f21.frecuencias, { limpieza: 6, reparacion: 24, pintura: 24, hojalateria: null });
  assert.deepEqual(d.evaluaciones, {}, "sin evaluada_en no hay evaluación");
});

test("la intervención de prueba de la F-21 se ve atrasada y la F-21 no queda Sin evaluar", () => {
  const d = aDatosVista({ fachadas: [F21], intervenciones: [PRUEBA_F21], archivos: [], documentos: [] }, url);
  const [i] = d.intervenciones;
  assert.deepEqual(i.tipos, ["limpieza", "reparacion", "pintura"]);
  assert.equal(i.ejecutor, "proveedor_externo");
  assert.equal(i.costoManoObra, 0);
  assert.equal(estadoIntervencionDemo(i, HOY), "atrasada");
  assert.equal(estadoFachadaDemo(d.fachadas[0], d.intervenciones, null, HOY), "requiere_trabajo");
  assert.equal(indicadoresDemo(d.fachadas, d.intervenciones, d.evaluaciones, HOY).costoTotal, 0);
});

test("estado guardado → vista", () => {
  assert.deepEqual(origenDesdeEstado("programada"), { origen: "programada", hecha: false });
  assert.deepEqual(origenDesdeEstado("terminada"), { origen: "programada", hecha: true });
  assert.deepEqual(origenDesdeEstado("en_ejecucion"), { origen: "registrada", hecha: false });
  const base = { ...PRUEBA_F21, costo_mano_obra: 100_000, costo_materiales: 20_000 };
  const terminada = aDatosVista(
    { fachadas: [F21], intervenciones: [{ ...base, estado: "terminada", fecha_termino: null }], archivos: [], documentos: [] },
    url,
  ).intervenciones[0];
  assert.equal(estadoIntervencionDemo(terminada, HOY), "terminada", "terminada aunque no tenga fecha de término");
  const enCurso = aDatosVista(
    { fachadas: [F21], intervenciones: [{ ...base, estado: "en_ejecucion", fecha_inicio: "2026-12-01", fecha_termino: null }], archivos: [], documentos: [] },
    url,
  ).intervenciones[0];
  assert.equal(estadoIntervencionDemo(enCurso, HOY), "en_ejecucion");
});

test("estado a guardar y días de trabajo", () => {
  assert.equal(estadoAlGuardar("programar", null, HOY), "programada");
  assert.equal(estadoAlGuardar("registrar", null, HOY), "en_ejecucion");
  assert.equal(estadoAlGuardar("registrar", "2026-12-10", HOY), "en_ejecucion");
  assert.equal(estadoAlGuardar("registrar", "2026-12-03", HOY), "terminada");
  assert.equal(diasDeTrabajo("2026-12-01", null), 1);
  assert.equal(diasDeTrabajo("2026-12-01", "2026-12-05"), 5);
  assert.equal(diasDeTrabajo("2026-12-05", "2026-12-01"), 1);
});

test("fotos por momento y documentos asociados a su intervención", () => {
  const d = aDatosVista(
    {
      fachadas: [F21],
      intervenciones: [PRUEBA_F21],
      archivos: [
        { id: "a1", fachada_id: "95c58c33", tipo_archivo: "foto", object_key: "fachadas/x/1.jpg", nombre_archivo: "1.jpg", momento: "antes" },
        { id: "a2", fachada_id: "95c58c33", tipo_archivo: "video", object_key: "fachadas/x/2.mp4", nombre_archivo: "2.mp4", momento: "despues" },
        { id: "a3", fachada_id: "otra", tipo_archivo: "foto", object_key: "k", nombre_archivo: "k", momento: "antes" },
      ],
      documentos: [
        { id: "d1", intervencion_id: "5709da4d", tipo_documento: "factura", categoria: "mano_de_obra", archivo_key: "fachadas/x/f.pdf", archivo_nombre: "factura.pdf", fecha: "2026-10-06", created_at: "2026-10-06T00:00:00Z" },
        { id: "d2", intervencion_id: "5709da4d", tipo_documento: "cotizacion", categoria: "mano_de_obra", archivo_key: null, archivo_nombre: null, fecha: null, created_at: "2026-10-01T00:00:00Z" },
      ],
    },
    url,
  );
  assert.deepEqual(d.archivos.map((a) => [a.momento, a.esVideo, a.url]), [
    ["antes", false, "https://r2.example/fachadas/x/1.jpg"],
    ["despues", true, "https://r2.example/fachadas/x/2.mp4"],
  ]);
  assert.equal(d.documentos.length, 2);
  assert.equal(d.documentos[0].codigo, "F-21");
  assert.match(d.documentos[0].detalle ?? "", /^Factura · Mano de obra · Limpieza \+ Reparación \+ Pintura del 28 sep 2026$/);
  assert.equal(d.documentos[1].url, "", "sin archivo: sin enlace");
  assert.match(d.documentos[1].nombre, /sin archivo/);
});
