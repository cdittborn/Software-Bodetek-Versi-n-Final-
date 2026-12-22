/**
 * Nóminas: carpeta de archivos en R2. Sin imports de otros módulos (lo usa el permiso de subida).
 */

export const NOMINAS_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** PDF y fotos de documentos y movimientos: nominas/documentos/… (la base exige esta carpeta). */
export const CARPETA_NOMINAS = "nominas/documentos";

export const esCarpetaNominas = (carpeta: string) => carpeta === CARPETA_NOMINAS;

/** Tipos de archivo que se pueden adjuntar (como en el sistema anterior). */
export const TIPOS_ARCHIVO: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
export const ACEPTA = ".pdf,.jpg,.jpeg,.png,.webp";
export const MAX_MB = 32;
