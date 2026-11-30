import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GastoContingencia } from "@/lib/contingencias/gastos";
import { aplicarLecturaFactura } from "@/lib/contingencias/lecturaFactura";

const base: GastoContingencia = {
  id: "g1",
  tipo: "contratista",
  empresa: "Techos Ríos SpA",
  fecha: null,
  detalle: "Reparación",
  tipoDocumento: "factura",
  numeroDocumento: null,
  numeroCotizacion: null,
  montoCotizacion: null,
  valorNeto: 1000,
  valorIva: 190,
  valorTotal: 1190,
  tieneDocumentoAdjunto: false,
  tieneCotizacionAdjunta: false,
  repartos: [],
};

describe("aplicarLecturaFactura", () => {
  it("completa fecha y N° si faltaban, y todo coincide", () => {
    const r = aplicarLecturaFactura(base, {
      empresa: "TECHOS RIOS LTDA",
      fecha: "2026-08-20",
      numeroDocumento: "0123",
      neto: 1000,
      iva: 190,
      total: 1190,
      leidos: ["empresa", "fecha", "numeroDocumento", "neto", "iva", "total"],
    });
    assert.equal(r.gasto.fecha, "2026-08-20");
    assert.equal(r.gasto.numeroDocumento, "0123");
    assert.deepEqual(r.completados, ["fecha", "N° de documento"]);
    assert.ok(r.filas.every((f) => f.coincide));
  });

  it("no reemplaza montos ni datos ya registrados: marca las diferencias", () => {
    const r = aplicarLecturaFactura(
      { ...base, fecha: "2026-08-19", numeroDocumento: "55" },
      { empresa: "Otra Empresa", fecha: "2026-08-20", numeroDocumento: "56", neto: 1200, leidos: ["empresa", "fecha", "numeroDocumento", "neto"] },
    );
    assert.equal(r.gasto.fecha, "2026-08-19");
    assert.equal(r.gasto.numeroDocumento, "55");
    assert.equal(r.gasto.valorNeto, 1000);
    assert.deepEqual(r.completados, []);
    assert.deepEqual(
      r.filas.filter((f) => !f.coincide).map((f) => f.campo),
      ["Empresa", "Fecha", "N° de documento", "Neto"],
    );
  });

  it("solo muestra lo que se leyó", () => {
    const r = aplicarLecturaFactura(base, { total: 1190, leidos: ["total"] });
    assert.deepEqual(r.filas.map((f) => f.campo), ["Total"]);
  });
});
