/**
 * Mano de obra de Maestros Bodetek (pedido de Pablo y Cristóbal, 2026-12-14):
 *   - Lo escrito a mano como mano de obra de una intervención de Maestros Bodetek va a "Remuneración Bodetek"
 *     (como estimado), nunca a "Proveedores - Mano de obra".
 *   - Si la intervención tiene horas asignadas, se usa el cálculo real y lo escrito a mano no cuenta.
 *   - Las facturas de subcontratistas siguen en Proveedores.
 *   - Quien no es Gerente General ni Administrador no ve la remuneración (ni real ni estimada).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { datosDemoCostos, HOY_DEMO, PROVEEDORES_DEMO } from "@/app/dev/fachadas-costos/datos";
import {
  costosIntervencion,
  REMUNERACION_OCULTA,
  remuneracionIntervencion,
  type DocumentoCosto,
  type OpcionesRemuneracion,
} from "@/lib/fachadas/vista/costos";
import { reporteGerencial, type DatosGerencial } from "@/lib/fachadas/vista/gerencial";
import type { IntervencionDemo } from "@/lib/fachadas/vista/logica";
import { filaResumenExcel, indicadoresCostos, listadosCostos, type DatosCostos } from "@/lib/fachadas/vista/planillaCostos";
import { textoOrigenRemuneracion } from "@/lib/fachadas/vista/excelCostos";
import { FILA_MAESTROS_BODETEK, reporteGeneral } from "@/lib/fachadas/vista/reportes";

const VE: OpcionesRemuneracion = { ver: true, real: new Map() };
const nombreProveedor = (id: string | null) => PROVEEDORES_DEMO.find((p) => p.id === id)?.nombre ?? null;

function int(p: Partial<IntervencionDemo> = {}): IntervencionDemo {
  return {
    id: "m1",
    codigo: "F-40",
    origen: "registrada",
    hecha: false,
    tipos: ["limpieza", "pintura"],
    fechaInicio: "2026-11-02",
    fechaTermino: "2026-11-06",
    ejecutor: "maestros_bodetek",
    costoManoObra: 3_735_000,
    costoMateriales: 0,
    nota: "",
    proveedorId: null,
    m2Trabajados: null,
    ...p,
  };
}

function doc(p: Partial<DocumentoCosto>): DocumentoCosto {
  return {
    id: "d1",
    intervencionId: "m1",
    tipo: "factura",
    categoria: "materiales",
    estado: "pagada",
    valorNeto: 0,
    numero: "1",
    fecha: "2026-11-05",
    proveedorId: null,
    nombre: "doc.pdf",
    url: "",
    ...p,
  };
}

test("Maestros sin horas: lo escrito a mano va a Remuneración Bodetek como estimado, nunca a Proveedores", () => {
  const c = costosIntervencion(int(), [], VE);
  assert.deepEqual(
    [c.manoObra, c.remuneracion, c.remuneracionOrigen, c.total],
    [0, 3_735_000, "estimado", 3_735_000],
  );
});

test("Maestros para quien no puede ver la remuneración: ni real ni estimada", () => {
  const c = costosIntervencion(int({ costoMateriales: 40_000 }), [], REMUNERACION_OCULTA);
  assert.deepEqual([c.manoObra, c.remuneracion, c.remuneracionOrigen, c.total], [0, 0, null, 40_000]);
  // Aunque se pidan "ver" en el cálculo de fondo, sin permiso queda en 0.
  assert.deepEqual(remuneracionIntervencion(int(), { ver: false, real: new Map([["m1", 999]]) }), { monto: 0, origen: null });
});

test("Maestros con horas asignadas: se usa el cálculo real y lo escrito a mano deja de contar", () => {
  const c = costosIntervencion(int(), [], { ver: true, real: new Map([["m1", 1_200_000]]) });
  assert.deepEqual([c.manoObra, c.remuneracion, c.remuneracionOrigen, c.total], [0, 1_200_000, "real", 1_200_000]);
});

test("Maestros con factura de materiales: la mano de obra escrita a mano ya no se pierde", () => {
  const docs = [doc({ categoria: "materiales", valorNeto: 300_000 })];
  const c = costosIntervencion(int(), docs, VE);
  assert.deepEqual(
    [c.fuente, c.manoObra, c.materiales, c.remuneracion, c.remuneracionOrigen, c.total],
    ["facturas", 0, 300_000, 3_735_000, "estimado", 4_035_000],
  );
});

test("Maestros con factura de un subcontratista: esa factura sigue en Proveedores", () => {
  const docs = [doc({ categoria: "mano_de_obra", valorNeto: 500_000 })];
  const c = costosIntervencion(int(), docs, VE);
  assert.deepEqual([c.manoObra, c.remuneracion, c.total], [500_000, 3_735_000, 4_235_000]);
});

test("Proveedor externo: lo escrito a mano sigue en Proveedores - Mano de obra (sin cambios)", () => {
  const c = costosIntervencion(int({ ejecutor: "proveedor_externo", costoManoObra: 900_000 }), [], VE);
  assert.deepEqual([c.manoObra, c.remuneracion, c.remuneracionOrigen, c.total], [900_000, 0, null, 900_000]);
});

// ---------- Indicadores, pestañas, reportes y Excel ----------

function datosCon(extra: IntervencionDemo[]): DatosCostos {
  const d = datosDemoCostos();
  return { ...d, intervenciones: [...d.intervenciones, ...extra] };
}
const ANIO = { desde: "2026-01-01", hasta: "2026-12-31", hoy: HOY_DEMO, nombreProveedor };

test("indicadores: Proveedores queda solo con contratistas; Remuneración suma el estimado de Maestros", () => {
  const antes = indicadoresCostos(datosDemoCostos(), { ...ANIO, verRemuneracion: true });
  const despues = indicadoresCostos(datosCon([int()]), { ...ANIO, verRemuneracion: true });
  assert.equal(despues.manoObra, antes.manoObra, "Proveedores no cambia");
  assert.equal(despues.remuneracion, (antes.remuneracion ?? 0) + 3_735_000);
  assert.equal(despues.remuneracionEstimada, (antes.remuneracionEstimada ?? 0) + 3_735_000);
  assert.equal(despues.estimado, antes.estimado + 3_735_000);
  assert.equal(despues.costoTotal, antes.costoTotal + 3_735_000);

  // Otros roles: ni el monto ni el total la incluyen.
  const sinVer = indicadoresCostos(datosCon([int()]), { ...ANIO, verRemuneracion: false });
  const sinVerAntes = indicadoresCostos(datosDemoCostos(), { ...ANIO, verRemuneracion: false });
  assert.equal(sinVer.remuneracion, null);
  assert.equal(sinVer.remuneracionEstimada, null);
  assert.equal(sinVer.manoObra, sinVerAntes.manoObra);
  assert.equal(sinVer.costoTotal, sinVerAntes.costoTotal);
});

test("Resumen y Excel: la fila de Maestros marca la remuneración como estimada", () => {
  const l = listadosCostos(datosCon([int()]), { ...ANIO, verRemuneracion: true });
  const fila = l.resumen.find((f) => f.intervencionId === "m1")!;
  assert.deepEqual([fila.manoObra, fila.remuneracion, fila.remuneracionOrigen], [0, 3_735_000, "estimado"]);
  assert.equal(textoOrigenRemuneracion(fila.remuneracionOrigen), "Estimado (escrito a mano)");
  assert.ok(filaResumenExcel(fila).includes(3_735_000));
  // La hoja "Proveedores - Mano de obra" queda solo con contratistas.
  assert.ok(!l.servicio.some((f) => f.intervencionId === "m1"));

  const otro = listadosCostos(datosCon([int()]), { ...ANIO, verRemuneracion: false });
  const filaOtro = otro.resumen.find((f) => f.intervencionId === "m1")!;
  assert.deepEqual([filaOtro.manoObra, filaOtro.remuneracion, filaOtro.remuneracionOrigen, filaOtro.total], [0, null, null, 0]);
});

test("reporte general: Maestros va en su propia fila, nunca en un proveedor; oculta para otros roles", () => {
  const datos = { ...datosCon([int({ proveedorId: "p-serv1" })]), evaluaciones: {} };
  const periodo = { tipo: "anio" as const, anio: 2026 };
  const ve = reporteGeneral(datos, periodo, HOY_DEMO, nombreProveedor, VE);
  const fila = ve.porProveedor.find((f) => f.nombre === FILA_MAESTROS_BODETEK);
  assert.equal(fila?.estimado, 3_735_000);
  const serv1 = ve.porProveedor.find((f) => f.nombre === "Servicios Fachada Uno (demo)");
  const serv1Antes = reporteGeneral(
    { ...datosDemoCostos(), evaluaciones: {} },
    periodo,
    HOY_DEMO,
    nombreProveedor,
    VE,
  ).porProveedor.find((f) => f.nombre === "Servicios Fachada Uno (demo)");
  assert.equal(serv1?.total, serv1Antes?.total, "el proveedor de la intervención no recibe la mano de obra de Maestros");

  const oculto = reporteGeneral(datos, periodo, HOY_DEMO, nombreProveedor);
  assert.equal(oculto.porProveedor.find((f) => f.nombre === FILA_MAESTROS_BODETEK), undefined);
});

test("gerencial: Maestros con mano de obra escrita a mano no aparece como 'sin costos'", () => {
  const datos: DatosGerencial = { ...datosCon([int()]), evaluaciones: {} };
  const periodo = { tipo: "anio" as const, anio: 2026 };
  for (const ver of [true, false]) {
    const g = reporteGerencial(datos, { periodo, hoy: HOY_DEMO, verRemuneracion: ver, nombreProveedor });
    assert.ok(!g.sinCostos.some((s) => s.codigo === "F-40"), `ver=${ver}`);
  }
  const g = reporteGerencial(datos, { periodo, hoy: HOY_DEMO, verRemuneracion: true, nombreProveedor });
  const gAntes = reporteGerencial({ ...datosDemoCostos(), evaluaciones: {} }, { periodo, hoy: HOY_DEMO, verRemuneracion: true, nombreProveedor });
  assert.equal(g.costos.manoObra, gAntes.costos.manoObra);
  assert.equal(g.costos.remuneracion, (gAntes.costos.remuneracion ?? 0) + 3_735_000);
});
