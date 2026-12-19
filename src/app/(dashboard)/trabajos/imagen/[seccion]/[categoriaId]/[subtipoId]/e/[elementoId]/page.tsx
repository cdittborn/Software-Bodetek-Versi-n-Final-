import { notFound } from "next/navigation";
import { hoyIsoChile } from "@/lib/fachadas/ficha";
import { prepararPaginaSeccion } from "@/lib/secciones-imagen/pagina";
import { SECCION_UUID_RE } from "@/lib/secciones-imagen/rutas";
import { FichaElemento } from "@/components/secciones-imagen/FichaElemento";
import { AvisoSeccion } from "@/components/secciones-imagen/Piezas";

type PageProps = {
  params: Promise<{ seccion: string; categoriaId: string; subtipoId: string; elementoId: string }>;
};

/** Ficha de un jardín o una bandera. */
export default async function ElementoSeccionPage({ params }: PageProps) {
  const { seccion, categoriaId, subtipoId, elementoId } = await params;
  if (!SECCION_UUID_RE.test(elementoId)) notFound();
  const { config, carga, puedeEditar } = await prepararPaginaSeccion(seccion, categoriaId, subtipoId);
  if (!carga.ok) return <AvisoSeccion titulo={config.titulo} faltaSql={carga.faltaSql} error={carga.error} />;
  if (!carga.elementos.some((e) => e.id === elementoId)) notFound();

  return (
    <main className="mx-auto w-full max-w-6xl px-3 py-6 sm:px-4 md:py-10">
      <FichaElemento
        seccion={config.seccion}
        datos={carga}
        elementoId={elementoId}
        hoy={hoyIsoChile()}
        puedeEditar={puedeEditar}
        categoriaId={categoriaId}
        subtipoId={subtipoId}
      />
    </main>
  );
}
