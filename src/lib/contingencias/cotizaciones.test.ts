import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  aprobarAlFacturar,
  avanceCotizacion,
  cotizacionesDesdeGastos,
  resumenCotizacionesAprobadas,
  type Cotizacion,
} from "@/lib/contingencias/cotizaciones";
import type { GastoContingencia } from "@/lib/contingencias/gastos";

function g(extra: Partial<GastoContingencia> & Pick<GastoContingencia, "id">): GastoContingencia {
  return {
    tipo: "contratista",
    empresa: "CG",
    fecha: null,
    detalle: "",
    tipoDocumento: "factura",
    numeroDocumento: null,
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: 0,
    valorIva: 0,
    valorTotal: 0,
    tieneDocumentoAdjunto: false,
    tieneCotizacionAdjunta: false,
    repartos: [],
    ...extra,
  };
}

describe("cotizacionesDesdeGastos", () => {
  it("junta las cuotas de una misma cotización y une sus bodegas", () => {
    const { cotizaciones, gastos } = cotizacionesDesdeGastos([
      g({ id: "1", montoCotizacion: 1000, valorNeto: 500, cuota: { numero: 1, de: 2 }, repartos: [{ recintoId: "a", destino: "A", montoNeto: 500 }] }),
      g({ id: "2", empresa: " cg ", montoCotizacion: 1000, valorNeto: 500, cuota: { numero: 2, de: 2 }, repartos: [{ recintoId: "b", destino: "B", montoNeto: 500 }] }),
      g({ id: "3", empresa: "Otra", numeroCotizacion: "7", montoCotizacion: 300, valorNeto: 300 }),
      g({ id: "4", empresa: "Sin cotización", valorNeto: 100 }),
      g({ id: "5", tipo: "personal", empresa: "Persona", montoCotizacion: 999, valorNeto: 999 }),
    ]);
    assert.equal(cotizaciones.length, 2);
    assert.deepEqual(cotizaciones[0]!.bodegas.map((b) => b.destino), ["A", "B"]);
    assert.equal(cotizaciones[0]!.estado, "aprobada");
    assert.deepEqual(gastos.map((x) => x.cotizacionId ?? null), ["cot-1", "cot-1", "cot-2", null, null]);
  });
});

describe("avance de una cotización", () => {
  const c: Cotizacion = { id: "c", tipo: "contratista", empresa: "CG", numero: null, fecha: null, montoNeto: 1000, estado: "aprobada", bodegas: [], tienePdf: false };
  it("calcula facturado, lo que falta y lo facturado de más", () => {
    const a = avanceCotizacion(c, [g({ id: "1", cotizacionId: "c", valorNeto: 400 })]);
    assert.deepEqual([a.facturado, a.falta, a.deMas, a.porcentaje], [400, 600, 0, 40]);
    const b = avanceCotizacion(c, [g({ id: "1", cotizacionId: "c", valorNeto: 1200 })]);
    assert.deepEqual([b.falta, b.deMas, b.porcentaje], [0, 200, 100]);
  });

  it("una factura de una cotización pendiente la aprueba; las otras no cambian", () => {
    const r = aprobarAlFacturar(
      [{ ...c, estado: "pendiente" }, { ...c, id: "d", estado: "rechazada" }],
      "c",
    );
    assert.deepEqual(r.map((x) => x.estado), ["aprobada", "rechazada"]);
  });

  it("el informe resume solo las aprobadas", () => {
    const r = resumenCotizacionesAprobadas(
      [c, { ...c, id: "p", estado: "pendiente" }],
      [g({ id: "1", cotizacionId: "c", valorNeto: 400 }), g({ id: "2", cotizacionId: "p", valorNeto: 999 })],
    );
    assert.equal(r.filas.length, 1);
    assert.deepEqual([r.cotizado, r.facturado, r.falta], [1000, 400, 600]);
  });
});
