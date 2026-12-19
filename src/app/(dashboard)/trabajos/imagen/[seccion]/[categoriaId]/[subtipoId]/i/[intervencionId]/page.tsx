import { notFound } from "next/navigation";
import { hoyIsoChile } from "@/lib/fachadas/ficha";
import { prepararPaginaSeccion } from "@/lib/secciones-imagen/pagina";
import { SECCION_UUID_RE } from "@/lib/secciones-imagen/rutas";
import { TrabajoReal } from "@/components/secciones-imagen/TrabajoReal";
import { AvisoSeccion } from "@/components/secciones-imagen/Piezas";

type PageProps = {
  params: Promise<{ seccion: string; categoriaId: string; subtipoId: string; intervencionId: string }>;
};

/** Un trabajo de Jardines o Banderas: datos, qué cubre, documentos y fotos Antes/Después. */
export default async function TrabajoSeccionPage({ params }: PageProps) {
  const { seccion, categoriaId, subtipoId, intervencionId } = await params;
  if (!SECCION_UUID_RE.test(intervencionId)) notFound();
  const { config, carga, puedeEditar, puedeBorrar } = await prepararPaginaSeccion(seccion, categoriaId, subtipoId);
  if (!carga.ok) return <AvisoSeccion titulo={config.titulo} faltaSql={carga.faltaSql} error={carga.error} />;
  if (!carga.intervenciones.some((i) => i.id === intervencionId)) notFound();

  return (
    <main className="mx-auto w-full max-w-5xl px-3 py-6 sm:px-4 md:py-10">
      <TrabajoReal
        seccion={config.seccion}
        datos={carga}
        intervencionId={intervencionId}
        hoy={hoyIsoChile()}
        puedeEditar={puedeEditar}
        puedeBorrar={puedeBorrar}
        categoriaId={categoriaId}
        subtipoId={subtipoId}
      />
    </main>
  );
}
