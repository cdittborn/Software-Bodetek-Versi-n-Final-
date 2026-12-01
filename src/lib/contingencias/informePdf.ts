/**
 * PDF del "Informe para el liquidador" (jsPDF + jspdf-autotable, MIT).
 * Se genera en el navegador; se importa de forma diferida para no cargar
 * la librería hasta que alguien aprieta el botón.
 */
import { jsPDF } from "jspdf";
import { autoTable, type CellHookData, type RowInput } from "jspdf-autotable";
import { pesos, type DatosInforme } from "@/lib/contingencias/informe";

const ROJO: [number, number, number] = [200, 16, 46];
const NEGRO: [number, number, number] = [24, 24, 27];
const GRIS: [number, number, number] = [113, 113, 122];
const GRIS_CLARO: [number, number, number] = [244, 244, 245];
const MARGEN = 14;

type Doc = jsPDF & { lastAutoTable?: { finalY?: number } };

function finTabla(doc: Doc, si: number): number {
  return doc.lastAutoTable?.finalY ?? si;
}

function ancho(doc: jsPDF): number {
  return doc.internal.pageSize.getWidth();
}

function alto(doc: jsPDF): number {
  return doc.internal.pageSize.getHeight();
}

/** Título de sección con barra roja a la izquierda. Devuelve la nueva altura. */
function seccion(doc: jsPDF, texto: string, y: number, nota?: string): number {
  if (y > alto(doc) - 40) {
    doc.addPage("a4", "portrait");
    y = 20;
  }
  doc.setFillColor(...ROJO);
  doc.rect(MARGEN, y - 4.2, 1.4, 5.6, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...NEGRO);
  doc.text(texto, MARGEN + 4, y);
  if (nota) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...GRIS);
    doc.text(nota, ancho(doc) - MARGEN, y, { align: "right" });
  }
  return y + 4;
}

const estiloTabla = {
  theme: "grid" as const,
  showFoot: "lastPage" as const,
  margin: { left: MARGEN, right: MARGEN, top: 20, bottom: 18 },
  styles: {
    font: "helvetica",
    fontSize: 8.5,
    cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 },
    textColor: NEGRO,
    lineColor: [228, 228, 231] as [number, number, number],
    lineWidth: 0.2,
  },
  headStyles: { fillColor: NEGRO, textColor: [255, 255, 255] as [number, number, number], fontStyle: "bold" as const },
  footStyles: { fillColor: GRIS_CLARO, textColor: NEGRO, fontStyle: "bold" as const },
  alternateRowStyles: { fillColor: [250, 250, 250] as [number, number, number] },
};

function encabezado(doc: jsPDF, d: DatosInforme): number {
  const w = ancho(doc);
  doc.setFillColor(...ROJO);
  doc.rect(0, 0, w, 3, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...ROJO);
  doc.text("BODETEK · CONTINGENCIAS", MARGEN, 14);

  doc.setFontSize(18);
  doc.setTextColor(...NEGRO);
  doc.text(d.titulo, MARGEN, 23);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.text(d.contingencia.nombre, MARGEN, 30.5);

  // Datos de la contingencia en tres columnas
  const datos: [string, string][] = [
    ["Subcategoría", d.contingencia.subcategoria],
    ["Período", d.contingencia.periodo],
    ["Emitido", d.emitido],
  ];
  const col = (w - MARGEN * 2) / 3;
  datos.forEach(([k, v], i) => {
    const x = MARGEN + col * i;
    doc.setFontSize(7.5);
    doc.setTextColor(...GRIS);
    doc.text(k.toUpperCase(), x, 39);
    doc.setFontSize(10);
    doc.setTextColor(...NEGRO);
    doc.text(v, x, 44);
  });

  let y = 50;
  if (d.contingencia.descripcion) {
    doc.setFontSize(9);
    doc.setTextColor(...GRIS);
    const lineas = doc.splitTextToSize(d.contingencia.descripcion, w - MARGEN * 2);
    doc.text(lineas, MARGEN, y);
    y += lineas.length * 4 + 2;
  }
  doc.setDrawColor(228, 228, 231);
  doc.line(MARGEN, y, w - MARGEN, y);
  return y + 6;
}

function tarjetas(doc: jsPDF, d: DatosInforme, y: number): number {
  const w = ancho(doc);
  const items: [string, string, string][] = [
    ["Total neto", pesos(d.totales.neto), `${d.totales.n} gastos · sin IVA`],
    ["IVA", pesos(d.totales.iva), "las boletas no llevan IVA"],
    ["Total con IVA", pesos(d.totales.total), "monto pagado"],
  ];
  const gap = 4;
  const bw = (w - MARGEN * 2 - gap * 2) / 3;
  items.forEach(([t, v, h], i) => {
    const x = MARGEN + i * (bw + gap);
    const oscura = i === 0;
    doc.setFillColor(...(oscura ? NEGRO : GRIS_CLARO));
    doc.roundedRect(x, y, bw, 22, 2, 2, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...(oscura ? ([212, 212, 216] as [number, number, number]) : GRIS));
    doc.text(t, x + 4, y + 6);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(...(oscura ? ([255, 255, 255] as [number, number, number]) : NEGRO));
    doc.text(v, x + 4, y + 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...(oscura ? ([161, 161, 170] as [number, number, number]) : GRIS));
    doc.text(h, x + 4, y + 19);
  });
  return y + 30;
}

function pies(doc: jsPDF, d: DatosInforme) {
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    const w = ancho(doc);
    const h = alto(doc);
    doc.setDrawColor(228, 228, 231);
    doc.line(MARGEN, h - 11, w - MARGEN, h - 11);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...GRIS);
    doc.text(`Bodetek · ${d.contingencia.nombre} · Emitido ${d.emitido}`, MARGEN, h - 7);
    doc.text(`Página ${p} de ${total}`, w - MARGEN, h - 7, { align: "right" });
  }
}

const DINERO = { halign: "right" as const };

/** Encabezados y totales alineados igual que sus columnas (montos a la derecha). */
function alinear(derecha: number[], centro: number[] = []) {
  return (data: CellHookData) => {
    if (data.section === "body") return;
    if (derecha.includes(data.column.index)) data.cell.styles.halign = "right";
    if (centro.includes(data.column.index)) data.cell.styles.halign = "center";
  };
}

/**
 * `opciones.doc`: agrega los gastos al final de un PDF ya empezado (informe completo),
 * en una página nueva y sin sus pies de página (los pone quien arma el informe completo).
 */
export function crearPdfInforme(d: DatosInforme, opciones: { doc?: jsPDF } = {}): jsPDF {
  const doc = (opciones.doc ?? new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" })) as Doc;
  if (opciones.doc) doc.addPage();
  else doc.setProperties({ title: `${d.titulo} · ${d.contingencia.nombre}`, creator: "Bodetek" });

  let y = encabezado(doc, d);

  // 1. Resumen total
  y = seccion(doc, "Resumen total", y);
  y = tarjetas(doc, d, y);
  autoTable(doc, {
    ...estiloTabla,
    startY: y,
    head: [["Tipo de gasto", "N° de gastos", "Neto", "IVA", "Total con IVA"]],
    body: d.resumen.map((r) => [r.tipo, String(r.n), pesos(r.neto), pesos(r.iva), pesos(r.total)]),
    foot: [["Total", String(d.totales.n), pesos(d.totales.neto), pesos(d.totales.iva), pesos(d.totales.total)]],
    columnStyles: { 1: { halign: "center" }, 2: DINERO, 3: DINERO, 4: DINERO },
    didParseCell: alinear([2, 3, 4], [1]),
  });
  y = finTabla(doc, y) + 10;

  // 2. Total por bodega
  y = seccion(doc, "Total por bodega", y, "Montos netos, sin IVA");
  const filasBodega: RowInput[] = d.bodegas.filas.map((f) => [
    f.sinRecinto ? `${f.destino} (sin recinto)` : f.destino,
    f.contratista ? pesos(f.contratista) : "–",
    f.insumo ? pesos(f.insumo) : "–",
    f.servicio ? pesos(f.servicio) : "–",
    pesos(f.total),
  ]);
  if (d.bodegas.sinRepartir) {
    filasBodega.push([
      { content: "Sin repartir (personal y otros)", styles: { fontStyle: "italic", textColor: GRIS } },
      "",
      "",
      "",
      pesos(d.bodegas.sinRepartir),
    ]);
  }
  autoTable(doc, {
    ...estiloTabla,
    startY: y,
    head: [["Bodega o espacio", "Contratistas", "Insumos", "Servicios", "Total"]],
    body: filasBodega,
    foot: [["Total neto", "", "", "", pesos(d.bodegas.totalGeneral)]],
    columnStyles: { 1: DINERO, 2: DINERO, 3: DINERO, 4: { halign: "right", fontStyle: "bold" } },
    didParseCell: alinear([1, 2, 3, 4]),
  });

  // 3. Detalle de gastos (página apaisada: la tabla es ancha)
  doc.addPage("a4", "landscape");
  y = seccion(doc, "Detalle de gastos", 20, "Montos en pesos chilenos");
  for (const grupo of d.gastos) {
    // Si queda poco espacio, el grupo parte en una página nueva (no deja un título con una sola fila).
    if (y > alto(doc) - 55) {
      doc.addPage("a4", "landscape");
      y = 18;
    }
    autoTable(doc, {
      ...estiloTabla,
      startY: y + 2,
      styles: { ...estiloTabla.styles, fontSize: 7.5 },
      head: [
        [
          {
            content:
              grupo.tipo === "personal" && !d.detallePersonal
                ? `${grupo.titulo} · costo total (sin detalle por persona)`
                : `${grupo.titulo} · ${grupo.filas.length} gasto${grupo.filas.length === 1 ? "" : "s"}`,
            colSpan: 10,
            styles: { fillColor: ROJO, halign: "left" },
          },
        ],
        ["Fecha", "Empresa", "Detalle", "Documento", "Cotización", "Neto", "IVA", "Total", "Reparto por bodega (neto)", "Factura"],
      ],
      body: grupo.filas.map((f) => [
        f.fecha,
        f.empresa,
        [f.cuota, f.detalle].filter(Boolean).join(" · "),
        f.documento,
        f.cotizacion,
        pesos(f.neto),
        pesos(f.iva),
        pesos(f.total),
        f.reparto,
        f.factura,
      ]),
      foot: [[
        { content: `Subtotal ${grupo.titulo.toLowerCase()}`, colSpan: 5 },
        pesos(grupo.neto),
        pesos(grupo.iva),
        pesos(grupo.total),
        { content: "", colSpan: 2 },
      ]],
      columnStyles: {
        0: { cellWidth: 19 },
        1: { cellWidth: 26 },
        2: { cellWidth: 49 },
        3: { cellWidth: 26 },
        4: { cellWidth: 24 },
        5: { ...DINERO, cellWidth: 20 },
        6: { ...DINERO, cellWidth: 17 },
        7: { ...DINERO, cellWidth: 20, fontStyle: "bold" },
        8: { cellWidth: "auto" },
        9: { cellWidth: 19, halign: "center" },
      },
      didParseCell: (data: CellHookData) => {
        alinear([5, 6, 7], [9])(data);
        if (data.section === "body" && data.column.index === 9) {
          const v = String(data.cell.raw);
          if (v === "Pendiente") data.cell.styles.textColor = ROJO;
          if (v === "Adjunta") data.cell.styles.textColor = [21, 128, 61];
          if (v === "Pendiente") data.cell.styles.fontStyle = "bold";
        }
      },
    });
    y = finTabla(doc, y) + 6;
  }

  // 4. Facturas adjuntas y pendientes
  doc.addPage("a4", "portrait");
  const nA = d.facturas.adjuntas.length;
  const nP = d.facturas.pendientes.length;
  y = seccion(doc, "Facturas y boletas", 20, `${nA} adjunta${nA === 1 ? "" : "s"} · ${nP} pendiente${nP === 1 ? "" : "s"}`);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...GRIS);
  doc.text("El costo de personal no lleva factura y no se incluye en esta lista.", MARGEN, y + 2);
  y += 6;

  const tablaFacturas = (titulo: string, color: [number, number, number], filas: DatosInforme["facturas"]["adjuntas"], vacio: string) => {
    autoTable(doc, {
      ...estiloTabla,
      startY: y,
      head: [
        [{ content: titulo, colSpan: 5, styles: { fillColor: color, halign: "left" } }],
        ["Empresa", "Tipo de gasto", "Documento", "Fecha", "Total con IVA"],
      ],
      body: filas.length
        ? filas.map((f) => [f.empresa, f.tipo, f.documento, f.fecha, pesos(f.total)])
        : [[{ content: vacio, colSpan: 5, styles: { halign: "center", textColor: GRIS } }]],
      foot: filas.length
        ? [[{ content: `${filas.length} documento${filas.length === 1 ? "" : "s"}`, colSpan: 4 }, pesos(filas.reduce((s, f) => s + f.total, 0))]]
        : undefined,
      columnStyles: {
        0: { cellWidth: 52 },
        1: { cellWidth: 38 },
        2: { cellWidth: 44 },
        3: { cellWidth: 22, halign: "center" },
        4: { ...DINERO, cellWidth: "auto" },
      },
      didParseCell: alinear([4], [3]),
      didDrawCell: (data: CellHookData) => {
        // Enlace al PDF cuando existe (versión con base de datos).
        const f = filas[data.row.index];
        if (data.section === "body" && data.column.index === 2 && f?.url) {
          doc.link(data.cell.x, data.cell.y, data.cell.width, data.cell.height, { url: f.url });
        }
      },
    });
    y = finTabla(doc, y) + 8;
  };
  tablaFacturas(`Pendientes de adjuntar (${nP})`, ROJO, d.facturas.pendientes, "No hay facturas pendientes.");
  tablaFacturas(`Adjuntas (${nA})`, [21, 128, 61], d.facturas.adjuntas, "Aún no hay facturas adjuntas.");

  if (!opciones.doc) pies(doc, d);
  return doc;
}
