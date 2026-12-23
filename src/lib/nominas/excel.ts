/**
 * Nóminas: "Generar Excel" de una quincena, con las mismas hojas que el sistema anterior:
 * Nomina · Caja chica (si hay cajas conectadas) · Resumen · Por categoria.
 * Montos como números, fechas como fechas, filtros y totales. Se genera en el navegador: no guarda nada.
 */
import ExcelJS from "exceljs";
import { etiqueta } from "@/lib/nominas/motor";
import { CC, NOSE, nuevo, pagar, sum, type Gasto, type Indice } from "@/lib/nominas/logica";
import type { Enlace } from "@/lib/nominas/tipos";

export const TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const PESOS = '"$"#,##0';
const FECHA = "dd-mm-yyyy";

export const nombreExcelNomina = (p: string) => `Nomina Bodetek ${etiqueta(p).replace(/ª/g, "a").replace(/ · /g, " ")}.xlsx`;

const fechaExcel = (d: string) => (d && /^\d{4}-\d\d-\d\d$/.test(d) ? new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))) : null);
const refAdj = (L: Enlace[]) =>
  L.map((l) => (l.a ? "Adjunto en el sistema: " + l.t : l.u || ""))
    .filter(Boolean)
    .join(" ; ");

function hoja(
  wb: ExcelJS.Workbook,
  nombre: string,
  cab: string[],
  filas: (string | number | Date | null)[][],
  anchos: number[],
  plataC: number[],
  fechaC: number[],
  totales?: number[],
) {
  const ws = wb.addWorksheet(nombre);
  ws.addRow(cab).font = { bold: true };
  for (const f of filas) ws.addRow(f);
  ws.columns.forEach((c, i) => {
    c.width = anchos[i] ?? 14;
  });
  for (const c of plataC) ws.getColumn(c + 1).numFmt = PESOS;
  for (const c of fechaC) ws.getColumn(c + 1).numFmt = FECHA;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, filas.length + 1), column: cab.length } };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  if (totales && filas.length) {
    const r = ws.addRow([]);
    r.getCell(1).value = "Total";
    r.font = { bold: true };
    for (const c of totales) {
      const L = ws.getColumn(c + 1).letter;
      r.getCell(c + 1).value = {
        formula: `SUM(${L}2:${L}${filas.length + 1})`,
        result: filas.reduce((a, f) => a + (Number(f[c]) || 0), 0),
      };
    }
  }
  return ws;
}

export async function crearExcelNomina(I: Indice, per: string): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Bodetek";
  const nv = nuevo(per);
  const D = I.docsDe(per).sort((a, b) => Number(I.esRec(b[1])) - Number(I.esRec(a[1])) || a[1].prov.localeCompare(b[1].prov, "es"));
  const U = I.gastos(per);

  hoja(
    wb,
    "Nomina",
    ["Tipo de gasto", "Proveedor", "RUT", "Tipo de documento", "Folio", "Fecha emisión", "Vence", "Orden de compra", "Detalle", "Neto", "IVA", "Total", "Nota de crédito", "A pagar", "GGCC o Bodetek", ...(nv ? ["Categoría", "Subcategoría"] : ["Plan de mantención"]), "Comentario", "Respaldo"],
    D.map(([, f]) => [
      I.esRec(f) ? "Recurrente" : "No recurrente",
      f.prov,
      f.rut,
      f.tipo,
      f.folio,
      fechaExcel(f.fecha),
      fechaExcel(f.vence),
      f.oc,
      f.glosa,
      f.neto,
      f.iva,
      f.bruto,
      f.nc || 0,
      pagar(f),
      f.cc || "",
      ...(nv ? (f.split ? ["Ver hoja Caja chica", ""] : [f.cat || "", f.sub || ""]) : [f.pm || ""]),
      f.com,
      refAdj(f.links),
    ]),
    [15, 40, 14, 20, 14, 13, 13, 14, 60, 13, 13, 13, 13, 13, 16, ...(nv ? [44, 50] : [18]), 50, 40],
    [9, 10, 11, 12, 13],
    [5, 6],
    [9, 10, 11, 12, 13],
  );

  const CM = D.filter((x) => x[1].caja).flatMap(([, f]) =>
    I.movs(f.caja!).map(([, m]) => [f.caja, m.n, fechaExcel(m.fecha), m.tipo, m.doc, m.empresa, m.glosa, m.monto, I.esRec(m) ? "Recurrente" : "No recurrente", m.cc, m.cat, m.sub, m.com, refAdj(m.links)] as (string | number | Date | null)[]),
  );
  if (CM.length)
    hoja(
      wb,
      "Caja chica",
      ["Caja", "Item", "Fecha", "Tipo de documento", "Número", "Empresa", "Detalle", "Monto", "Tipo de gasto", "GGCC o Bodetek", "Categoría", "Subcategoría", "Comentario", "Respaldo"],
      CM,
      [7, 6, 12, 18, 16, 24, 54, 13, 15, 16, 44, 50, 50, 40],
      [7],
      [2],
      [7],
    );

  const cc = (X: Gasto[]) => [...["GGCC", "BODETEK", ""].map((c) => sum(X.filter((x) => (c ? x.cc === c : !CC.slice(0, 2).includes(x.cc as never))), "neto")), sum(X, "neto")];
  hoja(
    wb,
    "Resumen",
    ["Neto", "GGCC", "BODETEK", "Por definir", "Total"],
    [
      ["Recurrente", ...cc(U.filter((x) => x.esr))],
      ["No recurrente", ...cc(U.filter((x) => !x.esr))],
    ],
    [34, 15, 15, 15, 15],
    [1, 2, 3, 4],
    [],
    [1, 2, 3, 4],
  );

  const G: Record<string, Gasto[]> = {};
  for (const x of U) {
    const k = nv ? [x.cat || NOSE, x.sub || ""] : [(x.enCaja ? "PM-OTROS" : x.pm) || "Sin asignar", ""];
    (G[k.join("\n")] ??= []).push(x);
  }
  hoja(
    wb,
    "Por categoria",
    [nv ? "Categoría" : "Plan de mantención", "Subcategoría", "GGCC", "BODETEK", "Por definir", "Total neto"],
    Object.entries(G)
      .sort()
      .map(([k, X]) => [...k.split("\n"), ...cc(X)]),
    [46, 52, 15, 15, 15, 15],
    [2, 3, 4, 5],
    [],
    [2, 3, 4, 5],
  );

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
