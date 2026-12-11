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
      { titulo: "Fachadas intervenidas", valor: `${ind.fachadasIntervenidas} de ${ind.totalFachadas}`, nota: `${ind.intervenciones} intervenciones terminadas` },
      { titulo: "m² intervenidos", valor: formatoM2(ind.m2Intervenidos) },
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
        { titulo: "Proveedores", valor: formatoPesos(c.proveedores), nota: "Servicio y hojalatería" },
        { titulo: "Materiales", valor: formatoPesos(c.materiales), nota: "Facturas de suministro" },
        ...(c.remuneracion != null
          ? [{ titulo: "Remuneración personal Bodetek", valor: formatoPesos(c.remuneracion), nota: "Horas en fachadas x valor hora" }]
          : []),
      ],
      y,
    );
  }

  if (opciones.plano) {
    y = seccion(doc, "Plano con el estado de cada fachada", y, `Estado al ${formatoFecha(opciones.hoy)}`);
    const w = ancho(doc) - MARGEN * 2;
    const h = Math.min(105, (w * opciones.plano.alto) / opciones.plano.ancho);
    y = asegurar(doc, y, h + 10);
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
          `mano de obra ${formatoPesos(c.manoObra)}, materiales ${formatoPesos(c.materiales)}` +
          (c.hojalateria ? `, hojalatería ${formatoPesos(c.hojalateria)}` : "") +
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
