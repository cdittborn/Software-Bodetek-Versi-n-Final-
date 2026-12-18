import { notFound } from "next/navigation";
import { hoyIsoChile } from "@/lib/fachadas/ficha";
import { prepararPaginaPortico } from "@/lib/portico/pagina";
import { PORTICO_UUID_RE } from "@/lib/portico/rutas";
import { DetallePorticoReal } from "@/components/portico/PorticoReal";
import { AvisoPortico } from "@/components/portico/AvisoPortico";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string; intervencionId: string }>;
};

/** Un trabajo del pórtico: datos, documentos y fotos Antes/Después. */
export default async function PorticoIntervencionPage({ params }: PageProps) {
  const { categoriaId, subtipoId, intervencionId } = await params;
  if (!PORTICO_UUID_RE.test(intervencionId)) notFound();
  const { carga, puedeEditar, puedeBorrar } = await prepararPaginaPortico(categoriaId, subtipoId);
  if (!carga.ok) return <AvisoPortico faltaSql={carga.faltaSql} error={carga.error} />;
  if (!carga.intervenciones.some((i) => i.id === intervencionId)) notFound();

  return (
    <main className="mx-auto w-full max-w-5xl px-3 py-6 sm:px-4 md:py-10">
      <DetallePorticoReal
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
