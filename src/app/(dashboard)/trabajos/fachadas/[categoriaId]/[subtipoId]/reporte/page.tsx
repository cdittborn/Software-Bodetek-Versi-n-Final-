import { hoyIsoChile } from "@/lib/fachadas/ficha";
import { reporteHref } from "@/lib/fachadas/rutas";
import { subtipoHref } from "@/lib/trabajos";
import { cargarParaReporte } from "@/lib/fachadas/vista/cargarReporte";
import { leerPeriodo, leerVista } from "@/lib/fachadas/vista/reportes";
import { ReporteGeneralFachadas } from "@/components/fachadas/vista/reportes/ReporteGeneralFachadas";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/**
 * Reporte general de Fachadas (para Cristóbal y el directorio). Reemplaza al "Reporte al directorio" viejo:
 * misma dirección, datos nuevos (fase 2). Pestañas: general y gerencial (?vista=gerencial). Período: ?anio=2026 (ene–dic, por defecto este año), ?periodo=12m o ?desde=…&hasta=….
 */
export default async function ReporteFachadasPage({ params, searchParams }: PageProps) {
  const { categoriaId, subtipoId } = await params;
  const carga = await cargarParaReporte(categoriaId, subtipoId, "ReporteFachadasPage");
  if (!carga.ok) {
    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No se pudo cargar el reporte de Fachadas: {carga.error}
        </p>
      </main>
    );
  }
  const hoy = hoyIsoChile();
  const sp = await searchParams;
  return (
    <ReporteGeneralFachadas
      datos={carga.datos}
      hoy={hoy}
      periodoInicial={leerPeriodo(sp, hoy)}
      vistaInicial={leerVista(sp)}
      hrefVolver={subtipoHref(categoriaId, subtipoId)}
      hrefReporte={reporteHref(categoriaId, subtipoId)}
      verRemuneracion={carga.verRemuneracion}
    />
  );
}
