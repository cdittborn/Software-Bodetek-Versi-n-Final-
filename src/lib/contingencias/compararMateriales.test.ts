import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compararCompras } from "@/lib/contingencias/compararMateriales";
import type { GastoContingencia } from "@/lib/contingencias/gastos";
import type { CompraMaterial } from "@/lib/filtracion/materiales";

function compra(extra: Partial<CompraMaterial>): CompraMaterial {
  return {
    id: "c1",
    eventoId: "e",
    fechaCompra: "2026-08-20",
    proveedor: "Ferretería Tricolor",
    numeroFactura: "1234",
    material: "Planchas",
    valorNeto: 100_000,
    valorIva: 19_000,
    valorBruto: 119_000,
    facturaKey: null,
    facturaNombre: null,
    facturaUrl: null,
    trabajoIds: [],
    ...extra,
  };
}

function insumo(extra: Partial<GastoContingencia>): GastoContingencia {
  return {
    id: "g1",
    tipo: "insumo",
    empresa: "TRICOLOR",
    fecha: "2026-08-21",
    detalle: "",
    tipoDocumento: "factura",
    numeroDocumento: "01234",
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: 100_000,
    valorIva: 19_000,
    valorTotal: 119_000,
    tieneDocumentoAdjunto: false,
    tieneCotizacionAdjunta: false,
    repartos: [],
    ...extra,
  };
}

describe("compras de materiales vs insumos de la planilla", () => {
  it("misma factura y mismo proveedor: repetida", () => {
    const [r] = compararCompras([compra({})], [insumo({})]);
    assert.equal(r!.coincidencias[0]!.nivel, "repetida");
  });

  it("mismo proveedor y mismo total con IVA, sin N°: repetida", () => {
    const [r] = compararCompras([compra({ numeroFactura: "" })], [insumo({ numeroDocumento: null, valorNeto: 99_000 })]);
    assert.equal(r!.coincidencias[0]!.nivel, "repetida");
    assert.ok(r!.coincidencias[0]!.motivos.includes("mismo total con IVA"));
  });

  it("mismo monto y fecha cercana con otro proveedor: posible", () => {
    const [r] = compararCompras([compra({})], [insumo({ empresa: "Otra", numeroDocumento: "9" })]);
    assert.equal(r!.coincidencias[0]!.nivel, "posible");
  });

  it("distinto monto, proveedor y factura: no está en la planilla; solo compara insumos", () => {
    const [r] = compararCompras(
      [compra({})],
      [insumo({ empresa: "Otra", numeroDocumento: "9", valorNeto: 5, valorTotal: 6 }), insumo({ id: "x", tipo: "contratista" })],
    );
    assert.equal(r!.coincidencias.length, 0);
  });

  it("mismo monto pero un mes después: no se marca", () => {
    const [r] = compararCompras([compra({})], [insumo({ empresa: "Otra", numeroDocumento: "9", fecha: "2026-09-25" })]);
    assert.equal(r!.coincidencias.length, 0);
  });
});
