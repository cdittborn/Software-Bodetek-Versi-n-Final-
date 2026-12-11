import { notFound } from "next/navigation";
import { ReporteGeneralFachadas } from "@/components/fachadas/vista/reportes/ReporteGeneralFachadas";
import { datosDemoCostos, HOY_DEMO, PROVEEDORES_DEMO } from "@/app/dev/fachadas-costos/datos";
import { leerPeriodo, leerVista } from "@/lib/fachadas/vista/reportes";
import type { DatosFachadasVista } from "@/lib/fachadas/vista/real";

/**
 * Demo del Reporte de Fachadas (pestañas general y gerencial) con los datos inventados de la demo de costos.
 * Nada se guarda. Solo existe con `npm run dev`; en producción responde 404.
 *
 *   /dev/fachadas-reporte?vista=gerencial
 *   /dev/fachadas-reporte?vista=gerencial&rem=1   (como Gerente General: ve la remuneración)
 */
export default async function FachadasReporteDevPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;
  const base = datosDemoCostos();
  const datos: DatosFachadasVista = {
    ...base,
    evaluaciones: {},
    archivos: [],
    documentos: [],
    pinturas: [],
    proveedores: PROVEEDORES_DEMO,
  };
  return (
    <ReporteGeneralFachadas
      datos={datos}
      hoy={HOY_DEMO}
      periodoInicial={leerPeriodo(sp, HOY_DEMO)}
      vistaInicial={leerVista(sp)}
      hrefVolver="/dev/fachadas-costos"
      hrefReporte="/dev/fachadas-reporte"
      verRemuneracion={sp.rem === "1"}
    />
  );
}
