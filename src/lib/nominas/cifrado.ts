/**
 * Nóminas: cifra el número de cuenta bancaria (solo en el servidor). La clave está en Vercel
 * (NOMINAS_CLAVE_CUENTAS, un texto largo al azar), nunca en la base: aunque alguien leyera la base, no vería
 * los números. Si se pierde la clave, los números guardados no se pueden leer (habría que escribirlos de nuevo).
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const PREFIJO = "v1:";

export const MENSAJE_FALTA_CLAVE =
  "Falta configurar en Vercel la clave para cifrar las cuentas bancarias (NOMINAS_CLAVE_CUENTAS).";

function clave(secreto = process.env.NOMINAS_CLAVE_CUENTAS): Buffer | null {
  const s = (secreto ?? "").trim();
  if (s.length < 16) return null;
  return createHash("sha256").update(s, "utf8").digest();
}

export const claveConfigurada = (secreto?: string) => clave(secreto) !== null;

export function cifrar(texto: string, secreto?: string): string {
  const k = clave(secreto);
  if (!k) throw new Error(MENSAJE_FALTA_CLAVE);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const ct = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return PREFIJO + Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}

/** null si está vacío o no se puede leer (clave distinta o dato dañado). */
export function descifrar(guardado: string, secreto?: string): string | null {
  if (!guardado) return "";
  if (!guardado.startsWith(PREFIJO)) return null;
  const k = clave(secreto);
  if (!k) return null;
  try {
    const b = Buffer.from(guardado.slice(PREFIJO.length), "base64");
    const d = createDecipheriv("aes-256-gcm", k, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Últimos 4 caracteres del número (lo único que ven Pablo y Constanza). */
export const ultimosDigitos = (numero: string) => numero.replace(/[^0-9A-Za-z]/g, "").slice(-4);
