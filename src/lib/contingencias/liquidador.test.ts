import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Contingencia, GastoContingencia } from "@/lib/contingencias/gastos";
import { PERSONAL_LIQUIDADOR, gastosParaLiquidador } from "@/lib/contingencias/liquidador";
import { redireccionLluviasAntigua } from "@/lib/contingencias/rutas";
import { CATEGORIA_CONTINGENCIAS_ID, CATEGORIA_TECHUMBRES_ID, SUBTIPO_LLUVIAS_ID } from "@/lib/trabajos";

function gasto(p: Partial<GastoContingencia>): GastoContingencia {
  return {
    id: "g",
    tipo: "contratista",
    empresa: "Empresa",
    fecha: "2026-09-01",
    detalle: "",
    tipoDocumento: "factura",
    numeroDocumento: "1",
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: 100,
    valorIva: 19,
    valorTotal: 119,
    tieneDocumentoAdjunto: true,
    tieneCotizacionAdjunta: false,
    repartos: [],
    ...p,
  };
}

const c: Contingencia = {
  id: "ev",
  nombre: "Lluvias · Agosto 2026",
  subtipoId: "s",
  subcategoria: "Lluvias",
  evento: null,
  fechaInicio: "2026-08-16",
  fechaFin: null,
  descripcion: "NOTA-INTERNA",
  aprendizajes: "NOTA-INTERNA",
  gastos: [
    gasto({
      id: "a",
      documentoUrl: "https://x/a.pdf",
      quienPaga: "seguro",
      notasCorreccion: ["NOTA-INTERNA"],
      historial: [{ id: "h", fecha: "2026-09-01", autor: "NOTA-INTERNA", accion: "creado", cambios: [] }],
    }),
    gasto({
      id: "p1",
      tipo: "personal",
      empresa: "JUAN PÉREZ",
      detalle: "SUELDO",
      valorNeto: 300,
      valorIva: 0,
      valorTotal: 300,
      fecha: "2026-08-20",
      repartos: [{ recintoId: "r1", destino: "GMS · B-1", montoNeto: 300 }],
    }),
    gasto({
      id: "p2",
      tipo: "personal",
      empresa: "ANA SOTO",
      valorNeto: 200,
      valorIva: 0,
      valorTotal: 200,
      fecha: "2026-08-31",
      repartos: [
        { recintoId: "r1", destino: "GMS · B-1", montoNeto: 150 },
        { recintoId: null, destino: "Espacio común", montoNeto: 50 },
      ],
    }),
  ],
};

describe("gastos para el liquidador", () => {
  const l = gastosParaLiquidador(c);
  const texto = JSON.stringify(l);

  it("el personal va en una sola fila, sin nombres ni sueldos, con el reparto sumado", () => {
    const personal = l.gastos.filter((g) => g.tipo === "personal");
    assert.equal(personal.length, 1);
    assert.equal(personal[0]!.empresa, PERSONAL_LIQUIDADOR);
    assert.equal(personal[0]!.valorNeto, 500);
    assert.equal(personal[0]!.fecha, "2026-08-31");
    assert.deepEqual(
      personal[0]!.repartos.map((r) => [r.destino, r.montoNeto]),
      [
        ["GMS · B-1", 450],
        ["Espacio común", 50],
      ],
    );
    assert.ok(!texto.includes("JUAN") && !texto.includes("ANA SOTO") && !texto.includes("SUELDO"));
  });

  it("sin notas internas, historial, ¿quién paga? ni enlaces a PDF", () => {
    assert.ok(!texto.includes("NOTA-INTERNA"));
    assert.ok(!texto.includes("https://"));
    assert.ok(!texto.includes("quienPaga"));
  });

  it("los totales no cambian", () => {
    const suma = (x: Contingencia) => x.gastos.reduce((s, g) => s + g.valorTotal, 0);
    assert.equal(suma(l), suma(c));
  });
});

describe("links antiguos de Lluvias y temporales", () => {
  const antigua = `/trabajos/c/${CATEGORIA_TECHUMBRES_ID}/s/${SUBTIPO_LLUVIAS_ID}`;
  const nueva = `/trabajos/c/${CATEGORIA_CONTINGENCIAS_ID}/s/${SUBTIPO_LLUVIAS_ID}`;

  it("van a Contingencias › Lluvias con el mismo resto de la dirección", () => {
    assert.equal(redireccionLluviasAntigua(antigua), nueva);
    assert.equal(redireccionLluviasAntigua(`${antigua}/e/abc/informe`), `${nueva}/e/abc/informe`);
  });

  it("no tocan otras direcciones", () => {
    assert.equal(redireccionLluviasAntigua(nueva), null);
    assert.equal(redireccionLluviasAntigua(`/trabajos/c/${CATEGORIA_TECHUMBRES_ID}/s/otro`), null);
    assert.equal(redireccionLluviasAntigua(`${antigua}x`), null);
  });
});
