/**
 * Lectura de una factura en PDF desde el navegador (sin IA, sin subir el archivo):
 * se extrae el texto con pdf.js y se buscan los datos con leerDocumento.ts.
 */
import { lecturaUtil, leerFactura, type DatosDocumento } from "@/lib/contingencias/leerDocumento";

export function esPdf(file: File): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

export async function textoDelPdf(file: File): Promise<string[]> {
  try {
    const { lineasDePdf } = await import("@/lib/contingencias/textoPdf");
    return await lineasDePdf(file);
  } catch {
    // PDF protegido, dañado o sin texto: se trata como no legible.
    return [];
  }
}

/** Datos de la factura, o null si el PDF no se pudo leer (escaneo, foto, protegido). */
export async function leerFacturaDePdf(file: File): Promise<DatosDocumento | null> {
  const d = leerFactura(await textoDelPdf(file));
  return lecturaUtil(d) ? d : null;
}
