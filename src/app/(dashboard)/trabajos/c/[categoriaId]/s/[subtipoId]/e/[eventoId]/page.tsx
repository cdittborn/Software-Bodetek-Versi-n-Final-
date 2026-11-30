import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cargarDatosEventoFiltracion } from "@/lib/filtracion/cargarDatosEventoFiltracion";
import { hrefContingenciaDeEvento } from "@/lib/contingencias/cargar";
import { EventoFiltracionConsolidado } from "@/components/emergencias/evento-consolidado/EventoFiltracionConsolidado";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string; eventoId: string }>;
};

export default async function EventoProyectosPage({ params }: PageProps) {
  const { categoriaId, subtipoId, eventoId } = await params;
  const supabase = await createClient();
  const [datos, hrefGastosContingencia] = await Promise.all([
    cargarDatosEventoFiltracion(supabase, {
      categoriaId,
      subtipoId,
      eventoId,
    }),
    // Contingencia enlazada a este evento (si existe y la persona la puede ver).
    hrefContingenciaDeEvento(supabase, eventoId),
  ]);

  if (!datos) notFound();

  return (
    <main className="mx-auto w-full max-w-[1400px] px-4 py-10">
      <EventoFiltracionConsolidado
        emergencias={datos.emergencias}
        recintos={datos.recintos}
        proveedores={datos.proveedores}
        categoriaId={datos.categoriaId}
        subtipoId={datos.subtipoId}
        eventoId={datos.eventoId}
        eventoNombre={datos.eventoNombre}
        hrefGastosContingencia={hrefGastosContingencia}
        puedeEditar={datos.puedeEditar}
      />
    </main>
  );
}
