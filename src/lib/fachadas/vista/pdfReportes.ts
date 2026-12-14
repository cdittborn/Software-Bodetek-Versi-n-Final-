/**
 * PDF de los reportes de Fachadas (general y por fachada). Se arma en el navegador: nada se sube ni se guarda.
 * Las fotos se achican igual que en el informe de Lluvias (lado mayor 1000 px, JPEG 60 %) para que el PDF
 * se pueda mandar por correo. Los videos van como un recuadro con la nota "Video: ver en Bodetek".
 * Se importa de forma diferida (solo al apretar "Descargar PDF").
 */
import type { IndicadoresCostos } from "@/lib/fachadas/vista/planillaCostos";
import { jsPDF } from "jspdf";
import { autoTable, type CellHookData, type RowInput, type UserOptions } from "jspdf-autotable";
import { estiloEstado } from "@/lib/fachadas/plano";
import { BLOQUE_LABEL, totalPintura } from "@/lib/fachadas/vista/costos";
import {
  ESTADO_INTERVENCION_DEMO_LABEL,
  EJECUTOR_DEMO_LABEL,
  formatoFecha,
  formatoM2,
  formatoPesos,
  m2EsEstimado,
  nombreFachada,
  textoEmpresas,
  textoOrientacion,
  textoProxima,
  TIPO_DEMO_LABEL,
  type ArchivoDemo,
} from "@/lib/fachadas/vista/logica";
import { CATEGORIA_DOCUMENTO_FACHADA_LABEL, TIPO_DOCUMENTO_FACHADA_LABEL } from "@/lib/fachadas/indicadores";
import { nombreCombinacion, type ReporteFachada, type ReporteGeneral } from "@/lib/fachadas/vista/reportes";
import { textoAvisoSinCostos, textoPct, type ReporteGerencial } from "@/lib/fachadas/vista/gerencial";

// ---------------------------------------------------------------------------------------------
// Imágenes
// ---------------------------------------------------------------------------------------------

const LADO_MAX = 1000;
const CALIDAD = 0.6;

export type ImagenPdf = { dataUrl: string; ancho: number; alto: number; formato: "JPEG" | "PNG" };

function cargar(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo cargar la imagen"));
    img.src = url;
  });
}

/** Carga una foto y la achica (lado mayor 1000 px, JPEG 60 %). null si no se pudo. */
export async function achicarFoto(url: string): Promise<ImagenPdf | null> {
  try {
    const img = await cargar(url);
    const escala = Math.min(1, LADO_MAX / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const ancho = Math.max(1, Math.round((img.naturalWidth || 640) * escala));
    const alto = Math.max(1, Math.round((img.naturalHeight || 480) * escala));
    const canvas = document.createElement("canvas");
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, ancho, alto);
    ctx.drawImage(img, 0, 0, ancho, alto);
    return { dataUrl: canvas.toDataURL("image/jpeg", CALIDAD), ancho, alto, formato: "JPEG" };
  } catch {
    return null;
  }
}

/** Convierte el plano (SVG en pantalla) en imagen para el PDF. */
export async function planoAImagen(svg: SVGSVGElement | null, anchoPx = 1800): Promise<ImagenPdf | null> {
  if (!svg) return null;
  try {
    const vb = svg.viewBox.baseVal;
    const proporcion = vb && vb.width > 0 ? vb.height / vb.width : 0.5;
    const altoPx = Math.round(anchoPx * proporcion);
    const copia = svg.cloneNode(true) as SVGSVGElement;
    copia.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copia.setAttribute("width", String(anchoPx));
    copia.setAttribute("height", String(altoPx));
    copia.removeAttribute("style");
    const texto = new XMLSerializer().serializeToString(copia);
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(texto)}`;
    const img = await cargar(url);
    const canvas = document.createElement("canvas");
    canvas.width = anchoPx;
    canvas.height = altoPx;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, anchoPx, altoPx);
    ctx.drawImage(img, 0, 0, anchoPx, altoPx);
    return { dataUrl: canvas.toDataURL("image/jpeg", 0.8), ancho: anchoPx, alto: altoPx, formato: "JPEG" };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// Ayudas
// ---------------------------------------------------------------------------------------------

const MARGEN = 14;
const ROJO: [number, number, number] = [227, 6, 19];
const NEGRO: [number, number, number] = [24, 24, 27];
const GRIS: [number, number, number] = [113, 113, 122];

/** Las fuentes del PDF no tienen todos los signos: se cambian por equivalentes simples. */
export function textoPdf(s: string): string {
  return s
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/→/g, "->")
    .replace(/ | /g, " ")
    .replace(/[^\u0000-ÿ]/g, "");
}

const ancho = (doc: jsPDF) => doc.internal.pageSize.getWidth();
const alto = (doc: jsPDF) => doc.internal.pageSize.getHeight();

function finTabla(doc: jsPDF, y: number): number {
  return (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
}

function asegurar(doc: jsPDF, y: number, necesario: number): number {
  if (y + necesario > alto(doc) - 16) {
    doc.addPage();
    return MARGEN + 4;
  }
  return y;
}

function encabezado(doc: jsPDF, titulo: string, subtitulo: string, emitido: string): number {
  doc.setFillColor(...ROJO);
  doc.rect(0, 0, ancho(doc), 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...ROJO);
  doc.text("BODETEK · IMAGEN › FACHADAS".replace("›", ">"), MARGEN, 12);
  doc.setFontSize(18);
  doc.setTextColor(...NEGRO);
  doc.text(textoPdf(titulo), MARGEN, 21);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...GRIS);
  doc.text(textoPdf(subtitulo), MARGEN, 27);
  doc.text(textoPdf(`Emitido el ${formatoFecha(emitido)}`), ancho(doc) - MARGEN, 12, { align: "right" });
  return 34;
}

function seccion(doc: jsPDF, titulo: string, y: number, nota?: string): number {
  y = asegurar(doc, y, 24);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...NEGRO);
  doc.text(textoPdf(titulo), MARGEN, y);
  if (nota) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...GRIS);
    doc.text(textoPdf(nota), MARGEN, y + 4.5);
    return y + 8;
  }
  return y + 4;
}

function pies(doc: jsPDF, texto: string) {
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setDrawColor(228, 228, 231);
    doc.line(MARGEN, alto(doc) - 11, ancho(doc) - MARGEN, alto(doc) - 11);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...GRIS);
    doc.text(textoPdf(texto), MARGEN, alto(doc) - 7);
    doc.text(`Página ${p} de ${total}`, ancho(doc) - MARGEN, alto(doc) - 7, { align: "right" });
  }
}

const estiloTabla = {
  theme: "grid" as const,
  margin: { left: MARGEN, right: MARGEN },
  styles: { font: "helvetica", fontSize: 8, cellPadding: 1.6, textColor: NEGRO, lineColor: [228, 228, 231] as [number, number, number] },
  headStyles: { fillColor: [244, 244, 245] as [number, number, number], textColor: NEGRO, fontStyle: "bold" as const },
  footStyles: { fillColor: [244, 244, 245] as [number, number, number], textColor: NEGRO, fontStyle: "bold" as const },
};

/** autoTable con los textos pasados por textoPdf (montos con espacios especiales, guiones largos…). */
function tabla(doc: jsPDF, opciones: UserOptions) {
  autoTable(doc, {
    ...opciones,
    didParseCell: (data: CellHookData) => {
      data.cell.text = data.cell.text.map(textoPdf);
      opciones.didParseCell?.(data);
    },
  });
}

const DER = { halign: "right" as const };

function alinearDerecha(columnas: number[]) {
  return (data: CellHookData) => {
    if (data.section !== "body" && columnas.includes(data.column.index)) data.cell.styles.halign = "right";
  };
}

function tarjetas(doc: jsPDF, items: { titulo: string; valor: string; nota?: string }[], y: number): number {
  const gap = 4;
  const w = (ancho(doc) - MARGEN * 2 - gap * (items.length - 1)) / items.length;
  items.forEach((it, i) => {
    const x = MARGEN + i * (w + gap);
    doc.setDrawColor(228, 228, 231);
    doc.setFillColor(250, 250, 250);
    doc.roundedRect(x, y, w, 22, 2, 2, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...GRIS);
    doc.text(textoPdf(it.titulo), x + 4, y + 6);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(...NEGRO);
    doc.text(textoPdf(it.valor), x + 4, y + 14);
    if (it.nota) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(...GRIS);
      doc.text(textoPdf(it.nota), x + 4, y + 19);
    }
  });
  return y + 28;
}

function imagenEnCaja(doc: jsPDF, img: ImagenPdf, x: number, y: number, w: number, h: number) {
  const escala = Math.min(w / img.ancho, h / img.alto);
  const iw = img.ancho * escala;
  const ih = img.alto * escala;
  doc.addImage(img.dataUrl, img.formato, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih, undefined, "FAST");
}

function leyendaEstados(doc: jsPDF, y: number): number {
  const estados = ["requiere_trabajo", "programada", "en_ejecucion", "al_dia", "sin_evaluar"] as const;
  let x = MARGEN;
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  for (const e of estados) {
    const est = estiloEstado(e);
    const hex = est.color.replace("#", "");
    doc.setFillColor(parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16));
    doc.rect(x, y - 2.6, 6, 2.6, "F");
    doc.setTextColor(...NEGRO);
    const t = textoPdf(est.etiqueta);
    doc.text(t, x + 8, y);
    x += 8 + doc.getTextWidth(t) + 8;
  }
  return y + 6;
}

// ---------------------------------------------------------------------------------------------
// Reporte general
// ---------------------------------------------------------------------------------------------

export function crearPdfGeneral(
  r: ReporteGeneral,
  opciones: { periodo: string; hoy: string; plano: ImagenPdf | null; costos?: IndicadoresCostos },
): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  doc.setProperties({ title: `Reporte de Fachadas · ${opciones.periodo}`, creator: "Bodetek" });
  let y = encabezado(doc, "Reporte de Fachadas", opciones.periodo, opciones.hoy);

  const ind = r.indicadores;
  y = tarjetas(
    doc,
    [
      { titulo: "Fachadas trabajadas en el período", valor: `${ind.fachadasIntervenidas} de ${ind.totalFachadas}`, nota: "Con al menos un trabajo terminado" },
      { titulo: "m² trabajados en el período", valor: formatoM2(ind.m2Intervenidos), nota: `m² de esas ${ind.fachadasIntervenidas} fachadas` },
      {
        titulo: "Costo total (neto)",
        valor: formatoPesos(opciones.costos?.costoTotal ?? ind.costoTotal),
        nota: ind.costoEstimado ? `Incluye ${formatoPesos(ind.costoEstimado)} estimado` : "Según facturas y boletas",
      },
      {
        titulo: "Costo por m²",
        valor: (() => {
          const v = opciones.costos ? opciones.costos.costoPorM2 : ind.costoPorM2;
          return v != null ? formatoPesos(v) : "Sin dato";
        })(),
      },
    ],
    y,
  );
  if (opciones.costos) {
    const c = opciones.costos;
    y = tarjetas(
      doc,
      [
        { titulo: "Proveedores - Mano de obra", valor: formatoPesos(c.manoObra), nota: "Contratistas, sin hojalatería" },
        { titulo: "Materiales", valor: formatoPesos(c.materiales), nota: "Materiales, sin hojalatería" },
        { titulo: "Hojalatería", valor: formatoPesos(c.hojalateria), nota: "Servicio y materiales" },
        ...(c.remuneracion != null
          ? [{ titulo: "Remuneración Bodetek", valor: formatoPesos(c.remuneracion), nota: "Liquidaciones: horas x valor hora (sin horas, estimado)" }]
          : []),
      ],
      y,
    );
  }

  if (opciones.plano) {
    const w = ancho(doc) - MARGEN * 2;
    const h = Math.min(105, (w * opciones.plano.alto) / opciones.plano.ancho);
    // Título y plano juntos: si no cabe el plano, ambos pasan a la página siguiente.
    y = asegurar(doc, y, h + 22);
    y = seccion(doc, "Plano con el estado de cada fachada", y, `Estado al ${formatoFecha(opciones.hoy)}`);
    imagenEnCaja(doc, opciones.plano, MARGEN, y, w, h);
    y = leyendaEstados(doc, y + h + 5);
  }

  const tablaCostos = (titulo: string, nota: string, primera: string, filas: ReporteGeneral["porTipo"]) => {
    y = seccion(doc, titulo, y + 4, nota);
    const total = filas.reduce(
      (s, f) => ({ n: s.n + f.intervenciones, fac: s.fac + f.facturado, est: s.est + f.estimado, tot: s.tot + f.total }),
      { n: 0, fac: 0, est: 0, tot: 0 },
    );
    tabla(doc, {
      ...estiloTabla,
      startY: y,
      head: [[primera, "Intervenciones", "Facturas y boletas", "Estimado", "Total"]],
      body: filas.length
        ? filas.map((f) => [textoPdf(f.nombre), String(f.intervenciones), formatoPesos(f.facturado), formatoPesos(f.estimado), formatoPesos(f.total)])
        : [["Sin intervenciones terminadas en el período", "", "", "", ""]],
      foot: filas.length ? [["Total", "", formatoPesos(total.fac), formatoPesos(total.est), formatoPesos(total.tot)]] : undefined,
      columnStyles: { 1: { halign: "center" }, 2: DER, 3: DER, 4: DER },
      didParseCell: alinearDerecha([2, 3, 4]),
    });
    y = finTabla(doc, y) + 6;
  };
  tablaCostos(
    "Costos por tipo de trabajo",
    "Una fila por combinación de trabajos, sin repartir montos. Hojalatería con documentos propios va en su fila.",
    "Trabajo",
    r.porTipo,
  );
  tablaCostos("Costos por proveedor", "Montos netos. Estimado = intervenciones sin facturas ni boletas.", "Proveedor", r.porProveedor);

  y = seccion(doc, "Próximas intervenciones", y + 4, "Vencidas y por vencer (próximos 60 días). No van al calendario.");
  tabla(doc, {
    ...estiloTabla,
    startY: y,
    head: [["Código", "Fachada", "Trabajo", "Próxima", "Estado"]],
    body: r.proximas.length
      ? r.proximas.map((p) => [
          p.codigo,
          textoPdf(p.nombre),
          TIPO_DEMO_LABEL[p.proxima.tipo],
          p.proxima.proximaFecha ? formatoFecha(p.proxima.proximaFecha) : "-",
          textoPdf(textoProxima(p.proxima)),
        ])
      : [["", "No hay intervenciones vencidas ni por vencer.", "", "", ""]],
    didParseCell: (data: CellHookData) => {
      if (data.section === "body" && data.column.index === 4 && String(data.cell.raw).startsWith("Vencido")) {
        data.cell.styles.textColor = [185, 28, 28];
      }
    },
  });
  y = finTabla(doc, y) + 6;

  doc.addPage();
  y = seccion(doc, "Resumen de las fachadas", MARGEN + 4, `Costo: lo terminado en el período. Estado al ${formatoFecha(opciones.hoy)}.`);
  const filas: RowInput[] = r.resumen.map((f) => [
    f.fachada.codigo,
    textoPdf(nombreFachada(f.fachada)),
    textoPdf(`${formatoM2(f.m2)}${m2EsEstimado(f.fachada) ? " est." : ""}`),
    textoPdf(textoOrientacion(f.fachada) || "-"),
    textoPdf(textoEmpresas(f.fachada) || "-"),
    textoPdf(estiloEstado(f.estado).etiqueta),
    f.ultima ? textoPdf(`${formatoFecha(f.ultima.fecha)} · ${nombreCombinacion(f.ultima.tipos)}`) : "-",
    f.costoPeriodo != null ? `${formatoPesos(f.costoPeriodo)}${f.costoEstimado ? " (est.)" : ""}` : "-",
    f.proxima
      ? textoPdf(`${TIPO_DEMO_LABEL[f.proxima.tipo]} · ${f.proxima.proximaFecha ? formatoFecha(f.proxima.proximaFecha) : textoProxima(f.proxima)}`)
      : "-",
  ]);
  tabla(doc, {
    ...estiloTabla,
    styles: { ...estiloTabla.styles, fontSize: 7 },
    startY: y,
    head: [["Código", "Fachada", "m²", "Orientación", "Empresa usuaria", "Estado", "Última intervención", "Costo período", "Próxima"]],
    body: filas,
    columnStyles: { 2: DER, 7: DER },
    didParseCell: (data: CellHookData) => {
      alinearDerecha([2, 7])(data);
      if (data.section === "body" && data.column.index === 8) {
        const fila = r.resumen[data.row.index];
        if (fila?.proxima?.estado === "vencido") data.cell.styles.textColor = [185, 28, 28];
      }
    },
  });

  pies(doc, `Bodetek · Reporte de Fachadas · ${opciones.periodo}`);
  return doc;
}

// ---------------------------------------------------------------------------------------------
// Reporte gerencial (gráficos dibujados en el PDF: nítidos y sin depender de la pantalla)
// ---------------------------------------------------------------------------------------------

type Rgb = [number, number, number];
const AZUL: Rgb = [37, 125, 224];
const AZUL_CLARO: Rgb = [169, 203, 242];
const NARANJO: Rgb = [244, 114, 48];
const VIOLETA: Rgb = [106, 76, 226];
const VERDE_AGUA: Rgb = [0, 184, 148];

function rgb(hex: string): Rgb {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function pesosCortosPdf(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toLocaleString("es-CL", { maximumFractionDigits: 1 })} M`;
  if (Math.abs(n) >= 1_000) return `$${Math.round(n / 1_000).toLocaleString("es-CL")} mil`;
  return `$${Math.round(n).toLocaleString("es-CL")}`;
}

function recortar(doc: jsPDF, texto: string, max: number): string {
  let t = textoPdf(texto);
  if (doc.getTextWidth(t) <= max) return t;
  while (t.length > 1 && doc.getTextWidth(`${t}...`) > max) t = t.slice(0, -1);
  return `${t}...`;
}

/** Barras horizontales: nombre a la izquierda, barra y etiqueta a la derecha. */
function barrasHorizontales(
  doc: jsPDF,
  filas: { nombre: string; valor: number; etiqueta: string; claro?: boolean }[],
  y: number,
): number {
  const colNombre = 78;
  const colEtiqueta = 46;
  const x0 = MARGEN + colNombre;
  const largo = ancho(doc) - MARGEN * 2 - colNombre - colEtiqueta;
  const max = Math.max(1, ...filas.map((f) => f.valor));
  const paso = 6;
  doc.setFontSize(8);
  for (const f of filas) {
    y = asegurar(doc, y, paso + 2);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...NEGRO);
    doc.text(recortar(doc, f.nombre, colNombre - 3), MARGEN, y + 3.4);
    const w = Math.max(0.6, (f.valor / max) * largo);
    if (f.claro) {
      doc.setFillColor(...AZUL_CLARO);
      doc.setDrawColor(...AZUL);
      doc.setLineDashPattern([1, 0.6], 0);
      doc.rect(x0, y, w, 4.2, "FD");
      doc.setLineDashPattern([], 0);
    } else {
      doc.setFillColor(...AZUL);
      doc.rect(x0, y, w, 4.2, "F");
    }
    doc.setTextColor(...NEGRO);
    doc.text(textoPdf(f.etiqueta), x0 + w + 2, y + 3.4);
    y += paso;
  }
  return y + 2;
}

/** Dona hecha con polígonos (jsPDF no rellena arcos). */
function dona(doc: jsPDF, cx: number, cy: number, r: number, trozos: { monto: number; color: Rgb }[]) {
  const total = trozos.reduce((s, t) => s + t.monto, 0);
  if (total <= 0) return;
  let angulo = -Math.PI / 2;
  for (const t of trozos) {
    if (t.monto <= 0) continue;
    const barrido = (t.monto / total) * Math.PI * 2;
    const pasos = Math.max(2, Math.ceil(barrido / 0.05));
    const puntos: [number, number][] = [[cx, cy]];
    for (let k = 0; k <= pasos; k++) {
      const a = angulo + (barrido * k) / pasos;
      puntos.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    const deltas = puntos.slice(1).map((p, k) => [p[0] - puntos[k][0], p[1] - puntos[k][1]]);
    doc.setFillColor(...t.color);
    doc.setDrawColor(...t.color);
    doc.lines(deltas, cx, cy, [1, 1], "FD", true);
    angulo += barrido;
  }
  doc.setFillColor(255, 255, 255);
  doc.circle(cx, cy, r * 0.58, "F");
}

function aviso(doc: jsPDF, texto: string, detalle: string, y: number): number {
  const w = ancho(doc) - MARGEN * 2;
  doc.setFontSize(8);
  const lineas = doc.splitTextToSize(textoPdf(detalle), w - 8) as string[];
  const h = 9 + lineas.length * 3.6;
  y = asegurar(doc, y, h + 2);
  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(252, 211, 77);
  doc.roundedRect(MARGEN, y, w, h, 2, 2, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(146, 64, 14);
  doc.text(textoPdf(`! ${texto}`), MARGEN + 4, y + 5.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(lineas, MARGEN + 4, y + 9.8);
  return y + h + 4;
}

function subtitulo(doc: jsPDF, texto: string, y: number): number {
  y = asegurar(doc, y, 14);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...NEGRO);
  doc.text(textoPdf(texto), MARGEN, y);
  return y + 3;
}

export function crearPdfGerencial(g: ReporteGerencial, opciones: { periodo: string; hoy: string }): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  doc.setProperties({ title: `Reporte gerencial de Fachadas · ${opciones.periodo}`, creator: "Bodetek" });
  let y = encabezado(doc, "Reporte gerencial de Fachadas", opciones.periodo, opciones.hoy);
  const W = ancho(doc) - MARGEN * 2;
  const s = g.situacion;
  const c = g.costos;
  const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0);

  const textoAviso = textoAvisoSinCostos(g.sinCostos.length);
  if (textoAviso) {
    y = aviso(
      doc,
      textoAviso,
      `No suman en los costos de este reporte: ${g.sinCostos.map((t) => `${t.codigo} (${t.trabajo}, ${formatoFecha(t.fecha)})`).join(", ")}.`,
      y,
    );
  }

  if (g.conclusiones.length) {
    y = seccion(doc, "Conclusiones", y + 2);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...NEGRO);
    for (const t of g.conclusiones) {
      const lineas = doc.splitTextToSize(textoPdf(t), W - 6) as string[];
      y = asegurar(doc, y, lineas.length * 4.2 + 1);
      doc.text("-", MARGEN, y + 3);
      doc.text(lineas, MARGEN + 4, y + 3);
      y += lineas.length * 4.2 + 0.8;
    }
    y += 3;
  }

  y = tarjetas(
    doc,
    [
      { titulo: "Fachadas trabajadas en el período", valor: `${s.trabajadas.fachadas} de ${s.totalFachadas}`, nota: `${textoPct(pct(s.trabajadas.fachadas, s.totalFachadas))} · con al menos un trabajo terminado` },
      { titulo: "m² trabajados en el período", valor: formatoM2(s.trabajadas.m2), nota: `${textoPct(pct(s.trabajadas.m2, s.m2Total))} de ${formatoM2(s.m2Total)}` },
      { titulo: "Fachadas al día hoy", valor: `${s.alDiaHoy.fachadas} de ${s.totalFachadas}`, nota: "Al día o en ejecución; no depende del período" },
      { titulo: "Costo total (neto)", valor: formatoPesos(c.total), nota: c.estimado ? `Incluye ${formatoPesos(c.estimado)} estimado` : "Según facturas y boletas" },
    ],
    y,
  );

  // 1. Situación general
  y = seccion(doc, "1. Situación general", y + 2, `Estado de las ${s.totalFachadas} fachadas al ${formatoFecha(opciones.hoy)}.`);
  y = asegurar(doc, y, 20);
  let x = MARGEN;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  for (const e of s.estados) {
    if (e.fachadas <= 0) continue;
    const w = (e.fachadas / Math.max(1, s.totalFachadas)) * W;
    doc.setFillColor(...rgb(e.color));
    doc.rect(x, y, w, 7, "F");
    doc.setFillColor(255, 255, 255);
    if (w > 6) {
      doc.setTextColor(255, 255, 255);
      doc.text(String(e.fachadas), x + w / 2, y + 4.8, { align: "center" });
    }
    x += w;
  }
  y += 12;
  x = MARGEN;
  doc.setFont("helvetica", "normal");
  for (const e of s.estados) {
    doc.setFillColor(...rgb(e.color));
    doc.rect(x, y - 2.6, 3, 3, "F");
    doc.setTextColor(...NEGRO);
    const t = textoPdf(`${e.etiqueta}: ${e.fachadas} (${textoPct(pct(e.fachadas, s.totalFachadas))})`);
    doc.text(t, x + 4.5, y);
    x += 4.5 + doc.getTextWidth(t) + 8;
  }
  y += 6;

  // 2. Costos
  y = seccion(
    doc,
    "2. Costos",
    y + 2,
    `${c.intervenciones} trabajos terminados en el período. Montos netos.${c.estimado ? ` Incluye ${formatoPesos(c.estimado)} estimado (sin facturas o Maestros Bodetek sin horas).` : ""}`,
  );
  const trozos = [
    { nombre: "Proveedores - Mano de obra", monto: c.manoObra, color: AZUL },
    { nombre: "Materiales", monto: c.materiales, color: NARANJO },
    { nombre: "Hojalatería", monto: c.hojalateria, color: VIOLETA },
    ...(c.remuneracion != null ? [{ nombre: "Remuneración Bodetek", monto: c.remuneracion, color: VERDE_AGUA }] : []),
  ];
  if (c.total > 0) {
    y = asegurar(doc, y, 40);
    dona(doc, MARGEN + 17, y + 17, 16, trozos);
    let ly = y + 8;
    doc.setFontSize(9);
    for (const t of trozos) {
      doc.setFillColor(...t.color);
      doc.rect(MARGEN + 40, ly - 2.8, 3.2, 3.2, "F");
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...NEGRO);
      doc.text(textoPdf(t.nombre), MARGEN + 45, ly);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...GRIS);
      doc.text(textoPdf(`${formatoPesos(t.monto)} · ${textoPct(pct(t.monto, c.total))}`), MARGEN + 45, ly + 4);
      ly += 10;
    }
    y += c.remuneracion != null ? 44 : 38;
  } else {
    doc.setFontSize(9);
    doc.setTextColor(...GRIS);
    doc.text("Sin costos en el período.", MARGEN, y + 3);
    y += 8;
  }
  if (c.porProveedor.length) {
    y = subtitulo(doc, "Costo por proveedor (mano de obra, materiales y hojalatería; % del total pagado a proveedores)", y + 2);
    y = barrasHorizontales(
      doc,
      c.porProveedor.map((p) => ({ nombre: p.nombre, valor: p.monto, etiqueta: `${pesosCortosPdf(p.monto)} · ${textoPct(p.porcentaje)}` })),
      y,
    );
  }
  if (c.porFachada.length) {
    y = subtitulo(doc, "Costo por fachada (de mayor a menor)", y + 2);
    y = barrasHorizontales(
      doc,
      c.porFachada.map((f) => ({ nombre: f.nombre, valor: f.monto, etiqueta: pesosCortosPdf(f.monto) })),
      y,
    );
  }

  // 3. Valor por m²
  y = seccion(
    doc,
    "3. Valor por m²",
    y + 4,
    "Cotización de mano de obra ÷ m², por trabajo y proveedor. * Según factura de mano de obra (el trabajo no tiene cotización).",
  );
  if (!g.valorM2.length) {
    doc.setFontSize(9);
    doc.setTextColor(...GRIS);
    doc.text("Sin trabajos con cotización o factura de mano de obra y m² en el período.", MARGEN, y + 3);
    y += 8;
  }
  for (const grupo of g.valorM2) {
    y = subtitulo(doc, grupo.trabajo, y + 2);
    y = barrasHorizontales(
      doc,
      grupo.barras.map((b) => ({
        nombre: b.proveedor,
        valor: b.valorM2,
        etiqueta: `${formatoPesos(b.valorM2)}/m²${b.fuente !== "cotizacion" ? " *" : ""}`,
        claro: b.fuente !== "cotizacion",
      })),
      y,
    );
  }

  // 4. Gasto por mes
  y = seccion(doc, "4. Gasto por mes", y + 4, "Según la fecha de término de cada trabajo.");
  const conRem = c.remuneracion != null;
  const maxMes = Math.max(0, ...g.porMes.map((m) => m.total));
  if (maxMes <= 0) {
    doc.setFontSize(9);
    doc.setTextColor(...GRIS);
    doc.text("Sin gastos en el período.", MARGEN, y + 3);
    y += 8;
  } else {
    const altoG = 48;
    y = asegurar(doc, y, altoG + 18);
    const x0 = MARGEN + 20;
    const wG = W - 20;
    const base = y + altoG;
    doc.setDrawColor(228, 228, 231);
    doc.setFontSize(7);
    doc.setTextColor(...GRIS);
    for (let k = 0; k <= 4; k++) {
      const yy = base - (altoG * k) / 4;
      doc.line(x0, yy, x0 + wG, yy);
      doc.text(pesosCortosPdf((maxMes * k) / 4), x0 - 2, yy + 1, { align: "right" });
    }
    const n = g.porMes.length;
    const hueco = wG / n;
    const wb = Math.min(14, hueco * 0.62);
    const varios = new Set(g.porMes.map((m) => m.mes.slice(0, 4))).size > 1;
    g.porMes.forEach((m, k) => {
      const bx = x0 + hueco * k + (hueco - wb) / 2;
      let top = base;
      const partes: [number, Rgb][] = [
        [m.manoObra, AZUL],
        [m.materiales, NARANJO],
        [m.hojalateria, VIOLETA],
        ...(conRem ? ([[m.remuneracion, VERDE_AGUA]] as [number, Rgb][]) : []),
      ];
      for (const [v, color] of partes) {
        if (v <= 0) continue;
        const h = (v / maxMes) * altoG;
        doc.setFillColor(...color);
        doc.rect(bx, top - h, wb, h, "F");
        top -= h;
      }
      doc.setTextColor(...GRIS);
      doc.text(textoPdf(varios ? m.etiqueta : m.etiqueta.split(" ")[0]), bx + wb / 2, base + 4, { align: "center" });
      if (m.total > 0) {
        doc.setTextColor(...NEGRO);
        doc.text(pesosCortosPdf(m.total), bx + wb / 2, top - 1.2, { align: "center" });
      }
    });
    y = base + 9;
    let lx = x0;
    doc.setFontSize(8);
    for (const [t, color] of [["Proveedores - Mano de obra", AZUL], ["Materiales", NARANJO], ["Hojalatería", VIOLETA], ...(conRem ? [["Remuneración Bodetek", VERDE_AGUA]] : [])] as [string, Rgb][]) {
      doc.setFillColor(...color);
      doc.rect(lx, y - 2.6, 3, 3, "F");
      doc.setTextColor(...NEGRO);
      doc.text(textoPdf(t), lx + 4.5, y);
      lx += 4.5 + doc.getTextWidth(textoPdf(t)) + 8;
    }
    y += 6;
  }

  // 5. Lo que viene
  y = seccion(doc, "5. Lo que viene", y + 4, "Mantenciones vencidas y por vencer (próximos 60 días) y trabajos agendados atrasados.");
  const filasViene: RowInput[] = [
    ...g.proximas.vencidas.map((p) => ["Mantención vencida", p.codigo, textoPdf(p.nombre), TIPO_DEMO_LABEL[p.proxima.tipo], textoPdf(textoProxima(p.proxima))]),
    ...g.proximas.atrasados.map((a) => ["Agendado atrasado", a.codigo, textoPdf(a.nombre), textoPdf(a.trabajo), `Debía terminar el ${formatoFecha(a.desde)}`]),
    ...g.proximas.porVencer.map((p) => ["Próxima mantención", p.codigo, textoPdf(p.nombre), TIPO_DEMO_LABEL[p.proxima.tipo], textoPdf(textoProxima(p.proxima))]),
  ];
  tabla(doc, {
    ...estiloTabla,
    startY: y,
    head: [["", "Código", "Fachada", "Trabajo", "Estado"]],
    body: filasViene.length ? filasViene : [["", "", "No hay mantenciones vencidas, por vencer ni trabajos atrasados.", "", ""]],
    didParseCell: (data: CellHookData) => {
      if (data.section === "body" && (data.column.index === 0 || data.column.index === 4)) {
        const tipo = String((data.row.raw as unknown[])[0] ?? "");
        if (tipo !== "Próxima mantención" && tipo) data.cell.styles.textColor = [185, 28, 28];
        else if (tipo) data.cell.styles.textColor = [146, 64, 14];
      }
    },
  });

  pies(doc, `Bodetek · Reporte gerencial de Fachadas · ${opciones.periodo}`);
  return doc;
}

// ---------------------------------------------------------------------------------------------
// Reporte por fachada
// ---------------------------------------------------------------------------------------------

export const NOTA_VIDEO = "Video: ver en Bodetek";

export async function crearPdfFachada(
  r: ReporteFachada,
  opciones: {
    hoy: string;
    plano: ImagenPdf | null;
    onProgreso?: (p: { hechas: number; total: number }) => void;
  },
): Promise<jsPDF> {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const f = r.fachada;
  const titulo = `${f.codigo} · ${nombreFachada(f)}`;
  doc.setProperties({ title: `Reporte de fachada ${titulo}`, creator: "Bodetek" });

  // Fotos: se achican antes de armar (de a 4 a la vez).
  const fotos = [...r.antes, ...r.despues].filter((a) => !a.esVideo);
  const listas = new Map<string, ImagenPdf | null>();
  let hechas = 0;
  opciones.onProgreso?.({ hechas, total: fotos.length });
  for (let i = 0; i < fotos.length; i += 4) {
    await Promise.all(
      fotos.slice(i, i + 4).map((a) =>
        achicarFoto(a.url).then((img) => {
          listas.set(a.id, img);
          hechas += 1;
          opciones.onProgreso?.({ hechas, total: fotos.length });
        }),
      ),
    );
  }

  let y = encabezado(
    doc,
    titulo,
    [textoEmpresas(f), `Estado: ${estiloEstado(r.estado).etiqueta}`].filter(Boolean).join(" · "),
    opciones.hoy,
  );

  // Datos y ubicación
  y = seccion(doc, "Datos", y);
  const datos: [string, string][] = [
    ["Unidad", f.unidad],
    ["Tipo / hacia", `${f.tipo} · ${f.hacia}`],
    ["Superficie", `${formatoM2(f.m2Medido ?? f.m2Estimado)}${m2EsEstimado(f) ? " (estimada)" : " (medida)"}`],
    ["Orientación", textoOrientacion(f) || "Sin dato"],
    ["Empresa usuaria", textoEmpresas(f) || "Sin dato"],
    ["Evaluación", r.evaluacion ? `Evaluada el ${formatoFecha(r.evaluacion.fecha)}` : "Aún no se ha evaluado"],
  ];
  tabla(doc, {
    ...estiloTabla,
    theme: "plain",
    startY: y,
    body: datos.map(([a, b]) => [textoPdf(a), textoPdf(b)]),
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 38 } },
    tableWidth: opciones.plano ? 92 : "auto",
  });
  const finDatos = finTabla(doc, y);
  if (opciones.plano) {
    const x = MARGEN + 96;
    const w = ancho(doc) - MARGEN - x;
    imagenEnCaja(doc, opciones.plano, x, y, w, Math.max(finDatos - y, 40));
    y = Math.max(finDatos, y + 40) + 6;
  } else {
    y = finDatos + 6;
  }

  // Fotos
  const grillaFotos = (tituloGrupo: string, archivos: ArchivoDemo[]) => {
    y = seccion(doc, `${tituloGrupo} (${archivos.length})`, y + 4);
    if (!archivos.length) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...GRIS);
      doc.text("Sin fotos.", MARGEN, y + 3);
      y += 8;
      return;
    }
    const cols = 3;
    const gap = 4;
    const w = (ancho(doc) - MARGEN * 2 - gap * (cols - 1)) / cols;
    const h = w * 0.75;
    archivos.forEach((a, i) => {
      const col = i % cols;
      if (col === 0) y = asegurar(doc, y, h + 8);
      const x = MARGEN + col * (w + gap);
      doc.setDrawColor(228, 228, 231);
      doc.setFillColor(244, 244, 245);
      doc.rect(x, y, w, h, "FD");
      const img = listas.get(a.id);
      if (img) imagenEnCaja(doc, img, x, y, w, h);
      else {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(...GRIS);
        doc.text(a.esVideo ? NOTA_VIDEO : "No se pudo cargar la foto", x + w / 2, y + h / 2, { align: "center" });
      }
      doc.setFontSize(7);
      doc.setTextColor(...GRIS);
      doc.text(textoPdf(a.nombre).slice(0, 60), x, y + h + 3.5);
      if (col === cols - 1 || i === archivos.length - 1) y += h + 7;
    });
  };
  grillaFotos("Fotos antes", r.antes);
  grillaFotos("Fotos después", r.despues);

  // Intervenciones
  y = seccion(
    doc,
    "Intervenciones",
    y + 2,
    `Costo de lo terminado: ${formatoPesos(r.costoTerminadas)}. El costo sale de facturas y boletas; sin ellas, de lo escrito a mano (estimado).`,
  );
  if (!r.intervenciones.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...GRIS);
    doc.text("Aún no hay intervenciones registradas.", MARGEN, y + 3);
    y += 8;
  }
  for (const it of r.intervenciones) {
    const i = it.intervencion;
    y = asegurar(doc, y, 30);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...NEGRO);
    doc.text(textoPdf(`${nombreCombinacion(i.tipos)} · ${ESTADO_INTERVENCION_DEMO_LABEL[it.estado]}`), MARGEN, y + 2);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...GRIS);
    const c = it.costos;
    const anchoTexto = ancho(doc) - MARGEN * 2;
    const lineas: string[] = doc.splitTextToSize(
      textoPdf(
        `${formatoFecha(i.fechaInicio)} -> ${i.fechaTermino ? formatoFecha(i.fechaTermino) : "sin término"} · ${EJECUTOR_DEMO_LABEL[i.ejecutor]} · ` +
          `${c.fuente === "facturas" ? "Según facturas y boletas" : "Estimado (escrito a mano)"}: ` +
          `mano de obra proveedores ${formatoPesos(c.manoObra)}, materiales ${formatoPesos(c.materiales)}` +
          (c.hojalateria ? `, hojalatería ${formatoPesos(c.hojalateria)}` : "") +
          (c.remuneracionOrigen
            ? `, remuneración Bodetek ${formatoPesos(c.remuneracion)} (${c.remuneracionOrigen === "real" ? "real, según liquidaciones" : "estimado"})`
            : "") +
          (c.remuneracionAviso ? ` · ${c.remuneracionAviso}` : "") +
          ` · Total ${formatoPesos(c.total)}`,
      ),
      anchoTexto,
    );
    if (i.nota) lineas.push(...(doc.splitTextToSize(textoPdf(`"${i.nota}"`), anchoTexto) as string[]));
    doc.text(lineas, MARGEN, y + 7);
    y += 7 + lineas.length * 3.8 + 2;
    const filas: RowInput[] = [];
    for (const b of it.bloques) {
      filas.push([
        {
          content: textoPdf(
            `${BLOQUE_LABEL[b.bloque]} · Proveedor: ${b.nombreProveedor ?? "sin proveedor"} · ` +
              (b.hayFacturas ? `Total ${formatoPesos(b.facturado)}` : b.cotizado ? `Cotizado ${formatoPesos(b.cotizado)}, sin facturas aún` : "Sin montos"),
          ),
          colSpan: 5,
          styles: { fontStyle: "bold", fillColor: [250, 250, 250] },
        },
      ]);
      if (!b.documentos.length) filas.push([{ content: "Sin cotizaciones, facturas ni boletas.", colSpan: 5, styles: { textColor: GRIS } }]);
      for (const d of b.documentos) {
        filas.push([
          textoPdf(`${TIPO_DOCUMENTO_FACHADA_LABEL[d.tipo]}${d.numero ? ` N° ${d.numero}` : ""}`),
          textoPdf(CATEGORIA_DOCUMENTO_FACHADA_LABEL[d.categoria]),
          d.fecha ? formatoFecha(d.fecha) : "-",
          textoPdf(d.estado === "pagada" ? "Pagada" : d.estado === "aprobada" ? "Aprobada" : d.estado === "rechazada" ? "Rechazada" : "Pendiente"),
          d.valorNeto ? formatoPesos(d.valorNeto) : "-",
        ]);
        if (d.nota) {
          filas.push([
            { content: textoPdf(`Nota: ${d.nota}`), colSpan: 5, styles: { textColor: GRIS, fontStyle: "italic" } },
          ]);
        }
      }
    }
    tabla(doc, {
      ...estiloTabla,
      startY: y,
      head: [["Documento", "De qué es", "Fecha", "Estado", "Monto neto"]],
      body: filas,
      columnStyles: { 4: DER },
      didParseCell: alinearDerecha([4]),
    });
    y = finTabla(doc, y) + 3;
    if (it.pinturas.length) {
      tabla(doc, {
        ...estiloTabla,
        startY: y,
        head: [["Pintura usada (solo informativa, no suma)", "Unidad", "Cantidad", "Precio por unidad", "Total"]],
        body: it.pinturas.map((p) => [
          textoPdf([p.marca, p.color].filter(Boolean).join(" · ") || "Pintura"),
          textoPdf(p.unidad || "-"),
          p.cantidad.toLocaleString("es-CL"),
          formatoPesos(p.precioUnitario),
          formatoPesos(totalPintura(p)),
        ]),
        columnStyles: { 2: DER, 3: DER, 4: DER },
        didParseCell: alinearDerecha([2, 3, 4]),
      });
      y = finTabla(doc, y) + 3;
    }
    y += 5;
  }

  // Próximas
  y = seccion(doc, "Próximas intervenciones por tipo", y + 2, "Último trabajo terminado (o fecha anotada al evaluar) más la frecuencia.");
  tabla(doc, {
    ...estiloTabla,
    startY: y,
    head: [["Trabajo", "Frecuencia", "Último", "Próxima", "Estado"]],
    body: r.proximas.map((p) => [
      TIPO_DEMO_LABEL[p.tipo],
      p.frecuenciaMeses ? `cada ${p.frecuenciaMeses} meses` : "sin frecuencia",
      p.ultimaFecha ? formatoFecha(p.ultimaFecha) : "-",
      p.proximaFecha ? formatoFecha(p.proximaFecha) : "-",
      textoPdf(textoProxima(p)),
    ]),
    didParseCell: (data: CellHookData) => {
      if (data.section === "body" && data.column.index === 4 && String(data.cell.raw).startsWith("Vencido")) {
        data.cell.styles.textColor = [185, 28, 28];
      }
    },
  });

  pies(doc, `Bodetek · Reporte de fachada ${titulo}`);
  return doc;
}
