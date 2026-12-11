import { test } from "node:test";
import assert from "node:assert/strict";
import { datosDemoCostos, HOY_DEMO, PROVEEDORES_DEMO } from "@/app/dev/fachadas-costos/datos";
import {
  conclusionesGerencial,
  etiquetaMes,
  mesesDelPeriodo,
  reporteGerencial,
  textoAvisoSinCostos,
  textoPct,
  type DatosGerencial,
} from "@/lib/fachadas/vista/gerencial";
import { indicadoresCostos } from "@/lib/fachadas/vista/planillaCostos";
import { fachadasTrabajadasEnPeriodo, reporteGeneral } from "@/lib/fachadas/vista/reportes";
import type { IntervencionDemo } from "@/lib/fachadas/vista/logica";

const nombreProveedor = (id: string | null) => PROVEEDORES_DEMO.find((p) => p.id === id)?.nombre ?? null;
const ANIO = { tipo: "anio" as const, anio: 2026 };
const base = (): DatosGerencial => ({ ...datosDemoCostos(), evaluaciones: {} });

function rep(ver: boolean, datos = base()) {
  return reporteGerencial(datos, { periodo: ANIO, hoy: HOY_DEMO, verRemuneracion: ver, nombreProveedor });
}

test("gerencial: meses del período y etiquetas", () => {
  assert.deepEqual(mesesDelPeriodo("2026-11-15", "2027-02-01"), ["2026-11", "2026-12", "2027-01", "2027-02"]);
  assert.equal(mesesDelPeriodo("2026-01-01", "2026-12-31").length, 12);
  assert.equal(etiquetaMes("2026-03"), "Mar 2026");
  assert.equal(textoPct(4.56), "4,6%");
  assert.equal(textoPct(42.4), "42%");
});

test("gerencial: costos cuadran con los indicadores de Costos (con y sin remuneración)", () => {
  for (const ver of [false, true]) {
    const r = rep(ver);
    const datos = base();
    const ind = indicadoresCostos(
      { ...datos, repartos: datos.repartos ?? [], remuneraciones: datos.remuneraciones ?? [], horas: datos.horas ?? [] },
      { desde: "2026-01-01", hasta: "2026-12-31", hoy: HOY_DEMO, verRemuneracion: ver, nombreProveedor },
    );
    assert.equal(r.costos.total, ind.costoTotal);
    assert.equal(r.costos.manoObra, ind.manoObra);
    assert.equal(r.costos.hojalateria, ind.hojalateria);
    assert.equal(r.costos.materiales, ind.materiales);
    assert.equal(r.costos.remuneracion, ind.remuneracion);
    assert.equal(r.costos.estimado, ind.estimado);
    // Barras: por fachada suma el total; por proveedor suma mano de obra + materiales (sin remuneración).
    assert.equal(r.costos.porFachada.reduce((s, f) => s + f.monto, 0), r.costos.total);
    assert.equal(
      r.costos.porProveedor.reduce((s, f) => s + f.monto, 0),
      r.costos.manoObra + r.costos.materiales + r.costos.hojalateria,
    );
    assert.equal(r.porMes.reduce((s, m) => s + m.hojalateria, 0), r.costos.hojalateria);
    assert.equal(Math.round(r.costos.porProveedor.reduce((s, f) => s + f.porcentaje, 0)), 100);
    // Gasto por mes: suma el total y tiene los 12 meses del año.
    assert.equal(r.porMes.length, 12);
    assert.equal(r.porMes.reduce((s, m) => s + m.total, 0), r.costos.total);
  }
});

test("gerencial: barras de mayor a menor", () => {
  const r = rep(false);
  const montos = r.costos.porFachada.map((f) => f.monto);
  assert.deepEqual(montos, [...montos].sort((a, b) => b - a));
  const prov = r.costos.porProveedor.map((f) => f.monto);
  assert.deepEqual(prov, [...prov].sort((a, b) => b - a));
});

test("gerencial: situación separa 'al día hoy' de 'trabajadas en el período'", () => {
  const datos = base();
  const r = rep(false, datos);
  assert.equal(r.situacion.estados.reduce((s, e) => s + e.fachadas, 0), datos.fachadas.length);
  const t = fachadasTrabajadasEnPeriodo(datos.fachadas, datos.intervenciones, "2026-01-01", "2026-12-31", HOY_DEMO);
  assert.equal(r.situacion.trabajadas.fachadas, t.fachadas);
  // Igual al número del reporte general.
  const g = reporteGeneral(datos, ANIO, HOY_DEMO, nombreProveedor);
  assert.equal(r.situacion.trabajadas.fachadas, g.indicadores.fachadasIntervenidas);
  assert.equal(r.situacion.trabajadas.m2, g.indicadores.m2Intervenidos);
});

test("gerencial: fachadas trabajadas cuenta fachadas distintas, no intervenciones", () => {
  const datos = base();
  const dos: IntervencionDemo[] = [
    { ...datos.intervenciones[0], id: "x1", fechaInicio: "2026-03-01", fechaTermino: "2026-03-02" },
    { ...datos.intervenciones[0], id: "x2", fechaInicio: "2026-04-01", fechaTermino: "2026-04-02" },
  ];
  const t = fachadasTrabajadasEnPeriodo(datos.fachadas, dos, "2026-01-01", "2026-12-31", HOY_DEMO);
  assert.equal(t.fachadas, 1);
});

test("gerencial: valor por m² usa la cotización y marca cuando sale de la factura", () => {
  const r = rep(false);
  const todas = r.valorM2.flatMap((g) => g.barras.map((b) => ({ ...b, trabajo: g.trabajo })));
  // F-10 andén: cotización 3.079.980 ÷ 361,5 m² trabajados (solo esa intervención de Reparación + Pintura).
  const rp = r.valorM2.find((g) => g.trabajo === "Reparación + Pintura");
  assert.ok(rp, "grupo Reparación + Pintura");
  assert.equal(rp!.barras[0].valorM2, Math.round(3_079_980 / 361.5));
  assert.equal(rp!.barras[0].fuente, "cotizacion");
  // F-18 no tiene cotización: usa su factura de mano de obra y queda marcada.
  const f18 = todas.find((b) => b.proveedor === "Mantenciones RyS (demo)" && b.trabajo === "Limpieza + Pintura");
  assert.ok(f18);
  assert.notEqual(f18!.fuente, "cotizacion");
  // Sin mano de obra (F-20, solo materiales; F-30 estimado de materiales): no aparecen.
  assert.ok(todas.every((b) => b.valorM2 > 0));
});

test("gerencial: aviso de trabajos terminados sin costos", () => {
  const datos = base();
  datos.intervenciones = [
    ...datos.intervenciones,
    { ...datos.intervenciones[0], id: "sin", codigo: "F-40", fechaInicio: "2026-07-01", fechaTermino: "2026-07-03", costoManoObra: 0, costoMateriales: 0 },
  ];
  const r = rep(false, datos);
  assert.deepEqual(r.sinCostos.map((s) => s.codigo), ["F-40"]);
  assert.equal(textoAvisoSinCostos(r.sinCostos.length), "1 trabajo terminado aún no tiene costos registrados");
  assert.equal(textoAvisoSinCostos(3), "3 trabajos terminados aún no tienen costos registrados");
  assert.equal(textoAvisoSinCostos(0), null);
});

test("gerencial: conclusiones con el proveedor que concentra la mano de obra", () => {
  const r = rep(false);
  const c = r.conclusiones.join(" ");
  assert.match(c, /Servicios Fachada Uno \(demo\) concentra el \d+% de la mano de obra/);
  assert.match(c, /de 69 fachadas en el período/);
  assert.match(c, /La fachada con mayor gasto es F-05/);
  // Sin datos: no inventa frases de costos.
  const vacio = conclusionesGerencial({ ...r, costos: { ...r.costos, total: 0, manoObra: 0, porFachada: [], porProveedor: [], estimado: 0 }, valorM2: [], porMes: [] });
  assert.ok(!vacio.some((t) => /mano de obra|mayor gasto/.test(t)));
});

test("gerencial: lo que viene incluye trabajos agendados atrasados", () => {
  const datos = base();
  datos.intervenciones = [
    ...datos.intervenciones,
    { ...datos.intervenciones[0], id: "atr", codigo: "F-02", origen: "programada", hecha: false, fechaInicio: "2026-11-01", fechaTermino: "2026-11-05" },
  ];
  const r = rep(false, datos);
  assert.deepEqual(r.proximas.atrasados.map((a) => a.codigo), ["F-02"]);
  assert.ok(r.conclusiones.some((t) => /1 trabajo agendado atrasado/.test(t)));
});
