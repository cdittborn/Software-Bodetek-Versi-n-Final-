import { notFound } from "next/navigation";
import { hoyIsoChile } from "@/lib/fachadas/ficha";
import { reporteHref } from "@/lib/fachadas/rutas";
import { subtipoHref } from "@/lib/trabajos";
import { cargarParaReporte } from "@/lib/fachadas/vista/cargarReporte";
import { ReporteFachadaVista } from "@/components/fachadas/vista/reportes/ReporteFachadaVista";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string; codigo: string }>;
};

/** Reporte de una fachada (…/reporte/F-21). */
export default async function ReporteFachadaPage({ params }: PageProps) {
  const { categoriaId, subtipoId, codigo: codigoUrl } = await params;
  const codigo = decodeURIComponent(codigoUrl).toUpperCase();
  const carga = await cargarParaReporte(categoriaId, subtipoId, "ReporteFachadaPage");
  if (!carga.ok) {
    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No se pudo cargar el reporte de la fachada: {carga.error}
        </p>
      </main>
    );
  }
  if (!carga.datos.fachadas.some((f) => f.codigo === codigo)) notFound();
  return (
    <ReporteFachadaVista
      datos={carga.datos}
      codigo={codigo}
      hoy={hoyIsoChile()}
      hrefFicha={`${subtipoHref(categoriaId, subtipoId)}#${encodeURIComponent(codigo)}`}
      hrefGeneral={reporteHref(categoriaId, subtipoId)}
      verRemuneracion={carga.verRemuneracion}
    />
  );
}
