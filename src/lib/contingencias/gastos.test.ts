import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  contarGastosConFaltantes,
  detalleReparto,
  erroresGasto,
  nombresReparto,
  estadoReparto,
  faltantesGasto,
  gastosSinFactura,
  ivaSugerido,
  normalizarDestino,
  repartoIgual,
  resumenContingencia,
  totalPorBodega,
  type GastoContingencia,
  type InputGasto,
} from "./gastos";

function gasto(
  extra: Partial<GastoContingencia> & Pick<GastoContingencia, "id" | "tipo" | "valorNeto">,
): GastoContingencia {
  const iva = extra.valorIva ?? Math.round(extra.valorNeto * 0.19);
  return {
    empresa: "Empresa de prueba",
    fecha: "2026-09-01",
    detalle: "Trabajo de prueba",
    tipoDocumento: "factura",
    numeroDocumento: "100",
    numeroCotizacion: "C-1",
    montoCotizacion: null,
    valorIva: iva,
    valorTotal: extra.valorNeto + iva,
    tieneDocumentoAdjunto: true,
    tieneCotizacionAdjunta: true,
    repartos: [],
    ...extra,
  };
}

const A = { recintoId: "r-a", destino: "Arrendatario A" };
const B = { recintoId: "r-b", destino: "Arrendatario B" };
const COMUN = { recintoId: null, destino: "Espacio común" };

describe("IVA sugerido", () => {
  it("factura: 19% del neto", () => {
    assert.equal(ivaSugerido(1_000_000, "factura"), 190_000);
  });
  it("boleta de honorarios: sin IVA", () => {
    assert.equal(ivaSugerido(1_000_000, "boleta_honorarios"), 0);
  });
});

describe("resumen total", () => {
  it("suma neto, IVA y total por tipo, en orden fijo y con tipos vacíos", () => {
    const r = resumenContingencia([
      gasto({ id: "1", tipo: "contratista", valorNeto: 1000, valorIva: 190 }),
      gasto({ id: "2", tipo: "contratista", valorNeto: 500, valorIva: 0, tipoDocumento: "boleta_honorarios" }),
      gasto({ id: "3", tipo: "servicio", valorNeto: 200, valorIva: 38 }),
    ]);
    assert.deepEqual(
      { neto: r.neto, iva: r.iva, total: r.total, n: r.n },
      { neto: 1700, iva: 228, total: 1928, n: 3 },
    );
    assert.deepEqual(
      r.porTipo.map((t) => [t.tipo, t.neto, t.iva, t.n]),
      [
        ["contratista", 1500, 190, 2],
        ["insumo", 0, 0, 0],
        ["servicio", 200, 38, 1],
        ["personal", 0, 0, 0],
      ],
    );
  });

  it("la boleta sin IVA no infla el IVA del tipo", () => {
    const r = resumenContingencia([
      gasto({ id: "1", tipo: "contratista", valorNeto: 1000, valorIva: 0, tipoDocumento: "boleta_honorarios" }),
    ]);
    assert.equal(r.porTipo[0]!.iva, 0);
    assert.equal(r.total, 1000);
  });
});

describe("total por bodega", () => {
  it("acepta repartos distintos y suma por tipo", () => {
    const t = totalPorBodega([
      gasto({
        id: "1",
        tipo: "contratista",
        valorNeto: 1000,
        repartos: [
          { ...A, montoNeto: 700 },
          { ...B, montoNeto: 300 },
        ],
      }),
      gasto({ id: "2", tipo: "insumo", valorNeto: 400, repartos: [{ ...B, montoNeto: 400 }] }),
    ]);
    assert.deepEqual(
      t.filas.map((f) => [f.destino, f.porTipo.contratista, f.porTipo.insumo, f.total]),
      [
        ["Arrendatario A", 700, 0, 700],
        ["Arrendatario B", 300, 400, 700],
      ],
    );
    assert.equal(t.totalGeneral, 1400);
  });

  it("ordena de mayor a menor total", () => {
    const t = totalPorBodega([
      gasto({ id: "1", tipo: "servicio", valorNeto: 100, repartos: [{ ...A, montoNeto: 100 }] }),
      gasto({ id: "2", tipo: "servicio", valorNeto: 900, repartos: [{ ...B, montoNeto: 900 }] }),
    ]);
    assert.deepEqual(t.filas.map((f) => f.destino), ["Arrendatario B", "Arrendatario A"]);
  });

  it("el personal sin reparto va a 'Sin repartir' y todo cuadra con el total", () => {
    const t = totalPorBodega([
      gasto({ id: "1", tipo: "contratista", valorNeto: 1000, repartos: [{ ...A, montoNeto: 1000 }] }),
      gasto({ id: "2", tipo: "personal", valorNeto: 3000, valorIva: 0 }),
    ]);
    assert.equal(t.sinRepartir.total, 3000);
    assert.equal(t.sinRepartir.porTipo.personal, 3000);
    const sumaFilas = t.filas.reduce((s, f) => s + f.total, 0);
    assert.equal(sumaFilas + t.sinRepartir.total, t.totalGeneral);
  });

  it("separa los espacios sin recinto y une nombres con espacios sobrantes", () => {
    const t = totalPorBodega([
      gasto({
        id: "1",
        tipo: "servicio",
        valorNeto: 300,
        repartos: [
          { ...COMUN, montoNeto: 100 },
          { recintoId: null, destino: "espacio  común ", montoNeto: 200 },
        ],
      }),
    ]);
    assert.equal(t.filas.length, 1);
    assert.equal(t.filas[0]!.esRecinto, false);
    assert.equal(t.filas[0]!.total, 300);
  });

  it("normaliza espacios", () => {
    assert.equal(normalizarDestino(" FLUITEK  MARCO "), "FLUITEK MARCO");
  });
});

describe("reparto en el formulario", () => {
  it("partes iguales: el resto va a los primeros y la suma cuadra", () => {
    const r = repartoIgual(1000, [A, B, COMUN]);
    assert.deepEqual(r.map((x) => x.montoNeto), [334, 333, 333]);
    assert.equal(estadoReparto(1000, r).cuadra, true);
  });

  it("informa cuánto falta o cuánto sobra", () => {
    assert.deepEqual(estadoReparto(1000, [{ montoNeto: 600 }]), {
      asignado: 600,
      falta: 400,
      cuadra: false,
    });
    assert.equal(estadoReparto(1000, [{ montoNeto: 1200 }]).falta, -200);
  });
});

describe("presentación del reparto", () => {
  it("muestra 2 nombres y cuántos quedan", () => {
    assert.deepEqual(nombresReparto([A, B, COMUN, { destino: "Otra " }]), {
      visibles: ["Arrendatario A", "Arrendatario B"],
      resto: 2,
    });
    assert.deepEqual(nombresReparto([A]), { visibles: ["Arrendatario A"], resto: 0 });
    assert.deepEqual(nombresReparto([]), { visibles: [], resto: 0 });
  });

  it("detalle con montos, porcentajes y partes iguales", () => {
    const d = detalleReparto(1000, repartoIgual(1000, [A, B, COMUN]));
    assert.equal(d.partesIguales, true);
    assert.deepEqual(d.filas.map((f) => [f.monto, f.porcentaje]), [
      [334, 33.4],
      [333, 33.3],
      [333, 33.3],
    ]);
    assert.equal(d.falta, 0);
    assert.equal(d.filas[2]!.esRecinto, false);
  });

  it("montos distintos no son partes iguales; avisa lo que falta repartir", () => {
    const d = detalleReparto(1000, [
      { ...A, montoNeto: 700 },
      { ...B, montoNeto: 200 },
    ]);
    assert.equal(d.partesIguales, false);
    assert.equal(d.falta, 100);
  });

  it("un solo destino no cuenta como partes iguales", () => {
    assert.equal(detalleReparto(500, [{ ...A, montoNeto: 500 }]).partesIguales, false);
  });
});

describe("validación del gasto", () => {
  const base: InputGasto = {
    tipo: "contratista",
    empresa: "Empresa",
    fecha: "2026-09-01",
    detalle: "Techumbre",
    tipoDocumento: "factura",
    numeroDocumento: "1",
    valorNeto: 1000,
    valorIva: 190,
    repartos: [{ ...A, montoNeto: 1000 }],
  };

  it("un gasto completo y bien repartido no tiene errores", () => {
    assert.deepEqual(erroresGasto(base), []);
  });

  it("rechaza un reparto que no suma el neto", () => {
    assert.deepEqual(erroresGasto({ ...base, repartos: [{ ...A, montoNeto: 900 }] }), [
      "terminar el reparto",
    ]);
    assert.deepEqual(erroresGasto({ ...base, repartos: [{ ...A, montoNeto: 1100 }] }), [
      "reparto mayor que el neto",
    ]);
  });

  it("exige reparto salvo para personal", () => {
    assert.deepEqual(erroresGasto({ ...base, repartos: [] }), ["reparto por bodega"]);
    assert.deepEqual(
      erroresGasto({ ...base, tipo: "personal", detalle: "", repartos: [] }),
      [],
    );
  });

  it("pide empresa y neto", () => {
    assert.deepEqual(erroresGasto({ ...base, empresa: " ", valorNeto: null }), [
      "empresa",
      "valor neto",
    ]);
  });
});

describe("datos faltantes (FALTA)", () => {
  it("contratista sin cotización ni documento", () => {
    const g = gasto({
      id: "1",
      tipo: "contratista",
      valorNeto: 100,
      numeroCotizacion: null,
      tieneDocumentoAdjunto: false,
    });
    assert.deepEqual(faltantesGasto(g), ["documento adjunto", "N° de cotización"]);
  });

  it("el personal no exige documento ni cotización", () => {
    const g = gasto({
      id: "1",
      tipo: "personal",
      valorNeto: 100,
      numeroDocumento: null,
      numeroCotizacion: null,
      tieneDocumentoAdjunto: false,
    });
    assert.deepEqual(faltantesGasto(g), []);
  });

  it("cuenta gastos con algún faltante; la fecha no cuenta", () => {
    assert.equal(
      contarGastosConFaltantes([
        gasto({ id: "1", tipo: "insumo", valorNeto: 1, tieneDocumentoAdjunto: false }),
        gasto({ id: "2", tipo: "insumo", valorNeto: 1, fecha: null }),
        gasto({ id: "3", tipo: "insumo", valorNeto: 1 }),
      ]),
      1,
    );
  });
});

describe("gastos sin factura", () => {
  it("cuenta los que no tienen PDF de factura o boleta, sin contar el personal", () => {
    const sin = gastosSinFactura([
      gasto({ id: "1", tipo: "contratista", valorNeto: 1, tieneDocumentoAdjunto: false }),
      gasto({ id: "2", tipo: "insumo", valorNeto: 1, tieneDocumentoAdjunto: true }),
      gasto({ id: "3", tipo: "servicio", valorNeto: 1, tieneDocumentoAdjunto: false, tipoDocumento: "boleta_honorarios" }),
      gasto({ id: "4", tipo: "personal", valorNeto: 1, tieneDocumentoAdjunto: false }),
    ]);
    assert.deepEqual(sin.map((g) => g.id), ["1", "3"]);
  });
});
