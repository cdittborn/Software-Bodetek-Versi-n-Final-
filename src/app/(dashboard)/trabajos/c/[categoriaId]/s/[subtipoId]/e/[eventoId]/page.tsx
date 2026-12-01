import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cargarDatosEventoFiltracion } from "@/lib/filtracion/cargarDatosEventoFiltracion";
import { EventoFiltracionConsolidado } from "@/components/emergencias/evento-consolidado/EventoFiltracionConsolidado";
import { EventoFicha } from "@/components/emergencias/EventoFicha";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string; eventoId: string }>;
};

/** Pestaña "Filtraciones" del evento (Contingencias › Lluvias). */
export default async function EventoProyectosPage({ params }: PageProps) {
  const { categoriaId, subtipoId, eventoId } = await params;
  const supabase = await createClient();
  const datos = await cargarDatosEventoFiltracion(supabase, { categoriaId, subtipoId, eventoId });
  if (!datos) notFound();

  return (
    <EventoFicha supabase={supabase} datos={datos} activa="filtraciones">
      <EventoFiltracionConsolidado
        emergencias={datos.emergencias}
        recintos={datos.recintos}
        proveedores={datos.proveedores}
        categoriaId={datos.categoriaId}
        subtipoId={datos.subtipoId}
        eventoId={datos.eventoId}
        eventoNombre={datos.eventoNombre}
        puedeEditar={datos.puedeEditar}
        sinEncabezado
        // La cotización ahora va en Gastos: la columna se oculta (los datos no se borran).
        ocultarCotizacion
      />
    </EventoFicha>
  );
}
