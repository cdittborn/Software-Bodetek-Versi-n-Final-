import { readFile } from "node:fs/promises";
import path from "node:path";
import { notFound } from "next/navigation";
import { DemoContingencias, type VistaDemo } from "@/app/dev/contingencias/DemoContingencias";
import {
  contingenciaDesdeExcel,
  type ContingenciaDesdeExcel,
  type Correccion,
} from "@/lib/contingencias/excelGastos";
import { EVENTO_DEMO, SUB_LLUVIAS } from "@/app/dev/contingencias/datos";

type PageProps = {
  params: Promise<{ vista?: string[] }>;
};

/**
 * Planilla real del temporal, guardada SOLO en el computador local
 * (está excluida de git). Si no existe, la demo usa datos inventados.
 */
const EXCEL_LOCAL = path.join("data", "DAÑOS LLUVIAS AGOSTO 2026_COTIZACIONES Y FACTURAS.xlsx");
/** Correcciones confirmadas a la planilla (también solo local). */
const CORRECCIONES_LOCAL = path.join("data", "correcciones-temporal-ago-2026.json");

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
const ID_EXCEL = "excel-temporal-ago-2026";

async function leerExcelLocal(): Promise<{
  excel: ContingenciaDesdeExcel | null;
  excelOriginal: ContingenciaDesdeExcel | null;
  error: string | null;
}> {
  let buf: Buffer;
  try {
    buf = await readFile(path.join(process.cwd(), EXCEL_LOCAL));
  } catch {
    return { excel: null, excelOriginal: null, error: null };
  }
  const { correcciones, error: errorCorrecciones } = await leerCorrecciones();
  try {
    const excel = contingenciaDesdeExcel(buf, {
      id: ID_EXCEL,
      nombre: "",
      subtipoId: SUB_LLUVIAS.id,
      subcategoria: SUB_LLUVIAS.nombre,
      evento: EVENTO_DEMO,
      fechaInicio: "2026-08-16",
      fechaFin: null,
      descripcion:
        "Datos leídos directamente de la planilla de gastos, con las correcciones confirmadas aplicadas. La planilla está solo en este computador y no se guarda en la base de datos.",
    }, correcciones);
    if (errorCorrecciones) excel.avisosCorrecciones.unshift(errorCorrecciones);
    // La misma planilla sin ninguna corrección, para comparar qué detectan las alertas.
    const excelOriginal = contingenciaDesdeExcel(buf, {
      id: `${ID_EXCEL}-original`,
      nombre: "",
      subtipoId: SUB_LLUVIAS.id,
      subcategoria: SUB_LLUVIAS.nombre,
      evento: null,
      fechaInicio: "2026-08-16",
      fechaFin: null,
      descripcion:
        "Solo para la demo: la misma planilla tal como viene, sin aplicar ninguna corrección, para ver qué errores detectan solas las alertas. Como es del mismo mes, su nombre lleva el día.",
    });
    return { excel, excelOriginal, error: null };
  } catch (e) {
    return { excel: null, excelOriginal: null, error: e instanceof Error ? e.message : "No se pudo leer el Excel." };
  }
}

/**
 * Demo de Contingencias (sin claves ni base de datos).
 * Solo existe con `npm run dev`. En producción y en las vistas previas responde 404.
 *
 *   /dev/contingencias               → Contingencias › Lluvias (lista)
 *   /dev/contingencias/robos         → Contingencias › Robos (subcategoría de ejemplo)
 *   /dev/contingencias/ficha/[id]    → ficha de una contingencia
 *   /dev/contingencias/formulario    → registrar gasto
 *   /dev/contingencias/evento        → maqueta del evento de Lluvias con "Ver gastos de la contingencia"
 */
export default async function ContingenciasDevPage({ params }: PageProps) {
  if (process.env.NODE_ENV === "production") notFound();
  const { vista = [] } = await params;
  const { excel, excelOriginal, error } = await leerExcelLocal();
  const fichaPorDefecto = excel ? ID_EXCEL : "demo-temporal";

  let actual: VistaDemo;
  if (vista.length === 0) {
    actual = { nombre: "lista", subtipoId: SUB_LLUVIAS.id };
  } else if (vista[0] === "robos" && vista.length === 1) {
    actual = { nombre: "lista", subtipoId: "demo-robos" };
  } else if (vista[0] === "evento" && vista.length === 1) {
    actual = { nombre: "evento" };
  } else if (vista[0] === "ficha" && vista.length <= 2) {
    actual = { nombre: "ficha", id: vista[1] ?? fichaPorDefecto };
  } else if (vista[0] === "formulario" && vista.length === 1) {
    actual = { nombre: "formulario" };
  } else {
    notFound();
  }

  return <DemoContingencias vista={actual} excel={excel} excelOriginal={excelOriginal} errorExcel={error} />;
}
