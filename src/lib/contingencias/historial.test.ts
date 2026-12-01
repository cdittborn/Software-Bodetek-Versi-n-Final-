import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  describirCambio,
  diferencias,
  entradaEdicion,
  fechaHoraChile,
  ordenarHistorial,
  tituloEntrada,
} from "./historial";
import type { GastoContingencia } from "./gastos";

const base: GastoContingencia = {
  id: "g1",
  tipo: "contratista",
  empresa: "Techos Ríos SpA",
  fecha: "2026-08-22",
  detalle: "Techumbre",
  tipoDocumento: "factura",
  numeroDocumento: "1201",
  numeroCotizacion: null,
  montoCotizacion: null,
  valorNeto: 1_000_000,
  valorIva: 190_000,
  valorTotal: 1_190_000,
  tieneDocumentoAdjunto: false,
  tieneCotizacionAdjunta: false,
  repartos: [{ recintoId: "r1", destino: "Bodega Norte", montoNeto: 1_000_000 }],
};

describe("historial de cambios", () => {
  it("describe cada campo que cambió, en palabras simples", () => {
    const despues = { ...base, valorNeto: 1_200_000, valorIva: 228_000, valorTotal: 1_428_000, fecha: null };
    const cambios = diferencias(base, despues).map(describirCambio);
    assert.deepEqual(cambios, [
      "Fecha: 22-08-2026 → Sin fecha",
      "Neto: $1.000.000 → $1.200.000",
      "IVA: $190.000 → $228.000",
      "Total: $1.190.000 → $1.428.000",
    ]);
  });

  it("registra el reparto, el PDF y quién paga", () => {
    const despues: GastoContingencia = {
      ...base,
      tieneDocumentoAdjunto: true,
      quienPaga: "seguro",
      repartos: [
        { recintoId: "r1", destino: "Bodega Norte", montoNeto: 600_000 },
        { recintoId: null, destino: "Espacio común", montoNeto: 400_000 },
      ],
    };
    assert.deepEqual(diferencias(base, despues).map(describirCambio), [
      "Factura o boleta (PDF): Sin PDF → Adjunta",
      "¿Quién paga?: Por definir → Seguro",
      "Reparto: Bodega Norte $1.000.000 → Bodega Norte $600.000, Espacio común $400.000",
    ]);
  });

  it("sin cambios no crea entrada", () => {
    assert.equal(entradaEdicion(base, { ...base }, "Administrador", "2026-11-28T17:00:00Z", "h1"), null);
    const e = entradaEdicion(base, { ...base, empresa: "TECHOS RIOS SPA" }, "Administrador", "2026-11-28T17:00:00Z", "h1");
    assert.equal(e?.accion, "editado");
    assert.equal(tituloEntrada(e!), "Administrador editó el gasto");
  });

  it("muestra la hora de Chile y ordena lo más reciente primero", () => {
    assert.equal(fechaHoraChile("2026-11-28T17:32:00Z"), "28-11-2026 14:32");
    const h = ordenarHistorial([
      { id: "a", fecha: "2026-08-20T10:00:00Z", autor: "x", accion: "creado", cambios: [] },
      { id: "b", fecha: "2026-09-01T10:00:00Z", autor: "x", accion: "editado", cambios: [] },
    ]);
    assert.deepEqual(h.map((e) => e.id), ["b", "a"]);
  });
});
