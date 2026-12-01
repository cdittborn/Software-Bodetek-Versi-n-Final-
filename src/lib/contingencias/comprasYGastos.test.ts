import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { completarGastosDesdeCompras, comprasTambienEnGastos } from "@/lib/contingencias/comprasYGastos";
import { aplicarCorrecciones } from "@/lib/contingencias/excelGastos";
import type { CompraMaterial } from "@/lib/filtracion/materiales";

const compra: CompraMaterial = {
  id: "c-suminco",
  eventoId: "e",
  fechaCompra: "2026-08-21",
  proveedor: "Suminco SpA",
  numeroFactura: "455",
  material: "Plancha PV4 Blanco",
  valorNeto: 76_000,
  valorIva: 14_440,
  valorBruto: 90_440,
  facturaKey: "compras/c-suminco/f.pdf",
  facturaNombre: "f.pdf",
  facturaUrl: "https://archivos/f.pdf",
  trabajoIds: ["t1", "t2", "t3"],
};

describe("gasto agregado desde una compra", () => {
  const { gastos, aplicadas } = aplicarCorrecciones([], [
    {
      id: "suminco",
      estado: "confirmada",
      tipo: "agregar_gasto",
      hoja: "INSUMOS",
      gasto: { tipo: "insumo", empresa: "SUMINCO", detalle: "Plancha PV4 Blanco", valorNeto: 76_000 },
      completarDesdeCompra: { proveedor: "SUMINCO", material: "Plancha PV4 Blanco" },
      confirmadaPor: "Constanza",
      fecha: "2026-12-01",
    },
  ]);

  it("la corrección agrega el insumo con IVA 19% y lo deja en el historial", () => {
    assert.deepEqual(aplicadas, ["suminco"]);
    const g = gastos[0]!;
    assert.deepEqual([g.tipo, g.empresa, g.valorNeto, g.valorIva, g.valorTotal], ["insumo", "SUMINCO", 76_000, 14_440, 90_440]);
    assert.equal(g.historial?.[0]?.accion, "creado");
  });

  it("se completa con la fecha, N°, PDF y recintos de la compra (partes iguales, sin repetir recinto)", () => {
    const [g] = completarGastosDesdeCompras(
      gastos,
      [compra],
      [
        { trabajoId: "t1", recintoId: "r1", codigo: "1B", arrendatario: "GMS" },
        { trabajoId: "t2", recintoId: "r2", codigo: "4", arrendatario: "Frigorífico Sur" },
        { trabajoId: "t3", recintoId: "r1", codigo: "1B", arrendatario: "GMS" },
      ],
      [{ recintoId: null, destino: "GMS" }],
    );
    assert.deepEqual([g!.fecha, g!.numeroDocumento, g!.tieneDocumentoAdjunto], ["2026-08-21", "455", true]);
    assert.deepEqual(
      g!.repartos.map((r) => [r.destino, r.montoNeto]),
      [
        ["GMS", 38_000],
        ["FRIGORÍFICO SUR", 38_000],
      ],
    );
  });

  it("la compra que se agregó a Gastos no lleva la etiqueta 'También en Gastos'", () => {
    const completos = completarGastosDesdeCompras(gastos, [compra], [], []);
    assert.deepEqual(comprasTambienEnGastos([compra], completos), []);
  });

  it("una compra que ya estaba en la planilla sí la lleva", () => {
    const planilla = [{ ...gastos[0]!, id: "excel-insumo-9", origenCompra: undefined, numeroDocumento: "455", fecha: "2026-08-21" }];
    assert.deepEqual(comprasTambienEnGastos([compra], planilla), ["c-suminco"]);
    const otra: CompraMaterial = { ...compra, id: "otra", proveedor: "Otra", numeroFactura: "1", valorNeto: 5, valorBruto: 6 };
    assert.deepEqual(comprasTambienEnGastos([otra], planilla), []);
  });
});
