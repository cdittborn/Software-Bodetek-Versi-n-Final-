/**
 * Pórtico de entrada: direcciones y carpetas de archivos.
 * Sin imports de Fachadas: lo usan la página compartida de subtipos y el permiso de subida.
 */

export const PORTICO_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * El pórtico vive fuera del segmento compartido /trabajos/c/…/s/… (como Fachadas), para que ese
 * segmento no cargue su código. La página compartida redirige aquí.
 */
export function porticoHref(categoriaId: string, subtipoId: string): string {
  return `/trabajos/portico/${categoriaId}/${subtipoId}`;
}

export function porticoIntervencionHref(categoriaId: string, subtipoId: string, intervencionId: string): string {
  return `${porticoHref(categoriaId, subtipoId)}/i/${intervencionId}`;
}

/** Fotos y documentos de un trabajo: portico/<intervencion_id>/… en R2. */
export function carpetaPortico(intervencionId: string): string {
  return `portico/${intervencionId}`;
}

/** "portico/<uuid>" → uuid; cualquier otra cosa → null. */
export function intervencionDeCarpetaPortico(carpeta: string): string | null {
  const m = /^portico\/([^/]+)$/.exec(carpeta);
  if (!m || !PORTICO_UUID_RE.test(m[1]!)) return null;
  return m[1]!.toLowerCase();
}
