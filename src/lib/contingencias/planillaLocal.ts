/**
 * Planilla real de gastos del temporal de agosto 2026, guardada SOLO en este
 * computador (carpeta data/, excluida de git). La usan la demo /dev/contingencias
 * y la vista de prueba del evento real (?vista=pestanas), ambas solo con `npm run dev`.
 * En la versión publicada el archivo no existe y no se lee nada.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  contingenciaDesdeExcel,
  type ContingenciaDesdeExcel,
  type Correccion,
} from "@/lib/contingencias/excelGastos";
import type { Contingencia } from "@/lib/contingencias/gastos";

const EXCEL_LOCAL = path.join("data", "DAÑOS LLUVIAS AGOSTO 2026_COTIZACIONES Y FACTURAS.xlsx");
/** Correcciones confirmadas a la planilla (también solo local). */
const CORRECCIONES_LOCAL = path.join("data", "correcciones-temporal-ago-2026.json");

export const ID_PLANILLA = "excel-temporal-ago-2026";
/** Evento real al que corresponde la planilla: "Temporal 16 ago 2026". */
export const EVENTO_PLANILLA_ID = "703356ea-67df-4490-9f92-bb88886973e4";

type Datos = Pick<Contingencia, "subtipoId" | "subcategoria" | "evento">;

async function leerCorrecciones(): Promise<{ correcciones: Correccion[]; error: string | null }> {
  let texto: string;
  try {
    texto = await readFile(path.join(process.cwd(), CORRECCIONES_LOCAL), "utf8");
  } catch {
    return { correcciones: [], error: null };
  }
  try {
    const json = JSON.parse(texto) as { correcciones?: Correccion[] };
    return { correcciones: Array.isArray(json.correcciones) ? json.correcciones : [], error: null };
  } catch {
    return { correcciones: [], error: "El archivo de correcciones no es un JSON válido; se muestra la planilla sin corregir." };
  }
}

/**
 * Lee la planilla corregida y, aparte, la misma sin corregir.
 * Sin archivo: todo null y sin error (la planilla solo está en este computador).
 */
export async function leerPlanillaLocal(datos: Datos): Promise<{
  excel: ContingenciaDesdeExcel | null;
  excelOriginal: ContingenciaDesdeExcel | null;
  error: string | null;
}> {
  if (process.env.NODE_ENV === "production") return { excel: null, excelOriginal: null, error: null };
  let buf: Buffer;
  try {
    buf = await readFile(path.join(process.cwd(), EXCEL_LOCAL));
  } catch {
    return { excel: null, excelOriginal: null, error: null };
  }
  const { correcciones, error: errorCorrecciones } = await leerCorrecciones();
  try {
    const excel = contingenciaDesdeExcel(
      buf,
      {
        id: ID_PLANILLA,
        nombre: "",
        ...datos,
        fechaInicio: "2026-08-16",
        fechaFin: null,
        descripcion:
          "Datos leídos directamente de la planilla de gastos, con las correcciones confirmadas aplicadas. La planilla está solo en este computador y no se guarda en la base de datos.",
      },
      correcciones,
    );
    if (errorCorrecciones) excel.avisosCorrecciones.unshift(errorCorrecciones);
    // La misma planilla sin ninguna corrección, para comparar qué detectan las alertas.
    const excelOriginal = contingenciaDesdeExcel(buf, {
      id: `${ID_PLANILLA}-original`,
      nombre: "",
      ...datos,
      evento: null,
      fechaInicio: "2026-08-16",
      fechaFin: null,
      descripcion:
        "Solo para la demo: la misma planilla tal como viene, sin aplicar ninguna corrección, para ver qué errores detectan solas las alertas. No es una contingencia real.",
    });
    return { excel, excelOriginal, error: null };
  } catch (e) {
    return { excel: null, excelOriginal: null, error: e instanceof Error ? e.message : "No se pudo leer el Excel." };
  }
}
