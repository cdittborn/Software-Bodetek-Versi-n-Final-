import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aplicarCorrecciones, redondearReparto } from "./excelGastos";

describe("redondeo del reparto leído de la planilla", () => {
  it("divisiones como neto/9 suman exacto el neto", () => {
    const neto = 1_000_000;
    const montos = Array.from({ length: 9 }, () => neto / 9);
    const r = redondearReparto(montos, neto);
    assert.equal(r.reduce((s, m) => s + m, 0), neto);
    assert.ok(r.every((m) => m === 111_111 || m === 111_112));
  });

  it("montos enteros quedan iguales", () => {
    assert.deepEqual(redondearReparto([700, 300], 1000), [700, 300]);
  });

  it("si la planilla reparte menos que el neto, no lo esconde", () => {
    assert.deepEqual(redondearReparto([400, 300], 1000), [400, 300]);
  });
});

describe("correcciones confirmadas", () => {
  const base = {
    tipo: "contratista" as const,
    empresa: "Empresa de prueba",
    fecha: null,
    detalle: "50% techumbre",
    tipoDocumento: "factura" as const,
    numeroDocumento: "20",
    numeroCotizacion: null,
    montoCotizacion: 1190,
    valorNeto: 500,
    valorIva: 95,
    valorTotal: 595,
    tieneDocumentoAdjunto: false,
    tieneCotizacionAdjunta: false,
    repartos: [],
  };
  const gastos = [{ ...base, id: "excel-contratista-4" }];
  const hoja = "CONTRATISTAS REPARACIONES";

  it("aplica solo las confirmadas y deja una nota", () => {
    const r = aplicarCorrecciones(gastos, [
      { id: "a", estado: "confirmada", hoja, fila: 4, campo: "montoCotizacion", valorPlanilla: 1190, valorCorregido: 1000 },
      { id: "b", estado: "pendiente", hoja, fila: 4, campo: "valorNeto", valorPlanilla: 500, valorCorregido: 1 },
    ]);
    assert.deepEqual(r.aplicadas, ["a"]);
    assert.equal(r.gastos[0]!.montoCotizacion, 1000);
    assert.equal(r.gastos[0]!.valorNeto, 500);
    assert.match(r.gastos[0]!.notasCorreccion![0]!, /monto cotizado \$1\.190 → \$1\.000/);
  });

  it("no corrige si la planilla no dice lo esperado", () => {
    const r = aplicarCorrecciones(gastos, [
      { id: "a", estado: "confirmada", hoja, fila: 4, campo: "montoCotizacion", valorPlanilla: 999, valorCorregido: 1000 },
    ]);
    assert.deepEqual(r.aplicadas, []);
    assert.equal(r.gastos[0]!.montoCotizacion, 1190);
    assert.equal(r.avisos.length, 1);
  });

  it("corregir el neto recalcula el total", () => {
    const r = aplicarCorrecciones(gastos, [
      { id: "a", estado: "confirmada", hoja, fila: 4, campo: "valorNeto", valorPlanilla: 500, valorCorregido: 600 },
    ]);
    assert.equal(r.gastos[0]!.valorTotal, 695);
  });

  it("las confirmaciones sin cambio de valor no tocan los gastos ni avisan", () => {
    const r = aplicarCorrecciones(gastos, [
      { id: "c", estado: "confirmada", tipo: "confirmacion", hoja: "RESUMEN", fila: 4, campo: "IVA contratistas" },
    ]);
    assert.deepEqual(r.confirmaciones, ["c"]);
    assert.deepEqual(r.avisos, []);
    assert.deepEqual(r.gastos, gastos);
  });

  it("avisa si la fila no existe", () => {
    const r = aplicarCorrecciones(gastos, [
      { id: "a", estado: "confirmada", hoja, fila: 99, campo: "montoCotizacion", valorCorregido: 1 },
    ]);
    assert.equal(r.avisos.length, 1);
  });
});
