/**
 * PDF del informe para el seguro, "Recintos" (lo que ve el liquidador):
 * portada (nombre del evento y fechas) y un recinto por página con zonas dañadas,
 * "Qué pasó" y las fotos de ANTES y DESPUÉS elegidas. Solo recintos validados.
 *
 * Las fotos se achican en el navegador (lado mayor 1000 px, JPEG 60 %) para que el PDF se
 * pueda mandar por correo. Los videos van como imagen con la nota "Video: ver en el link del informe".
 * Se genera en el navegador: nada se sube ni se guarda.
 */
import { jsPDF } from "jspdf";
import { TIPO_PROBLEMA_LABEL } from "@/lib/filtracion/problemas";
import type { FuenteMedia, FuenteProyecto, MomentoMedia } from "@/lib/informe-seguro/fuente";
import type { BorradorInforme } from "@/lib/informe-seguro/snapshot";
import { armarVistaLiquidador, seccionDe } from "@/lib/informe-seguro/vista";
import {
  etiquetaRecinto,
  etiquetaZona,
  marcasConfirmadas,
  puntosFaltantes,
  textoAviso,
  type MarcaLiquidador,
} from "@/lib/informe-seguro/marcasLiquidador";

export const NOTA_VIDEO = "Video: ver en el link del informe";

export type ArchivoPdf = {
  id: string;
  /** Imagen a usar (miniatura si hay; si no, el archivo). null = sin imagen. */
  url: string | null;
  video: boolean;
  nombre: string;
};

export type RecintoPdf = {
  titulo: string;
  codigo: string;
  zonas: string[];
  /** `faltante`: etiqueta ámbar de la zona ("Techumbre no incluida en su inspección"), si está marcada. */
  textos: { zona: string; texto: string; faltante?: string | null }[];
  /** Etiqueta ámbar "No incluido en su inspección · …" (null si no tiene marcas). */
  faltante?: string | null;
  antes: ArchivoPdf[];
  despues: ArchivoPdf[];
};

export type DatosPdfRecintos = {
  nombreEvento: string;
  fechaEvento: string | null;
  fechaEmision: string | null;
  datosExtra: [string, string][];
  recintos: RecintoPdf[];
  /** Aviso de la portada con los puntos no incluidos en su inspección (null si no hay). */
  avisoFaltantes?: { texto: string; recintos: string[] } | null;
};

export function fecha(iso: string | null): string {
  if (!iso) return "Sin fecha";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return a && m && d ? `${d}-${m}-${a}` : iso;
}

export function archivo(m: FuenteMedia, urls: Record<string, string>): ArchivoPdf {
  const video = m.tipoArchivo === "video";
  // Para fotos se prefiere la miniatura (más liviana); para videos solo sirve la miniatura.
  const url = (m.thumbnailKey ? urls[m.thumbnailKey] : undefined) ?? (video ? undefined : urls[m.key]) ?? null;
  return { id: m.id, url, video, nombre: m.nombre?.trim() || (video ? "Video" : "Foto") };
}

/** Lo que va en el PDF: lo mismo que ve el liquidador (recintos validados, textos y archivos elegidos). */
export function datosPdfRecintos(
  fuente: FuenteProyecto[],
  borrador: BorradorInforme,
  urls: Record<string, string>,
  marcas: MarcaLiquidador[] | null = null,
): DatosPdfRecintos {
  const vista = armarVistaLiquidador(fuente, borrador);
  // Igual que la pantalla del liquidador: solo marcas confirmadas y zonas que él ve.
  const confirmadas = marcasConfirmadas(marcas ?? []);
  const puntos = puntosFaltantes(vista.fuente, vista.borrador, confirmadas).filter((p) => p.visible);
  const marcadas = new Set(puntos.map((p) => `${p.trabajoId}:${p.zona}`));
  const faltanteDe = (trabajoId: string) =>
    etiquetaRecinto(confirmadas, trabajoId, puntos.filter((p) => p.trabajoId === trabajoId).length);
  const textos = new Map(vista.borrador.subproyectos.map((s) => [`${s.trabajoId}:${s.tipo}`, s.descripcionSeguro]));
  const enc = borrador.encabezado;
  const extra: [string, string][] = [
    ["Dirección", enc.direccionCentro],
    ["N° de siniestro", enc.numeroSiniestro ?? ""],
    ["N° de póliza", enc.numeroPoliza ?? ""],
    ["Contacto Bodetek", enc.contactoBodetek],
  ];
  return {
    nombreEvento: enc.nombreEvento,
    fechaEvento: enc.fechaEvento,
    fechaEmision: enc.fechaEmision,
    datosExtra: extra.filter(([, v]) => v.trim()),
    avisoFaltantes:
      puntos.length > 0
        ? {
            texto: textoAviso(puntos.length),
            recintos: vista.fuente
              .filter((p) => faltanteDe(p.trabajoId))
              .map((p) => {
                const n = puntos.filter((x) => x.trabajoId === p.trabajoId).length;
                return `${p.recintoCodigo} · ${p.arrendatario}${n > 0 ? ` (${n})` : ""}`;
              }),
          }
        : null,
    recintos: vista.fuente.map((p) => {
      const seccion = (s: MomentoMedia) =>
        p.media.filter((m) => seccionDe(vista.borrador, m) === s).map((m) => archivo(m, urls));
      return {
        titulo: `${p.recintoCodigo} · ${p.arrendatario}`,
        codigo: p.codigo,
        zonas: p.subproyectos.map((s) => TIPO_PROBLEMA_LABEL[s.tipo]),
        textos: p.subproyectos
          .map((s) => ({
            zona: TIPO_PROBLEMA_LABEL[s.tipo],
            texto: (textos.get(`${p.trabajoId}:${s.tipo}`) ?? "").trim(),
            faltante: marcadas.has(`${p.trabajoId}:${s.tipo}`) ? etiquetaZona(s.tipo) : null,
          }))
          .filter((t) => t.texto),
        faltante: faltanteDe(p.trabajoId),
        antes: seccion("antes"),
        despues: seccion("despues"),
      };
    }),
  };
}

// ---------------------------------------------------------------------------
// Imágenes: se cargan y se achican en el navegador
// ---------------------------------------------------------------------------

const LADO_MAX = 1000;
const CALIDAD = 0.6;

export type ImagenLista = { dataUrl: string; ancho: number; alto: number };

function cargar(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo cargar la imagen"));
    img.src = url;
  });
}

export async function achicar(url: string): Promise<ImagenLista | null> {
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
    return { dataUrl: canvas.toDataURL("image/jpeg", CALIDAD), ancho, alto };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------

export const MARGEN = 14;
export const ROJO: [number, number, number] = [200, 16, 46];
export const NEGRO: [number, number, number] = [24, 24, 27];
export const GRIS: [number, number, number] = [113, 113, 122];
export const ANTES_COLOR: [number, number, number] = [138, 75, 0];
export const DESPUES_COLOR: [number, number, number] = [11, 94, 62];
export const AMBAR_FONDO: [number, number, number] = [253, 241, 216];
export const AMBAR_BORDE: [number, number, number] = [232, 176, 75];
export const AMBAR_TEXTO: [number, number, number] = [122, 67, 0];

/** Recuadro ámbar con texto (marcas "No incluido en su inspección"). Devuelve la nueva y. */
export function cajaAmbar(doc: jsPDF, lineas: string[], y: number, negrita = true): number {
  const w = doc.internal.pageSize.getWidth();
  doc.setFont("helvetica", negrita ? "bold" : "normal");
  doc.setFontSize(10);
  const partes = lineas.flatMap((l) => doc.splitTextToSize(l, w - MARGEN * 2 - 8) as string[]);
  const alto = partes.length * 4.8 + 5;
  doc.setFillColor(...AMBAR_FONDO);
  doc.setDrawColor(...AMBAR_BORDE);
  doc.setLineWidth(0.6);
  doc.roundedRect(MARGEN, y, w - MARGEN * 2, alto, 1.5, 1.5, "FD");
  doc.setTextColor(...AMBAR_TEXTO);
  doc.text(partes, MARGEN + 4, y + 6);
  doc.setLineWidth(0.2);
  return y + alto + 4;
}

export type Progreso = { hechas: number; total: number };

function portada(doc: jsPDF, d: DatosPdfRecintos) {
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(...ROJO);
  doc.rect(0, 0, w, 4, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...ROJO);
  doc.text("BODETEK", MARGEN, 40);
  doc.setFontSize(26);
  doc.setTextColor(...NEGRO);
  doc.text("Informe para el seguro", MARGEN, 55);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(16);
  doc.text(doc.splitTextToSize(d.nombreEvento, w - MARGEN * 2), MARGEN, 67);

  const filas: [string, string][] = [
    ["Fecha del evento", fecha(d.fechaEvento)],
    ["Fecha de emisión", fecha(d.fechaEmision)],
    ["Recintos en el informe", String(d.recintos.length)],
    ...d.datosExtra,
  ];
  let y = 90;
  for (const [k, v] of filas) {
    doc.setFontSize(9);
    doc.setTextColor(...GRIS);
    doc.text(k.toUpperCase(), MARGEN, y);
    doc.setFontSize(12);
    doc.setTextColor(...NEGRO);
    doc.text(doc.splitTextToSize(v, w - MARGEN * 2), MARGEN, y + 6);
    y += 16;
  }
  if (d.avisoFaltantes) {
    y = cajaAmbar(doc, [d.avisoFaltantes.texto], y + 2);
    y = cajaAmbar(
      doc,
      ["Recintos con puntos no incluidos en su inspección:", d.avisoFaltantes.recintos.join(" · ")],
      y,
      false,
    );
  }
}

/** Título del recinto; `continua` en las páginas siguientes del mismo recinto. */
function tituloRecinto(doc: jsPDF, r: RecintoPdf, continua: boolean): number {
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(...ROJO);
  doc.rect(0, 0, w, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...NEGRO);
  doc.text(`${r.titulo}${continua ? " (continúa)" : ""}`, MARGEN, 18);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...GRIS);
  doc.text(r.codigo, MARGEN, 24);
  return 30;
}

async function dibujarSeccion(
  doc: jsPDF,
  r: RecintoPdf,
  titulo: "ANTES" | "DESPUÉS",
  archivos: ArchivoPdf[],
  yInicial: number,
  imagen: (a: ArchivoPdf) => Promise<ImagenLista | null>,
): Promise<number> {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const color = titulo === "ANTES" ? ANTES_COLOR : DESPUES_COLOR;
  const col = (w - MARGEN * 2 - 6) / 2;
  const celda = col * 0.75;
  const nota = 6;
  let y = yInicial;

  if (y + 12 > h - 18) {
    doc.addPage();
    y = tituloRecinto(doc, r, true);
  }
  doc.setFillColor(...color);
  doc.roundedRect(MARGEN, y, 24, 7, 1.2, 1.2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text(titulo, MARGEN + 12, y + 4.8, { align: "center" });
  y += 11;

  if (archivos.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...GRIS);
    doc.text("Sin fotos elegidas para el informe.", MARGEN, y + 2);
    return y + 9;
  }

  for (let i = 0; i < archivos.length; i += 2) {
    if (y + celda + nota > h - 16) {
      doc.addPage();
      y = tituloRecinto(doc, r, true);
    }
    for (let j = 0; j < 2 && i + j < archivos.length; j++) {
      const a = archivos[i + j]!;
      const x = MARGEN + j * (col + 6);
      const img = await imagen(a);
      doc.setFillColor(235, 235, 232);
      doc.rect(x, y, col, celda, "F");
      if (img) {
        const escala = Math.min(col / img.ancho, celda / img.alto);
        const iw = img.ancho * escala;
        const ih = img.alto * escala;
        doc.addImage(img.dataUrl, "JPEG", x + (col - iw) / 2, y + (celda - ih) / 2, iw, ih, undefined, "FAST");
      }
      doc.setFont("helvetica", a.video ? "bold" : "normal");
      doc.setFontSize(8);
      doc.setTextColor(...(a.video ? ROJO : GRIS));
      const pie = a.video ? NOTA_VIDEO : a.nombre;
      doc.text(doc.splitTextToSize(pie, col)[0] ?? "", x, y + celda + 4);
    }
    y += celda + nota + 3;
  }
  return y;
}

function pies(doc: jsPDF, d: DatosPdfRecintos) {
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();
    doc.setDrawColor(228, 228, 231);
    doc.line(MARGEN, h - 11, w - MARGEN, h - 11);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...GRIS);
    doc.text(`Bodetek · ${d.nombreEvento} · Informe para el seguro`, MARGEN, h - 7);
    doc.text(`Página ${p} de ${total}`, w - MARGEN, h - 7, { align: "right" });
  }
}

/**
 * Arma el PDF de recintos. `alFinal` agrega más páginas antes de los pies (los gastos en el
 * informe completo). Devuelve el documento listo para descargar.
 */
export async function crearPdfRecintos(
  d: DatosPdfRecintos,
  opciones: { onProgreso?: (p: Progreso) => void; alFinal?: (doc: jsPDF) => void } = {},
): Promise<jsPDF> {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  doc.setProperties({ title: `Informe para el seguro · ${d.nombreEvento}`, creator: "Bodetek" });

  const todas = d.recintos.flatMap((r) => [...r.antes, ...r.despues]).filter((a) => a.url);
  const total = todas.length;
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

  portada(doc, d);
  const w = doc.internal.pageSize.getWidth();
  for (const r of d.recintos) {
    doc.addPage();
    let y = tituloRecinto(doc, r, false);
    if (r.faltante) y = cajaAmbar(doc, [r.faltante], y - 1);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...NEGRO);
    doc.text("Zonas dañadas: ", MARGEN, y);
    doc.setFont("helvetica", "normal");
    doc.text(r.zonas.join(", ") || "—", MARGEN + doc.getTextWidth("Zonas dañadas: "), y);
    y += 8;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Qué pasó", MARGEN, y);
    y += 6;
    for (const t of r.textos) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(...NEGRO);
      doc.text(t.zona, MARGEN, y);
      if (t.faltante) {
        const x = MARGEN + doc.getTextWidth(t.zona) + 3;
        doc.setFontSize(8.5);
        const etiqueta = t.faltante;
        const ancho = doc.getTextWidth(etiqueta) + 4;
        doc.setFillColor(...AMBAR_FONDO);
        doc.setDrawColor(...AMBAR_BORDE);
        doc.roundedRect(x, y - 3.8, ancho, 5, 1, 1, "FD");
        doc.setTextColor(...AMBAR_TEXTO);
        doc.text(etiqueta, x + 2, y);
        doc.setTextColor(...NEGRO);
      }
      y += 5;
      doc.setFont("helvetica", "normal");
      const lineas = doc.splitTextToSize(t.texto, w - MARGEN * 2) as string[];
      doc.text(lineas, MARGEN, y);
      y += lineas.length * 4.6 + 3;
    }
    y += 2;
    y = await dibujarSeccion(doc, r, "ANTES", r.antes, y, imagen);
    y = await dibujarSeccion(doc, r, "DESPUÉS", r.despues, y + 2, imagen);
  }

  opciones.alFinal?.(doc);
  // Pies con el total de páginas (en el informe completo, también en las de gastos).
  pies(doc, d);
  return doc;
}

export function nombreArchivoPdfRecintos(nombreEvento: string, completo: boolean): string {
  const base = nombreEvento
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `informe-seguro-${base || "evento"}${completo ? "-completo" : ""}.pdf`;
}
