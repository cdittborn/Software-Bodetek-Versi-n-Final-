import { test } from "node:test";
import assert from "node:assert/strict";
import { FACHADAS_DEL_PLANO } from "@/app/dev/fachadas-v2/esqueleto/fachadasDelPlano";
import type { DocumentoCosto } from "@/lib/fachadas/vista/costos";
import type { FachadaVista, IntervencionDemo } from "@/lib/fachadas/vista/logica";
import {
  costosPorProveedor,
  costosPorTipo,
  leerPeriodo,
  nombreArchivoPdf,
  nombreCombinacion,
  periodoAParams,
  rangoPeriodo,
  reporteFachada,
  reporteGeneral,
  SIN_PROVEEDOR,
  ultimos12Meses,
  terminadaEnPeriodo,
  textoPeriodo,
} from "@/lib/fachadas/vista/reportes";

const HOY = "2026-12-07";

function int(extra: Partial<IntervencionDemo>): IntervencionDemo {
  return {
    id: "i",
    codigo: "F-01",
    origen: "registrada",
    hecha: false,
    tipos: ["limpieza"],
    fechaInicio: "2026-08-01",
    fechaTermino: "2026-08-05",
    ejecutor: "proveedor_externo",
    costoManoObra: 0,
    costoMateriales: 0,
    nota: "",
    ...extra,
  } as IntervencionDemo;
}

function doc(extra: Partial<DocumentoCosto>): DocumentoCosto {
  return {
    id: "d",
    intervencionId: "i",
    tipo: "factura",
    categoria: "mano_de_obra",
    estado: "pagada",
    valorNeto: 0,
    numero: null,
    fecha: null,
    proveedorId: null,
    nombre: "x.pdf",
    url: "",
    ...extra,
  };
}

const proveedores: Record<string, string> = { p1: "Pinturas del Norte", p2: "Hojalatería Antofagasta" };
const nombreProveedor = (id: string | null) => (id ? (proveedores[id] ?? null) : null);

test("período: año calendario, últimos 12 meses o desde/hasta", () => {
  assert.deepEqual(rangoPeriodo({ tipo: "anio", anio: 2026 }), { desde: "2026-01-01", hasta: "2026-12-31" });
  assert.equal(textoPeriodo({ tipo: "anio", anio: 2026 }), "Año 2026 (1 ene 2026 – 31 dic 2026)");
  assert.deepEqual(ultimos12Meses(HOY), { tipo: "ultimos12", desde: "2025-12-08", hasta: "2026-12-07" });
  assert.deepEqual(ultimos12Meses("2026-12-31"), { tipo: "ultimos12", desde: "2026-01-01", hasta: "2026-12-31" });
  assert.deepEqual(ultimos12Meses("2028-02-29"), { tipo: "ultimos12", desde: "2027-03-01", hasta: "2028-02-29" });
  assert.equal(textoPeriodo(ultimos12Meses(HOY)), "Últimos 12 meses (8 dic 2025 – 7 dic 2026)");
  assert.equal(textoPeriodo({ tipo: "rango", desde: "2026-01-01", hasta: "2026-03-31" }), "1 ene 2026 – 31 mar 2026");
});

test("período desde la dirección: año, últimos 12 meses, rango (aunque venga al revés) o este año", () => {
  assert.deepEqual(leerPeriodo({}, HOY), { tipo: "anio", anio: 2026 });
  assert.deepEqual(leerPeriodo({ anio: "2025" }, HOY), { tipo: "anio", anio: 2025 });
  assert.deepEqual(leerPeriodo({ anio: "abc" }, HOY), { tipo: "anio", anio: 2026 });
  assert.deepEqual(leerPeriodo({ temporada: "2024" } as never, HOY), { tipo: "anio", anio: 2026 }, "link antiguo: este año");
  assert.deepEqual(leerPeriodo({ periodo: "12m" }, HOY), ultimos12Meses(HOY));
  assert.deepEqual(leerPeriodo({ desde: "2026-05-01", hasta: "2026-01-01" }, HOY), {
    tipo: "rango",
    desde: "2026-01-01",
    hasta: "2026-05-01",
  });
  assert.deepEqual(leerPeriodo({ desde: "mayo", hasta: "2026-01-01" }, HOY), { tipo: "anio", anio: 2026 });
  assert.equal(periodoAParams({ tipo: "anio", anio: 2026 }), "anio=2026");
  assert.equal(periodoAParams(ultimos12Meses(HOY)), "periodo=12m");
  assert.equal(periodoAParams({ tipo: "rango", desde: "2026-01-01", hasta: "2026-02-01" }), "desde=2026-01-01&hasta=2026-02-01");
});

test("cuentan las intervenciones que terminaron dentro del período", () => {
  const d = "2026-07-01";
  const h = "2027-06-30";
  assert.equal(terminadaEnPeriodo(int({ fechaTermino: "2026-08-05" }), d, h, HOY), true);
  assert.equal(terminadaEnPeriodo(int({ fechaInicio: "2026-06-20", fechaTermino: "2026-06-30" }), d, h, HOY), false);
  // En ejecución (sin término) no cuenta todavía.
  assert.equal(terminadaEnPeriodo(int({ fechaTermino: null }), d, h, HOY), false);
  // Programada sin marcar como hecha: no cuenta.
  assert.equal(terminadaEnPeriodo(int({ origen: "programada", fechaTermino: "2026-08-05" }), d, h, HOY), false);
  assert.equal(terminadaEnPeriodo(int({ origen: "programada", hecha: true, fechaTermino: "2026-08-05" }), d, h, HOY), true);
});

test("costos por tipo: una fila por combinación, sin repartir; hojalatería con documentos propios aparte", () => {
  assert.equal(nombreCombinacion(["pintura", "limpieza"]), "Limpieza + Pintura");
  const ints = [
    int({ id: "a", tipos: ["pintura", "limpieza"], costoManoObra: 1_000_000 }),
    int({ id: "b", tipos: ["limpieza", "pintura"], costoManoObra: 500_000 }),
    int({ id: "c", tipos: ["pintura", "hojalateria"] }),
    int({ id: "d", tipos: ["reparacion", "hojalateria"], costoManoObra: 300_000, costoMateriales: 50_000 }),
  ];
  const docs = [
    doc({ intervencionId: "b", valorNeto: 800_000 }),
    doc({ intervencionId: "c", valorNeto: 400_000 }),
    doc({ intervencionId: "c", categoria: "hojalateria", valorNeto: 150_000 }),
  ];
  assert.deepEqual(costosPorTipo(ints, docs), [
    { nombre: "Limpieza + Pintura", intervenciones: 2, facturado: 800_000, estimado: 1_000_000, total: 1_800_000 },
    { nombre: "Pintura", intervenciones: 1, facturado: 400_000, estimado: 0, total: 400_000 },
    { nombre: "Reparación + Hojalatería", intervenciones: 1, facturado: 0, estimado: 350_000, total: 350_000 },
    { nombre: "Hojalatería", intervenciones: 1, facturado: 150_000, estimado: 0, total: 150_000 },
  ]);
});

test("costos por proveedor: el del documento, o el de su bloque; lo estimado al de la intervención", () => {
  const ints = [
    int({ id: "a", proveedorId: "p1", proveedorHojalateriaId: "p2", tipos: ["pintura", "hojalateria"] }),
    int({ id: "b", proveedorId: "p1", costoManoObra: 200_000 }),
    int({ id: "c", costoManoObra: 100_000 }),
  ];
  const docs = [
    doc({ intervencionId: "a", valorNeto: 900_000 }),
    doc({ intervencionId: "a", categoria: "hojalateria", valorNeto: 150_000 }),
    doc({ intervencionId: "a", categoria: "materiales", valorNeto: 50_000, proveedorId: "p2" }),
    doc({ intervencionId: "a", tipo: "cotizacion", valorNeto: 9_999_999 }),
  ];
  assert.deepEqual(costosPorProveedor(ints, docs, nombreProveedor), [
    { nombre: "Pinturas del Norte", intervenciones: 2, facturado: 900_000, estimado: 200_000, total: 1_100_000 },
    { nombre: "Hojalatería Antofagasta", intervenciones: 1, facturado: 200_000, estimado: 0, total: 200_000 },
    { nombre: SIN_PROVEEDOR, intervenciones: 1, facturado: 0, estimado: 100_000, total: 100_000 },
  ]);
});

const fachadas: FachadaVista[] = FACHADAS_DEL_PLANO.map((f) => ({
  ...f,
  frecuencias: { limpieza: 6, reparacion: 24, pintura: 24, hojalateria: null },
}));

test("reporte general: indicadores del período, próximas y resumen de las 69", () => {
  const f01 = fachadas.find((f) => f.codigo === "F-01")!;
  const f02 = fachadas.find((f) => f.codigo === "F-02")!;
  const ints = [
    int({ id: "a", codigo: "F-01", costoManoObra: 600_000 }),
    int({ id: "b", codigo: "F-01", fechaInicio: "2026-09-01", fechaTermino: "2026-09-02", tipos: ["pintura"] }),
    int({ id: "c", codigo: "F-02", fechaInicio: "2025-08-01", fechaTermino: "2025-08-02", costoManoObra: 999 }),
    int({ id: "d", codigo: "F-03", fechaInicio: "2027-01-10", fechaTermino: "2027-01-12", origen: "programada", costoManoObra: 5 }),
  ];
  const docs = [doc({ intervencionId: "b", valorNeto: 400_000 })];
  const r = reporteGeneral(
    { fachadas, intervenciones: ints, evaluaciones: {}, documentosCosto: docs },
    { tipo: "rango", desde: "2026-07-01", hasta: "2027-06-30" },
    HOY,
    nombreProveedor,
  );
  assert.equal(r.indicadores.fachadasIntervenidas, 1);
  assert.equal(r.indicadores.intervenciones, 2);
  assert.equal(r.indicadores.m2Intervenidos, f01.m2Estimado);
  assert.equal(r.indicadores.costoTotal, 1_000_000);
  assert.equal(r.indicadores.costoEstimado, 600_000);
  assert.equal(r.indicadores.costoPorM2, Math.round(1_000_000 / f01.m2Estimado));
  assert.equal(r.resumen.length, 69);
  const fila01 = r.resumen.find((f) => f.fachada.codigo === "F-01")!;
  assert.equal(fila01.costoPeriodo, 1_000_000);
  assert.equal(fila01.costoEstimado, true);
  assert.deepEqual(fila01.ultima, { fecha: "2026-09-02", tipos: ["pintura"] });
  const fila02 = r.resumen.find((f) => f.fachada.codigo === f02.codigo)!;
  assert.equal(fila02.costoPeriodo, null, "lo terminado fuera del período no suma");
  assert.equal(r.resumen[0].fachada.codigo, "F-01");
  assert.equal(r.resumen[68].fachada.codigo, "F-69");
  // Próximas: solo vencidas y por vencer, primero las vencidas.
  assert.ok(r.proximas.length > 0);
  assert.ok(r.proximas.every((p) => p.proxima.estado === "vencido" || p.proxima.estado === "vence_pronto"));
  const primeraPorVencer = r.proximas.findIndex((p) => p.proxima.estado === "vence_pronto");
  if (primeraPorVencer >= 0) assert.ok(r.proximas.slice(primeraPorVencer).every((p) => p.proxima.estado === "vence_pronto"));
  assert.equal(r.estadosPorCodigo["F-69"], "sin_evaluar");
});

test("reporte por fachada: intervenciones con bloques, pintura, fotos y próximas", () => {
  const ints = [
    int({ id: "a", codigo: "F-21", tipos: ["pintura", "hojalateria"], proveedorId: "p1", proveedorHojalateriaId: "p2" }),
    int({ id: "b", codigo: "F-21", fechaInicio: "2027-01-10", fechaTermino: "2027-01-12", origen: "programada", costoManoObra: 300 }),
    int({ id: "z", codigo: "F-22" }),
  ];
  const r = reporteFachada(
    {
      fachadas,
      intervenciones: ints,
      evaluaciones: {},
      documentosCosto: [doc({ intervencionId: "a", valorNeto: 1_000 }), doc({ intervencionId: "a", categoria: "hojalateria", valorNeto: 200 })],
      archivos: [
        { id: "f1", codigo: "F-21", momento: "antes", nombre: "a.jpg", url: "u", esVideo: false },
        { id: "f2", codigo: "F-21", momento: "despues", nombre: "b.mp4", url: "u", esVideo: true },
        { id: "f3", codigo: "F-22", momento: "antes", nombre: "c.jpg", url: "u", esVideo: false },
      ],
      pinturas: [{ id: "m1", intervencionId: "a", marca: "X", color: "Blanco", unidad: "galón", cantidad: 2, precioUnitario: 10 }],
    },
    "F-21",
    HOY,
    nombreProveedor,
  )!;
  assert.deepEqual(r.intervenciones.map((i) => i.intervencion.id), ["b", "a"]);
  const a = r.intervenciones[1];
  assert.deepEqual(a.bloques.map((b) => [b.bloque, b.nombreProveedor, b.facturado]), [
    ["principal", "Pinturas del Norte", 1_000],
    ["hojalateria", "Hojalatería Antofagasta", 200],
  ]);
  assert.equal(a.pinturas.length, 1);
  assert.equal(r.intervenciones[0].bloques.length, 1, "sin hojalatería no hay bloque de hojalatería");
  assert.equal(r.costoTerminadas, 1_200, "lo programado no suma");
  assert.deepEqual(r.antes.map((x) => x.id), ["f1"]);
  assert.deepEqual(r.despues.map((x) => x.id), ["f2"]);
  assert.equal(r.proximas.length, 4);
  assert.equal(reporteFachada({ fachadas, intervenciones: [], evaluaciones: {}, documentosCosto: [], archivos: [], pinturas: [] }, "F-99", HOY, nombreProveedor), null);
});

test("nombre del PDF sin tildes ni espacios", () => {
  assert.equal(nombreArchivoPdf("Reporte fachada F-21 Local 1 · Fachada 1"), "Reporte-fachada-F-21-Local-1-Fachada-1.pdf");
  assert.equal(nombreArchivoPdf("Reporte Fachadas temporada 2026"), "Reporte-Fachadas-temporada-2026.pdf");
});
