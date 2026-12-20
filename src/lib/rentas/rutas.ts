/**
 * Rentas: carpetas de archivos en R2. Sin imports de otros módulos (lo usa el permiso de subida).
 */

export const RENTAS_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Documentos de un contrato: rentas/<contrato_id>/… en R2 (la base exige esta carpeta). */
export function carpetaRentas(contratoId: string): string {
  return `rentas/${contratoId}`;
}

/** "rentas/<uuid>" → uuid; cualquier otra cosa → null. */
export function contratoDeCarpetaRentas(carpeta: string): string | null {
  const m = /^rentas\/([^/]+)$/.exec(carpeta);
  if (!m || !RENTAS_UUID_RE.test(m[1]!)) return null;
  return m[1]!.toLowerCase();
}

/** Mensaje cuando la persona no tiene acceso o falta el SQL. */
export const MENSAJE_FALTA_SQL_RENTAS = "Falta aplicar en la base el SQL de Rentas.";
