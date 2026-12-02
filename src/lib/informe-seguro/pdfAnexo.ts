/**
 * PDF "Anexo: daños no considerados en la inspección" (para mandar al liquidador).
 * Se arma en el navegador con los datos de datosAnexo (anexoNoConsiderados.ts); nada se
 * sube ni se guarda. Las fotos se achican igual que en el PDF de recintos.
 */
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import {
  SECCIONES_ANEXO,
  TITULO_ANEXO,
  type DatosAnexo,
  type RecintoAnexo,
  type ZonaAnexo,
} from "@/lib/informe-seguro/anexoNoConsiderados";
import { etiquetaZona, MOTIVO_RECINTO_LABEL } from "@/lib/informe-seguro/marcasLiquidador";
import {
  AMBAR_BORDE,
  AMBAR_FONDO,
  AMBAR_TEXTO,
  ANTES_COLOR,
  DESPUES_COLOR,
  GRIS,
  MARGEN,
  NEGRO,
  NOTA_VIDEO,
  ROJO,
  achicar,
  archivo,
  cajaAmbar,
  fecha,
  type ArchivoPdf,
  type ImagenLista,
  type Progreso,
} from "@/lib/informe-seguro/pdfRecintos";

type Doc = jsPDF & { lastAutoTable?: { finalY?: number } };

export type InfoAnexo = {
  nombreEvento: string;
  fechaEvento: string | null;
  fechaEmision: string | null;
};

const ALTO_FOTO = 62;

function encabezado(doc: jsPDF, titulo: string): number {
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(...ROJO);
  doc.rect(0, 0, w, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(...NEGRO);
  doc.text(titulo, MARGEN, 17);
  return 25;
}

function portada(doc: jsPDF, d: DatosAnexo, info: InfoAnexo) {
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(...ROJO);
  doc.rect(0, 0, w, 4, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...ROJO);
  doc.text("BODETEK", MARGEN, 40);
  doc.setFontSize(22);
  doc.setTextColor(...NEGRO);
  const titulo = doc.splitTextToSize(TITULO_ANEXO, w - MARGEN * 2) as string[];
  doc.text(titulo, MARGEN, 54);
  let y = 54 + titulo.length * 9 + 4;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(14);
  doc.text(doc.splitTextToSize(info.nombreEvento, w - MARGEN * 2), MARGEN, y);
  y += 14;
  for (const [k, v] of [
    ["Fecha del evento", fecha(info.fechaEvento)],
    ["Fecha de emisión", fecha(info.fechaEmision)],
  ] as const) {
    doc.setFontSize(9);
    doc.setTextColor(...GRIS);
    doc.text(k.toUpperCase(), MARGEN, y);
    doc.setFontSize(12);
    doc.setTextColor(...NEGRO);
    doc.text(v, MARGEN, y + 6);
    y += 16;
  }
  doc.setFontSize(10.5);
  doc.setTextColor(...NEGRO);
  const intro = doc.splitTextToSize(
    "Daños levantados por Bodetek que no aparecen en el anexo de inspección del liquidador. Cada punto incluye lo que se levantó y fotos del daño (antes) y, cuando hay, de la reparación (después).",
    w - MARGEN * 2,
  ) as string[];
  doc.text(intro, MARGEN, y + 2);
  y += intro.length * 5 + 10;

  // Resumen en números.
  const cajas: [number, string][] = [
    [d.resumen.noLevantados, "Recintos no levantados"],
    [d.resumen.soloFotos, "Recintos inspeccionados solo con fotos"],
    [d.resumen.zonasNoAnotadas, "Zonas no anotadas en recintos inspeccionados"],
  ];
  const ancho = (w - MARGEN * 2 - 8) / 3;
  cajas.forEach(([n, texto], i) => {
    const x = MARGEN + i * (ancho + 4);
    doc.setFillColor(...AMBAR_FONDO);
    doc.setDrawColor(...AMBAR_BORDE);
    doc.setLineWidth(0.6);
    doc.roundedRect(x, y, ancho, 34, 2, 2, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(24);
    doc.setTextColor(...AMBAR_TEXTO);
    doc.text(String(n), x + 5, y + 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(doc.splitTextToSize(texto, ancho - 10), x + 5, y + 22);
  });
  doc.setLineWidth(0.2);
}

/** Foto de ANTES y, al lado, la de DESPUÉS (si hay). Devuelve la nueva y. */
async function parDeFotos(
  doc: jsPDF,
  z: ZonaAnexo,
  y: number,
  urls: Record<string, string>,
  imagen: (a: ArchivoPdf) => Promise<ImagenLista | null>,
): Promise<number> {
  const w = doc.internal.pageSize.getWidth();
  const col = (w - MARGEN * 2 - 6) / 2;
  const fotos: [string, [number, number, number], ArchivoPdf | null][] = [
    ["ANTES (daño)", ANTES_COLOR, z.antes ? archivo(z.antes, urls) : null],
    ["DESPUÉS (reparación)", DESPUES_COLOR, z.despues ? archivo(z.despues, urls) : null],
  ];
  if (!fotos.some(([, , a]) => a)) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(...GRIS);
    doc.text("Sin fotos elegidas para el informe en esta zona.", MARGEN, y + 3);
    return y + 8;
  }
  for (let i = 0; i < fotos.length; i++) {
    const [etiqueta, color, a] = fotos[i]!;
    if (!a) continue;
    const x = MARGEN + i * (col + 6);
    doc.setFillColor(...color);
    doc.roundedRect(x, y, 38, 6, 1, 1, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text(etiqueta, x + 2, y + 4.2);
    const cy = y + 8;
    doc.setFillColor(235, 235, 232);
    doc.rect(x, cy, col, ALTO_FOTO, "F");
    const img = await imagen(a);
    if (img) {
      const escala = Math.min(col / img.ancho, ALTO_FOTO / img.alto);
      const iw = img.ancho * escala;
      const ih = img.alto * escala;
      doc.addImage(img.dataUrl, "JPEG", x + (col - iw) / 2, cy + (ALTO_FOTO - ih) / 2, iw, ih, undefined, "FAST");
    }
    if (a.video) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...ROJO);
      doc.text(NOTA_VIDEO, x, cy + ALTO_FOTO + 4);
    }
  }
  return y + 8 + ALTO_FOTO + 8;
}

function etiquetaAmbar(doc: jsPDF, texto: string, x: number, y: number) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  const ancho = doc.getTextWidth(texto) + 4;
  doc.setFillColor(...AMBAR_FONDO);
  doc.setDrawColor(...AMBAR_BORDE);
  doc.roundedRect(x, y - 3.8, ancho, 5, 1, 1, "FD");
  doc.setTextColor(...AMBAR_TEXTO);
  doc.text(texto, x + 2, y);
}

/** Una zona: nombre con su etiqueta, texto y fotos. Pasa de página si no cabe. */
async function zonaConFotos(
  doc: jsPDF,
  z: ZonaAnexo,
  y: number,
  titulo: string,
  conRecinto: boolean,
  urls: Record<string, string>,
  imagen: (a: ArchivoPdf) => Promise<ImagenLista | null>,
): Promise<number> {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const lineas = (z.texto ? doc.splitTextToSize(z.texto, w - MARGEN * 2) : []) as string[];
  const alto = 7 + lineas.length * 4.6 + (z.antes || z.despues ? 8 + ALTO_FOTO + 8 : 8);
  if (y + alto > h - 16) {
    doc.addPage();
    y = encabezado(doc, `${titulo} (continúa)`);
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...NEGRO);
  const nombre = conRecinto ? `${z.recinto} · ${z.zonaLabel}` : z.zonaLabel;
  doc.text(nombre, MARGEN, y);
  etiquetaAmbar(doc, etiquetaZona(z.zona), MARGEN + doc.getTextWidth(nombre) + 3, y);
  y += 6;
  if (lineas.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...NEGRO);
    doc.text(lineas, MARGEN, y);
    y += lineas.length * 4.6 + 2;
  }
  return parDeFotos(doc, z, y, urls, imagen);
}

async function seccionRecintos(
  doc: jsPDF,
  titulo: string,
  motivo: string,
  recintos: RecintoAnexo[],
  urls: Record<string, string>,
  imagen: (a: ArchivoPdf) => Promise<ImagenLista | null>,
) {
  if (recintos.length === 0) return;
  doc.addPage();
  let y = encabezado(doc, titulo);
  const h = doc.internal.pageSize.getHeight();
  for (const r of recintos) {
    if (y + 30 > h - 16) {
      doc.addPage();
      y = encabezado(doc, `${titulo} (continúa)`);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...NEGRO);
    doc.text(r.titulo, MARGEN, y + 2);
    y = cajaAmbar(doc, [motivo], y + 5);
    if (r.zonas.length === 0) {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(9.5);
      doc.setTextColor(...GRIS);
      doc.text("Sin zonas pasadas al informe.", MARGEN, y + 2);
      y += 10;
      continue;
    }
    for (const z of r.zonas) y = await zonaConFotos(doc, z, y, titulo, false, urls, imagen);
    y += 4;
  }
}

export async function crearPdfAnexo(
  d: DatosAnexo,
  info: InfoAnexo,
  urls: Record<string, string>,
  opciones: { onProgreso?: (p: Progreso) => void } = {},
): Promise<jsPDF> {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true }) as Doc;
  doc.setProperties({ title: `${TITULO_ANEXO} · ${info.nombreEvento}`, creator: "Bodetek" });

  const todas = [...d.noLevantados, ...d.soloFotos].flatMap((r) => r.zonas).concat(d.zonas)
    .flatMap((z) => [z.antes, z.despues])
    .filter((m): m is NonNullable<typeof m> => m != null)
    .map((m) => archivo(m, urls))
    .filter((a) => a.url);
  const total = new Set(todas.map((a) => a.url)).size;
  let hechas = 0;
  const cache = new Map<string, Promise<ImagenLista | null>>();
  const imagen = (a: ArchivoPdf) => {
    if (!a.url) return Promise.resolve(null);
    if (!cache.has(a.url)) {
      cache.set(
        a.url,
        achicar(a.url).then((r) => {
          hechas += 1;
          opciones.onProgreso?.({ hechas, total });
          return r;
        }),
      );
    }
    return cache.get(a.url)!;
  };
  opciones.onProgreso?.({ hechas: 0, total });

  portada(doc, d, info);
  await seccionRecintos(doc, SECCIONES_ANEXO.noLevantados, MOTIVO_RECINTO_LABEL.no_levantado, d.noLevantados, urls, imagen);
  await seccionRecintos(doc, SECCIONES_ANEXO.soloFotos, MOTIVO_RECINTO_LABEL.solo_fotos, d.soloFotos, urls, imagen);

  if (d.zonas.length > 0) {
    doc.addPage();
    const y = encabezado(doc, SECCIONES_ANEXO.zonas);
    autoTable(doc, {
      startY: y,
      margin: { left: MARGEN, right: MARGEN },
      head: [["Recinto", "Zona", "Descripción"]],
      body: d.zonas.map((z) => [z.recinto, z.zonaLabel, z.texto]),
      styles: { font: "helvetica", fontSize: 9, cellPadding: 2.2, textColor: NEGRO, valign: "top" },
      headStyles: { fillColor: AMBAR_TEXTO, textColor: [255, 255, 255], fontStyle: "bold" },
      alternateRowStyles: { fillColor: [250, 250, 248] },
      columnStyles: { 0: { cellWidth: 46 }, 1: { cellWidth: 28 } },
    });
    let yFotos = (doc.lastAutoTable?.finalY ?? y) + 10;
    const h = doc.internal.pageSize.getHeight();
    if (yFotos + 20 > h - 16) {
      doc.addPage();
      yFotos = encabezado(doc, `${SECCIONES_ANEXO.zonas} (continúa)`);
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(...NEGRO);
      doc.text("Fotos por zona", MARGEN, yFotos);
      yFotos += 8;
    }
    for (const z of d.zonas) yFotos = await zonaConFotos(doc, z, yFotos, SECCIONES_ANEXO.zonas, true, urls, imagen);
  }

  // Pies con el total de páginas.
  const totalPaginas = doc.getNumberOfPages();
  for (let p = 1; p <= totalPaginas; p++) {
    doc.setPage(p);
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();
    doc.setDrawColor(228, 228, 231);
    doc.line(MARGEN, h - 11, w - MARGEN, h - 11);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...GRIS);
    doc.text(`Bodetek · ${info.nombreEvento} · ${TITULO_ANEXO}`, MARGEN, h - 7);
    doc.text(`Página ${p} de ${totalPaginas}`, w - MARGEN, h - 7, { align: "right" });
  }
  return doc;
}
