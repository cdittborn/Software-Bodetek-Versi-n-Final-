/**
 * Lista inicial de marcas "No incluido en su inspección" del temporal de agosto 2026
 * (cruce del anexo del liquidador con nuestro levantamiento), guardada SOLO en este
 * computador: data/marcas-liquidador-ago-2026.json (excluido de git).
 * La usa la vista de prueba con datos reales (solo `npm run dev`). En la versión
 * publicada el archivo no existe y no se lee nada.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { MarcaInicial } from "@/lib/informe-seguro/marcasLiquidador";

const ARCHIVO = path.join("data", "marcas-liquidador-ago-2026.json");

export async function leerMarcasLocales(
  eventoId: string,
): Promise<{ marcas: MarcaInicial[] | null; error: string | null }> {
  if (process.env.NODE_ENV === "production") return { marcas: null, error: null };
  let texto: string;
  try {
    texto = await readFile(path.join(process.cwd(), ARCHIVO), "utf8");
  } catch {
    return { marcas: null, error: null };
  }
  try {
    const json = JSON.parse(texto) as { evento?: string; marcas?: MarcaInicial[] };
    if (json.evento !== eventoId || !Array.isArray(json.marcas)) return { marcas: null, error: null };
    return { marcas: json.marcas, error: null };
  } catch {
    return { marcas: null, error: "El archivo de marcas no es un JSON válido." };
  }
}
