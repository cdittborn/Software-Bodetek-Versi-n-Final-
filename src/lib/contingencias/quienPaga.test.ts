import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pagadorDe, resumenPagadores } from "./quienPaga";
import type { GastoContingencia } from "./gastos";

function gasto(id: string, neto: number, quienPaga?: GastoContingencia["quienPaga"]): GastoContingencia {
  return {
    id,
    tipo: "contratista",
    empresa: "E",
    fecha: null,
    detalle: "",
    tipoDocumento: "factura",
    numeroDocumento: null,
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: neto,
    valorIva: Math.round(neto * 0.19),
    valorTotal: neto + Math.round(neto * 0.19),
    tieneDocumentoAdjunto: false,
    tieneCotizacionAdjunta: false,
    repartos: [],
    quienPaga,
  };
}

describe("¿Quién paga?", () => {
  it("sin dato queda en Por definir", () => {
    assert.equal(pagadorDe(gasto("1", 100)), "por_definir");
  });

  it("resume por pagador y calcula lo que se espera recuperar del seguro", () => {
    const r = resumenPagadores([
      gasto("1", 600, "seguro"),
      gasto("2", 300, "bodetek"),
      gasto("3", 100),
    ]);
    assert.deepEqual(
      r.filas.map((f) => [f.pagador, f.neto, f.n, f.porcentaje]),
      [
        ["seguro", 600, 1, 60],
        ["bodetek", 300, 1, 30],
        ["arrendatario", 0, 0, 0],
        ["por_definir", 100, 1, 10],
      ],
    );
    assert.deepEqual(r.recuperarSeguro, { neto: 600, total: 714, n: 1 });
    assert.equal(r.porDefinir, 1);
    assert.equal(r.netoTotal, 1000);
  });
});
