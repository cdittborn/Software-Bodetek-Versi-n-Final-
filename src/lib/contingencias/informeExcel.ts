/**
 * Excel del "Informe para el liquidador" (ExcelJS, MIT). Mismo contenido que el PDF,
 * con una hoja extra "Reparto" (una fila por gasto y bodega) para filtrar o sumar.
 */
import ExcelJS from "exceljs";
import type { DatosInforme } from "@/lib/contingencias/informe";

const FORMATO_PESOS = '"$"#,##0;-"$"#,##0';
const NEGRO = "FF18181B";
const ROJO = "FFC8102E";
const GRIS = "FFF4F4F5";

type Hoja = ExcelJS.Worksheet;

function cabecera(hoja: Hoja, fila: number, color = NEGRO) {
  const r = hoja.getRow(fila);
  r.font = { bold: true, color: { argb: "FFFFFFFF" } };
  r.alignment = { vertical: "middle", wrapText: true };
  r.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: color } };
  });
  r.height = 20;
}

function filaTotal(hoja: Hoja, fila: number) {
  const r = hoja.getRow(fila);
  r.font = { bold: true };
  r.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GRIS } };
    c.border = { top: { style: "thin", color: { argb: "FFA1A1AA" } } };
  });
}

function pesosEn(hoja: Hoja, columnas: number[]) {
  for (const c of columnas) hoja.getColumn(c).numFmt = FORMATO_PESOS;
}

function tabla(hoja: Hoja, desde: number, encabezados: string[], filas: (string | number)[][], total?: (string | number)[]) {
  hoja.getRow(desde).values = encabezados;
  cabecera(hoja, desde);
  filas.forEach((f, i) => (hoja.getRow(desde + 1 + i).values = f));
  let fin = desde + filas.length;
  if (total) {
    fin += 1;
    hoja.getRow(fin).values = total;
    filaTotal(hoja, fin);
  }
  return fin;
}

export async function crearExcelInforme(d: DatosInforme): Promise<ArrayBuffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = "Bodetek";
  libro.title = `${d.titulo} · ${d.contingencia.nombre}`;

  // --- Resumen -------------------------------------------------------------
  const res = libro.addWorksheet("Resumen", { views: [{ showGridLines: false }] });
  res.columns = [{ width: 28 }, { width: 14 }, { width: 18 }, { width: 18 }, { width: 18 }];
  res.getCell("A1").value = d.titulo;
  res.getCell("A1").font = { bold: true, size: 16 };
  res.getCell("A2").value = d.contingencia.nombre;
  res.getCell("A2").font = { size: 13 };
  const info: [string, string][] = [
    ["Subcategoría", d.contingencia.subcategoria],
    ["Período", d.contingencia.periodo],
    ["Emitido", d.emitido],
    ["Personal", d.detallePersonal ? "Incluye detalle por persona" : "Solo costo total (sin nombres ni sueldos)"],
    ...(d.contingencia.descripcion ? ([["Descripción", d.contingencia.descripcion]] as [string, string][]) : []),
  ];
  info.forEach(([k, v], i) => {
    res.getCell(`A${4 + i}`).value = k;
    res.getCell(`A${4 + i}`).font = { bold: true, color: { argb: "FF71717A" } };
    res.getCell(`B${4 + i}`).value = v;
  });
  const inicio = 5 + info.length;
  tabla(
    res,
    inicio,
    ["Tipo de gasto", "N° de gastos", "Neto", "IVA", "Total con IVA"],
    d.resumen.map((r) => [r.tipo, r.n, r.neto, r.iva, r.total]),
    ["Total", d.totales.n, d.totales.neto, d.totales.iva, d.totales.total],
  );
  pesosEn(res, [3, 4, 5]);
  res.getCell(`A${inicio - 1}`).value = "Resumen total";
  res.getCell(`A${inicio - 1}`).font = { bold: true, size: 12, color: { argb: ROJO } };

  // --- Por bodega ----------------------------------------------------------
  const bod = libro.addWorksheet("Por bodega", { views: [{ state: "frozen", ySplit: 1 }] });
  bod.columns = [{ width: 30 }, { width: 14 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }];
  const filasBod: (string | number)[][] = d.bodegas.filas.map((f) => [
    f.destino,
    f.sinRecinto ? "Sin recinto" : "Recinto",
    f.contratista,
    f.insumo,
    f.servicio,
    f.total,
  ]);
  if (d.bodegas.sinRepartir) filasBod.push(["Sin repartir (personal y otros)", "", 0, 0, 0, d.bodegas.sinRepartir]);
  tabla(bod, 1, ["Bodega o espacio", "Tipo", "Contratistas (neto)", "Insumos (neto)", "Servicios (neto)", "Total neto"], filasBod, [
    "Total neto",
    "",
    "",
    "",
    "",
    d.bodegas.totalGeneral,
  ]);
  pesosEn(bod, [3, 4, 5, 6]);

  // --- Gastos --------------------------------------------------------------
  const gas = libro.addWorksheet("Gastos", { views: [{ state: "frozen", ySplit: 1 }] });
  gas.columns = [
    { width: 20 }, { width: 11 }, { width: 24 }, { width: 44 }, { width: 12 }, { width: 24 },
    { width: 22 }, { width: 15 }, { width: 13 }, { width: 15 }, { width: 50 }, { width: 11 },
  ];
  const filasGas = d.gastos.flatMap((g) =>
    g.filas.map((f) => [g.titulo, f.fecha, f.empresa, f.detalle, f.cuota, f.documento, f.cotizacion, f.neto, f.iva, f.total, f.reparto, f.factura]),
  );
  const finGas = tabla(
    gas,
    1,
    ["Tipo de gasto", "Fecha", "Empresa", "Detalle", "Cuota", "Documento", "Cotización", "Neto", "IVA", "Total con IVA", "Reparto por bodega (neto)", "Factura"],
    filasGas,
    ["Total", "", "", "", "", "", "", d.totales.neto, d.totales.iva, d.totales.total, "", ""],
  );
  pesosEn(gas, [8, 9, 10]);
  gas.autoFilter = { from: { row: 1, column: 1 }, to: { row: finGas - 1, column: 12 } };
  for (let r = 2; r < finGas; r++) {
    const c = gas.getCell(r, 12);
    if (c.value === "Pendiente") c.font = { bold: true, color: { argb: ROJO } };
    if (c.value === "Adjunta") c.font = { color: { argb: "FF15803D" } };
    gas.getCell(r, 4).alignment = { wrapText: true, vertical: "top" };
    gas.getCell(r, 11).alignment = { wrapText: true, vertical: "top" };
  }

  // --- Reparto (una fila por gasto y bodega) ----------------------------------
  const rep = libro.addWorksheet("Reparto", { views: [{ state: "frozen", ySplit: 1 }] });
  rep.columns = [{ width: 20 }, { width: 24 }, { width: 24 }, { width: 30 }, { width: 13 }, { width: 16 }];
  const finRep = tabla(
    rep,
    1,
    ["Tipo de gasto", "Empresa", "Documento", "Bodega o espacio", "Tipo", "Monto neto"],
    d.reparto.map((r) => [r.tipo, r.empresa, r.documento, r.destino, r.sinRecinto ? "Sin recinto" : "Recinto", r.montoNeto]),
  );
  pesosEn(rep, [6]);
  rep.autoFilter = { from: { row: 1, column: 1 }, to: { row: finRep, column: 6 } };

  // --- Facturas --------------------------------------------------------------
  const fac = libro.addWorksheet("Facturas", { views: [{ state: "frozen", ySplit: 1 }] });
  fac.columns = [{ width: 14 }, { width: 24 }, { width: 20 }, { width: 26 }, { width: 11 }, { width: 16 }, { width: 40 }];
  const filasFac = [
    ...d.facturas.pendientes.map((f) => ["Pendiente", f.empresa, f.tipo, f.documento, f.fecha, f.total, ""]),
    ...d.facturas.adjuntas.map((f) => ["Adjunta", f.empresa, f.tipo, f.documento, f.fecha, f.total, f.url ?? ""]),
  ];
  const finFac = tabla(fac, 1, ["Estado", "Empresa", "Tipo de gasto", "Documento", "Fecha", "Total con IVA", "Enlace al PDF"], filasFac);
  pesosEn(fac, [6]);
  fac.autoFilter = { from: { row: 1, column: 1 }, to: { row: finFac, column: 7 } };
  for (let r = 2; r <= finFac; r++) {
    const c = fac.getCell(r, 1);
    c.font = c.value === "Pendiente" ? { bold: true, color: { argb: ROJO } } : { color: { argb: "FF15803D" } };
    const enlace = fac.getCell(r, 7);
    if (typeof enlace.value === "string" && enlace.value) {
      enlace.value = { text: "Ver PDF", hyperlink: enlace.value };
      enlace.font = { color: { argb: "FF1D4ED8" }, underline: true };
    }
  }

  return (await libro.xlsx.writeBuffer()) as ArrayBuffer;
}
