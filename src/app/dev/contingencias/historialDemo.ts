/**
 * Historial de EJEMPLO para la demo (/dev/contingencias). En la versión real
 * lo escribe la base de datos; aquí se inventa para mostrar cómo se vería.
 */
import type { Contingencia, GastoContingencia } from "@/lib/contingencias/gastos";
import { fechaHoraChile, type EntradaHistorial } from "@/lib/contingencias/historial";

/** ISO (UTC) de las 10:00 de Chile de ese día, sea horario de invierno (UTC−4) o de verano (UTC−3). */
function diezDeLaMananaChile(fecha: string): string {
  for (const utc of ["14", "13"]) {
    const iso = `${fecha}T${utc}:00:00Z`;
    if (fechaHoraChile(iso).endsWith(" 10:00")) return iso;
  }
  return `${fecha}T13:00:00Z`;
}

const AUTORES = ["Asistente (ejemplo)", "Administrador (ejemplo)"];

/** Ediciones inventadas para algunos gastos de los datos de prueba. */
const EDICIONES_DEMO: Record<string, EntradaHistorial[]> = {
  c1: [
    {
      id: "demo-c1-pdf",
      fecha: "2026-08-24T15:20:00Z",
      autor: "Asistente (ejemplo)",
      accion: "archivo",
      cambios: [{ campo: "Factura o boleta (PDF)", antes: "Sin PDF", despues: "factura-1201.pdf" }],
    },
  ],
  c4: [
    {
      id: "demo-c4-neto",
      fecha: "2026-09-05T17:10:00Z",
      autor: "Administrador (ejemplo)",
      accion: "editado",
      nota: "Se corrigió el monto según la factura",
      cambios: [
        { campo: "Neto", antes: "$2.000.000", despues: "$2.250.000" },
        { campo: "IVA", antes: "$380.000", despues: "$427.500" },
        { campo: "Total", antes: "$2.380.000", despues: "$2.677.500" },
      ],
    },
  ],
  i1: [
    {
      id: "demo-i1-reparto",
      fecha: "2026-08-25T13:45:00Z",
      autor: "Gerente General (ejemplo)",
      accion: "editado",
      cambios: [
        {
          campo: "Reparto",
          antes: "Bodega Norte Ltda. $306.000, Frigorífico Sur $306.000",
          despues: "Bodega Norte Ltda. $306.000, Frigorífico Sur $204.000, Logística Andes $102.000",
        },
      ],
    },
  ],
};

function conHistorial(g: GastoContingencia, i: number, fechaBase: string, desdePlanilla: boolean): GastoContingencia {
  const creado: EntradaHistorial = {
    id: `creado-${g.id}`,
    // 10:00 de Chile del día del gasto (o del inicio de la contingencia).
    fecha: diezDeLaMananaChile(g.fecha ?? fechaBase),
    autor: AUTORES[i % AUTORES.length]!,
    accion: "creado",
    nota: desdePlanilla ? "Cargado desde la planilla de gastos" : undefined,
    cambios: [],
  };
  return { ...g, historial: [creado, ...(g.historial ?? []), ...(EDICIONES_DEMO[g.id] ?? [])] };
}

export function conHistorialDeEjemplo(c: Contingencia): Contingencia {
  const desdePlanilla = c.id.startsWith("excel-");
  return { ...c, gastos: c.gastos.map((g, i) => conHistorial(g, i, c.fechaInicio, desdePlanilla)) };
}
