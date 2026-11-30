import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { datosInforme, nombreArchivoInforme, pesos } from "./informe";
import { crearPdfInforme } from "./informePdf";
import { crearExcelInforme } from "./informeExcel";
import type { Contingencia, GastoContingencia } from "./gastos";

function gasto(extra: Partial<GastoContingencia> & Pick<GastoContingencia, "id" | "tipo" | "valorNeto">): GastoContingencia {
  const iva = extra.valorIva ?? Math.round(extra.valorNeto * 0.19);
  return {
    empresa: "Empresa de prueba",
    fecha: "2026-09-01",
    detalle: "Detalle",
    tipoDocumento: "factura",
    numeroDocumento: "10",
    numeroCotizacion: null,
    montoCotizacion: null,
    valorIva: iva,
    valorTotal: extra.valorNeto + iva,
    tieneDocumentoAdjunto: false,
    tieneCotizacionAdjunta: false,
    repartos: [],
    ...extra,
  };
}

const c: Contingencia = {
  id: "c",
  nombre: "Lluvias · Agosto 2026",
  subtipoId: "sub",
  subcategoria: "Lluvias",
  evento: null,
  fechaInicio: "2026-08-16",
  fechaFin: "2026-08-18",
  descripcion: "Prueba",
  aprendizajes: "",
  gastos: [
    gasto({ id: "1", tipo: "contratista", valorNeto: 1000, tieneDocumentoAdjunto: true, numeroCotizacion: "7", montoCotizacion: 1000, repartos: [{ recintoId: "r", destino: "Bodega A", montoNeto: 1000 }] }),
    gasto({ id: "2", tipo: "insumo", valorNeto: 500, fecha: null, repartos: [{ recintoId: null, destino: "Espacio común", montoNeto: 500 }] }),
    gasto({ id: "3", tipo: "personal", valorNeto: 2000, valorIva: 0, tipoDocumento: "otro" }),
  ],
};

describe("informe para el liquidador", () => {
  const d = datosInforme(c, new Date("2026-11-28T17:00:00Z"));

  it("trae nombre, período, emisión y totales", () => {
    assert.equal(d.contingencia.periodo, "16-08-2026 al 18-08-2026");
    assert.equal(d.emitido, "28-11-2026 14:00");
    assert.deepEqual(d.totales, { neto: 3500, iva: 285, total: 3785, n: 3 });
  });

  it("separa facturas adjuntas y pendientes, sin contar el personal", () => {
    assert.deepEqual(d.facturas.adjuntas.map((f) => f.documento), ["Factura N° 10"]);
    assert.equal(d.facturas.pendientes.length, 1);
    const personal = d.gastos.find((g) => g.tipo === "personal")!.filas[0]!;
    assert.equal(personal.factura, "No aplica");
    assert.equal(personal.documento, "No aplica");
  });

  it("incluye el reparto por bodega y lo sin repartir", () => {
    assert.equal(d.bodegas.sinRepartir, 2000);
    assert.equal(d.reparto.length, 2);
    assert.equal(d.gastos.find((g) => g.tipo === "insumo")!.filas[0]!.fecha, "Sin fecha");
  });

  it("formatea pesos y nombre de archivo", () => {
    assert.equal(pesos(48549491), "$48.549.491");
    assert.equal(nombreArchivoInforme("Temporal 16 ago 2026 (ñandú)"), "informe-liquidador-temporal-16-ago-2026-nandu");
  });

  it("por defecto el personal va en una sola fila, sin nombres ni sueldos, en PDF y Excel", async () => {
    const conNombres: Contingencia = {
      ...c,
      gastos: [
        ...c.gastos.filter((g) => g.tipo !== "personal"),
        gasto({ id: "p1", tipo: "personal", empresa: "Zuleima Quintanilla", valorNeto: 1234567, valorIva: 0, tipoDocumento: "otro" }),
        gasto({ id: "p2", tipo: "personal", empresa: "Wenceslao Arrocet", valorNeto: 7654321, valorIva: 0, tipoDocumento: "otro" }),
      ],
    };
    const oculto = datosInforme(conNombres);
    assert.equal(oculto.detallePersonal, false);
    const grupo = oculto.gastos.find((g) => g.tipo === "personal")!;
    assert.equal(grupo.filas.length, 1);
    assert.equal(grupo.filas[0]!.neto, 1234567 + 7654321);

    // Cada palabra por separado: en el PDF un nombre largo puede partirse en varias líneas.
    const prohibidos = ["Zuleima", "Quintanilla", "Wenceslao", "Arrocet", "1.234.567", "7.654.321", "1234567", "7654321"];
    const pdfTexto = Buffer.from(crearPdfInforme(oculto).output("arraybuffer")).toString("latin1");
    const ExcelJS = (await import("exceljs")).default;
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(await crearExcelInforme(oculto));
    const celdas: string[] = [];
    libro.eachSheet((h) => h.eachRow((r) => r.eachCell((x) => celdas.push(String(x.value)))));
    for (const p of prohibidos) {
      assert.ok(!pdfTexto.includes(p), `el PDF no debe incluir ${p}`);
      assert.ok(!celdas.some((x) => x.includes(p)), `el Excel no debe incluir ${p}`);
    }

    const visible = datosInforme(conNombres, { detallePersonal: true });
    assert.equal(visible.gastos.find((g) => g.tipo === "personal")!.filas.length, 2);
    const pdfVisible = Buffer.from(crearPdfInforme(visible).output("arraybuffer")).toString("latin1");
    assert.ok(pdfVisible.includes("Zuleima") && pdfVisible.includes("1.234.567"), "con la opción, el PDF sí trae el detalle");
    assert.equal(nombreArchivoInforme("Temporal", true), "informe-liquidador-temporal-con-detalle-personal");
  });

  it("genera un PDF y un Excel válidos", async () => {
    const pdf = Buffer.from(crearPdfInforme(d).output("arraybuffer"));
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
    const xlsx = Buffer.from(await crearExcelInforme(d));
    assert.equal(xlsx.subarray(0, 2).toString(), "PK");
  });
});
