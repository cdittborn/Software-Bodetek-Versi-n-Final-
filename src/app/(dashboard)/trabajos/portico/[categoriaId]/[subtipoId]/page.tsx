import { hoyIsoChile } from "@/lib/fachadas/ficha";
import { prepararPaginaPortico } from "@/lib/portico/pagina";
import { FichaPorticoReal } from "@/components/portico/PorticoReal";
import { AvisoPortico } from "@/components/portico/AvisoPortico";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string }>;
};

/** Imagen › Pórtico de entrada: ficha, próximas mantenciones, costos, calendario e historial. */
export default async function PorticoPage({ params }: PageProps) {
  const { categoriaId, subtipoId } = await params;
  const { carga, puedeEditar } = await prepararPaginaPortico(categoriaId, subtipoId);
  if (!carga.ok) return <AvisoPortico faltaSql={carga.faltaSql} error={carga.error} />;

  return (
    <main className="mx-auto w-full max-w-6xl px-3 py-6 sm:px-4 md:py-10">
      <FichaPorticoReal
        datos={carga}
        hoy={hoyIsoChile()}
        puedeEditar={puedeEditar}
        categoriaId={categoriaId}
        subtipoId={subtipoId}
      />
    </main>
  );
}
