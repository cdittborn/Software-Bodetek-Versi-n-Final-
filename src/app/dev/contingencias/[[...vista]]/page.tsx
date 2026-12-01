import { notFound } from "next/navigation";
import { DemoContingencias, type VistaDemo } from "@/app/dev/contingencias/DemoContingencias";
import { EVENTO_DEMO, SUB_LLUVIAS } from "@/app/dev/contingencias/datos";
import { ID_PLANILLA, leerPlanillaLocal } from "@/lib/contingencias/planillaLocal";

type PageProps = {
  params: Promise<{ vista?: string[] }>;
};

/**
 * Demo de Contingencias (sin claves ni base de datos).
 * Solo existe con `npm run dev`. En producción y en las vistas previas responde 404.
 *
 *   /dev/contingencias                 → Contingencias › Lluvias (lista de eventos)
 *   /dev/contingencias/e/[id]          → evento, pestaña Filtraciones
 *   /dev/contingencias/e/[id]/gastos   → pestaña Gastos
 *   /dev/contingencias/e/[id]/informe  → pestaña Visualización de informe (uno solo)
 */
export default async function ContingenciasDevPage({ params }: PageProps) {
  if (process.env.NODE_ENV === "production") notFound();
  const { vista = [] } = await params;
  const { excel, excelOriginal, error } = await leerPlanillaLocal({
    subtipoId: SUB_LLUVIAS.id,
    subcategoria: SUB_LLUVIAS.nombre,
    evento: EVENTO_DEMO,
  });
  const eventoPorDefecto = excel ? ID_PLANILLA : "demo-temporal";

  let actual: VistaDemo;
  if (vista.length === 0) {
    actual = { nombre: "lista" };
  } else if (vista[0] === "e" && vista.length === 2) {
    actual = { nombre: "evento", id: vista[1]!, pestana: "filtraciones" };
  } else if (
    vista[0] === "e" &&
    vista.length === 3 &&
    (vista[2] === "gastos" || vista[2] === "informe" || vista[2] === "dashboard" || vista[2] === "materiales")
  ) {
    actual = { nombre: "evento", id: vista[1]!, pestana: vista[2] };
  } else if (vista[0] === "ficha" && vista.length <= 2) {
    // Dirección antigua de la demo: abre la pestaña Gastos.
    actual = { nombre: "evento", id: vista[1] ?? eventoPorDefecto, pestana: "gastos" };
  } else {
    notFound();
  }

  return <DemoContingencias vista={actual} excel={excel} excelOriginal={excelOriginal} errorExcel={error} />;
}
