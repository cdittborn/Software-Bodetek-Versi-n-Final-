/**
 * Jardines y Banderas: direcciones y carpetas de archivos.
 * Sin imports de Fachadas: lo usan la página compartida de subtipos y el permiso de subida.
 */

export const SECCION_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type SeccionRuta = "jardines" | "banderas";

/**
 * Viven fuera del segmento compartido /trabajos/c/…/s/… (como Fachadas y el Pórtico), para que ese
 * segmento no cargue su código. La página compartida redirige aquí.
 */
export function seccionHref(seccion: SeccionRuta, categoriaId: string, subtipoId: string): string {
  return `/trabajos/imagen/${seccion}/${categoriaId}/${subtipoId}`;
}

export function seccionElementoHref(seccion: SeccionRuta, categoriaId: string, subtipoId: string, elementoId: string): string {
  return `${seccionHref(seccion, categoriaId, subtipoId)}/e/${elementoId}`;
}

export function seccionIntervencionHref(
  seccion: SeccionRuta,
  categoriaId: string,
  subtipoId: string,
  intervencionId: string,
): string {
  return `${seccionHref(seccion, categoriaId, subtipoId)}/i/${intervencionId}`;
}

/** Fotos y documentos de un trabajo: jardines/<intervencion_id>/… o banderas/<intervencion_id>/… en R2. */
export function carpetaSeccion(seccion: SeccionRuta, intervencionId: string): string {
  return `${seccion}/${intervencionId}`;
}

/** "jardines/<uuid>" → { seccion, intervencionId }; cualquier otra cosa → null. */
export function intervencionDeCarpetaSeccion(carpeta: string): { seccion: SeccionRuta; intervencionId: string } | null {
  const m = /^(jardines|banderas)\/([^/]+)$/.exec(carpeta);
  if (!m || !SECCION_UUID_RE.test(m[2]!)) return null;
  return { seccion: m[1] as SeccionRuta, intervencionId: m[2]!.toLowerCase() };
}
