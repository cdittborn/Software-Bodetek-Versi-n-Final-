import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cargarDatosEventoFiltracion } from "@/lib/filtracion/cargarDatosEventoFiltracion";
import { cargarTotalMaterialesEvento } from "@/lib/filtracion/cargarTotalMaterialesEvento";
import { EventoDashboardAvance } from "@/components/emergencias/evento-dashboard/EventoDashboardAvance";
import { EventoFicha } from "@/components/emergencias/EventoFicha";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string; eventoId: string }>;
};

/** "DASHBOARD GENERAL" del evento, dentro de la ficha con pestañas. */
export default async function EventoDashboardPage({ params }: PageProps) {
  const { categoriaId, subtipoId, eventoId } = await params;
  const supabase = await createClient();
  const datos = await cargarDatosEventoFiltracion(supabase, { categoriaId, subtipoId, eventoId });
  if (!datos) notFound();

  const materiales = await cargarTotalMaterialesEvento(
    supabase,
    datos.emergencias.map((e) => e.id),
  );

  return (
    <EventoFicha supabase={supabase} datos={datos} activa="dashboard">
      <EventoDashboardAvance
        emergencias={datos.emergencias}
        recintos={datos.recintos}
        proveedores={datos.proveedores}
        categoriaId={datos.categoriaId}
        subtipoId={datos.subtipoId}
        eventoId={datos.eventoId}
        eventoNombre={datos.eventoNombre}
        puedeEditar={datos.puedeEditar}
        materiales={materiales}
        sinEncabezado
      />
    </EventoFicha>
  );
}
