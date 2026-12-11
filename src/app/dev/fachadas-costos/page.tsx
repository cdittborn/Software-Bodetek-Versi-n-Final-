import { notFound } from "next/navigation";
import { DemoCostos } from "@/app/dev/fachadas-costos/DemoCostos";

/**
 * Demo de costos de Fachadas (metodología de la planilla de Pablo), con datos inventados.
 * Nada se guarda en la base. Solo existe con `npm run dev`; en producción responde 404.
 *
 *   /dev/fachadas-costos
 */
export default function FachadasCostosDevPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <DemoCostos />;
}
