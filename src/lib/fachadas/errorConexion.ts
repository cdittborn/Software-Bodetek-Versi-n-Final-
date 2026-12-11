/**
 * Errores de conexión al guardar en Fachadas: cuando el navegador no recibe respuesta del servidor
 * ("TypeError: Failed to fetch" y parecidos). No es un error de datos ni de permisos: la conexión se cortó,
 * así que no se sabe si el cambio alcanzó a guardarse.
 */

export const MENSAJE_SIN_CONEXION =
  "No hubo conexión con el servidor. Puede que no se haya guardado: revisa tu conexión, recarga la página y vuelve a intentar.";

/** Textos que dan los navegadores (Chrome/Edge, Firefox, Safari) y Node cuando falla la conexión. */
const PATRON = /failed to fetch|networkerror|network request failed|load failed|fetch failed|err_network|err_internet_disconnected/i;

export function esErrorDeConexion(error: unknown): boolean {
  if (error == null) return false;
  if (typeof error === "string") return PATRON.test(error);
  if (typeof error === "object") {
    const e = error as { message?: unknown; details?: unknown; name?: unknown };
    return [e.message, e.details].some((t) => typeof t === "string" && PATRON.test(t));
  }
  return false;
}

/** Texto para mostrar al usuario: el de siempre, salvo que sea un corte de conexión. */
export function textoError(error: unknown, porDefecto: string): string {
  if (esErrorDeConexion(error)) return MENSAJE_SIN_CONEXION;
  if (error instanceof Error) return error.message || porDefecto;
  return porDefecto;
}

/**
 * Repite una operación que se puede repetir sin efecto (guardar los mismos valores) si falla la conexión.
 * Si el error es otro (permisos, datos), no reintenta. Supabase no lanza: devuelve { error }.
 */
export async function conReintento<T extends { error: unknown }>(
  operacion: () => PromiseLike<T>,
  { intentos = 3, esperaMs = 800 }: { intentos?: number; esperaMs?: number } = {},
): Promise<T> {
  for (let i = 1; ; i++) {
    let resultado: T;
    try {
      resultado = await operacion();
    } catch (e) {
      // Si la conexión falla antes de llegar a Supabase (por ejemplo, al renovar la sesión), también se reintenta.
      if (i >= intentos || !esErrorDeConexion(e)) throw e;
      await new Promise((r) => setTimeout(r, esperaMs * i));
      continue;
    }
    if (i >= intentos || !esErrorDeConexion(resultado.error)) return resultado;
    await new Promise((r) => setTimeout(r, esperaMs * i));
  }
}
