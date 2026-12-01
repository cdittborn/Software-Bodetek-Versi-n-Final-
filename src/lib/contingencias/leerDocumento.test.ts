import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fechaEnLinea, lecturaUtil, leerCotizacion, leerFactura, montosEnLinea } from "./leerDocumento";

// Textos INVENTADOS con la forma de los documentos tributarios chilenos.

const FACTURA = `
TECHOS RIOS SPA
Giro: Construcción y reparación de techumbres
Av. Siempre Viva 123, Antofagasta
Fono: +56 9 1234 5678
R.U.T.: 76.543.210-K
FACTURA ELECTRONICA
Nº 1201
S.I.I. - ANTOFAGASTA
Fecha Emision: 22 de Agosto del 2026
SEÑOR(ES): CLIENTE DE PRUEBA LTDA
R.U.T.: 77.777.777-7
Cantidad Detalle Precio Total
1 Reparación techumbre 1.800.000 1.800.000
MONTO NETO $ 1.800.000
I.V.A. 19% $ 342.000
TOTAL $ 2.142.000
`;

const BOLETA = `
HOJALATERIA PEREZ E.I.R.L.
RUT: 12.345.678-9
BOLETA DE HONORARIOS ELECTRONICA
N° 14
Fecha: 19/08/2026
Señor(es): CLIENTE DE PRUEBA LTDA
Por atención profesional: canaleta de urgencia
Total Honorarios $: 1.450.000
13,75 % Impto. Retenido: 199.375
Total: 1.250.625
`;

const COTIZACION = `
MONTAJES CORDILLERA LTDA
COTIZACIÓN N° 41
Fecha: 2026-09-01
Reparación de techumbre
Sub Total $ 2.250.000
IVA 19% $ 427.500
Total $ 2.677.500
`;

describe("montos y fechas", () => {
  it("lee montos chilenos y no confunde el 19% con un monto", () => {
    assert.deepEqual(montosEnLinea("I.V.A. 19% $ 342.000"), [342000]);
    assert.deepEqual(montosEnLinea("Total $ 2.142.000,00"), [2142000]);
  });
  it("lee fechas en los formatos habituales", () => {
    assert.equal(fechaEnLinea("Fecha Emision: 22 de Agosto del 2026"), "2026-08-22");
    assert.equal(fechaEnLinea("Fecha: 19/08/2026"), "2026-08-19");
    assert.equal(fechaEnLinea("2026-09-01"), "2026-09-01");
    assert.equal(fechaEnLinea("Fecha: 31/02/2026"), undefined);
  });
});

describe("factura electrónica", () => {
  it("llena empresa (emisor, no el cliente), fecha, tipo, número y montos", () => {
    const d = leerFactura(FACTURA);
    assert.equal(d.empresa, "TECHOS RIOS SPA");
    assert.equal(d.fecha, "2026-08-22");
    assert.equal(d.tipoDocumento, "factura");
    assert.equal(d.numeroDocumento, "1201");
    assert.equal(d.neto, 1800000);
    assert.equal(d.iva, 342000);
    assert.equal(d.total, 2142000);
    assert.equal(d.leidos.length, 7);
    assert.equal(lecturaUtil(d), true);
  });

  it("si falta el IVA lo calcula con el neto y el total del documento", () => {
    const d = leerFactura("FACTURA ELECTRONICA\nN° 5\nMonto Neto 1.000.000\nTotal 1.190.000");
    assert.equal(d.iva, 190000);
  });
});

describe("boleta de honorarios", () => {
  it("usa el total de honorarios como neto y sin IVA", () => {
    const d = leerFactura(BOLETA);
    assert.equal(d.tipoDocumento, "boleta_honorarios");
    assert.equal(d.empresa, "HOJALATERIA PEREZ E.I.R.L.");
    assert.equal(d.numeroDocumento, "14");
    assert.equal(d.fecha, "2026-08-19");
    assert.equal(d.neto, 1450000);
    assert.equal(d.iva, 0);
  });
});

describe("cotización", () => {
  it("lee número, monto neto, empresa y fecha", () => {
    const c = leerCotizacion(COTIZACION);
    assert.equal(c.numero, "41");
    assert.equal(c.monto, 2250000);
    assert.equal(c.empresa, "MONTAJES CORDILLERA LTDA");
    assert.equal(c.fecha, "2026-09-01");
    assert.deepEqual(c.leidos, ["numeroCotizacion", "montoCotizacion", "empresa", "fecha"]);
  });
  it("sin neto, lo saca de total menos IVA", () => {
    assert.equal(leerCotizacion("Cotización 88\nIVA 19% 190.000\nTotal 1.190.000").monto, 1000000);
  });
});

describe("PDF sin texto (escaneo o foto)", () => {
  it("no inventa datos", () => {
    const d = leerFactura("");
    assert.deepEqual(d.leidos, []);
    assert.equal(lecturaUtil(d), false);
    assert.deepEqual(leerCotizacion("   ").leidos, []);
  });
});
